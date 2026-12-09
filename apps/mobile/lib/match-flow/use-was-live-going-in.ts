import { useLiveIntent } from "@/lib/arena/arena-store";

/**
 * Was the viewer live in the Arena going into this match (plan 5.4,
 * "Timekeeper-to-athlete step"; board P-TKS-07 frame 8b)? A pure read.
 *
 * INTERIM, the narrowest read available outside `arena-store.ts`: the match
 * exit restores live from `use-arena-live.ts`'s private
 * `resumeAfterMatchRef`, which it sets on entry from the decided
 * `LiveIntent` (`resumeFromIntent`) and falls back to the hook's own refs
 * only when no choice was ever made this run. A match never changes the
 * intent (entering one only abandons a go-live that had not landed, which
 * sets it offline before the exit value is taken), so a decided intent is
 * exactly the value the exit reads. The undecided case (a cold start that
 * resumed live from the stored flag without a choice) reads false here
 * while the exit may still restore live; the only effect is that the done
 * screen offers Go live to someone who would be put back live anyway, and
 * tapping it chooses live, which the exit then does. Requested from the
 * arena-store owner: publish the exit's own value (see the slice D report).
 */
export function useWasLiveGoingIn(): boolean {
  const intent = useLiveIntent();
  return intent.decided && intent.live;
}
