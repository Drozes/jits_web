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
  NOT_SYNCED_SHOW_MS,
  PAUSE_SYNC_MS,
  START,
  pauseMachine,
  pauseViewOf,
  type MachineEvent,
  type PauseAnswer,
  type PauseMachine,
  type PauseView,
} from "./timekeeper-pause";
import type { PauseRollback } from "./use-pause-resync";

type Sync = ReturnType<typeof useSessionMatchSync>;
type Timer = ReturnType<typeof useSessionMatchTimer>;

/** A failed clock end (jits-o47s.30, PM-TKS-11 item 4): "Couldn't end the match", with the shipped line. */
export function toastClockEndFailed(): void {
  const f = TIMEKEEPER_COPY["TKS-N11"].endFailed;
  toast.error({ text1: f.title, description: f.description });
}

/** The match row, or null when the read failed. */
async function readMatch(matchId: string) {
  try {
    return (await getMatchDetails(supabase, matchId)) ?? null;
  } catch {
    return null;
  }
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
    const fresh = await readMatch(matchId);
    if (fresh && fresh.status === "in_progress" && fresh.paused_at) return { outcome: "ok", pausedAt: fresh.paused_at };
  }
  return { outcome: "not_synced" };
}

interface TimekeeperPauseParams {
  matchId: string;
  /** The tracked timer (`usePauseResync`); its `rollbackPause` keeps a rolled-back tap out of the resumed list. */
  timer: Timer & Partial<PauseRollback>;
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
  /** The newest tap so far (a resume pressed now goes past it). */
  latestTap: () => number;
  /** A resume the server took went past tap `throughTapId`: a late acceptance of it only re-reads (m-1). */
  resumed: (throughTapId: number) => void;
  /**
   * An end pressed while the pause synced has failed and the controls are back
   * (review C-r2 R2-M1): settle a pause still SYNCING now, as its skipped
   * timeout would have (the rollback, then the direct read that applies the
   * server's pause if the server took it, else NOT SYNCED).
   */
  endFailed: () => void;
} {
  const { reconcileNow } = useMatchSyncContext();
  const [machine, setMachine] = React.useState<PauseMachine>(START);
  const machineRef = React.useRef<PauseMachine>(START);
  const tapSeqRef = React.useRef(0);
  /** When the newest tap left (Date.now()), for an end that fails after its timeout was skipped. */
  const tapSentAtRef = React.useRef(0);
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
    (event: MachineEvent) => {
      const step = pauseMachine(machineRef.current, event);
      machineRef.current = step.machine;
      setMachine(step.machine);
      const t = timerRef.current;
      switch (step.effect.type) {
        case "freeze":
          t.syncFromBroadcast({ type: "paused", pausedAt: step.effect.pausedAt });
          break;
        case "rollback":
          // Back on server time, without marking the tap as seen resumed (M-1):
          // a read that shows the server did take it is applied, not held back.
          if (t.rollbackPause) t.rollbackPause(t.totalPausedDuration);
          else t.syncFromBroadcast({ type: "resumed", totalPausedDuration: t.totalPausedDuration });
          break;
        case "apply":
          t.syncFromBroadcast({ type: "paused", pausedAt: step.effect.pausedAt });
          if (actorId) sync.broadcastTimerPaused(step.effect.pausedAt, actorId);
          else sync.broadcastTimerPaused(step.effect.pausedAt);
          break;
        case "reread":
          reconcileNow();
          break;
        case "none":
          break;
      }
      if (step.effect.type === "rollback") {
        const sync0 = step.machine.sync;
        if (sync0.kind === "not_synced") {
          const tapId = sync0.tapId;
          later(NOT_SYNCED_SHOW_MS, () => {
            const cur = machineRef.current.sync;
            if (cur.kind === "not_synced" && cur.tapId === tapId) dispatch({ type: "clear" });
          });
          // The reply may have been lost after the server took the pause: read the
          // match now and take its pause as this tap's (late) acceptance (M-1).
          void (async () => {
            const fresh = await readMatch(matchId);
            if (!mountedRef.current || endedRef.current) return;
            if (fresh && fresh.status === "in_progress" && fresh.paused_at) {
              dispatch({ type: "answer", tapId, answer: { outcome: "ok", pausedAt: fresh.paused_at } });
            }
          })();
        }
        reconcileNow();
      }
    },
    [actorId, endedRef, later, matchId, reconcileNow, sync],
  );

  const tap = React.useCallback(() => {
    const cur = machineRef.current.sync;
    if (cur.kind === "syncing" || cur.kind === "refused_time_up" || endedRef.current) return;
    const tapId = ++tapSeqRef.current;
    tapSentAtRef.current = Date.now();
    const tappedAt = new Date(nowRef.current()).toISOString();
    dispatch({ type: "tap", tapId, tappedAt });
    // An end pressed while the pause syncs (frame 2) owns the screen: no rollback under ENDING (m-8).
    later(PAUSE_SYNC_MS, () => {
      if (!endedRef.current) dispatch({ type: "timeout", tapId });
    });
    void (async () => {
      const res = await pauseMatchAt(supabase, matchId, tappedAt).catch(() => null);
      const answer = await pauseAnswerOf(matchId, res);
      if (!mountedRef.current || endedRef.current) return;
      dispatch({ type: "answer", tapId, answer });
    })();
  }, [dispatch, endedRef, later, matchId]);

  const clear = React.useCallback(() => {
    if (machineRef.current.sync.kind === "not_synced") dispatch({ type: "clear" });
  }, [dispatch]);
  const syncing = React.useCallback(() => machineRef.current.sync.kind === "syncing", []);
  const latestTap = React.useCallback(() => tapSeqRef.current, []);
  const resumed = React.useCallback((throughTapId: number) => dispatch({ type: "resumed", throughTapId }), [dispatch]);
  const endFailed = React.useCallback(() => {
    const cur = machineRef.current.sync;
    if (cur.kind !== "syncing" || endedRef.current) return;
    // Still inside the 5 s: the tap's own timeout fires on time (it reads `endedRef` then).
    if (Date.now() - tapSentAtRef.current < PAUSE_SYNC_MS) return;
    dispatch({ type: "timeout", tapId: cur.tapId });
  }, [dispatch, endedRef]);

  const view = pauseViewOf(machine.sync, timer.paused);
  return React.useMemo(
    () => ({ view, tap, clear, syncing, latestTap, resumed, endFailed }),
    [view, tap, clear, syncing, latestTap, resumed, endFailed],
  );
}
