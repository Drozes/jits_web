import * as React from "react";
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BroadcastResult } from "@jits/shared/hooks/use-session-match-sync";
import type { SubmissionType } from "@jits/shared/types/submission-type";
import { doneAsksFirst, doneIsPrimary, doneUploadView } from "@/lib/match-flow/done-upload-view";
import type { MatchExtras } from "@/lib/match-flow/match-extras";
import { useMatchFlow } from "@/lib/match-flow/match-flow-context";
import type { MatchRoles } from "@/lib/match-flow/match-roles";
import { resultFromRoles } from "@/lib/match-flow/reconcile";
import { SEND_CEILING_MS } from "@/lib/match-flow/send-timing";
import { useMatchSyncContext } from "@/lib/match-flow/match-sync-context";
import { noContestExit } from "@/lib/match-flow/no-contest-exit";
import { toast } from "@/components/ui/toast";
import { exitMatchTo } from "@/lib/match-flow/exit-to";
import { goLiveAfterExit } from "@/lib/match-flow/go-live-after-exit";
import { SHIPPED_COPY, TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { useWasLiveGoingIn } from "@/lib/match-flow/use-was-live-going-in";
import { useMatchUpload } from "@/lib/video/match-upload-store";
import { isBackgroundUploadSupported } from "@/lib/video/upload-capabilities";
import { useTimedMatches } from "@/lib/profile/use-timed-matches";
import { usePalette } from "@/lib/theme/palette";
import { TRACKING, typeStep } from "@/lib/typography";
import { FightButton, Mono } from "../fight/fight-ui";
import { RiseIn } from "../verdict/celebration";
import { useMatchRecorder } from "../match-recorder-context";
import { RecordedResultPlate, type RecordedResultView } from "./confirm-step";
import { ResultEditEntry, ResultEditForm, recordedResultOf, useEditEntry } from "./result-edit-entry";
import { DoneFilmPlate, GoLiveOffer, StillUploadingSheet, TimedRow } from "./timekeeper-done-upload";

export interface TimekeeperDoneProps {
  matchId: string;
  /** Where `Done` (TK-R4, its label) exits to: Home (spec 4.2 Final), through `exitMatchTo`. */
  exitHref: string;
  durationSeconds: number;
  /** For the edit form. */
  submissionTypes: SubmissionType[];
  /**
   * Frozen prop (CONTRACT part 2, 6.6). Unused since D-8: nobody confirms in
   * timekeeper mode, so the done screen has no confirm progress any more.
   */
  confirmedAthleteIds: string[];
  /** The recorded result as this phone knows it. */
  resultData: BroadcastResult | null;
  /** The recorded result read from the match (winner, finish, lock time). */
  extras: MatchExtras;
}

/**
 * The timekeeper's done screen, its `summary` step (board P-TKS-07 frames 7
 * to 10): the matchup (TK-H2), "Result recorded. Thanks for timing."
 * (TKS-320) rising in once when the result was just recorded, the result as
 * recorded (the shipped plate; no tap marks, the timekeeper is not the
 * winner, X-10), Edit result with "You can fix it until {time}." while the
 * window is open (or why it closed), the film (`DoneFilmPlate`), and Done
 * (TK-R4) to Home through `exitMatchTo`.
 *
 * The film decides the bottom of the screen (`doneUploadView`): while it
 * uploads in a binary without background upload, Done is a secondary that
 * asks first (frames 7 and 8); otherwise Done is the one primary. With the
 * film up (frame 8b) the screen counts the matches this person has timed,
 * and, for a timekeeper who was not live going in, offers Go live as a
 * secondary: the same exit, then the Arena's own go-live (every go-live
 * rule, location included) the moment the match screen is gone
 * (`goLiveAfterExit`).
 *
 * No confirm progress and no "confirm it next" line (TK-R3): under D-8 the
 * athletes do not confirm in timekeeper mode (frames 7 to 9 draw neither). A
 * disputed match keeps the shipped DISPUTED tag. A voided match leaves at
 * once through the shipped no-contest exit with TK-NC4 (PM-TKS-5, PM-TKS-60),
 * and an admin's record offers no edit (no new string for either).
 *
 * The result shown is the match in hand's (the reconciler re-reads it on the
 * done screen's poll), so an edit shows the moment its read lands; this
 * phone's own copy only stands in before the first read of the result.
 * The wizard runs the summary step edge to edge, so the screen keeps its own
 * margins.
 */
export function TimekeeperDone({ matchId, exitHref, durationSeconds, submissionTypes, resultData, extras }: TimekeeperDoneProps) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { match, roles, tkState } = useMatchFlow();
  const [editing, setEditing] = React.useState(false);
  // The count this phone's last saved edit made: until a read reaches it, the
  // match in hand (and so the plate and an edit's prefill) is the old result.
  const [savedCount, setSavedCount] = React.useState(0);
  const editCount = match.result_edit_count ?? 0;
  const awaitingRead = editCount < savedCount;
  const [a, b] = roles.athletes;
  // The edit form's tiles carry the names only (frame 10; B-19, X-02): no
  // rating and no weight on a timekeeper surface, as on the result form.
  const editAthletes = React.useMemo(
    () => roles.athletes.map((x) => ({ ...x, currentElo: null, weightLbs: null })) as unknown as typeof roles.athletes,
    [roles.athletes],
  );
  // PM-TKS-5, PM-TKS-60: a voided match leaves the done screen through the
  // shipped no-contest exit, with its toast (TK-NC4); the reconciler keeps
  // the timekeeper on `summary`, so the screen leaves on its own, once.
  const { markExiting } = useMatchSyncContext();
  const voidedExitRef = React.useRef(false);
  React.useEffect(() => {
    if (match.status !== "voided" || voidedExitRef.current) return;
    voidedExitRef.current = true;
    markExiting();
    const exitToast = noContestExit({ reason: "admin_void", roles });
    if (exitToast) toast.info({ text1: exitToast.title, description: exitToast.description });
    exitMatchTo(router, exitHref, { pastGuard: true });
  }, [match.status, markExiting, roles, router, exitHref]);
  const entry = useEditEntry({
    matchId,
    canEdit: roles.caps.canEditResult,
    status: match.status,
    recordedByAdmin: match.result_recorded_by_admin === true,
    tkState,
    athletes: roles.athletes,
  });
  // A clip the recorder is still finishing reads as film coming, not as no film (review r1 m-3).
  const recorderState = useMatchRecorder().state;
  const film = doneUploadView(useMatchUpload(matchId), isBackgroundUploadSupported(), recorderState === "recording" || recorderState === "stopping");
  const filmUp = film.kind === "up";
  // The Profile row's read (`get_my_timekeeping_stats`): null while unread, on a failed read and at 0.
  const timed = useTimedMatches();
  // Held from the first render: a Go live tap sets the intent, and the offer
  // must not vanish above Done while the screen leaves.
  const liveNow = useWasLiveGoingIn();
  const [wasLiveGoingIn] = React.useState(liveNow);
  const rise = useThanksRise(matchId, match.completed_at ?? null);
  const leave = useLeaveOnce();
  const [asking, setAsking] = React.useState(false);
  const finalElapsedS = match.final_elapsed_s ?? null;
  const frame = { flexGrow: 1, paddingHorizontal: 16, paddingTop: insets.top + 8, paddingBottom: 32 + insets.bottom, gap: 20 };

  // The form only while the window is open: it closes the moment the server would refuse.
  if (editing && entry.kind === "open") {
    return (
      <View testID="timekeeper-done-edit" style={frame}>
        <ResultEditForm
          matchId={matchId}
          athletes={editAthletes}
          clock={{ durationSeconds, finalElapsedS }}
          submissionTypes={submissionTypes}
          recorded={{ initial: recordedResultOf(match, roles.athletes), editCount }}
          closesAt={entry.closesAt}
          onSaved={setSavedCount}
          onClose={() => setEditing(false)}
        />
      </View>
    );
  }

  const exit = () => leave.run("done", () => exitMatchTo(router, exitHref));
  const onDone = () => (doneAsksFirst(film) ? setAsking(true) : exit());
  // Leave, then the Arena's own go-live once the match screen is gone (it never goes live inside a match).
  const onGoLive = () => leave.run("go-live", () => void goLiveAfterExit(() => exitMatchTo(router, exitHref)));

  return (
    <View testID="timekeeper-done" style={frame}>
      <View style={{ gap: 10 }}>
        <Mono>{TIMEKEEPER_COPY["TK-H2"]({ a: a.shortName, b: b.shortName })}</Mono>
        <RiseIn key={rise ? "rise" : "still"} play={rise} delay={0}>
          <Text testID="timekeeper-done-title" accessibilityRole="header" className="font-heading" style={[typeStep("headline-2xl"), { letterSpacing: TRACKING.loose, color: p.text }]}>
            {TIMEKEEPER_COPY["TKS-320"]}
          </Text>
        </RiseIn>
      </View>
      <RecordedResultPlate
        result={doneResultView(roles, resultData, extras, finalElapsedS, submissionTypes)}
        tag={match.status === "disputed" ? { text: SHIPPED_COPY.disputed, testID: "timekeeper-done-status", color: p.amber } : undefined}
      />
      <ResultEditEntry entry={entry} onEdit={() => setEditing(true)} waiting={awaitingRead} />
      {filmUp && timed != null ? <TimedRow n={timed} /> : null}
      <View style={{ flexGrow: 1 }} />
      <View style={{ gap: 12 }}>
        <DoneFilmPlate matchId={matchId} view={film} />
        {filmUp && !wasLiveGoingIn ? <GoLiveOffer onPress={onGoLive} leaving={leave.busy === "go-live"} /> : null}
        <FightButton
          testID="timekeeper-done-exit"
          variant={doneIsPrimary(film) ? "primary" : "secondary"}
          label={TIMEKEEPER_COPY["TK-R4"]}
          onPress={onDone}
          busy={leave.busy === "done" && !asking}
          disabled={leave.busy != null}
        />
      </View>
      <StillUploadingSheet visible={asking && doneAsksFirst(film)} leaving={leave.busy === "done"} onGoHome={exit} onStay={() => setAsking(false)} />
    </View>
  );
}

/**
 * The result as recorded: the match in hand's (fresh after an edit), else
 * this phone's copy before the first read of the result. Never the tap
 * marks: they belong to the athlete who won by submission (X-10), and the
 * timekeeper is not that athlete.
 */
export function doneResultView(
  roles: Pick<MatchRoles, "me" | "opponent" | "athletes">,
  resultData: BroadcastResult | null,
  extras: Pick<MatchExtras, "submissionName" | "finishTimeSeconds">,
  finalElapsedS: number | null,
  submissionTypes: SubmissionType[],
): RecordedResultView {
  const fromMatch = resultFromRoles(roles);
  const result = fromMatch ?? resultData;
  const isDraw = result?.result === "draw";
  const winner = roles.athletes.find((x) => x.athleteId === result?.winnerId) ?? null;
  // This phone's copy names the finish by its code; the match by name.
  const ownName = !fromMatch && resultData?.submissionCode
    ? (submissionTypes.find((t) => t.code === resultData.submissionCode)?.display_name ?? null)
    : null;
  const finish = extras.finishTimeSeconds ?? (fromMatch ? null : (resultData?.finishTimeSeconds ?? null));
  const submissionName = extras.submissionName ?? ownName;
  return {
    winnerName: isDraw ? null : (winner?.displayName ?? null),
    isDraw,
    submissionName,
    lengthSeconds: isDraw ? (finalElapsedS ?? finish) : (finish ?? finalElapsedS),
    tap: false,
  };
}

/** How recent a completion still counts as "just recorded" for the thanks rise. */
export const THANKS_RISE_FRESH_MS = 2 * 60_000;
/** Matches whose thanks already rose in this run: never again on a remount, an edit or a refetch. */
const thanksRisen = new Set<string>();

/** Claims the rise for a completion just recorded, once per match per run. */
function claimThanksRise(matchId: string, completedAt: string | null, now: number): boolean {
  const t = completedAt ? Date.parse(completedAt) : NaN;
  if (!Number.isFinite(t) || now - t > THANKS_RISE_FRESH_MS || thanksRisen.has(matchId)) return false;
  thanksRisen.add(matchId);
  return true;
}

/**
 * The thanks rise (REVIEW-3 #15, a registered Moment): the heading rises in
 * once, on the real state change of a result just recorded. Decided when the
 * completion is first known, not at mount: on the normal path the done
 * screen mounts with the pre-record match in hand (`completed_at` null) and
 * the completion arrives with the refresh that follows the record, so the
 * first non-null `completed_at` decides. Claimed once per match per run: a
 * completion older than `THANKS_RISE_FRESH_MS` (reopening the done screen
 * from Home later) or a match whose thanks already rose shows the heading
 * still, and a later refetch or edit never re-decides. `RiseIn` holds it
 * still under Reduce Motion.
 */
export function useThanksRise(matchId: string, completedAt: string | null, now?: number): boolean {
  const [play, setPlay] = React.useState(() => claimThanksRise(matchId, completedAt, now ?? Date.now()));
  // Decided once a completion has been seen (at mount or later); never again after that.
  const decided = React.useRef(completedAt != null);
  React.useEffect(() => {
    if (decided.current || completedAt == null) return;
    decided.current = true;
    if (claimThanksRise(matchId, completedAt, Date.now())) setPlay(true);
  }, [matchId, completedAt]);
  return play;
}

/** Test seam: forget which matches' thanks rose, as a new run does. */
export function __resetThanksRiseForTests(): void {
  thanksRisen.clear();
}

/**
 * One way out at a time: a press goes busy at once and stays busy until the
 * screen is gone; if it is still here after `SEND_CEILING_MS` (an exit the
 * navigator dropped), the buttons come back.
 */
type LeaveKind = "done" | "go-live";

function useLeaveOnce(): { busy: LeaveKind | null; run: (kind: LeaveKind, go: () => void) => void } {
  const [busy, setBusy] = React.useState<LeaveKind | null>(null);
  const inFlight = React.useRef(false);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  React.useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const run = React.useCallback((kind: LeaveKind, go: () => void) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(kind);
    timer.current = setTimeout(() => {
      inFlight.current = false;
      setBusy(null);
    }, SEND_CEILING_MS);
    go();
  }, []);
  return { busy, run };
}
