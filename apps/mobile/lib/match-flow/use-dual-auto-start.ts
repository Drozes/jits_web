import * as React from "react";
import { toast } from "@/components/ui/toast";
import { supabase } from "@/lib/supabase/client";
import { startMatch } from "@jits/shared/api/mutations";
import { getMatchDetails } from "@jits/shared/api/queries";
import type { DomainErrorCode } from "@jits/shared/api/errors";
import { settleWithin } from "@jits/shared/hooks/session-match-channel";
import { SEND_GRACE_MS } from "./match-sync-context";
import { NO_REPLY, useSendCeiling } from "./send-timing";
import { PRESS_COPY } from "./press-copy";
import { useMatchFlowOptional } from "./match-flow-context";
import { trackMatchStarted } from "./match-analytics";

/** start_match refusals from the weight gate. */
const WEIGHT_GATE_CODES: readonly DomainErrorCode[] = ["WEIGHT_FLAGGED", "WEIGHT_CHECK_PENDING", "WEIGHT_RECHECK_PENDING"];

/**
 * The bounded start retry (owner decision A29, bug jits-l7g3): after a
 * failure that is neither the weight gate nor a lost race, the next attempt
 * waits this long (2 s, then 4 s), and the run stops after the last wait's
 * attempt. Three `start_match` calls at most per run, about 6 s plus the
 * calls themselves: long enough to ride out a blip (a socket reconnecting,
 * a brief server error), short enough that a persistent refusal stops well
 * inside the face-off.
 */
export const START_RETRY_BACKOFF_MS: readonly number[] = [2_000, 4_000];
/** The most `start_match` calls one run makes: the first, then one after each wait. */
export const MAX_START_ATTEMPTS = START_RETRY_BACKOFF_MS.length + 1;
/**
 * Own-weight rules (REVIEW-B-r1 M-2): the server's two ready rows stay after a
 * failed start, and nobody can tap ready again, so the run never gives up:
 * after the shipped waits it keeps retrying every this many ms, and says the
 * shipped "Couldn't start match" once, at the `MAX_START_ATTEMPTS`th failure.
 */
export const PERSISTENT_RETRY_CAP_MS = 8_000;

/** The wait before the next attempt of a persistent run, after `failures` failures. */
export function persistentRetryDelayMs(failures: number): number {
  return failures <= START_RETRY_BACKOFF_MS.length ? START_RETRY_BACKOFF_MS[failures - 1] : PERSISTENT_RETRY_CAP_MS;
}

interface DualAutoStartParams {
  matchId: string;
  /**
   * The start policy is this one (`roles.caps.autoStart`). Default true.
   * False (timekeeper mode, where only the timekeeper starts the match) and
   * this hook never calls `start_match`.
   */
  enabled?: boolean;
  myReady: boolean;
  opponentReady: boolean;
  /** The weight gate lets the match start. */
  canStart: boolean;
  /** Set here once a start is under way; the face-off reads it too. */
  startedRef: React.MutableRefObject<boolean>;
  /** Set by Leave: a match this athlete is cancelling is never started. */
  cancelledRef: React.MutableRefObject<boolean>;
  broadcastTimerStarted: (startedAt: string) => Promise<unknown>;
  /**
   * start_match completed here, or the race was lost to a started match. An
   * own-weight two-athlete start passes the countdown's length it returned
   * (B-45, CONTRACT.md part 2 section 7); a legacy start passes only the
   * instant, as shipped.
   */
  onStarted: (startedAt: string, countdownSeconds?: number) => void;
  /** The weight gate refused the start: back to the checks. */
  onWeightGate: () => void;
  /** The bounded retry ran out (A29): clear ready, so another run needs a fresh tap. */
  onGaveUp: () => void;
  /**
   * Own-weight rules only (D-9, plan 5.3 Refusals): `athletes_not_ready`
   * means this phone's view of the ready rows was stale (an opponent's edit
   * cleared them). No failure, no toast, no retry: the run ends and the
   * caller re-reads. Absent (a legacy match, whose start never raises it):
   * the shipped handling.
   */
  onStaleView?: () => void;
  /**
   * Own-weight rules only (REVIEW-B-r1 M-2): ready is the server's rows,
   * which a failure does not clear, so the run must never stop for good.
   * `rearmKey` changes whenever the face-off's state changes in substance
   * (the ready rows, the blockers, the flag); each change re-arms a waiting
   * or stopped run at once. Absent: the shipped bounded run (A29).
   *
   * Also (REVIEW-HOLISTIC-MOBILE MAJOR-1 and MINOR-6, PM-TKS-93): each call
   * of the run (`start_match`, and the lost-race read after a failure) is
   * bounded by `SEND_CEILING_MS`, so a hung request ends as a failure of the
   * run and Leave comes back between attempts; its toasts are the deck's
   * words (`PRESS_COPY`, over `SHIPPED_COPY`), never the server's text. Absent: the shipped
   * unbounded calls and toasts (the legacy two-athlete path).
   */
  persistent?: { rearmKey: string };
}

/** `ready`: the effect may start. `waiting`: a backoff before the next attempt. `stopped`: the run is over. */
type Run = "ready" | "waiting" | "stopped";

/**
 * The self-run start policy (timekeeper mode ARCHITECTURE 2.3, "Start
 * policy"): once both athletes are ready and the weight gate is open, both
 * phones race `start_match`. The loser of the race reads the DB and follows
 * a match that did start; a refusal from the weight gate puts the athlete
 * back on the checks. Split out of `use-faceoff.ts`.
 *
 * Any other failure (A29) says `Couldn't start match` ONCE for the run, on
 * its first failure, then backs off (`START_RETRY_BACKOFF_MS`) and stops
 * after `MAX_START_ATTEMPTS` calls, clearing ready (`onGaveUp`): Leave stays
 * available throughout, and a fresh tap of ready is a new run. Before A29 the
 * failure re-armed the start effect at once, about 3,600 calls and toasts in
 * 5 s.
 *
 * `stop()` is Leave's: tapped during a failed run (a backoff), it ends the
 * run at once, before the Leave alert opens, so no retry can claim the
 * face-off (`startedRef`) while the alert is up and turn its confirm into a
 * no-op. It clears ready (`onGaveUp`), so Keep Waiting needs a fresh tap of
 * ready, a new run. A run with no failure is left alone: the shipped Leave.
 */
export function useDualAutoStart(p: DualAutoStartParams): { starting: boolean; stop: () => void; hold: (on: boolean) => void; backOff: () => void } {
  const [starting, setStarting] = React.useState(false);
  const [run, setRun] = React.useState<Run>("ready");
  // Leave's alert is open (REVIEW-B-r1 r2-1, integration): no attempt starts
  // until it is dismissed, so a persistent run's retry can never claim the
  // face-off under the alert and turn Cancel match into a no-op.
  const [held, setHeld] = React.useState(false);
  const hold = React.useCallback((on: boolean) => setHeld(on), []);
  const failuresRef = React.useRef(0);
  const retryTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const pRef = React.useRef(p);
  pRef.current = p;
  // Analytics only (match_started): the viewer's roles and the match's challenge, when in a provider.
  const matchFlow = useMatchFlowOptional();
  const flowRef = React.useRef(matchFlow);
  flowRef.current = matchFlow;
  const { startedRef, cancelledRef, broadcastTimerStarted } = p;
  const { within } = useSendCeiling();
  const noteStarted = React.useCallback(() => {
    const flow = flowRef.current;
    trackMatchStarted(pRef.current.matchId, flow?.roles, flow?.match.challenge_id);
  }, []);

  const clearRetry = React.useCallback(() => {
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    retryTimerRef.current = null;
  }, []);
  React.useEffect(() => clearRetry, [clearRetry]);

  /** A persistent run waits and tries again; it never stops for good. */
  const waitThenRetry = React.useCallback(
    (ms: number) => {
      setRun("waiting");
      clearRetry();
      retryTimerRef.current = setTimeout(() => {
        retryTimerRef.current = null;
        setRun("ready");
      }, ms);
    },
    [clearRetry],
  );

  /** A failure that is neither the weight gate nor a lost race (A29). */
  const failed = React.useCallback(
    (message: string) => {
      const failures = ++failuresRef.current;
      if (pRef.current.persistent) {
        // Silent for the shipped waits, then the shipped title once, still retrying; the deck's guidance, never the server's text (MINOR-6).
        if (failures === MAX_START_ATTEMPTS) toast.error({ text1: PRESS_COPY.couldNotStart, description: PRESS_COPY.checkConnection });
        waitThenRetry(persistentRetryDelayMs(failures));
        return;
      }
      if (failures === 1) toast.error({ text1: "Couldn't start match", description: message });
      if (failures >= MAX_START_ATTEMPTS) {
        setRun("stopped");
        pRef.current.onGaveUp();
        return;
      }
      setRun("waiting");
      clearRetry();
      retryTimerRef.current = setTimeout(() => {
        retryTimerRef.current = null;
        setRun("ready");
      }, START_RETRY_BACKOFF_MS[failures - 1]);
    },
    [clearRetry, waitThenRetry],
  );

  // Only between attempts of a failed run: while a call is in flight Leave
  // is hidden (and refuses), and a run with no failure keeps the shipped Leave.
  const stop = React.useCallback(() => {
    if (failuresRef.current === 0 || startedRef.current) return;
    if (pRef.current.persistent) {
      // Never stopped for good (the server's rows stay): the next try waits the longest backoff, or a state change.
      waitThenRetry(PERSISTENT_RETRY_CAP_MS);
      return;
    }
    clearRetry();
    setRun("stopped");
    pRef.current.onGaveUp();
  }, [clearRetry, startedRef, waitThenRetry]);

  /**
   * A Leave whose cancel got no reply (MAJOR-1, REVIEW-HOLISTIC-MOBILE Round 2 R2-n2): the cancel may still land,
   * so a persistent run waits its longest backoff before any start, whether or not a start failed before (unlike
   * `stop()`, which acts only on a failed run). A state change still re-arms it. Not persistent: nothing.
   */
  const backOff = React.useCallback(() => {
    if (!pRef.current.persistent || startedRef.current) return;
    waitThenRetry(PERSISTENT_RETRY_CAP_MS);
  }, [startedRef, waitThenRetry]);

  const handleStart = React.useCallback(async () => {
    // Never start a match this athlete is cancelling (Leave in flight).
    if (startedRef.current || cancelledRef.current) return;
    startedRef.current = true;
    setStarting(true);
    // Own-weight rules: bounded (MAJOR-1); a hung call ends as NO_REPLY, a failure of the run. Legacy: the shipped call.
    const bounded = pRef.current.persistent != null;
    const call = startMatch(supabase, pRef.current.matchId);
    const result = bounded ? await within(call) : await call;
    // Left while start_match was in flight: the cancel owns the exit now.
    // Reset the spinner so a failed cancel (which re-arms Leave) is not left
    // stuck on "Starting match...".
    if (cancelledRef.current) {
      startedRef.current = false;
      setStarting(false);
      return;
    }
    if (!result.ok && result.error.code === "ATHLETES_NOT_READY" && pRef.current.onStaleView) {
      startedRef.current = false;
      setStarting(false);
      // A persistent run waits for the re-read (a state change re-arms it), with the longest backoff as the floor.
      if (pRef.current.persistent) waitThenRetry(PERSISTENT_RETRY_CAP_MS);
      else setRun("stopped");
      pRef.current.onStaleView();
      return;
    }
    if (!result.ok && WEIGHT_GATE_CODES.includes(result.error.code)) {
      // The weight gate refused (a flag, or a check still owed): back to the
      // checks. Clear ready so a retry needs a fresh tap, not a loop.
      startedRef.current = false;
      setStarting(false);
      // Own-weight rules: no loop on a stale view either; a state change re-arms it.
      if (pRef.current.persistent) waitThenRetry(PERSISTENT_RETRY_CAP_MS);
      pRef.current.onWeightGate();
      // Own-weight rules: the deck's title alone, as the press path says it (MINOR-6). Legacy: the shipped toast.
      if (bounded) toast.info({ text1: PRESS_COPY.matchOnHold });
      else toast.info({ text1: "Match on hold", description: result.error.message });
      return;
    }
    if (!result.ok) {
      // Both devices race start_match; losing the race is not an error. After no reply at all (own-weight rules), no
      // second wait: the run fails at the ceiling, so Leave is back at once, and the reconciler's poll follows a
      // start that landed late.
      const read = result === NO_REPLY ? null : getMatchDetails(supabase, pRef.current.matchId);
      const answer = read == null ? null : bounded ? await within(read) : await read;
      const match = answer === NO_REPLY ? null : (answer as Awaited<ReturnType<typeof getMatchDetails>> | null);
      if (match?.status === "in_progress" && match.started_at) {
        // Lost the race, but the match is live (the other phone started it).
        noteStarted();
        pRef.current.onStarted(match.started_at);
        return;
      }
      startedRef.current = false;
      // The run's next state first, so the start effect never sees a free
      // spinner with the run still open (no immediate re-attempt, A29).
      failed(result.error.message);
      setStarting(false);
      return;
    }
    const startedAt = result.data.started_at ?? new Date().toISOString();
    const countdown = result.data.countdown_seconds;
    noteStarted();
    // Let timer_started leave the device before the step unmounts (jits-mzfu).
    await settleWithin(broadcastTimerStarted(startedAt), SEND_GRACE_MS);
    if (typeof countdown === "number") pRef.current.onStarted(startedAt, countdown);
    else pRef.current.onStarted(startedAt);
  }, [startedRef, cancelledRef, broadcastTimerStarted, failed, waitThenRetry, noteStarted]);

  const { myReady, opponentReady, canStart } = p;
  const enabled = p.enabled !== false;

  // Not ready (yet, or again after the weight gate or a stopped run): the
  // next ready is a new run, with its own attempts and its own toast.
  React.useEffect(() => {
    if (myReady) return;
    failuresRef.current = 0;
    clearRetry();
    setRun("ready");
  }, [myReady, clearRetry]);

  // Own-weight rules: a run stopped on a stale view (`onStaleView`) starts
  // again only once the server's ready rows have shown the opponent not
  // ready and then ready again (a fresh pair), never on the stale read.
  const staleAware = p.onStaleView != null;
  React.useEffect(() => {
    if (!staleAware || opponentReady) return;
    failuresRef.current = 0;
    clearRetry();
    setRun("ready");
  }, [staleAware, opponentReady, clearRetry]);

  // Own-weight rules: every substantive state change re-arms a waiting or stopped run at once.
  const rearmKey = p.persistent?.rearmKey ?? null;
  React.useEffect(() => {
    if (rearmKey == null) return;
    clearRetry();
    setRun("ready");
  }, [rearmKey, clearRetry]);

  React.useEffect(() => {
    if (enabled && !held && run === "ready" && myReady && opponentReady && canStart && !startedRef.current && !starting) {
      void handleStart();
    }
  }, [enabled, held, run, myReady, opponentReady, canStart, starting, handleStart, startedRef]);

  return { starting, stop, hold, backOff };
}
