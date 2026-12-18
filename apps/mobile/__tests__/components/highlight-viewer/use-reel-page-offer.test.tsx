/**
 * useReelPage's pool offer (jits-19w7.5 round 5): the page offers its signed
 * render with the signature's REAL time and reuse window from useMyHighlight,
 * so a URL taken from the signature cache is not treated as freshly signed
 * (an expired URL must never be loaded into a player).
 */
import { renderHook } from "@testing-library/react-native";

const mockMy = {
  progress: null,
  progressError: null,
  source: null as Record<string, unknown> | null,
  signedAt: null as number | null,
  signMaxAgeMs: 45 * 60_000,
  playbackFailed: false,
  onPlayerError: jest.fn(),
  refresh: jest.fn(),
  reload: jest.fn(),
};
jest.mock("@/lib/highlight/use-my-highlight", () => ({ useMyHighlight: () => mockMy }));
jest.mock("@/lib/highlight/use-highlight-rating", () => ({
  useHighlightRating: () => ({ openImprove: jest.fn(), sheetOpen: false }),
}));
jest.mock("@/lib/highlight/reel-prefetch", () => ({
  peekHighlightProgress: () => null,
  rememberHighlightProgress: jest.fn(),
}));
jest.mock("@/lib/highlight-share", () => ({ track: jest.fn() }));
jest.mock("@/components/highlight-viewer/use-viewer-opened", () => ({ useViewerOpened: jest.fn() }));
jest.mock("@/components/highlight-viewer/use-viewer-share", () => ({ useViewerShare: () => ({ sheetOpen: false }) }));
jest.mock("@/components/highlight-viewer/use-viewer-refresh", () => ({ useViewerRefresh: jest.fn() }));
jest.mock("@/components/highlight-viewer/use-page-status", () => ({ usePageStatus: jest.fn() }));

import { useReelPage } from "@/components/highlight-viewer/use-reel-page";
import type { ReelBinding } from "@/components/highlight-viewer/reel-binding";

function binding() {
  const pool = { offer: jest.fn(), onError: jest.fn(() => undefined), setSuspended: jest.fn() };
  return {
    pool,
    b: { pool: pool as never, index: 2, active: true, canManage: true, swiped: false, prefetched: true } as unknown as ReelBinding,
  };
}

const detail = { highlightId: "h1", matchVideoId: "v1", version: 3, shareEnabled: true } as never;

describe("useReelPage pool offer", () => {
  it("offers the source with the time it was signed and its reuse window", () => {
    const source = { url: "https://signed/3", posterUrl: null, posterPath: null, version: 3, durationS: 20, generation: 0 };
    mockMy.source = source;
    mockMy.signedAt = 1_234_000;
    const { pool, b } = binding();
    renderHook(() => useReelPage(detail, "home" as never, b));
    expect(pool.offer).toHaveBeenLastCalledWith(2, "h1:3", source, 1_234_000, 45 * 60_000);
  });

  it("withdraws the offer without a source", () => {
    mockMy.source = null;
    mockMy.signedAt = null;
    const { pool, b } = binding();
    renderHook(() => useReelPage(detail, "home" as never, b));
    expect(pool.offer).toHaveBeenLastCalledWith(2, "", null, undefined, 45 * 60_000);
  });
});
