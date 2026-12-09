import * as React from "react";
import { toast } from "@/components/ui/toast";
import { markResultFresh } from "@/components/ui/elo-system/play-once";
import { supabase } from "@/lib/supabase/client";
import { confirmMatchResult } from "@jits/shared/api/mutations";
import { settleWithin } from "@jits/shared/hooks/session-match-channel";
import { mutationQueue, isQueuedResult } from "@/lib/network/mutation-queue";
import { haptics } from "@/lib/motion";
import { SEND_GRACE_MS, useMatchSyncContext, useStepMatchSync } from "./match-sync-context";
import { matchHaptics } from "./use-haptics";
import { CONFIRM_COPY } from "./confirm-copy";
import type { MatchAthleteView } from "./match-roles";

type Athlete = Pick<MatchAthleteView, "athleteId" | "displayName">;

interface UseConfirmResultParams {
  matchId: string;
  me: Athlete;
  opponent: Athlete;
  /** Athletes the DB has a confirmation for (from the wizard's reconciler). */
  confirmedAthleteIds: string[];
  /** Leave for the verdict (called once). */
  onCompleted: () => void;
}

export interface ConfirmResultState {
  /** This athlete's confirmation stands: from the tap, as shipped, or the DB's list. */
  myConfirmed: boolean;
  opponentConfirmed: boolean;
  /** Arm the step's timer for `advance`: `myConfirmed`. */
  canAdvance: boolean;
  /**
   * Always false since the F-final cleanup (D-11): the timekeeper-mode
   * confirm that used it left with D-8 (no athlete confirm in timekeeper
   * mode). Kept so the step's shipped `busy` and `disabled` props stay.
   */
  sending: boolean;
  /** Always false since the F-final cleanup (D-11), as `sending`. */
  waitingForNewResult: boolean;
  /** The confirm-driven move to the verdict, for the step's timer once `canAdvance`. */
  advance: () => void;
  /** Confirm the result on screen. */
  confirm: () => Promise<void>;
  /** The dispute form submitted: tell the opponent, then leave for the verdict. */
  disputed: () => Promise<void>;
}

/**
 * The confirm step's state (`steps/confirm-step.tsx`): confirm the recorded
 * result, hear the opponent's confirm and dispute, and move on to the verdict
 * once. Leaving counts as confirming (jits-02vo.7), so once this athlete has
 * confirmed the step moves on (`advance`, on the step's own timer, which the
 * match-loop harness pins in the step's source); the verdict itself waits on
 * (and polls for) an opponent who has not confirmed yet.
 *
 * Signals, fastest first: result_confirmed / match_disputed broadcasts, then
 * the wizard's reconciler (confirmations from the DB), which also moves the
 * wizard to the verdict once both rows exist or the match is disputed.
 *
 * Two-athlete only: D-8 gave a timekeeper-mode athlete no confirm step, and
 * the F-final cleanup (D-11) removed the timekeeper-mode arms (the edit count,
 * the bounded press, RESULT_CHANGED and the TK-RC3 notice).
 */
export function useConfirmResult({ matchId, me, opponent, confirmedAthleteIds, onCompleted }: UseConfirmResultParams): ConfirmResultState {
  /** A confirm made here, from the tap (as shipped); false again when it fails. */
  const [confirmedHere, setConfirmedHere] = React.useState(false);
  const [opponentConfirmedLocal, setOpponentConfirmed] = React.useState(false);
  const { reconcileNow } = useMatchSyncContext();
  // A confirm made here stands from the tap, as shipped; otherwise the DB's list says.
  const myConfirmed = confirmedHere || confirmedAthleteIds.includes(me.athleteId);
  const opponentConfirmed = opponentConfirmedLocal || confirmedAthleteIds.includes(opponent.athleteId);
  const canAdvance = myConfirmed;

  const advancedRef = React.useRef(false);
  const onCompletedRef = React.useRef(onCompleted);
  onCompletedRef.current = onCompleted;
  /** Leave for the verdict, once (a dispute leaves this way too). */
  const advance = React.useCallback(() => {
    if (advancedRef.current) return;
    advancedRef.current = true;
    onCompletedRef.current();
  }, []);

  const sync = useStepMatchSync({
    matchId,
    onResultConfirmed: (athleteId) => {
      if (athleteId === opponent.athleteId) setOpponentConfirmed(true);
    },
    onMatchDisputed: (athleteId) => {
      if (athleteId === me.athleteId) return;
      toast.info({ text1: "Result disputed", description: `${opponent.displayName} disputed the result. An admin will review it.` });
      advance();
    },
  });

  async function confirm() {
    if (myConfirmed) return;
    // The row flips at the tap, as shipped.
    setConfirmedHere(true);
    const res = await mutationQueue.enqueue(`confirm-result:${matchId}:${me.athleteId}`, () => confirmMatchResult(supabase, matchId));
    if (!res.ok) {
      setConfirmedHere(false);
      void matchHaptics.error();
      toast.error({ text1: CONFIRM_COPY.couldNotConfirm, description: res.error.message });
      reconcileNow();
      return;
    }
    // The one haptic for confirming (a commit action, Light). If the Confirm
    // button ever gains a `press` haptic of its own, drop this call: one
    // haptic per event. The verdict's `ratingGain` is a later, separate moment.
    void haptics.press();
    // The verdict that follows is fresh even if the match completed long ago.
    markResultFresh(matchId);
    if (isQueuedResult(res.data)) {
      toast.success({ text1: "Saved locally", description: "Confirmation will sync when you're back online." });
    }
    void sync.broadcastResultConfirmed(me.athleteId);
  }

  async function disputed() {
    await settleWithin(sync.broadcastMatchDisputed(me.athleteId), SEND_GRACE_MS);
    advance();
  }

  return { myConfirmed, opponentConfirmed, canAdvance, sending: false, waitingForNewResult: false, advance, confirm, disputed };
}
