/**
 * A sheet or a prompt over Home: the screen keeps focus beneath them, so
 * silent playback has to be told (the viewer is a route and blurs Home). The
 * bell, the numbers sheet, the live menu and the incoming challenge have their
 * own stores; every other one registers in `lib/layout/screen-cover.ts`.
 */
import { useHasIncomingPrompt, useLiveMenuOpen } from "@/lib/arena/arena-store";
import { useBellOpen } from "@/lib/notifications/bell-store";
import { useHeaderSheetOpen } from "@/lib/layout/header-sheet-open";
import { useScreenCovered } from "@/lib/layout/screen-cover";

export function useOverlayOpen(): boolean {
  const bell = useBellOpen();
  const numbers = useHeaderSheetOpen();
  const liveMenu = useLiveMenuOpen();
  const prompt = useHasIncomingPrompt();
  const covered = useScreenCovered();
  return bell || numbers || liveMenu || prompt || covered;
}
