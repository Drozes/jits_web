/**
 * What holds silent playback still while Home keeps focus (specs/home-feed
 * 5.4): one row per source. The viewer is not one: it is a route, so Home
 * blurs (screens/home-joined.test.tsx).
 */
import { act, renderHook } from "@testing-library/react-native";
import {
  __resetArenaStoreForTests,
  IDLE_ARENA_STATE,
  publishArenaState,
  useRegisterLiveMenuOpen,
} from "@/lib/arena/arena-store";
import { useOverlayOpen } from "@/lib/home-feed/use-overlay-open";
import { setHeaderSheetOpen } from "@/lib/layout/header-sheet-open";
import { useRegisterScreenCover } from "@/lib/layout/screen-cover";
import { closeBell, openBell, registerBellHost, resetBellStore } from "@/lib/notifications/bell-store";

/** A source that is registered by a mounted hook. */
function registered(useRegister: (open: boolean) => void) {
  let hook: ReturnType<typeof renderHook<void, boolean>> | null = null;
  return (open: boolean) => {
    if (hook) hook.rerender(open);
    else hook = renderHook((o: boolean) => useRegister(o), { initialProps: open });
  };
}

const SOURCES: [string, () => (open: boolean) => void][] = [
  [
    "the bell",
    () => {
      registerBellHost(() => undefined);
      return (open) => act(() => (open ? openBell() : closeBell()));
    },
  ],
  ["the numbers sheet", () => (open) => act(() => setHeaderSheetOpen(open))],
  ["the live menu", () => registered(useRegisterLiveMenuOpen)],
  [
    "the incoming challenge prompt",
    () => (open) =>
      act(() =>
        publishArenaState(
          open ? { ...IDLE_ARENA_STATE, incoming: { challengeId: "c1" } as never, incomingCount: 1 } : IDLE_ARENA_STATE,
        ),
      ),
  ],
  ["a sheet or modal registered as a screen cover", () => registered(useRegisterScreenCover)],
];

afterEach(() => {
  act(() => {
    resetBellStore();
    setHeaderSheetOpen(false);
    __resetArenaStoreForTests();
  });
});

it.each(SOURCES)("says so while %s is open, and not once it is closed", (_name, source) => {
  const set = source();
  const overlay = renderHook(() => useOverlayOpen());
  expect(overlay.result.current).toBe(false);
  set(true);
  expect(overlay.result.current).toBe(true);
  set(false);
  expect(overlay.result.current).toBe(false);
});
