import * as React from "react";
import { toast } from "@/components/ui/toast";
import { supabase } from "@/lib/supabase/client";
import { haptics } from "@/lib/motion";
import { captureMessage } from "@/lib/error-tracking/sentry";
import {
  answerWeightFlag,
  decideWeightFlag,
  flagOpponentWeight,
  getTimekeeperMatchState,
  markReady,
  ratedWeightOf,
  reweighOwnWeight,
  swapMatchTimekeeper,
  type TimekeeperDomainError,
  type TimekeeperMatchState,
  type TkResult,
} from "@jits/shared/api/timekeeper";
import type { FaceoffFlow } from "./use-faceoff";
import { useMatchSyncContext } from "./match-sync-context";
import { SHIPPED_COPY, TIMEKEEPER_COPY } from "./timekeeper-copy";
import { useSendCeiling, type NoReply } from "./send-timing";
import { persistRecordingIntent } from "./recording-intent";
import { filmCardRecording, publishFilmReady } from "./own-weight-film-store";
import { flagHolds, flagLinkState, flagPanel, latestEditAt, type FlagLink, type FlagPanel, type OwnWeightMode } from "./own-weight-rules";
import { noteRaceLost } from "./own-weight-race";

/**
 * The own-weight face-off's data and presses (timekeeper mode, simplified;
 * P-TKS-03, P-TKS-04; plan 5.3 for a two-athlete match), for both modes.
 * Owned by slice B and composed into `useFaceoff` (`Faceoff.ownWeight`), so
 * the face-off's channel feeds it hints.
 *
 * - **State.** The newest of the wizard's state read (`flow.tkState`, 2 s on
 *   this screen in a two-athlete match, 4 s in timekeeper mode, plus its
 *   realtime rows) and this hook's own: every press returns the fresh state,
 *   and a received hint (`reread`) reads it at once. Ready is the server's
 *   `match_ready` rows, never a broadcast.
 * - **Presses.** Busy at once, one at a time, bounded by `SEND_CEILING_MS`.
 *   After every own write the face-off sends the shipped broadcast as a hint
 *   (`sendHint`); a hint is never the truth (plan 5.3 Freshness).
 * - **Ready** writes the recording intent first (R4-02, bounded so Ready
 *   never waits long on it), then `markReady` with the opponent's raw
 *   two-decimal weight from the state the screen is drawn from (PM-TKS-38).
 * - **Refusals.** `weight_changed`, `weight_seen_required` and (from the
 *   auto-start) `athletes_not_ready` are one silent re-read that always ends
 *   on the D-12 UPDATED state: no toast, no retry. A second `weight_changed`
 *   in a row after the re-read goes to Sentry as a client fault.
 *   `weight_flagged` keeps the shipped hold toast. `match_started` on an
 *   edit or a flag is the race line on the live screen (P-TKS-03 frame 6).
 * - **D-12.** An opponent's edit (never a flag answer) shows UPDATED with
 *   the line; when it cleared my ready, the status line says so and one
 *   haptic fires (a cleared ready is not a loss; the sound waits for the
 *   audio capability).
 */
export interface OwnWeightFaceoffParams {
  /** This viewer is an athlete on the own-weight rules and the face-off is on screen. */
  active: boolean;
  flow: FaceoffFlow | null | undefined;
  matchId: string;
  meId: string;
  opponentId: string;
  /** After every own write: the shipped face-off broadcast, as a hint to the other phone. */
  sendHint: () => void;
  /** The audio capability (C7): a short sound on a cleared ready. Absent: haptic only. */
  playClearedSound?: () => void;
}

export type OwnWeightPress = "ready" | "save" | "flag" | "answer" | "decide" | "swap";
export type SaveOutcome = "saved" | "locked" | "failed";
export interface SaveResult {
  outcome: SaveOutcome;
  /** The state after the save (and the ready), when it saved. */
  state: TimekeeperMatchState | null;
}

export interface OwnWeightFaceoff {
  mode: OwnWeightMode;
  state: TimekeeperMatchState | null;
  myWeight: number | null;
  opponentWeight: number | null;
  meReady: boolean;
  opponentReady: boolean;
  /** The weight flag holds the match. */
  hold: boolean;
  panel: FlagPanel;
  link: FlagLink;
  /** `my_ready_edits_left` (null: not capped yet, or an older server). */
  editsLeft: number | null;
  /** The D-12 UPDATED tag and line: the opponent changed their weight (or a stale tap was refused). */
  updated: boolean;
  /** My ready was cleared by it: the status line's TKS-162. */
  cleared: boolean;
  busy: OwnWeightPress | null;
  /** A stale refusal's re-read is in flight: Ready waits for it (no resend of the stale weight). */
  rereading: boolean;
  ready: () => Promise<void>;
  saveWeight: (lbs: number, andReady: boolean) => Promise<SaveResult>;
  flag: () => Promise<boolean>;
  answer: (newLbs: number | null) => Promise<void>;
  decide: (decision: "continue" | "cancel") => Promise<void>;
  swap: () => Promise<void>;
  /** A hint arrived (the other phone wrote): read the state now. */
  reread: () => void;
  /** The auto-start was refused `athletes_not_ready`: the same silent re-read, then UPDATED. */
  staleRefusal: () => void;
}

/** How long Ready waits for the recording intent to land before it goes on anyway (R4-02; Ready never waits on the card). */
export const INTENT_WAIT_MS = 1_500;
/** The Sentry event for a second `weight_changed` in a row after the re-read (plan 5.3: the client is not sending the raw value). */
export const WEIGHT_CHANGED_REPEAT_EVENT = "tk.weight_changed_repeat";

const STALE = new Set(["WEIGHT_CHANGED", "WEIGHT_SEEN_REQUIRED", "ATHLETES_NOT_READY"]);
const MOVED_ON = new Set(["MATCH_NOT_PENDING", "TIMEKEEPER_REQUIRED", "NOT_PARTICIPANT"]);

/**
 * The fresher of two state documents. Two sources feed the face-off (the wizard's poll and this hook's own reads and
 * press replies), so the order is the server's (REVIEW-HOLISTIC-MOBILE MINOR-1): when both carry `serverNow` (the
 * server clock at the read, CONTRACT part 1 3.1) the later read wins, so a poll sent before a press committed never
 * replaces the press's reply. Without it on either side, the landing time (`readAt`), as before.
 */
export function newer(a: TimekeeperMatchState | null | undefined, b: TimekeeperMatchState | null | undefined): TimekeeperMatchState | null {
  if (!a) return b ?? null;
  if (!b) return a;
  const at = a.serverNow != null ? Date.parse(a.serverNow) : NaN;
  const bt = b.serverNow != null ? Date.parse(b.serverNow) : NaN;
  if (Number.isFinite(at) && Number.isFinite(bt)) return bt > at ? b : a;
  return b.readAt > a.readAt ? b : a;
}

export function useOwnWeightFaceoff(p: OwnWeightFaceoffParams): OwnWeightFaceoff {
  const { matchId, meId, opponentId, active } = p;
  const mode: OwnWeightMode = p.flow?.roles.mode === "timekeeper" ? "timekeeper" : "two_athlete";
  const [local, setLocal] = React.useState<TimekeeperMatchState | null>(null);
  const state = active ? newer(p.flow?.tkState ?? null, local) : null;
  const { reconcileNow } = useMatchSyncContext();
  const { within } = useSendCeiling();
  const [busy, setBusy] = React.useState<OwnWeightPress | null>(null);
  const busyRef = React.useRef<OwnWeightPress | null>(null);
  const [forced, setForced] = React.useState(false);
  const staleRunRef = React.useRef(0);
  const pRef = React.useRef(p);
  pRef.current = p;
  const stateRef = React.useRef(state);
  stateRef.current = state;

  const flag = state?.flag ?? null;
  const meReady = state?.ready?.some((r) => r.athleteId === meId) ?? false;
  const opponentReady = state?.ready?.some((r) => r.athleteId === opponentId) ?? false;
  const myWeight = ratedWeightOf(state, meId);
  const opponentWeight = ratedWeightOf(state, opponentId);

  // The film card freezes at my Ready on this view, not a poll later.
  React.useEffect(() => {
    if (active && state) publishFilmReady(matchId, meReady);
  }, [active, state, matchId, meReady]);

  // D-12: the opponent's latest own edit; the one in hand when the face-off opened is not news.
  const oppEditAt = state ? latestEditAt(state.weightUpdates, opponentId, flag) : null;
  const [ack, setAck] = React.useState<{ at: string | null } | null>(null);
  React.useEffect(() => {
    if (state && ack === null) setAck({ at: oppEditAt });
  }, [state, ack, oppEditAt]);
  const updatedByOpponent = ack !== null && oppEditAt != null && oppEditAt !== ack.at;
  const updated = updatedByOpponent || forced;

  // The clear: I was ready on the read before, the opponent's edit is new, I am not ready now. One haptic per edit.
  const prevReadyRef = React.useRef(meReady);
  const [clearedAt, setClearedAt] = React.useState<string | null>(null);
  React.useEffect(() => {
    const was = prevReadyRef.current;
    prevReadyRef.current = meReady;
    if (was && !meReady && updatedByOpponent && oppEditAt && clearedAt !== oppEditAt) {
      setClearedAt(oppEditAt);
      haptics.timeWarning();
      pRef.current.playClearedSound?.();
    }
  }, [meReady, updatedByOpponent, oppEditAt, clearedAt]);
  const cleared = !meReady && ((updatedByOpponent && clearedAt === oppEditAt) || forced);

  // A stale refusal's re-read (MAJOR-2): Ready waits from the refusal (the client time it landed) until any state
  // that landed after it, from either source, or the re-read itself ends, which `within` bounds by the ceiling.
  const [rereadSince, setRereadSince] = React.useState<number | null>(null);
  const rereading = rereadSince != null && !(state != null && state.readAt > rereadSince);
  const reread = React.useCallback((): Promise<void> => {
    if (!pRef.current.active) return Promise.resolve();
    return within(Promise.resolve().then(() => getTimekeeperMatchState(supabase, pRef.current.matchId)))
      .then((res) => {
        if (res.ok && res.data) {
          const fresh = res.data as TimekeeperMatchState;
          setLocal((cur) => newer(cur, fresh));
        }
      })
      .catch(() => undefined);
  }, [within]);

  const apply = React.useCallback((fresh: TimekeeperMatchState | null | undefined) => {
    if (fresh) setLocal((cur) => newer(cur, fresh));
  }, []);

  /** One silent re-read that always ends on UPDATED (plan 5.3 Refusals). */
  const stale = React.useCallback(
    (code: string) => {
      if (code === "WEIGHT_CHANGED") {
        staleRunRef.current += 1;
        if (staleRunRef.current >= 2) {
          captureMessage(WEIGHT_CHANGED_REPEAT_EVENT, {
            level: "warning",
            tags: { "tk.mode": mode },
            extra: { match_id: pRef.current.matchId },
          });
        }
      }
      setForced(true);
      const since = Date.now();
      setRereadSince(since);
      void reread().then(() => setRereadSince((cur) => (cur === since ? null : cur)));
    },
    [mode, reread],
  );

  /** Run one press: busy at once, one at a time, bounded. */
  const press = React.useCallback(
    async <T,>(kind: OwnWeightPress, call: () => PromiseLike<TkResult<T>>): Promise<TkResult<T> | NoReply | null> => {
      if (busyRef.current) return null;
      busyRef.current = kind;
      setBusy(kind);
      try {
        return await within(call());
      } finally {
        busyRef.current = null;
        setBusy(null);
      }
    },
    [within],
  );

  /** The shared handling of a refusal no rule above explains. */
  const failed = React.useCallback(
    (error: TimekeeperDomainError | NoReply["error"]) => {
      if (error.code === "WEIGHT_FLAGGED") {
        toast.info({ text1: SHIPPED_COPY.matchOnHold });
        reread();
        return;
      }
      if (MOVED_ON.has(error.code)) {
        reread();
        reconcileNow();
        return;
      }
      // A timekeeper-mode surface never shows the server's text (M-R4): the shipped title and the guidance (PM29).
      // PM-TKS-88 m-3: the own-weight press failure title is TKS-N43; the legacy check plate keeps couldNotSaveCheck.
      toast.error({ text1: TIMEKEEPER_COPY["TKS-N43"], description: SHIPPED_COPY.checkConnection });
      reread();
    },
    [reread, reconcileNow],
  );

  const raceLost = React.useCallback(() => {
    const s = stateRef.current;
    noteRaceLost(pRef.current.matchId, {
      myWeight: ratedWeightOf(s, pRef.current.meId),
    });
    reread();
    reconcileNow();
  }, [reread, reconcileNow]);

  const readyWith = React.useCallback(
    async (seen: number | null) => {
      const { matchId: id, meId: me } = pRef.current;
      const res = await press("ready", async () => {
        // R4-02: the intent first, so the server's countdown length sees it (B-45); bounded.
        let timer: ReturnType<typeof setTimeout> | undefined;
        await Promise.race([
          persistRecordingIntent(me, id, filmCardRecording(id)),
          new Promise<void>((r) => {
            timer = setTimeout(r, INTENT_WAIT_MS);
          }),
        ]);
        clearTimeout(timer);
        return markReady(supabase, id, seen);
      });
      if (!res) return;
      if (res.ok) {
        apply(res.data);
        staleRunRef.current = 0;
        setForced(false);
        setAck({ at: latestEditAt(res.data.weightUpdates, pRef.current.opponentId, res.data.flag) });
        pRef.current.sendHint();
        return;
      }
      if (STALE.has(res.error.code)) {
        stale(res.error.code);
        return;
      }
      failed(res.error);
    },
    [press, apply, stale, failed],
  );

  const ready = React.useCallback(async () => {
    // The raw two-decimal value from the state on screen, never the label (PM-TKS-38).
    await readyWith(ratedWeightOf(stateRef.current, pRef.current.opponentId));
  }, [readyWith]);

  const saveWeight = React.useCallback(
    async (lbs: number, andReady: boolean): Promise<SaveResult> => {
      const id = pRef.current.matchId;
      const res = await press("save", () => reweighOwnWeight(supabase, id, Math.round(lbs * 100) / 100));
      if (!res) return { outcome: "failed", state: null };
      if (res.ok) {
        apply(res.data);
        pRef.current.sendHint();
        if (andReady) await readyWith(ratedWeightOf(res.data, pRef.current.opponentId));
        return { outcome: "saved", state: stateRef.current ?? res.data };
      }
      if (res.error.code === "WEIGHT_EDIT_LIMIT") {
        reread();
        return { outcome: "locked", state: null };
      }
      if (res.error.code === "MATCH_STARTED") {
        raceLost();
        return { outcome: "failed", state: null };
      }
      failed(res.error);
      return { outcome: "failed", state: null };
    },
    [press, apply, readyWith, reread, raceLost, failed],
  );

  const flagOpponent = React.useCallback(async () => {
    const res = await press("flag", () => flagOpponentWeight(supabase, pRef.current.matchId));
    if (!res) return false;
    if (res.ok) {
      apply(res.data);
      pRef.current.sendHint();
      return true;
    }
    if (res.error.code === "FLAG_USED" || res.error.code === "FLAG_IN_PROGRESS") reread();
    else if (res.error.code === "MATCH_STARTED") raceLost();
    else failed(res.error);
    return false;
  }, [press, apply, reread, raceLost, failed]);

  const answer = React.useCallback(
    async (newLbs: number | null) => {
      const value = newLbs == null ? null : Math.round(newLbs * 100) / 100;
      // The flagger's raw rated weight from the state the panel is drawn from (PM-TKS-56, PM-TKS-38).
      const seen = ratedWeightOf(stateRef.current, pRef.current.opponentId);
      const res = await press("answer", () => answerWeightFlag(supabase, pRef.current.matchId, value, seen));
      if (!res) return;
      if (res.ok) {
        apply(res.data);
        staleRunRef.current = 0;
        setForced(false);
        pRef.current.sendHint();
        return;
      }
      // A stale or missing flagger weight: the same silent re-read as on Ready, ending on UPDATED.
      if (STALE.has(res.error.code)) stale(res.error.code);
      else if (res.error.code === "FLAG_ANSWER_LAPSED" || res.error.code === "FLAG_NOT_OPEN") reread();
      else if (res.error.code === "MATCH_STARTED") raceLost();
      else failed(res.error);
    },
    [press, apply, stale, reread, raceLost, failed],
  );

  const decide = React.useCallback(
    async (decision: "continue" | "cancel") => {
      const res = await press("decide", () => decideWeightFlag(supabase, pRef.current.matchId, decision));
      if (!res) return;
      if (res.ok) {
        apply(res.data);
        // Never `match_cancelled` (CONTRACT.md part 2 5.2): a hint, and the reconciler routes both phones.
        pRef.current.sendHint();
        if (decision === "cancel") reconcileNow();
        return;
      }
      if (res.error.code === "FLAG_CANCEL_LIMITED" || res.error.code === "FLAG_NOT_OPEN" || res.error.code === "FLAG_NOT_ANSWERED") reread();
      else failed(res.error);
    },
    [press, apply, reread, reconcileNow, failed],
  );

  const swap = React.useCallback(async () => {
    const res = await press("swap", () => swapMatchTimekeeper(supabase, pRef.current.matchId));
    if (!res) return;
    if (res.ok || res.error.code === "SWAP_USED") {
      reread();
      reconcileNow();
      return;
    }
    failed(res.error);
  }, [press, reread, reconcileNow, failed]);

  const staleRefusal = React.useCallback(() => stale("ATHLETES_NOT_READY"), [stale]);

  const started = state != null && state.status !== "pending";
  return {
    mode,
    state,
    myWeight,
    opponentWeight,
    meReady,
    opponentReady,
    hold: flagHolds(flag),
    panel: flagPanel(flag, meId),
    link: flagLinkState(flag, meId, started),
    editsLeft: state?.myReadyEditsLeft ?? null,
    updated,
    cleared,
    busy,
    rereading,
    ready,
    saveWeight,
    flag: flagOpponent,
    answer,
    decide,
    swap,
    reread,
    staleRefusal,
  };
}

