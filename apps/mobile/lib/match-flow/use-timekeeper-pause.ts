import * as React from "react";
import { toast } from "@/components/ui/toast";
import { supabase } from "@/lib/supabase/client";
import { getMatchDetails } from "@jits/shared/api/queries";
import { pauseMatchAt } from "@jits/shared/api/timekeeper";
import type { useSessionMatchSync } from "@jits/shared/hooks/use-session-match-sync";
import type { useSessionMatchTimer } from "@jits/shared/hooks/use-session-match-timer";
import { useMatchSyncContext } from "./match-sync-context";
import { TIMEKEEPER_COPY } from "./timekeeper-copy";
import {
  IDLE,
  NOT_SYNCED_SHOW_MS,
  PAUSE_SYNC_MS,
  pauseReducer,
  pauseViewOf,
  type PauseAnswer,
  type PauseEvent,
  type PauseSync,
  type PauseView,
} from "./timekeeper-pause";

type Sync = ReturnType<typeof useSessionMatchSync>;
type Timer = ReturnType<typeof useSessionMatchTimer>;

/** A failed clock end (jits-o47s.30, PM-TKS-11 item 4): "Couldn't end the match", with the shipped line. */
export function toastClockEndFailed(): void {
  const f = TIMEKEEPER_COPY["TKS-N11"].endFailed;
  toast.error({ text1: f.title, description: f.description });
}

/** How one `pause_match_at` reply reads; an already-paused refusal reads the DB and takes its pause. */
export async function pauseAnswerOf(
  matchId: string,
  res: Awaited<ReturnType<typeof pauseMatchAt>> | null,
): Promise<PauseAnswer> {
  if (res == null) return { outcome: "not_synced" };
  if (res.ok) return { outcome: "ok", pausedAt: res.data.pausedAt };
  const code = res.error.code;
  if (code === "MATCH_NOT_LIVE") return { outcome: "time_up" };
  if (code === "ALREADY_PAUSED" || code === "MATCH_NOT_IN_PROGRESS") {
    const fresh = await getMatchDetails(supabase, matchId).catch(() => null);
    if (fresh && fresh.status === "in_progress" && fresh.paused_at) return { outcome: "ok", pausedAt: fresh.paused_at };
  }
  return { outcome: "not_synced" };
}

interface TimekeeperPauseParams {
  matchId: string;
  timer: Timer;
  sync: Sync;
  /** The timekeeper's id, named on the pause broadcast (a hint, M-R8). */
  actorId: string | null;
  endedRef: React.MutableRefObject<boolean>;
  /** The server clock estimate the tap is stamped on. */
  now: () => number;
}

/**
 * The timekeeper's pause at the tap (B-16; board P-TKS-06 frames 2 to 4 and
 * 6), driving the pure machine of `timekeeper-pause.ts`: the tap freezes
 * this phone's clock at its server-clock instant and sends it with
 * `pause_match_at`; the band reads `PAUSED · SYNCING` for at most
 * `PAUSE_SYNC_MS`; an acceptance applies the server's pause (and sends the
 * pause hint), a refusal or silence rolls the clock back to server time with
 * NOT SYNCED, and a refusal after time up shows that it did not count. Every
 * rollback, and the time-up refusal, re-reads the match.
 */
export function useTimekeeperPause({ matchId, timer, sync, actorId, endedRef, now }: TimekeeperPauseParams): {
  view: PauseView;
  tap: () => void;
  clear: () => void;
  syncing: () => boolean;
} {
  const { reconcileNow } = useMatchSyncContext();
  const [state, setState] = React.useState<PauseSync>(IDLE);
  const stateRef = React.useRef<PauseSync>(IDLE);
  const tapSeqRef = React.useRef(0);
  const mountedRef = React.useRef(true);
  const timersRef = React.useRef(new Set<ReturnType<typeof setTimeout>>());
  React.useEffect(() => {
    mountedRef.current = true;
    const timers = timersRef.current;
    return () => {
      mountedRef.current = false;
      for (const t of timers) clearTimeout(t);
      timers.clear();
    };
  }, []);
  const timerRef = React.useRef(timer);
  timerRef.current = timer;
  const nowRef = React.useRef(now);
  nowRef.current = now;

  const later = React.useCallback((ms: number, run: () => void) => {
    const t = setTimeout(() => {
      timersRef.current.delete(t);
      if (mountedRef.current) run();
    }, ms);
    timersRef.current.add(t);
  }, []);

  const dispatch = React.useCallback(
    (event: PauseEvent) => {
      const step = pauseReducer(stateRef.current, event);
      stateRef.current = step.state;
      setState(step.state);
      const t = timerRef.current;
      switch (step.effect.type) {
        case "freeze":
          t.syncFromBroadcast({ type: "paused", pausedAt: step.effect.pausedAt });
          break;
        case "rollback":
          // Back on server time: the pause this phone showed never happened there.
          t.syncFromBroadcast({ type: "resumed", totalPausedDuration: t.totalPausedDuration });
          break;
        case "apply":
          t.syncFromBroadcast({ type: "paused", pausedAt: step.effect.pausedAt });
          if (actorId) sync.broadcastTimerPaused(step.effect.pausedAt, actorId);
          else sync.broadcastTimerPaused(step.effect.pausedAt);
          break;
        case "none":
          break;
      }
      if (step.effect.type === "rollback") {
        if (step.state.kind === "not_synced") {
          const tapId = step.state.tapId;
          later(NOT_SYNCED_SHOW_MS, () => {
            const cur = stateRef.current;
            if (cur.kind === "not_synced" && cur.tapId === tapId) dispatch({ type: "clear" });
          });
        }
        reconcileNow();
      }
    },
    [actorId, later, reconcileNow, sync],
  );

  const tap = React.useCallback(() => {
    const cur = stateRef.current;
    if (cur.kind === "syncing" || cur.kind === "refused_time_up" || endedRef.current) return;
    const tapId = ++tapSeqRef.current;
    const tappedAt = new Date(nowRef.current()).toISOString();
    dispatch({ type: "tap", tapId, tappedAt });
    later(PAUSE_SYNC_MS, () => dispatch({ type: "timeout", tapId }));
    void (async () => {
      const res = await pauseMatchAt(supabase, matchId, tappedAt).catch(() => null);
      const answer = await pauseAnswerOf(matchId, res);
      if (!mountedRef.current || endedRef.current) return;
      dispatch({ type: "answer", tapId, answer });
    })();
  }, [dispatch, endedRef, later, matchId]);

  const clear = React.useCallback(() => {
    if (stateRef.current.kind === "not_synced") dispatch({ type: "clear" });
  }, [dispatch]);
  const syncing = React.useCallback(() => stateRef.current.kind === "syncing", []);

  const view = pauseViewOf(state, timer.paused);
  return React.useMemo(() => ({ view, tap, clear, syncing }), [view, tap, clear, syncing]);
}
