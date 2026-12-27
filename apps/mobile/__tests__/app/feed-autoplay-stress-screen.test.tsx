/**
 * Smoke test of the dev-only autoplay stress screen: it loads the public
 * reels, draws them and its driver runs for minutes without throwing.
 */
import * as React from "react";
import { act, render, screen } from "@testing-library/react-native";
import { FeedAutoplayStressScreen } from "@/dev-stress/feed-autoplay-stress-screen";

const mockBack = jest.fn();
jest.mock("expo-router", () => {
  const R = require("react");
  return {
    useRouter: () => ({ back: mockBack, canGoBack: () => true }),
    useFocusEffect: (cb: () => void) => R.useEffect(cb, [cb]),
  };
});
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
const mockOpenViewer = jest.fn(() => "token");
jest.mock("@/lib/highlight/reel-viewer-session", () => ({ openReelViewer: (...a: unknown[]) => (mockOpenViewer as any)(...a) }));
jest.mock("@/lib/home-feed/autoplay/sign-feed-reel", () => ({ signFeedReel: jest.fn(async () => null) }));
jest.mock("@jits/shared/api/highlight-share", () => ({
  getPublicHighlights: jest.fn(async () => ({
    ok: true,
    data: {
      items: Array.from({ length: 6 }, (_, i) => ({
        highlightId: `h${i}`,
        matchId: `m${i}`,
        matchVideoId: `v${i}`,
        version: 1,
        durationS: 20,
        posterPath: null,
        storagePath: `p${i}.mp4`,
        readyAt: "2026-12-19T15:00:00Z",
        relation: "other",
        subject: { athleteId: `a${i}`, displayName: `Athlete ${i}`, instagramHandle: null },
        opponent: null,
        unseen: false,
      })),
    },
  })),
}));

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it("renders the reels and drives them", async () => {
  jest.useFakeTimers();
  const log = jest.spyOn(console, "log").mockImplementation(() => undefined);
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  const view = render(<FeedAutoplayStressScreen />);
  await act(() => jest.advanceTimersByTimeAsync(100));
  expect(screen.getByText("POSTER 0")).toBeTruthy();
  for (let i = 0; i < 60; i++) await act(() => jest.advanceTimersByTimeAsync(3000));
  const steps = log.mock.calls.map(([line]) => String(line).split(" ")[2]);
  expect(new Set(steps)).toEqual(new Set(["slow", "rest", "fling", "viewer", "sheet", "scope", "jitter"]));
  expect(mockOpenViewer).toHaveBeenCalled();
  expect(mockBack).toHaveBeenCalled();
  view.unmount();
});
