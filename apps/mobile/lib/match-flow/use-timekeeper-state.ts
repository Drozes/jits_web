import * as React from "react";
import { AppState, type AppStateStatus } from "react-native";
import { supabase } from "@/lib/supabase/client";
import { superviseChannel } from "@/lib/supabase/supervise-channel";
import { getTimekeeperMatchState, tickTimekeeperMatch, type TimekeeperMatchState } from "@jits/shared/api/timekeeper";
import { noteStateServerNow, serverNow } from "@/components/match-flow/crew/use-seconds-left";
import type { MatchMode, ViewerRole, WeightRules } from "./match-roles";
import type { MatchStep } from "./step-router";

/** How often a timekeeper-mode match re-reads its state (review tech M7). */
export const TIMEKEEPER_STATE_POLL_MS = 4_000;
/** The two-athlete own-weight face-off (plan 5.3): the opponent's ready, re-weigh and flag. */
export const OWN_WEIGHT_FACEOFF_POLL_MS = 2_000;
/** Live, two-athlete own-weight, until the countdown's length is known (CONTRACT.md part 2 section 7). */
export const COUNTDOWN_VALUE_POLL_MS = 1_000;
/** How long after a server deadline the client asks the server to apply it (`tick_timekeeper_match`). */
export const TICK_GRACE_MS = 500;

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
  /** Re-read now (the wizard calls it whenever a match snapshot moves the step). */
  refresh: () => void;
}

/** Per-mount suffix: `supabase.channel(topic)` hands back a live duplicate. */
let channelSeq = 0;

/**
 * The earliest deadline in this state that the server applies only through
 * `tick_timekeeper_match` (CONTRACT.md part 2 section 6.9): the asking row's
 * answer-by, the standby, the seat's fail-at, the finder's deadline and
 * decision deadline, the flag's answer-by and decide-by, the face-off or
 * pause timeout and the no-contest instant. Null when there is none.
 */
export function nextTickDeadline(s: TimekeeperMatchState): string | null {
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
  let best: { at: string; t: number } | null = null;
  for (const at of candidates) {
    const t = at ? Date.parse(at) : NaN;
    if (Number.isFinite(t) && (!best || t < best.t)) best = { at: at!, t };
  }
  return best?.at ?? null;
}

/**
 * `get_timekeeper_match_state` for a timekeeper-mode match and, from
 * timekeeper mode, simplified, a two-athlete own-weight match (ARCHITECTURE
 * 2.4; CONTRACT.md part 2 section 6.9): ready rows, the queue and seat, the
 * weight flag, timeouts, the edit window, the Start blockers and the
 * countdown's length. Every read feeds the server clock estimate, and the
 * hook ticks the server at the earliest deadline it enforces. Re-read on mount, on a row INSERT or UPDATE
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

  // The client tick (section 6.9): ask the server to apply a deadline it
  // enforces only through `tick_timekeeper_match`, then re-read. Once per
  // distinct deadline per mount, in the foreground only; a refusal
  // (RATE_LIMITED included) is ignored, the server's own cron still runs.
  const tickedRef = React.useRef<{ matchId: string; at: Set<string>; seeded: boolean }>({
    matchId,
    at: new Set(),
    seeded: false,
  });
  if (tickedRef.current.matchId !== matchId) tickedRef.current = { matchId, at: new Set(), seeded: false };
  const tick = React.useCallback(() => {
    if (!run.current.mounted || !enabledRef.current) return;
    const id = matchIdRef.current;
    void (async () => {
      try {
        await tickTimekeeperMatch(supabase, id);
      } catch (err) {
        console.warn("[match-flow] timekeeper tick failed", err);
      }
      if (run.current.mounted && id === matchIdRef.current) refresh();
    })();
  }, [refresh]);
  const current = enabled ? state : null;
  React.useEffect(() => {
    if (!current || !appActive) return;
    const ticked = tickedRef.current;
    if (!ticked.seeded) {
      ticked.seeded = true;
      // PM-TKS-30: the first read of a pending timekeeper-mode match with a finder seeds the pre-picks at once.
      if (current.mode === "timekeeper" && current.status === "pending" && current.find != null) tick();
    }
    const at = nextTickDeadline(current);
    if (!at || ticked.at.has(at)) return;
    const wait = Math.max(0, Date.parse(at) - serverNow() + TICK_GRACE_MS);
    const timer = setTimeout(() => {
      ticked.at.add(at);
      tick();
    }, wait);
    return () => clearTimeout(timer);
  }, [current, appActive, tick]);

  return { state: current, lostAccess: enabled && lostAccess, refresh };
}
