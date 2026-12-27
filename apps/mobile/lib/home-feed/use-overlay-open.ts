/**
 * A sheet or a prompt over Home: the screen keeps focus beneath them, so
 * silent playback has to be told (the viewer is a route and blurs Home).
 */
import { useHasIncomingPrompt, useLiveMenuOpen } from "@/lib/arena/arena-store";
import { useBellOpen } from "@/lib/notifications/bell-store";
import { useHeaderSheetOpen } from "@/lib/layout/header-sheet-open";

export function useOverlayOpen(): boolean {
  const bell = useBellOpen();
  const numbers = useHeaderSheetOpen();
  const liveMenu = useLiveMenuOpen();
  const prompt = useHasIncomingPrompt();
  return bell || numbers || liveMenu || prompt;
}
