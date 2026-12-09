import * as React from "react";
import { AppState, type AppStateStatus } from "react-native";
import { supabase } from "@/lib/supabase/client";
import { superviseChannel } from "@/lib/supabase/supervise-channel";
import {
  getMyTimekeeping,
  getTimekeeperMatchState,
  tickTimekeeperMatch,
  type SeatEndReason,
  type TimekeeperMatchState,
} from "@jits/shared/api/timekeeper";
import { noteStateServerNow, serverNow } from "@/components/match-flow/crew/use-seconds-left";
import type { MatchMode, ViewerRole, WeightRules } from "./match-roles";
import type { MatchStep } from "./step-router";

/** How often a timekeeper-mode match re-reads its state (review tech M7). */
export const TIMEKEEPER_STATE_POLL_MS = 4_000;
/** The two-athlete own-weight face-off (plan 5.3): the opponent's ready, re-weigh and flag. */
export const OWN_WEIGHT_FACEOFF_POLL_MS = 2_000;
/** Live, two-athlete own-weight, until the countdown's length is known (CONTRACT.md part 2 section 7). */
export const COUNTDOWN_VALUE_POLL_MS = 1_000;
/** How long after a server deadline (on the server-clock estimate) the client first asks the server to apply it. */
export const TICK_GRACE_MS = 500;
/**
 * A deadline the re-read after its tick still shows (not yet due on the
 * server's clock, a locked row, a refusal) is ticked again while it passed
 * less than this long ago: an early fire is a clock estimate off by a round
 * trip. Further back it is stale, and one tick was enough.
 */
export const TICK_RETRY_WINDOW_MS = 15_000;
/** The retry backoff: this many ms times the attempts so far (1 s, then 2 s). */
export const TICK_RETRY_BACKOFF_MS = 1_000;
/** At most this many ticks per deadline value per mount. */
export const TICK_MAX_ATTEMPTS = 3;

/**
 * The state poll for a step: every step polls but an athlete's verdict
 * (nothing on it reads this state; the reconciler moves an athlete back to
 * confirm after an edit). The timekeeper's `summary` is the done screen,
 * which shows the edit window and the athletes' confirmations, until
 * nothing on it can change (`doneSettled`, `timekeeperDoneSettled` in
 * `reconcile.ts`, jits-o47s.44).
 */
export function timekeeperStatePollMs(
  step: MatchStep | null,
  viewer: ViewerRole | null,
  doneSettled = false,
  rules?: { mode: MatchMode; weightRules: WeightRules; countdownKnown: boolean },
): number | null {
  if (!step) return null;
  // A two-athlete match on the own-weight rules: the face-off, then live until the countdown's length lands.
  if (rules && rules.mode === "self_run") {
    if (rules.weightRules !== "own_only") return null;
    if (step === "ready") return OWN_WEIGHT_FACEOFF_POLL_MS;
    if (step === "live" && !rules.countdownKnown) return COUNTDOWN_VALUE_POLL_MS;
    return null;
  }
  if (step === "summary" && (viewer !== "timekeeper" || doneSettled)) return null;
  return TIMEKEEPER_STATE_POLL_MS;
}

/**
 * The tables whose rows change the state (all realtime-published, jr_be 024
 * 2.3; the queue and the weight flags from timekeeper mode, simplified).
 */
const TABLES = [
  "match_ready",
  "match_timekeeper_requests",
  "match_timekeeper_weight_checks",
  "match_timekeeper_queue",
  "match_weight_flags",
] as const;

export interface UseTimekeeperStateParams {
  matchId: string;
  /** ready && (timekeeper mode || weightRules "own_only"); false reads, subscribes and ticks nothing. */
  enabled: boolean;
  /** Poll cadence; null stops the poll (the realtime rows and the foreground still re-read). */
  pollMs: number | null;
}

export interface TimekeeperStateHandle {
  /** Null until the first read lands, while disabled, and for a two-athlete match. */
  state: TimekeeperMatchState | null;
  /**
   * The read refused this viewer (NOT_PARTICIPANT): a timekeeper who is no
   * longer seated, after their own pre-start Leave (spec 6.2, TK-K17).
   */
  lostAccess: boolean;
  /**
   * Why the seat ended, once `lostAccess` is true and the server said
   * (`get_my_timekeeping_match`'s ended seat for this match, Part 1 3.3; C11):
   * the reasoned TK-K17 line. Null when it did not say in time.
   */
  seatEndReason: SeatEndReason | null;
  /** Re-read now (the wizard calls it whenever a match snapshot moves the step). */
  refresh: () => void;
}

/**
 * How long the lost-seat exit waits for the seat's end reason before it
 * shows the one-line toast. Long enough for a slow network (PM-TKS-75 W2:
 * at 1.5 s a slow read closed frame 5 with the toast); a read that answers
 * sooner ends the wait at once.
 */
export const SEAT_END_REASON_WAIT_MS = 6_000;
/** A failed reason read (an error, not a slow one) is asked once more after this, inside the wait. */
export const SEAT_END_REASON_RETRY_MS = 1_000;

/** One read of the ended seat: `answered` false when the read failed. */
async function readEndedSeat(matchId: string): Promise<{ answered: boolean; reason: SeatEndReason | null }> {
  try {
    const res = await getMyTimekeeping(supabase);
    if (!res.ok) return { answered: false, reason: null };
    return { answered: true, reason: res.data.endedSeat?.matchId === matchId ? res.data.endedSeat.reason : null };
  } catch {
    return { answered: false, reason: null };
  }
}

/**
 * The reason this caller's seat on `matchId` ended (Part 1 3.3 `ended_seat`,
 * the last 10 minutes), or null: no answer within the wait, or another match.
 * The timekeeper's own state cannot carry it (its `queue` is null, Part 1 3.1).
 */
async function endedSeatReason(matchId: string): Promise<SeatEndReason | null> {
  const read = (async () => {
    const first = await readEndedSeat(matchId);
    if (first.answered) return first.reason;
    await new Promise((resolve) => setTimeout(resolve, SEAT_END_REASON_RETRY_MS));
    return (await readEndedSeat(matchId)).reason;
  })();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), SEAT_END_REASON_WAIT_MS);
  });
  try {
    return await Promise.race([read, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Per-mount suffix: `supabase.channel(topic)` hands back a live duplicate. */
let channelSeq = 0;

/**
 * Every deadline in this state that the server applies only through
 * `tick_timekeeper_match` (CONTRACT.md part 2 section 6.9), soonest first,
 * each value once: the asking row's answer-by, the standby, the seat's
 * fail-at, the finder's deadline and decision deadline, the flag's answer-by
 * and decide-by, the face-off or pause timeout and the no-contest instant. A
 * deadline that has passed may stay in the state next to a later one (the
 * finder's deadline during its decision, an answered flag's answer-by), so
 * the hook works through all of them, not only the soonest
 * (REVIEW-FOUNDATION-r1 M1).
 */
export function tickDeadlines(s: TimekeeperMatchState): string[] {
  // Read field by field (the new fields are optional on the shared type until the F-final cleanup).
  const asking = s.queue?.find((q) => q.status === "asking")?.expiresAt ?? null;
  const candidates = [
    asking,
    s.standby?.until ?? null,
    s.seat?.seatFailAt ?? null,
    s.find?.deadlineAt ?? null,
    s.find?.decisionDeadlineAt ?? null,
    s.flag?.answerBy ?? null,
    s.flag?.decideBy ?? null,
    s.timeoutAt ?? null,
    s.noContestAt ?? null,
  ];
  const seen = new Map<string, number>();
  for (const at of candidates) {
    const t = at ? Date.parse(at) : NaN;
    if (at && Number.isFinite(t)) seen.set(at, t);
  }
  return [...seen.entries()].sort((a, b) => a[1] - b[1]).map(([at]) => at);
}

/** The soonest deadline of `tickDeadlines` not in `skip`, or null. */
export function nextTickDeadline(s: TimekeeperMatchState, skip: ReadonlySet<string> = new Set()): string | null {
  return tickDeadlines(s).find((at) => !skip.has(at)) ?? null;
}

/**
 * `get_timekeeper_match_state` for a timekeeper-mode match and, from
 * timekeeper mode, simplified, a two-athlete own-weight match (ARCHITECTURE
 * 2.4; CONTRACT.md part 2 section 6.9): ready rows, the queue and seat, the
 * weight flag, timeouts, the edit window, the Start blockers and the
 * countdown's length. Every read feeds the server clock estimate, and the
 * hook ticks the server at every deadline it enforces. Re-read on mount, on a row INSERT or UPDATE
 * in the timekeeper-mode tables (one supervised channel, jits-fa9x), on a
 * poll while in the foreground, on the return to the foreground, and on
 * demand. Supabase Realtime does not deliver a DELETE through a column
 * filter, so a removed row (a re-weigh clearing readies and checks, a flag
 * withdrawn, a drop-out) reaches the state only through the poll or another
 * trigger. A realtime row only triggers a re-read; it never changes the state
 * by itself (M-R8). At most one read is in flight, a trigger meanwhile
 * schedules one trailing read, and an older response never replaces a newer
 * one.
 */
export function useTimekeeperState({ matchId, enabled, pollMs }: UseTimekeeperStateParams): TimekeeperStateHandle {
  const [state, setState] = React.useState<TimekeeperMatchState | null>(null);
  const [lostAccess, setLostAccess] = React.useState(false);
  const [seatEndReason, setSeatEndReason] = React.useState<SeatEndReason | null>(null);
  const [appActive, setAppActive] = React.useState(AppState.currentState !== "background");
  const enabledRef = React.useRef(enabled);
  enabledRef.current = enabled;
  const matchIdRef = React.useRef(matchId);
  matchIdRef.current = matchId;
  const run = React.useRef({ inFlight: false, again: false, seq: 0, applied: 0, mounted: true });

  React.useEffect(() => {
    const r = run.current;
    r.mounted = true;
    return () => {
      r.mounted = false;
    };
  }, []);

  // A different match starts from nothing (and a read of the old one is dropped below).
  React.useEffect(() => {
    setState(null);
    setLostAccess(false);
    setSeatEndReason(null);
  }, [matchId]);

  const refresh = React.useCallback(() => {
    const r = run.current;
    if (!r.mounted || !enabledRef.current) return;
    if (r.inFlight) {
      r.again = true;
      return;
    }
    r.inFlight = true;
    const seq = ++r.seq;
    const id = matchIdRef.current;
    void (async () => {
      try {
        const sentAt = Date.now();
        const res = await getTimekeeperMatchState(supabase, id);
        // Every read is a clock sample: the chips count down on the server's clock (section 6.2).
        if (res.ok) noteStateServerNow(res.data?.serverNow ?? null, sentAt, Date.now());
        if (!r.mounted || seq <= r.applied || id !== matchIdRef.current) return;
        if (res.ok) {
          r.applied = seq;
          setState(res.data);
        } else if (res.error.code === "NOT_PARTICIPANT") {
          r.applied = seq;
          // C11: ask the server why the seat ended before reporting the loss (bounded wait).
          const reason = await endedSeatReason(id);
          if (!r.mounted || id !== matchIdRef.current) return;
          setSeatEndReason(reason);
          setLostAccess(true);
        }
        // Any other failure keeps the last state; the next trigger tries again.
      } catch (err) {
        console.warn("[match-flow] timekeeper state read failed", err);
      } finally {
        r.inFlight = false;
        if (r.again && r.mounted) {
          r.again = false;
          refresh();
        }
      }
    })();
  }, []);

  // Mount, every time the hook is (re)enabled, and another match.
  React.useEffect(() => {
    if (enabled) refresh();
  }, [enabled, matchId, refresh]);

  // A row of this match changed in a timekeeper-mode table.
  React.useEffect(() => {
    if (!enabled) return;
    let joined = false;
    let supervised: (() => void) | null = null;
    try {
      supervised = superviseChannel(
        "timekeeper state",
        () => {
          let channel = supabase.channel(`timekeeper-state:${matchId}:${++channelSeq}`);
          for (const table of TABLES) {
            channel = channel.on(
              "postgres_changes",
              { event: "*", schema: "public", table, filter: `match_id=eq.${matchId}` },
              () => refresh(),
            );
          }
          return channel;
        },
        () => {
          // The first join follows the mount read; a later one may have missed rows.
          if (joined) refresh();
          joined = true;
        },
        // The match screen is held awake on ready and live, so no foreground
        // would restart a channel that gave up: it never gives up, and so
        // needs no foreground restart of its own.
        { keepRetrying: () => true, resumeOnForeground: false },
      );
    } catch (err) {
      // Best effort: the poll and the other triggers cover without it.
      console.warn("[match-flow] timekeeper state listener unavailable", err);
    }
    return () => supervised?.();
  }, [enabled, matchId, refresh]);

  // The return to the foreground (only while enabled: a two-athlete match
  // registers nothing here).
  React.useEffect(() => {
    if (!enabled) return;
    setAppActive(AppState.currentState !== "background");
    const sub = AppState.addEventListener("change", (next: AppStateStatus) => {
      const active = next === "active";
      setAppActive(active);
      if (active) refresh();
    });
    return () => sub.remove();
  }, [enabled, refresh]);

  // The poll, only in the foreground.
  React.useEffect(() => {
    if (!enabled || !appActive || pollMs == null) return;
    const id = setInterval(refresh, pollMs);
    return () => clearInterval(id);
  }, [enabled, appActive, pollMs, refresh]);

  // The client tick (section 6.9, as amended after REVIEW-FOUNDATION-r1 M1
  // and its note R2-N1): ask the server to apply every deadline the state
  // shows, each one once it has passed on the server-clock estimate plus
  // TICK_GRACE_MS, never before; then re-read. The decision is keyed on the
  // deadline itself, never on what the tick applied (one tick may apply an
  // earlier deadline and not this one): a value the re-read no longer shows
  // is simply never scheduled again; one it still shows is ticked again
  // after a short backoff while fresh, at most TICK_MAX_ATTEMPTS times; a
  // stale one gets one tick. Ticks are idempotent and rate limited on the
  // server, so a duplicate is harmless. Foreground only; the server's cron
  // still runs.
  const newBook = (id: string) => ({
    matchId: id,
    seeded: false,
    done: new Set<string>(),
    inFlight: new Set<string>(),
    attempts: new Map<string, number>(),
    notBefore: new Map<string, number>(),
  });
  const bookRef = React.useRef(newBook(matchId));
  if (bookRef.current.matchId !== matchId) bookRef.current = newBook(matchId);
  const [tickGen, bumpTick] = React.useReducer((n: number) => n + 1, 0);
  const callTick = React.useCallback(async (id: string): Promise<void> => {
    try {
      // The answer is not read: the re-read below says whether this deadline is still pending (R2-N1).
      await tickTimekeeperMatch(supabase, id);
    } catch (err) {
      console.warn("[match-flow] timekeeper tick failed", err);
    }
  }, []);
  const tickFor = React.useCallback(
    async (at: string | null) => {
      if (!run.current.mounted || !enabledRef.current) return;
      const id = matchIdRef.current;
      const book = bookRef.current;
      if (at) book.inFlight.add(at);
      await callTick(id);
      if (!run.current.mounted || id !== matchIdRef.current || book !== bookRef.current) return;
      if (at) {
        book.inFlight.delete(at);
        const attempts = (book.attempts.get(at) ?? 0) + 1;
        book.attempts.set(at, attempts);
        const fresh = serverNow() - Date.parse(at) < TICK_RETRY_WINDOW_MS;
        if (!fresh || attempts >= TICK_MAX_ATTEMPTS) book.done.add(at);
        else book.notBefore.set(at, Date.now() + TICK_RETRY_BACKOFF_MS * attempts);
        bumpTick();
      }
      refresh();
    },
    [callTick, refresh],
  );
  const current = enabled ? state : null;
  React.useEffect(() => {
    if (!current || !appActive) return;
    const book = bookRef.current;
    if (!book.seeded) {
      book.seeded = true;
      // PM-TKS-30: the first read of a pending timekeeper-mode match with a finder seeds the pre-picks at once.
      if (current.mode === "timekeeper" && current.status === "pending" && current.find != null) void tickFor(null);
    }
    let next: { at: string; wait: number } | null = null;
    for (const at of tickDeadlines(current)) {
      if (book.done.has(at) || book.inFlight.has(at)) continue;
      const due = Date.parse(at) + TICK_GRACE_MS - serverNow();
      const backoff = (book.notBefore.get(at) ?? 0) - Date.now();
      const wait = Math.max(0, due, backoff);
      if (!next || wait < next.wait) next = { at, wait };
    }
    if (!next) return;
    const { at, wait } = next;
    const timer = setTimeout(() => void tickFor(at), wait);
    return () => clearTimeout(timer);
  }, [current, appActive, tickFor, tickGen]);

  return { state: current, lostAccess: enabled && lostAccess, seatEndReason: enabled ? seatEndReason : null, refresh };
}
