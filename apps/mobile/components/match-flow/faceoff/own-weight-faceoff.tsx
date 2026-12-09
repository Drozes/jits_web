import * as React from "react";
import { View } from "react-native";
import type { MatchAthleteView } from "@/lib/match-flow/match-roles";
import { TIMEKEEPER_COPY, SHIPPED_COPY } from "@/lib/match-flow/timekeeper-copy";
import {
  cantFilmDueAt,
  editLinkEnabled,
  panelHidesFilmCard,
  readyLabel,
  seatCantFilm,
  statusLine,
} from "@/lib/match-flow/own-weight-rules";
import { useFilmCard } from "@/lib/match-flow/own-weight-film-store";
import { shortName } from "@/lib/match-flow/short-name";
import { Button } from "@/components/ui/elo-system/button";
import { serverNow, useRerenderAt, useSecondsLeft } from "../crew/use-seconds-left";
import { useFaceoffContext } from "./faceoff-context";
import { FaceoffTopBar, LeaveButton, useLeaveOnBack } from "./faceoff-top-bar";
import { VsPlate, VsPlateSeatFooter } from "./vs-plate";
import { OwnWeightOpponentCard } from "./own-weight-opponent-card";
import { OwnWeightFilmCard } from "./own-weight-film-card";
import { OwnWeightStatus } from "./own-weight-status";
import { OwnWeightEditSheet } from "./own-weight-edit-sheet";
import { TextLink } from "./own-weight-parts";
import { DecisionCard, NoAnswerCard, SubjectAnswer, SubjectLapsedPanel, SubjectWaitsPanel } from "./weight-flag-panels";

/**
 * The own-weight face-off (CONTRACT.md part 2 section 6.4; boards P-TKS-03
 * and P-TKS-04; plan 5.3): one screen for the weigh-in and the ready check,
 * for an athlete in timekeeper mode and in a two-athlete own-weight match.
 * Three pieces, because the CameraView keeps its tree slot from the face-off
 * to live (`match-recorder-surface.tsx`): the wizard renders the top and the
 * above-camera piece, then its camera slot (the film card's live preview),
 * and the step renderer renders the body below it. The legacy face-off
 * (`FaceoffTop`, `FaceoffBody`, the opponent check plate) is untouched and
 * never mounts here (TA-14).
 *
 * Timekeeper mode adds the seat footer inside the plate and the
 * timekeeper's status lines; a two-athlete match has neither, keeps the
 * shipped rating on the plate (PM-TKS-24), the shipped two-athlete status
 * strings and the "No one is recording this match" alert, and starts on its
 * own (`useDualAutoStart`, fed by the server's ready rows).
 */
export interface OwnWeightFaceoffProps {
  matchId: string;
  mode: "timekeeper" | "two_athlete";
  me: MatchAthleteView;
  opponent: MatchAthleteView;
  durationSeconds: number;
}

/** Above the camera: the top bar ("FACE-OFF", Leave) and the big VsPlate with readiness and, in timekeeper mode, the seat footer. */
export function OwnWeightFaceoffTop({ mode, me, opponent }: OwnWeightFaceoffProps): React.ReactElement {
  const f = useFaceoffContext();
  const ow = f.ownWeight;
  useLeaveOnBack(f.canLeave, f.leave);
  const seat = mode === "timekeeper" ? (ow?.state?.seat ?? null) : null;
  // PM-TKS-24: a two-athlete own-weight match keeps the shipped rating; timekeeper mode never shows one (X-02).
  const rating = (a: MatchAthleteView) => (mode === "two_athlete" ? { elo: a.currentElo } : undefined);
  return (
    <View style={{ gap: 12 }}>
      <FaceoffTopBar
        label={TIMEKEEPER_COPY["TKS-130"]}
        leave={
          f.canLeave ? (
            <LeaveButton
              testID="faceoff-leave"
              accessibilityRole="button"
              accessibilityLabel={SHIPPED_COPY.leave.a11y}
              cancelling={f.cancelling}
              onPress={f.leave}
            />
          ) : null
        }
      />
      <VsPlate
        size="big"
        viewerIsAthlete
        left={{ athleteId: me.athleteId, displayName: me.displayName, weightLbs: ow?.myWeight ?? null, readiness: ow?.meReady ? "ready" : "not_ready", rating: rating(me) }}
        right={{
          athleteId: opponent.athleteId,
          displayName: opponent.displayName,
          tag: TIMEKEEPER_COPY["TKS-132"],
          readiness: ow?.opponentReady ? "ready" : "not_ready",
          rating: rating(opponent),
        }}
        footer={seat ? <VsPlateSeatFooter timekeeperName={seat.timekeeper.displayName} state={seat.state} /> : undefined}
      />
    </View>
  );
}

/** Between the header and the camera slot: their stated weight, the flag link, the gap strip, and the film card (its preview is the camera slot right under it). */
export function OwnWeightFaceoffAboveCamera({ matchId, mode, me, opponent }: OwnWeightFaceoffProps): React.ReactElement | null {
  const f = useFaceoffContext();
  const ow = f.ownWeight;
  if (!ow) return null;
  return (
    <View style={{ gap: 12 }}>
      <OwnWeightOpponentCard ow={ow} opponentName={opponent.shortName} />
      {panelHidesFilmCard(ow.panel) ? null : (
        <OwnWeightFilmCard
          matchId={matchId}
          athleteId={me.athleteId}
          mode={mode}
          opponentName={opponent.shortName}
          opponentRecording={f.opponentRecording}
        />
      )}
    </View>
  );
}

/** What the body and the pinned action block both draw from (one model, read by each). */
function useOwnWeightBody({ matchId, mode, opponent }: OwnWeightFaceoffProps) {
  const f = useFaceoffContext();
  const ow = f.ownWeight;
  const film = useFilmCard(matchId);
  const seat = mode === "timekeeper" ? (ow?.state?.seat ?? null) : null;
  const awaySeconds = useSecondsLeft(seat?.state === "away" ? seat.seatFailAt : null);
  useRerenderAt(seat?.state === "not_ready" ? cantFilmDueAt(seat.cantFilmSince) : null);
  if (!ow) return null;

  const line = statusLine({
    mode,
    meReady: ow.meReady,
    oppReady: ow.opponentReady,
    starting: f.starting,
    hold: ow.hold,
    cleared: ow.cleared,
    filming: film.state === "on" || film.state === "on_locked",
    seat: seat ? { state: seat.state, name: shortName(seat.timekeeper.displayName) } : null,
    cantFilm: seatCantFilm(seat?.state, seat?.cantFilmSince, serverNow()),
    awaySecondsLeft: awaySeconds,
    swapAvailable: ow.state?.swapAvailable === true,
    // The audio capability (C7, plan section 6): false until the device spike passes and slice N ships it.
    audio: false,
    opponentName: opponent.shortName,
  });
  // Nothing appears above a primary (plan 5.2; REVIEW-B-r1 M-3): while Ready is on screen the one swap goes below it.
  const swapBelow = line.swap && !ow.meReady;
  const status = <OwnWeightStatus line={swapBelow ? { ...line, swap: false } : line} onSwap={() => void ow.swap()} swapBusy={ow.busy != null} />;
  // PM-TKS-89: after the opponent's edit cleared my ready, Ready shows at once, even while an earlier start
  // call is still in flight (that call can only be refused athletes_not_ready, re-read silently, plan 5.3).
  const clearedNow = ow.cleared && !ow.meReady;
  const showReady = !ow.meReady && !ow.hold && (!f.starting || clearedNow);
  // Never while a flag holds the match: the server refuses the edit then (`weight_flagged`; m-9).
  const showEdit = ow.panel === "none" && !ow.hold;
  // Until the first state read lands there is no opponent weight to be ready at (m-5), and a stale tap waits for its re-read (n-6).
  const readyBlocked = ow.state == null || ow.rereading || ow.busy != null;
  const ready = showReady ? (
    <Button
      testID="ready-button"
      label={readyLabel(ow.myWeight ?? f.myWeight)}
      height={64}
      busy={ow.busy === "ready"}
      disabled={readyBlocked}
      onPress={() => void ow.ready()}
    />
  ) : null;
  return { f, ow, status, swapBelow, showEdit, ready, flagger: opponent.shortName };
}

/**
 * The rows under the two reserved links of the action block: "Not my weight? Edit" and the swap (each 44 pt,
 * a 12 pt gap), so the swap arriving under Ready never pushes Ready up (VISUAL-CONFORMANCE M-2).
 */
export const OWN_WEIGHT_BELOW_READY_MIN_HEIGHT = 44 * 2 + 12;

/**
 * The reserve under Ready for this mode (VISUAL-CONFORMANCE Round 2 r2-5). The swap names the timekeeper's seat, so
 * it can only arrive in timekeeper mode (`statusLine` sets `swap` only for an away or can't-film seat); a two-athlete
 * match reserves the Edit row alone. The mode is fixed for the face-off, so the reserve never changes under Ready.
 */
export function ownWeightBelowReadyMinHeight(mode: OwnWeightFaceoffProps["mode"]): number {
  return mode === "timekeeper" ? OWN_WEIGHT_BELOW_READY_MIN_HEIGHT : 44;
}

/**
 * Below the camera, in the scroll: the flag panels (P-TKS-04) with their own status line and primaries. With no
 * panel up, the status line, Ready, Edit and the swap are the pinned action block's (`OwnWeightFaceoffActions`),
 * which the wizard draws under its scroll, so nothing in the scroll (the film preview, the nobody-recording alert,
 * the opponent's UPDATED line) can move Ready (VISUAL-CONFORMANCE M-2, m-7, m-10; PM-TKS-91).
 */
export function OwnWeightFaceoffBody(props: OwnWeightFaceoffProps): React.ReactElement | null {
  const m = useOwnWeightBody(props);
  if (!m || m.ow.panel === "none") return null;
  const { ow, status, ready, swapBelow, flagger } = m;
  const { opponent } = props;
  return (
    <View style={{ gap: 12 }}>
      {ow.panel === "subject_answer" ? (
        <SubjectAnswer ow={ow} flaggerName={flagger} status={status} />
      ) : (
        <>
          {ow.panel === "subject_waits" ? <SubjectWaitsPanel ow={ow} flaggerName={flagger} /> : null}
          {ow.panel === "subject_lapsed" ? <SubjectLapsedPanel flaggerName={flagger} /> : null}
          {status}
          {ow.panel === "decide" ? <DecisionCard ow={ow} opponentName={opponent.shortName} /> : null}
          {ow.panel === "decide_no_answer" ? <NoAnswerCard ow={ow} opponentName={opponent.shortName} /> : null}
          {ready}
        </>
      )}
      {swapBelow ? (
        <TextLink testID="own-weight-swap" label={TIMEKEEPER_COPY["TKS-076"]} disabled={ow.busy != null} onPress={() => void ow.swap()} />
      ) : null}
    </View>
  );
}

/**
 * The pinned action block (P-TKS-03 frames 1 to 5b draw it low on the screen): with no flag panel up, the status
 * line, "Ready at {w} lbs", then a reserved two-row slot for "Not my weight? Edit" and the swap. The wizard draws it
 * under its scroll, bottom-anchored, so Ready never moves while anything above it in the scroll mounts, unmounts or
 * grows; a longer status line grows upward. The edit sheet lives here with its link.
 */
export function OwnWeightFaceoffActions(props: OwnWeightFaceoffProps): React.ReactElement | null {
  const m = useOwnWeightBody(props);
  const [editing, setEditing] = React.useState(false);
  if (!m) return null;
  const { f, ow, status, ready, swapBelow, showEdit } = m;
  const { matchId, opponent } = props;
  return (
    <View testID="own-weight-actions" style={{ gap: 12 }}>
      {ow.panel === "none" ? (
        <>
          {status}
          {ready}
          <View testID="own-weight-actions-below" style={{ minHeight: ownWeightBelowReadyMinHeight(props.mode), gap: 12 }}>
            {showEdit ? (
              <TextLink
                testID="own-weight-edit"
                label={TIMEKEEPER_COPY["TKS-033"]}
                disabled={!editLinkEnabled(ow.editsLeft) || ow.busy != null || f.starting}
                onPress={() => setEditing(true)}
              />
            ) : null}
            {swapBelow ? (
              <TextLink testID="own-weight-swap" label={TIMEKEEPER_COPY["TKS-076"]} disabled={ow.busy != null} onPress={() => void ow.swap()} />
            ) : null}
          </View>
        </>
      ) : null}
      <OwnWeightEditSheet
        visible={editing}
        matchId={matchId}
        origin="faceoff"
        currentLbs={ow.myWeight}
        opponentWeightSeen={ow.opponentWeight}
        opponentName={opponent.shortName}
        editsLeft={ow.editsLeft}
        onSaved={() => undefined}
        onClose={() => setEditing(false)}
      />
    </View>
  );
}

