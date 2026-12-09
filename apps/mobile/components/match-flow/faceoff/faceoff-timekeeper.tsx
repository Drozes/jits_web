import * as React from "react";
import { ActivityIndicator, Linking, Modal, Text, View, useWindowDimensions } from "react-native";
import { useRouter, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Video } from "lucide-react-native";
import { HOME_HREF } from "@/lib/deep-links/retired-routes";
import { exitMatchTo } from "@/lib/match-flow/exit-to";
import { useMatchSyncContext, useStepMatchSync } from "@/lib/match-flow/match-sync-context";
import { useMatchFlow } from "@/lib/match-flow/match-flow-context";
import { SHIPPED_COPY, TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import {
  MATCH_SOUNDS_AVAILABLE,
  cameraGateOf,
  deriveStartGate,
  showsNoContestChip,
  startReasonIsAttention,
  startReasonText,
  startedLine,
  timekeeperFaceoffRows,
  type CameraGate,
  type StartGate,
  type StartReason,
} from "@/lib/match-flow/timekeeper-faceoff-view";
import { logTimekeeperPermission } from "@/lib/match-flow/timekeeper-telemetry";
import { useTimekeeperSeatRelease } from "@/lib/match-flow/use-timekeeper-seat-release";
import { noteTimekeeperSeat } from "@/lib/match-flow/use-timekeeper-presence";
import { useTimekeeperStart } from "@/lib/match-flow/use-timekeeper-start";
import { consentedIn, useAiConsent } from "@/lib/moderation/ai-consent";
import { usePalette } from "@/lib/theme/palette";
import { TABULAR, TRACKING, typeStep } from "@/lib/typography";
import { useSecondsLeft } from "../crew/use-seconds-left";
import { FightButton, Mono } from "../fight/fight-ui";
import { useMatchRecorder } from "../match-recorder-context";
import { CountdownChip } from "./countdown-chip";
import { FaceoffAthleteRow } from "./faceoff-athlete-row";
import { useFaceoffContext } from "./faceoff-context";
import { FaceoffTopBar, LeaveButton, useLeaveOnBack } from "./faceoff-top-bar";
import { TallestLineSlot } from "./tallest-line-slot";
import { TimekeeperConsentGate } from "./timekeeper-consent-gate";
import { VsPlate } from "./vs-plate";
import { PostAcceptPermissions } from "../crew/post-accept-permissions";
import { postAcceptNeeded } from "../crew/use-post-accept-permissions";
import { capturePermissionSource } from "@/lib/video/capture-permissions";

/**
 * Seats whose post-accept step has finished (slice A request 4, integration
 * item 1): `matchId:timekeeperId:seatedAt`. Module-level, so a remount of the
 * face-off (a step change, a reconcile) does not ask again for the same seat.
 */
const postAcceptDoneSeats = new Set<string>();

/** Tests only: forget every finished post-accept step. */
export function __resetPostAcceptSeatsForTests(): void {
  postAcceptDoneSeats.clear();
}

export interface FaceoffTimekeeperProps {
  matchId: string;
  durationSeconds: number;
  /** Where the timekeeper's own exits go (their Leave is a drop-out back to the picker). */
  exitHref: string;
}

/**
 * The header of the timekeeper's face-off, above the camera (board P-TKS-05):
 * the top bar with Leave and TK-K0 `FACE-OFF · TIMEKEEPER`; under it the
 * quiet `START WITHIN 10 MIN` (C7), which the TK-D9 `NO CONTEST IN {m:ss}`
 * chip replaces from 3:00 (frame 2); then the two athletes on the plate, names
 * only (no weight, no rating). Leave is the face-off's (the seat's drop-out
 * before the start, TK-K14), also on Android back, and is gone while Start is
 * in flight and after it went through.
 */
export function FaceoffTimekeeperTop() {
  const { roles, tkState } = useMatchFlow();
  const { canLeave, cancelling, leave } = useFaceoffContext();
  const p = usePalette();
  useLeaveOnBack(canLeave, leave);
  const timeoutAt = tkState?.timeoutAt ?? null;
  const left = useSecondsLeft(timeoutAt);
  const chip = showsNoContestChip(left);
  const [a, b] = roles.athletes;
  return (
    <View style={{ gap: 12 }}>
      <FaceoffTopBar
        label={TIMEKEEPER_COPY["TK-K0"]}
        leave={
          canLeave ? (
            <LeaveButton
              testID="faceoff-leave"
              accessibilityRole="button"
              accessibilityLabel={SHIPPED_COPY.leave.text}
              cancelling={cancelling}
              onPress={leave}
            />
          ) : null
        }
        labelTestID="faceoff-timekeeper-top-label"
      />
      <View style={{ alignItems: "center", minHeight: 28, justifyContent: "center" }}>
        {chip ? (
          <CountdownChip
            at={timeoutAt}
            text={TIMEKEEPER_COPY["TK-D9"].text}
            a11y={TIMEKEEPER_COPY["TK-D9"].a11y}
            icon="timer"
            testID="timeout-chip"
          />
        ) : (
          <Mono testID="faceoff-start-within" color={p.text3}>
            {TIMEKEEPER_COPY["TKS-205"]}
          </Mono>
        )}
      </View>
      <VsPlate
        size="compact"
        testID="faceoff-timekeeper-plate"
        left={{ athleteId: a.athleteId, displayName: a.displayName }}
        right={{ athleteId: b.athleteId, displayName: b.displayName }}
      />
    </View>
  );
}

/**
 * The timekeeper's face-off below the camera (board P-TKS-05): the locked
 * record line (`You always record`, `Recording starts with the match.`), one
 * row per athlete with READY or NOT READY, the consent fallback (frame 6),
 * Start with the reason it waits for, naming the athlete (frames 1, 2), the
 * hold naming nobody, and the stay-in-the-app line. No weight anywhere on
 * this phone (B-19), no weight verdict (B-27), one Start and no auto-start
 * (A29). Camera denied with no re-ask releases the seat at once
 * (`release_timekeeper_seat` with `camera_denied`) and then shows the
 * reasoned exit (frame 5); Settings is offered only there, once the seat is
 * gone (X-11). After a successful Start the wizard's reconciler moves all
 * three phones to live.
 *
 * It holds the timekeeper's one match channel on the face-off: an athlete's
 * Leave reaches this phone with their name (TK-E1, `useStepMatchSync`), and
 * Start's `timer_started` leaves through it.
 */
export function FaceoffTimekeeper({ matchId }: FaceoffTimekeeperProps) {
  const { match, roles, tkState } = useMatchFlow();
  const { timekeeperStart, leave, cancelling } = useFaceoffContext();
  const { reconcileNow } = useMatchSyncContext();
  const sync = useStepMatchSync({ matchId });
  const recorder = useMatchRecorder();
  const timekeeperId = roles.timekeeper?.id ?? null;
  const rows = timekeeperFaceoffRows(roles.athletes, tkState);
  const camera = useCameraGate(timekeeperId);
  const seat = useTimekeeperSeatRelease(matchId);
  // The post-accept camera and microphone step (P-TKS-02 frames 3 and 3b;
  // slice A request 4, PM-TKS-63): mounted while the match is pending, once
  // per seat, when the recorder reports a permission still missing that the
  // step can act on (a camera the OS can still ask for, or the microphone).
  // A camera already refused with no re-ask stays the face-off's own release
  // (B-43 below). The step reads and asks through Foundation's source, which
  // the simulated camera drives in a dev build (TS-27, TS-T1). While it runs
  // it owns a refusal: the face-off's own release waits, so the seat is never
  // released twice, and the face-off body waits behind it.
  const seatKey = timekeeperId ? `${matchId}:${timekeeperId}:${tkState?.seat?.seatedAt ?? ""}` : null;
  const [stepDone, setStepDone] = React.useState(() => seatKey != null && postAcceptDoneSeats.has(seatKey));
  const [stepReleased, setStepReleased] = React.useState(false);
  const permsKnown = recorder.permission != null && recorder.micPermission != null;
  const stepEntry =
    match.status === "pending" &&
    seatKey != null &&
    !stepDone &&
    !stepReleased &&
    permsKnown &&
    !(recorder.permission!.granted === false && recorder.permission!.canAskAgain === false) &&
    postAcceptNeeded(recorder.permission!, recorder.micPermission!);
  // Latched (REVIEW-INTEG-MOBILE-r1 M-1): once open, the step stays mounted
  // until it calls onDone or onSeatReleased. The recorder re-reads the camera
  // when the OS prompt closes (refused, no re-ask), often before the step's
  // own release answers; recomputing from that read would unmount the step
  // mid-release and let the face-off release the seat a second time.
  const [stepOpen, setStepOpen] = React.useState(false);
  if (stepEntry && !stepOpen) setStepOpen(true);
  const stepActive = match.status === "pending" && (stepEntry || stepOpen) && !stepDone && !stepReleased;
  const doneKeyRef = React.useRef<string | null>(null);
  const finishStep = React.useCallback(() => {
    if (seatKey) postAcceptDoneSeats.add(seatKey);
    doneKeyRef.current = seatKey;
    setStepDone(true);
  }, [seatKey]);
  // Review note n-3: a step finished before the first state read named the
  // seat (`seatedAt` unknown) counts for that seat once it is named, so a
  // remount of the same seat does not ask again.
  React.useEffect(() => {
    const doneKey = doneKeyRef.current;
    if (!seatKey || !doneKey || doneKey === seatKey || !doneKey.endsWith(":") || !seatKey.startsWith(doneKey)) return;
    postAcceptDoneSeats.add(seatKey);
    doneKeyRef.current = seatKey;
  }, [seatKey]);
  useCameraDeniedRelease(matchId, camera, seat.release, stepActive || (stepOpen && !stepDone) || stepReleased);
  usePermissionTelemetry(matchId, recorder.permission, recorder.micPermission ?? null);
  // The heartbeat carries the camera (B-14): READY on the athletes' seat footer once it is up.
  const cameraReady = recorder.cameraReady ?? null;
  React.useEffect(() => {
    noteTimekeeperSeat(matchId, { phase: "before_start", cameraReady });
  }, [matchId, cameraReady]);
  const gate: StartGate =
    // A seat the post-accept step released is gone too: Start stays off under frame 5.
    seat.status === "idle" && !stepReleased ? deriveStartGate({ state: tkState, rows, camera }) : { canStart: false, reason: { kind: "camera" } };
  const { starting, start } = useTimekeeperStart({
    matchId,
    timekeeperId,
    gate,
    claim: timekeeperStart,
    broadcastTimerStarted: sync.broadcastTimerStarted,
  });
  const [a, b] = roles.athletes;
  return (
    <View testID="faceoff-timekeeper" style={{ gap: 16 }}>
      {stepActive ? (
        <PostAcceptPermissions
          matchId={matchId}
          athletes={{ a: a.shortName, b: b.shortName }}
          permissions={capturePermissionSource()}
          onDone={finishStep}
          onSeatReleased={(outcome) => {
            finishStep();
            if (outcome === "released") setStepReleased(true);
            else reconcileNow();
          }}
          onLeave={leave}
          leaving={cancelling}
        />
      ) : (
        <>
          {/* P-TKS-05 frame 6: the consent fallback under the camera, above the rows (VISUAL-CONFORMANCE m-1). */}
          <TimekeeperConsentGate timekeeperId={timekeeperId} onRefuse={() => seat.release("consent_refused")} />
          <View>
            {rows.map((row) => (
              <FaceoffAthleteRow key={row.athleteId} row={row} />
            ))}
          </View>
          <StartControl gate={gate} names={rows.map((r) => r.shortName)} starting={starting} onStart={start} />
        </>
      )}
      <CameraDeniedExit
        visible={(seat.status === "released" && seat.reason === "camera_denied") || stepReleased}
        athleteA={a.shortName}
        athleteB={b.shortName}
      />
    </View>
  );
}

/** The timekeeper's camera gate: permission from the recorder, consent to the timekeeper text from the cache (frame 6). */
function useCameraGate(timekeeperId: string | null): CameraGate {
  const recorder = useMatchRecorder();
  const consent = useAiConsent();
  const known = timekeeperId != null && consent.athleteId === timekeeperId && consent.known;
  return cameraGateOf(recorder.permission, { known, given: consentedIn(consent, timekeeperId, "timekeeper") });
}

/** Camera denied with no re-ask (B-43): the seat is released at once, once; not while the post-accept step owns it. */
function useCameraDeniedRelease(
  matchId: string,
  camera: CameraGate,
  release: (reason: "camera_denied") => void,
  skip: boolean,
) {
  const sentRef = React.useRef(false);
  React.useEffect(() => {
    if (skip || camera !== "denied" || sentRef.current) return;
    sentRef.current = true;
    release("camera_denied");
  }, [camera, matchId, release, skip]);
}

type PermissionResult = "granted" | "denied" | "blocked";

function resultOf(perm: { granted: boolean; canAskAgain?: boolean } | null): PermissionResult | null {
  if (!perm) return null;
  if (perm.granted) return "granted";
  return perm.canAskAgain === false ? "blocked" : "denied";
}

/**
 * Section 13: the timekeeper's camera and microphone answers seen on the
 * face-off. A change of answer while seated is one event; so is a camera
 * already blocked when the face-off opens (the seat is then released).
 */
function usePermissionTelemetry(
  matchId: string,
  camera: { granted: boolean; canAskAgain?: boolean } | null,
  mic: { granted: boolean; canAskAgain?: boolean } | null,
) {
  const cameraResult = resultOf(camera);
  const micResult = resultOf(mic);
  const lastRef = React.useRef<{ camera: PermissionResult | null; microphone: PermissionResult | null } | null>(null);
  React.useEffect(() => {
    const was = lastRef.current;
    lastRef.current = { camera: cameraResult, microphone: micResult };
    const log = (permission: "camera" | "microphone", result: PermissionResult | null, before: PermissionResult | null | undefined) => {
      if (result == null || result === before) return;
      // On open, only a blocked camera is news (the post-accept step logged the first answers).
      if (before === undefined && !(permission === "camera" && result === "blocked")) return;
      logTimekeeperPermission({ matchId, permission, result, surface: "faceoff" });
    };
    log("camera", cameraResult, was ? was.camera : undefined);
    log("microphone", micResult, was ? was.microphone : undefined);
  }, [matchId, cameraResult, micResult]);
}

/**
 * Two lines of the reason's type at 1x: the longest reason ("{B} UPDATED WEIGHT · ASK {A} TO TAP READY") wraps to
 * two at 390 pt with typical names. The slot's floor is this times the phone's text size; once laid out, the slot
 * holds the tallest of every reason it can show (r2-2), so a long name or a large Dynamic Type size holds too.
 */
export const START_REASON_SLOT_MIN_HEIGHT = typeStep("body").lineHeight * 2;

/**
 * For each kind of reason, every instance Start can show for these athletes (their short names, as the rows carry
 * them). Keyed by the `StartReason` union's kinds, so a new kind fails typecheck until it is listed here, instead of
 * silently growing the slot and moving Start (REVIEW-POLISH-r1 m-1).
 */
export type StartReasonCandidateMap = {
  [K in StartReason["kind"]]: (names: readonly string[]) => Extract<StartReason, { kind: K }>[];
};

const START_REASON_CANDIDATES: StartReasonCandidateMap = {
  waiting_both: () => [{ kind: "waiting_both" }],
  waiting_for: (names) => names.map((name) => ({ kind: "waiting_for", name })),
  // Each athlete in each place: the one who edited, and the one asked to tap Ready again.
  ask_ready: (names) => names.flatMap((name, i) => names.flatMap((updated, j) => (i !== j ? [{ kind: "ask_ready" as const, updated, name }] : []))),
  hold: () => [{ kind: "hold" }],
  allow_recording: () => [{ kind: "allow_recording" }],
  camera: () => [{ kind: "camera" }],
};

/**
 * Every reason Start can show for these athletes, as text: the plain waits, the hold, the camera and consent lines,
 * and the two name-bearing lines with each athlete in each place. The reason slot lays them all out to hold the
 * tallest (VISUAL-CONFORMANCE Round 2 r2-2).
 */
export function startReasonCandidates(names: readonly string[]): string[] {
  const kinds = Object.keys(START_REASON_CANDIDATES) as StartReason["kind"][];
  return kinds.flatMap((kind) => START_REASON_CANDIDATES[kind](names) as StartReason[]).map(startReasonText);
}

/** The reason's line, as the slot shows it and as the sizer lays it out. */
function ReasonLine({ text, color, testID }: { text: string; color: string; testID?: string }) {
  return (
    <Text testID={testID} className="font-mono-bold" style={[typeStep("body"), { textAlign: "center", letterSpacing: TRACKING.caps, color }, TABULAR]}>
      {text}
    </Text>
  );
}


/**
 * Start (TK-K6), the screen's one primary, with the reason it is disabled
 * at 13 px (C6), naming the athlete, in amber when it asks for an action or
 * holds the match; then the stay-in-the-app line (TKS-228, D-17), or during
 * a weight hold the line P-TKS-04 frame 6 draws instead (TKS-211). Pressed:
 * the shipped `STARTING MATCH...` and the line about the sounds (frame 3,
 * C7: `LISTEN FOR THE BEEPS` only with the match sounds on).
 */
function StartControl({ gate, names, starting, onStart }: { gate: StartGate; names: readonly string[]; starting: boolean; onStart: () => void }) {
  const p = usePalette();
  const { fontScale } = useWindowDimensions();
  if (starting) {
    return (
      <View style={{ alignItems: "center", gap: 8, paddingVertical: 12 }}>
        <ActivityIndicator color={p.text2} />
        <Mono testID="faceoff-starting">{SHIPPED_COPY.starting}</Mono>
        <Mono testID="faceoff-started-line" color={p.text3}>
          {startedLine({ available: MATCH_SOUNDS_AVAILABLE, muted: false })}
        </Mono>
      </View>
    );
  }
  return (
    <View style={{ gap: 10 }}>
      {/* The reason's slot is always there (VISUAL-CONFORMANCE M-1) and holds the tallest reason it can show at this
          text size and with these names (r2-2): Start never moves when the reason changes, wraps or goes. */}
      <TallestLineSlot
        testID="faceoff-start-reason-slot"
        floor={START_REASON_SLOT_MIN_HEIGHT * (fontScale || 1)}
        candidates={startReasonCandidates(names)}
        renderLine={(text) => <ReasonLine text={text} color={p.text2} />}
        style={{ alignItems: "center", justifyContent: "center" }}
      >
        {gate.reason ? (
          // An accessible View carries the testID: idb lists no Text's testID, and the harness reads this line.
          <View testID="faceoff-start-reason" accessible accessibilityLabel={startReasonText(gate.reason)}>
            <ReasonLine
              testID="faceoff-start-reason-text"
              text={startReasonText(gate.reason)}
              color={startReasonIsAttention(gate.reason) ? p.amber : p.text2}
            />
          </View>
        ) : null}
      </TallestLineSlot>
      <FightButton testID="faceoff-start" label={TIMEKEEPER_COPY["TK-K6"]} height={72} disabled={!gate.canStart} onPress={onStart} />
      {gate.reason?.kind === "hold" ? (
        // P-TKS-04 frame 6 draws only this line under Start during a weight hold (PM-TKS-88 M-3).
        // An accessible View carries the testID: idb lists no Text's testID, and the harness reads this line.
        <View testID="faceoff-hold-line" accessible accessibilityLabel={TIMEKEEPER_COPY["TKS-211"]}>
          <Text className="font-body" style={[typeStep("small"), { textAlign: "center", color: p.text2 }]}>
            {TIMEKEEPER_COPY["TKS-211"]}
          </Text>
        </View>
      ) : (
        <Text testID="faceoff-stay-in-app" className="font-body" style={[typeStep("small"), { textAlign: "center", color: p.text2 }]}>
          {TIMEKEEPER_COPY["TKS-228"]}
        </Text>
      )}
    </View>
  );
}

/**
 * Frame 5, the camera exit: shown once `release_timekeeper_seat` released the
 * seat for `camera_denied`. The seat is gone, so Settings is offered here
 * for next time (X-11); Back to Home is the one primary. A full-screen sheet
 * over the face-off; the wizard's exit for the lost seat replaces it.
 */
function CameraDeniedExit({ visible, athleteA, athleteB }: { visible: boolean; athleteA: string; athleteB: string }) {
  return visible ? <CameraDeniedExitScreen athleteA={athleteA} athleteB={athleteB} /> : null;
}

/**
 * Frame 5 on its own (exported for the wizard, review C-r1 M-2): Foundation's
 * lost-seat path renders it for a `camera_denied` seat end instead of
 * exiting with a toast. `athleteA` and `athleteB` are the two short names,
 * challenger first. Back to Home is the exit.
 */
export function CameraDeniedExitScreen({ athleteA, athleteB }: { athleteA: string; athleteB: string }) {
  const p = usePalette();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible animationType="none" presentationStyle="fullScreen" onRequestClose={() => undefined}>
      <View
        testID="faceoff-camera-denied-exit"
        style={{ flex: 1, backgroundColor: p.bg, paddingTop: insets.top + 16, paddingBottom: Math.max(insets.bottom, 16) + 8, paddingHorizontal: 16 }}
      >
        <View style={{ alignItems: "center" }}>
          <Mono spacing="caps-xl" color={p.text3}>
            {TIMEKEEPER_COPY["TK-F1"]}
          </Mono>
        </View>
        <View style={{ marginTop: 40, gap: 12 }}>
          <View style={{ width: 52, height: 52, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: p.amber, borderRadius: 4 }}>
            <Video size={22} color={p.amber} />
          </View>
          <Mono bold color={p.text2}>
            {TIMEKEEPER_COPY["TKS-231"]}
          </Mono>
          <Text accessibilityRole="header" className="font-heading" style={[typeStep("headline"), { color: p.text }]}>
            {TIMEKEEPER_COPY["TKS-232"]}
          </Text>
          <Text className="font-body" style={[typeStep("callout"), { color: p.text2 }]}>
            {TIMEKEEPER_COPY["TKS-233"]({ athleteA, athleteB })}
          </Text>
        </View>
        <View style={{ flex: 1 }} />
        <View style={{ gap: 12 }}>
          <Text className="font-body" style={[typeStep("small"), { color: p.text2 }]}>
            {TIMEKEEPER_COPY["TKS-234"]}
          </Text>
          <FightButton
            testID="faceoff-open-settings"
            label={TIMEKEEPER_COPY["TK-K12"]}
            variant="secondary"
            height={44}
            onPress={() => void Linking.openSettings()}
          />
          <FightButton testID="faceoff-back-home" label={TIMEKEEPER_COPY["TKS-236"]} height={56} onPress={() => exitMatchTo(router, HOME_HREF as Href)} />
        </View>
      </View>
    </Modal>
  );
}
