import { arenaActions, isInArenaMatch, subscribeArenaMatch } from "@/lib/arena/arena-store";
import { SEND_CEILING_MS } from "./send-timing";

/**
 * The done screen's Go live (board P-TKS-07 frame 8b, plan 5.4): leave the
 * match, then choose live exactly as the Arena toggle does
 * (`arenaActions.goLive`, so every go-live rule, the location ladder
 * included, applies).
 *
 * Why after the exit and not before it: while any match screen is mounted
 * the Arena's driver will not go live ("never live unseen",
 * `arena-store.ts` `drive`, which settles the choice as ignored in a match),
 * and the match exit restores live only for someone who was live going in
 * (`use-arena-live.ts`, `resumeAfterMatchRef`, taken when the match was
 * entered). A choice made inside the match would be dropped and leave an
 * unmet live intent behind. So the choice is made the moment the last
 * match screen unmounts (the in-match bit going false). If the screen is
 * still mounted after `SEND_CEILING_MS` (an exit the navigator dropped),
 * nothing is chosen: the athlete is still on the done screen and can tap
 * again. Returns the cancel.
 */
export function goLiveAfterExit(exit: () => void): () => void {
  let done = false;
  const finish = () => {
    done = true;
    unsubscribe();
    clearTimeout(timer);
  };
  const unsubscribe = subscribeArenaMatch(() => {
    if (done || isInArenaMatch()) return;
    finish();
    void arenaActions.goLive();
  });
  const timer = setTimeout(finish, SEND_CEILING_MS);
  exit();
  return finish;
}
