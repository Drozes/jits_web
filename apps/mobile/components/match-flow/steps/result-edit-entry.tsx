import * as React from "react";
import { Text, View } from "react-native";
import { toast } from "@/components/ui/toast";
import { supabase } from "@/lib/supabase/client";
import { editMatchResult, type TimekeeperMatchState } from "@jits/shared/api/timekeeper";
import type { DomainErrorCode } from "@jits/shared/api/errors";
import type { MatchDetails } from "@jits/shared/api/queries";
import type { SubmissionType } from "@jits/shared/types/submission-type";
import { useMatchSyncContext, useStepMatchSync } from "@/lib/match-flow/match-sync-context";
import { SHIPPED_COPY, TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { parseFinishTime } from "@/lib/match-flow/parse-finish-time";
import { useSendCeiling } from "@/lib/match-flow/send-timing";
import type { MatchAthleteView } from "@/lib/match-flow/match-roles";
import { useResultForm, type ResultFormInitial, type ResultSubmission } from "@/lib/match-flow/use-result-form";
import { usePalette } from "@/lib/theme/palette";
import { TRACKING, typeStep } from "@/lib/typography";
import { formatLocalTime } from "@/lib/video/film-status";
import { serverNow } from "../crew/use-seconds-left";
import { FightButton, Mono } from "../fight/fight-ui";
import { FinishTimeField } from "./result-form";
import { OutcomeTiles, TkFinishPicker } from "./result-form-tk";

/**
 * Where the timekeeper's result edit stands on the done screen (timekeeper
 * mode A8, A24, PM19; spec 11; board P-TKS-07 frames 7 and 10): `open`
 * offers Edit result (TK-ED1) with "You can fix it until {time}." (TKS-322)
 * from `closesAt`, the server's `edit_closes_at`, which is anchored on the
 * FIRST record and never restarts after an edit (D-10); `closed` says why
 * it is closed (TK-ED5, TK-ED8; a dispute whose athlete is not known yet
 * shows no line, the DISPUTED state says it, and so does a close whose
 * reason this phone has not read yet); `hidden` offers nothing (this viewer
 * may not edit, an admin recorded it, the match is not a completed result,
 * or the timekeeper-mode state has not been read yet). TK-ED6 (both
 * athletes confirmed) is gone: under D-8 nobody confirms in timekeeper mode
 * (board P-TKS-07 frame 10 note).
 */
export type EditEntry = { kind: "open"; closesAt: string | null } | { kind: "closed"; line: string | null } | { kind: "hidden" };

export interface EditEntryInput {
  /** `roles.caps.canEditResult`: only the timekeeper edits (A8, M-R3). */
  canEdit: boolean;
  /** `matches.status`. */
  status: string;
  /** `matches.result_recorded_by_admin`. */
  recordedByAdmin: boolean;
  /** `get_timekeeper_match_state.edit_open`; null until the state is read. */
  editOpen: boolean | null;
  /** When the window closes (`edit_closes_at`, kept from the last read that had it). */
  closesAt: string | null;
  /** The athlete who disputed, when a `match_disputed` broadcast named them; the timekeeper cannot read disputes. */
  disputerName: string | null;
  now: number;
}

/**
 * The edit entry, mirroring `edit_match_result`'s refusals in their order
 * (jr_be 024 4.6): not the timekeeper (the viewer's capability), a dispute,
 * then not a completed result or an admin's record, then the 30-minute
 * window (the server's own `edit_closes_at`, closed the moment it passes,
 * before the next read says so). The server stays the authority
 * (`edit_open`); this only closes the entry as soon as the server would
 * refuse.
 */
export function editEntryFor(i: EditEntryInput): EditEntry {
  if (!i.canEdit) return { kind: "hidden" };
  if (i.status === "disputed") {
    return { kind: "closed", line: i.disputerName ? TIMEKEEPER_COPY["TK-ED5"](i.disputerName) : null };
  }
  if (i.status !== "completed" || i.recordedByAdmin || i.editOpen == null) return { kind: "hidden" };
  const closesAt = i.closesAt != null ? Date.parse(i.closesAt) : NaN;
  if (Number.isFinite(closesAt) && i.now > closesAt) return { kind: "closed", line: TIMEKEEPER_COPY["TK-ED8"] };
  if (i.editOpen) return { kind: "open", closesAt: Number.isFinite(closesAt) ? i.closesAt : null };
  // The server closed it inside a window this phone knows is still running:
  // not the window, and the reason (a dispute, an admin's record) is not
  // read yet. No line until it is, rather than the wrong one.
  if (Number.isFinite(closesAt)) return { kind: "closed", line: null };
  // Closed with no other reason in sight: the window.
  return { kind: "closed", line: TIMEKEEPER_COPY["TK-ED8"] };
}

interface UseEditEntryParams {
  matchId: string;
  /** `roles.caps.canEditResult`. */
  canEdit: boolean;
  status: string;
  recordedByAdmin: boolean;
  tkState: TimekeeperMatchState | null;
  athletes: readonly [MatchAthleteView, MatchAthleteView];
}

/**
 * `editEntryFor` on the done screen: re-evaluated the moment the window
 * passes on the server's clock (the shared estimate, `serverNow`, as every
 * timekeeper-mode countdown; holistic review MINOR-3), with the last
 * `edit_closes_at` the state had (it reads null once
 * closed), and the disputing athlete named by their `match_disputed`
 * broadcast, which also re-reads the match. A named M-R8 exception
 * (jits-o47s.33): no read gives the timekeeper the disputer, so the
 * broadcast only names who, one of the two athletes, and only once a read
 * says the match is disputed; it moves no state, and a missed one shows no
 * line (the DISPUTED tag says it).
 */
export function useEditEntry({ matchId, canEdit, status, recordedByAdmin, tkState, athletes }: UseEditEntryParams): EditEntry {
  const { reconcileNow } = useMatchSyncContext();
  const [disputerId, setDisputerId] = React.useState<string | null>(null);
  useStepMatchSync({
    matchId,
    onMatchDisputed: (athleteId) => {
      setDisputerId(athleteId);
      reconcileNow();
    },
  });
  const [lastClosesAt, setLastClosesAt] = React.useState<string | null>(null);
  const liveClosesAt = tkState?.editClosesAt ?? null;
  React.useEffect(() => {
    if (liveClosesAt) setLastClosesAt(liveClosesAt);
  }, [liveClosesAt]);
  const closesAt = liveClosesAt ?? lastClosesAt;
  const [, tick] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => {
    const ms = closesAt != null ? Date.parse(closesAt) - serverNow() : NaN;
    if (!Number.isFinite(ms) || ms < 0) return;
    const t = setTimeout(tick, ms + 50);
    return () => clearTimeout(t);
  }, [closesAt]);
  const disputer = athletes.find((a) => a.athleteId === disputerId) ?? null;
  return editEntryFor({
    canEdit,
    status,
    recordedByAdmin,
    editOpen: tkState ? tkState.editOpen : null,
    closesAt,
    disputerName: disputer?.shortName ?? null,
    now: serverNow(),
  });
}

/** "7:42 PM" (or "tomorrow 12:05 AM" across midnight), the phone's local time; null when unknown. */
export function editDeadline(closesAt: string | null, now = Date.now()): string | null {
  const t = closesAt != null ? Date.parse(closesAt) : NaN;
  return Number.isFinite(t) ? formatLocalTime(t, now) : null;
}

/**
 * Edit result while the window is open, beside "You can fix it until
 * {time}." (TKS-322, frame 7); else why it closed (or nothing).
 * `waiting`: a saved edit's read has not landed yet, so the match in hand
 * still holds the result before it; the button waits for it rather than
 * open the form on that result at its old count (which the server would
 * refuse, RESULT_CHANGED).
 */
export function ResultEditEntry({ entry, onEdit, waiting = false }: { entry: EditEntry; onEdit: () => void; waiting?: boolean }) {
  const p = usePalette();
  if (entry.kind === "open") {
    const until = editDeadline(entry.closesAt);
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Text testID="result-edit-until" className="font-body" style={[typeStep("small"), { flex: 1, color: p.text2 }]}>
          {until ? TIMEKEEPER_COPY["TKS-322"]({ time: until }) : null}
        </Text>
        <FightButton testID="result-edit-open" variant="secondary" height={44} label={TIMEKEEPER_COPY["TK-ED1"]} onPress={onEdit} disabled={waiting} />
      </View>
    );
  }
  if (entry.kind === "closed" && entry.line) {
    return (
      <Text testID="result-edit-closed" className="font-body" style={[typeStep("body"), { color: p.text2 }]}>
        {entry.line}
      </Text>
    );
  }
  return null;
}

/**
 * Refusals that close the form: the edit can no longer succeed as it
 * stands (the window, a dispute, both confirmations, an admin's record, a
 * newer result, or the match is no longer a completed result).
 */
const CLOSES_FORM: ReadonlySet<DomainErrorCode> = new Set<DomainErrorCode>([
  "EDIT_WINDOW_CLOSED",
  "EDIT_CLOSED_DISPUTED",
  "EDIT_CLOSED_CONFIRMED",
  "EDIT_CLOSED_ADMIN",
  "RESULT_CHANGED",
  "MATCH_NOT_PENDING",
  "NOT_TIMEKEEPER",
  "NOT_TIMEKEEPER_MODE",
]);

/** The recorded result the edit form opens on, from the match in hand; null when it is not a result. */
export function recordedResultOf(
  match: Pick<MatchDetails, "result">,
  athletes: readonly [MatchAthleteView, MatchAthleteView],
): ResultFormInitial | null {
  // The recorded result's fields `get_match_details` returns but `MatchDetails` does not declare (as `readMatchExtras`).
  const m = match as unknown as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v ? v : null);
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  if (match.result === "draw") return { outcome: "draw", winnerId: "", submissionCode: "", finishTimeSeconds: null };
  if (match.result !== "submission") return null;
  const winnerId = athletes.find((a) => a.outcome === "win")?.athleteId ?? str(m.winner_id);
  if (!winnerId) return null;
  return {
    outcome: "submission",
    winnerId,
    submissionCode: str(m.submission_type_code) ?? "",
    finishTimeSeconds: num(m.finish_time_seconds),
  };
}

export interface ResultEditFormProps {
  matchId: string;
  /** Challenger first. */
  athletes: readonly [MatchAthleteView, MatchAthleteView];
  clock: { durationSeconds: number; finalElapsedS: number | null };
  submissionTypes: SubmissionType[];
  /**
   * The result on record and its `result_edit_count` (the edit must carry
   * it). Read once, when the form opens: a later value is ignored.
   */
  recorded: { initial: ResultFormInitial | null; editCount: number };
  /** The server's `edit_closes_at`, anchored on the first record (D-10): the TKS-339 line. */
  closesAt?: string | null;
  /** Saved: the result's new `result_edit_count` (before `onClose`). */
  onSaved?: (resultEditCount: number) => void;
  /** Back to the done screen. */
  onClose: () => void;
}

/**
 * The timekeeper's edit (A8, A24; board P-TKS-07 frame 10): the result form
 * prefilled with the result on record ("Fix the result. {A} and {B} are
 * told.", TKS-338, under it; Save changes, TK-ED3), then "EDITS CLOSE {time}
 * · 30 MIN FROM YOUR FIRST RECORD" (TKS-339) from the server's
 * `edit_closes_at` (anchored on the first record, never restarted by an
 * edit, D-10), saved with `edit_match_result` at the edit count it opened
 * on. The outcome is the result form's three tiles (`OutcomeTiles`: WINNER,
 * NO WINNER, SELECT IF WON; F07.10-b), prefilled with the result on record,
 * then, for a win, the finish chips and the finish time; the EDITS CLOSE line
 * sits above Save changes, as drawn. Save changes stays off
 * until the result differs from the one on record: the server would take an
 * unchanged save as an edit (a new count, both athletes told) with nothing
 * changed. Saved: TK-ED4's title with TKS-N14 ("{A} and {B} are told and
 * can still dispute it.", PM-TKS-23) and back to the done screen.
 * Refused: TK-ED7, and back when the edit can no longer succeed;
 * a failure that leaves the form open (a network error, an unknown refusal)
 * adds `Check your connection and try again.` (PM29). The save is bounded
 * (`SEND_CEILING_MS`, PM29): Back is disabled while it is out, so a dead
 * socket would strand the timekeeper on the form; at the ceiling it ends as
 * that failure, with Back and Save back and the form still open (a reply
 * after that, or after the form closed, is dropped; the done screen's reads
 * show a late landing). Back (the shipped dispute form's, deck Current flow
 * A4) leaves without saving.
 *
 * The count is the one the form opened on, never a newer one read while it
 * is open: the form still shows the values it opened with, and saving them
 * at a newer count would overwrite that newer result unseen. The server's
 * `result_changed` refusal (R17) is what catches it.
 */
export function ResultEditForm({ matchId, athletes, clock, submissionTypes, recorded, closesAt = null, onSaved, onClose }: ResultEditFormProps) {
  const p = usePalette();
  const { reconcileNow } = useMatchSyncContext();
  const [openedOn] = React.useState(recorded);
  const [busy, setBusy] = React.useState(false);
  const ceiling = useSendCeiling();
  const pair = { a: athletes[0].shortName, b: athletes[1].shortName };
  const deadline = editDeadline(closesAt);
  const boundSeconds = clock.finalElapsedS ?? clock.durationSeconds;
  const form = useResultForm({ prefillSeconds: clock.finalElapsedS ?? undefined, boundSeconds, initial: openedOn.initial, requireChange: true });

  async function save(v: ResultSubmission) {
    if (busy) return;
    setBusy(true);
    const submission = v.outcome === "submission";
    const res = await ceiling.within(
      editMatchResult(supabase, {
        matchId,
        result: v.outcome,
        winnerId: submission ? v.winnerId : null,
        submissionTypeCode: submission ? v.submissionCode : null,
        finishTimeSeconds: submission ? parseFinishTime(v.finishTimeStr) : null,
        expectedEditCount: openedOn.editCount,
      }),
    );
    setBusy(false);
    reconcileNow();
    if (res.ok) {
      toast.success({
        text1: TIMEKEEPER_COPY["TK-ED4"](pair).title,
        description: TIMEKEEPER_COPY["TKS-N14"]({ athleteA: pair.a, athleteB: pair.b }),
      });
      onSaved?.(res.data.resultEditCount);
      onClose();
      return;
    }
    // A refusal that closes the form: the done screen says why (TK-ED5, TK-ED6, TK-ED8).
    if (CLOSES_FORM.has(res.error.code)) {
      toast.error({ text1: TIMEKEEPER_COPY["TK-ED7"] });
      onClose();
      return;
    }
    toast.error({ text1: TIMEKEEPER_COPY["TK-ED7"], description: SHIPPED_COPY.checkConnection });
  }

  return (
    <View testID="result-edit-form" style={{ gap: 20 }}>
      <View style={{ gap: 10 }}>
        <Text accessibilityRole="header" className="font-heading uppercase" style={[typeStep("headline-2xl"), { letterSpacing: TRACKING.loose, color: p.text }]}>
          {TIMEKEEPER_COPY["TK-ED1"]}
        </Text>
        <Text testID="result-edit-told" className="font-body" style={[typeStep("body"), { color: p.text2 }]}>
          {TIMEKEEPER_COPY["TKS-338"]({ athleteA: pair.a, athleteB: pair.b })}
        </Text>
      </View>
      <OutcomeTiles athletes={athletes} outcome={form.outcome} winnerId={form.winnerId} onPickWinner={form.pickWinner} onPickDraw={form.pickDraw} />
      {form.outcome === "submission" ? (
        <>
          <TkFinishPicker submissionTypes={submissionTypes} value={form.submissionCode} onChange={form.setSubmissionCode} />
          <FinishTimeField
            value={form.finishTimeStr}
            onChange={form.onFinishChange}
            fromClock={form.finishFromClock}
            invalid={form.finishInvalid}
            durationSeconds={boundSeconds}
          />
        </>
      ) : null}
      <View style={{ gap: 12 }}>
        {deadline ? (
          <Mono testID="result-edit-closes" color={p.text3} spacing="caps-l">
            {TIMEKEEPER_COPY["TKS-339"]({ deadline }).toUpperCase()}
          </Mono>
        ) : null}
        <FightButton
          testID="result-record"
          label={busy ? TIMEKEEPER_COPY["TK-ED3"].busy : TIMEKEEPER_COPY["TK-ED3"].text}
          onPress={() => {
            const v = form.value();
            if (v) void save(v);
          }}
          disabled={!form.canSubmit}
          busy={busy}
        />
        <FightButton testID="result-edit-back" variant="ghost" label={SHIPPED_COPY.back} onPress={onClose} disabled={busy} />
      </View>
    </View>
  );
}
