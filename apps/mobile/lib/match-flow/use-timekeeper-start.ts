import * as React from "react";
import { toast } from "@/components/ui/toast";
import { supabase } from "@/lib/supabase/client";
import { startMatchAsTimekeeper } from "@jits/shared/api/timekeeper";
import type { DomainErrorCode } from "@jits/shared/api/errors";
import { settleWithin } from "@jits/shared/hooks/session-match-channel";
import { SHIPPED_COPY } from "./timekeeper-copy";
import { SEND_GRACE_MS, useMatchSyncContext } from "./match-sync-context";
import { NO_REPLY, SEND_CEILING_MS } from "./send-timing";
import { useMatchFlowOptional } from "./match-flow-context";
import { trackMatchStarted } from "./match-analytics";
import type { StartGate } from "./timekeeper-faceoff-view";

export type { StartGate } from "./timekeeper-faceoff-view";

/**
 * The face-off's guard between the timekeeper's Start and their Leave
 * (`useFaceoff`'s `timekeeperStart`; A5, R21). A Start claims it first and
 * is refused while a Leave is in flight; from the claim on, Leave is gone,
 * and it stays gone once the Start went through: a Leave racing a committed
 * Start would make the match a `timekeeper_left` no contest.
 */
export interface StartClaim {
  /** True: this Start may go ahead (Leave hides). False: a Leave is in flight, or a Start already went through. */
  claim: () => boolean;
  /** The Start ended: `started` keeps Leave gone; otherwise Leave is back. */
  release: (started: boolean) => void;
}

/**
 * The face-off's `StartClaim` (`useFaceoff`, `timekeeperStart`) over its
 * Leave guards: `cancelledRef` is set while a Leave is in flight,
 * `startedRef` once a Start went through. `claimed` hides Leave.
 */
export function useStartClaim(
  startedRef: React.MutableRefObject<boolean>,
  cancelledRef: React.MutableRefObject<boolean>,
): { claim: StartClaim; claimed: boolean } {
  const [claimed, setClaimed] = React.useState(false);
  const claim = React.useMemo<StartClaim>(
    () => ({
      claim: () => {
        if (cancelledRef.current || startedRef.current) return false;
        setClaimed(true);
        return true;
      },
      release: (started) => {
        if (started) startedRef.current = true;
        else setClaimed(false);
      },
    }),
    [startedRef, cancelledRef],
  );
  return { claim, claimed };
}

/**
 * Start refusals for a blocker that still stands (`start_match` refuses with
 * the first of `_tk_start_blockers`): the reason line above Start says why
 * on the next state read, so the toast is the shipped title alone.
 */
const BLOCKER_REFUSALS: ReadonlySet<DomainErrorCode> = new Set<DomainErrorCode>([
  "TIMEKEEPER_REQUIRED",
  "ATHLETES_NOT_READY",
  "WEIGHT_FLAGGED",
  "WEIGHT_RECHECK_PENDING",
  "WEIGHT_CHECK_PENDING",
  "TIMEKEEPER_NOT_RECORDING",
]);

interface TimekeeperStartParams {
  matchId: string;
  /** The seated timekeeper (this phone): the `timer_started` actor. */
  timekeeperId: string | null;
  gate: StartGate;
  /** The face-off's Start and Leave guard. */
  claim: StartClaim;
  /** The face-off channel's send (`useStepMatchSync`). */
  broadcastTimerStarted: (startedAt: string, actorId?: string | null) => Promise<unknown>;
}

/**
 * The timekeeper's Start (spec 4.2 Start, R13; TK-K6). One tap, one
 * `start_match` (its timekeeper branch): never called by an effect, never
 * retried (A29: a failed Start says the shipped `Couldn't start match` once,
 * re-reads the match and waits for another tap; the reason line follows the
 * timekeeper-mode state, on its realtime rows or its next poll). On success
 * it sends `timer_started` with this phone as the actor (a hint: the
 * athletes re-read, M-R8) and re-reads the match, so the wizard's reconciler
 * moves all three phones to live on the DB's status; Start stays busy until
 * then. Never while a Leave is in flight (`claim`).
 *
 * PM29: a refusal for a blocker says the title alone (the reason line says
 * why); any other failure adds `Check your connection and try again.`; a
 * refusal that means the match already started (MATCH_NOT_PENDING: a start
 * whose reply was lost, or a retry after a late landing) shows no toast, and
 * the re-read moves all three phones to live. With no reply after
 * `SEND_CEILING_MS` the press ends as that failure and Start comes back (a
 * retry is safe: a second start is refused as already started), but Leave
 * stays hidden while any Start call sent might still land, that is, until
 * every one has answered: a Leave racing a late Start would make the match a
 * `timekeeper_left` no contest. A late Start that went through keeps Leave
 * gone and re-reads, as any other. And once any Start call is refused as
 * already started, Leave never comes back, whatever the other calls answer:
 * the match is no longer pending, so the re-read moves the screen (to live,
 * or to the cancelled exit).
 */
export function useTimekeeperStart(p: TimekeeperStartParams): { starting: boolean; start: () => void } {
  const { reconcileNow } = useMatchSyncContext();
  // Analytics only (match_started): the viewer's roles and the match's challenge, when in a provider.
  const matchFlow = useMatchFlowOptional();
  const flowRef = React.useRef(matchFlow);
  flowRef.current = matchFlow;
  const [starting, setStarting] = React.useState(false);
  /** The press this phone shows busy (`starting`); the ceiling can end it before its call answers. */
  const pressRef = React.useRef(0);
  const inFlightRef = React.useRef(false);
  /** Start calls sent that have not answered (PM29): Leave stays hidden while any is left. */
  const unansweredRef = React.useRef(0);
  /** A Start call was refused as already started (MATCH_NOT_PENDING): Leave never comes back (PM29). */
  const movedOnRef = React.useRef(false);
  const pRef = React.useRef(p);
  pRef.current = p;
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

  const start = React.useCallback(() => {
    const s = pRef.current;
    if (inFlightRef.current || !s.gate.canStart || !s.claim.claim()) return;
    const press = ++pressRef.current;
    inFlightRef.current = true;
    setStarting(true);
    unansweredRef.current += 1;
    /** This reply still owns the busy press (the ceiling has not ended it). */
    const owns = () => press === pressRef.current && inFlightRef.current;
    const endPress = () => {
      inFlightRef.current = false;
      setStarting(false);
    };
    // PM29: no reply within the ceiling ends the press as failed; Start comes back, Leave does not.
    const ceiling = setTimeout(() => {
      timersRef.current.delete(ceiling);
      if (!mountedRef.current || !owns()) return;
      endPress();
      // jits-o47s.38 item 1: once a Start was refused as already started, no
      // later press says it failed (a retry could only be refused); the
      // re-read moves the screen.
      if (!movedOnRef.current) toast.error({ text1: SHIPPED_COPY.couldNotStart, description: SHIPPED_COPY.checkConnection });
      reconcileNow();
    }, SEND_CEILING_MS);
    timersRef.current.add(ceiling);
    void (async () => {
      const res = await startMatchAsTimekeeper(supabase, s.matchId).then(
        (r) => r,
        () => NO_REPLY,
      );
      clearTimeout(ceiling);
      timersRef.current.delete(ceiling);
      unansweredRef.current -= 1;
      if (!mountedRef.current) return;
      if (!res.ok) {
        const code = res.error.code;
        if (code === "MATCH_NOT_PENDING") movedOnRef.current = true;
        // Leave comes back only once no Start call might still land and none
        // was refused as already started: a Leave on a started match would
        // make it a `timekeeper_left` no contest. The re-read moves the screen
        // instead. A call that went through already marked the face-off
        // started (`release(true)`), which keeps Leave gone whatever this does.
        if (unansweredRef.current === 0 && !movedOnRef.current) s.claim.release(false);
        // The ceiling already ended this press, and said so; a late already-started refusal still re-reads.
        if (!owns()) {
          if (code === "MATCH_NOT_PENDING") reconcileNow();
          return;
        }
        endPress();
        // Already started (a lost reply, or a retry after a late landing), now
        // or by an earlier press (jits-o47s.38 item 1): the read moves all
        // three phones to live, with no failure toast.
        if (code !== "MATCH_NOT_PENDING" && !movedOnRef.current) {
          toast.error(
            BLOCKER_REFUSALS.has(code)
              ? { text1: SHIPPED_COPY.couldNotStart }
              : { text1: SHIPPED_COPY.couldNotStart, description: SHIPPED_COPY.checkConnection },
          );
        }
        reconcileNow();
        return;
      }
      s.claim.release(true);
      const flow = flowRef.current;
      trackMatchStarted(s.matchId, flow?.roles, flow?.match.challenge_id);
      await settleWithin(s.broadcastTimerStarted(res.data.startedAt, s.timekeeperId), SEND_GRACE_MS);
      if (mountedRef.current) reconcileNow();
    })();
  }, [reconcileNow]);

  return { starting, start };
}
