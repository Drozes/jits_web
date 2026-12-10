/**
 * PostHog highlight_viewed (spec posthog-analytics, section 7 row 22): own
 * reels at the viewer_opened moment (once per version, visible page only),
 * public reels once per mounted reel id when visible and playable.
 *
 * Source: components/highlight-viewer/use-viewer-opened.ts,
 * components/highlight-viewer/public-reel-page.tsx
 */
import * as React from "react";
import { render, renderHook } from "@testing-library/react-native";

const mockTrack = jest.fn();
jest.mock("@/lib/analytics", () => ({
  track: (...a: unknown[]) => mockTrack(...a),
  trackOnce: jest.fn(),
}));
const mockShareTrack = jest.fn();
jest.mock("@/lib/highlight-share", () => ({
  track: (...a: unknown[]) => mockShareTrack(...a),
  sweepShareCache: () => Promise.resolve(),
}));
jest.mock("@/lib/highlight/use-mark-highlight-seen", () => ({ useMarkHighlightSeen: () => undefined }));

let mockPub: Record<string, unknown> = {};
jest.mock("@/lib/highlight/use-public-reel-playback", () => ({ usePublicReelPlayback: () => mockPub }));
jest.mock("@/components/highlight-viewer/viewer-report", () => ({
  ViewerReportRail: () => null,
  useReelReport: () => ({ onReport: null, sheet: null }),
}));
jest.mock("@/components/highlight-viewer/viewer-frame", () => ({ ViewerFrame: () => null }));
jest.mock("@/components/highlight-viewer/viewer-meta", () => ({ ViewerMeta: () => null }));
jest.mock("@/components/highlight-viewer/reel-overlay", () => ({ ReelOverlay: () => null }));
jest.mock("@/components/highlight-viewer/reel-scrims", () => ({ ReelScrims: () => null }));
jest.mock("@/components/highlight-viewer/reel-top-line", () => ({ reelTopLine: () => null }));
jest.mock("@/components/reels/reel-tile-copy", () => ({ sourceChip: () => null }));

import { useViewerOpened } from "@/components/highlight-viewer/use-viewer-opened";
import { PublicReelPage } from "@/components/highlight-viewer/public-reel-page";

const viewed = () => mockTrack.mock.calls.filter((c) => c[0] === "highlight_viewed").map((c) => c[1]);

beforeEach(() => {
  jest.clearAllMocks();
  mockPub = { source: { uri: "https://x/y.mp4", version: 1 }, signedAt: 1, onPlayerError: jest.fn(), notFound: false, playbackFailed: false, reload: jest.fn(), playback: null };
});

describe("highlight_viewed, own viewer (useViewerOpened)", () => {
  it("fires next to viewer_opened, once per version, with own and source", () => {
    const r = renderHook(({ v }: { v: number | null }) => useViewerOpened("h-1", v, "home"), {
      initialProps: { v: null as number | null },
    });
    expect(viewed()).toEqual([]);
    r.rerender({ v: 1 });
    r.rerender({ v: 1 });
    expect(viewed()).toEqual([{ highlight_id: "h-1", own: true, source: "home" }]);
    expect(mockShareTrack).toHaveBeenCalledWith("h-1", "viewer_opened", expect.anything());
    r.rerender({ v: 2 }); // a regeneration while watching: a new version
    expect(viewed()).toHaveLength(2);
  });

  it("own is false for a reel that is not the athlete's (markSeen off)", () => {
    renderHook(() => useViewerOpened("h-2", 1, "matches", { markSeen: false }));
    expect(viewed()).toEqual([{ highlight_id: "h-2", own: false, source: "matches" }]);
  });

  it("sends nothing when the pager already counted this reel this session", () => {
    renderHook(() => useViewerOpened("h-3", 1, "home", { firstOpen: () => false }));
    expect(viewed()).toEqual([]);
  });
});

describe("highlight_viewed, public reels (PublicReelPage)", () => {
  const item = { highlightId: "p-1", opponentName: "X", playedAt: null, durationS: 10 } as never;
  const binding = (active: boolean) =>
    ({ pool: { offer: jest.fn(), onError: jest.fn() }, index: 0, active, canManage: false, swiped: false, prefetched: false }) as never;

  it("fires once for the visible, playable page", () => {
    const b = binding(true);
    const r = render(<PublicReelPage item={item} binding={b} onClose={jest.fn()} />);
    r.rerender(<PublicReelPage item={item} binding={b} onClose={jest.fn()} />);
    expect(viewed()).toEqual([{ highlight_id: "p-1", own: false, source: "public" }]);
  });

  it("waits until the page becomes visible", () => {
    const r = render(<PublicReelPage item={item} binding={binding(false)} onClose={jest.fn()} />);
    expect(viewed()).toEqual([]);
    r.rerender(<PublicReelPage item={item} binding={binding(true)} onClose={jest.fn()} />);
    expect(viewed()).toHaveLength(1);
  });

  it("pager: once per reel per session, so swiping away and back (a remount) does not re-send", () => {
    const opened = new Set<string>();
    const firstOpen = jest.fn((id: string) => {
      if (opened.has(id)) return false;
      opened.add(id);
      return true;
    });
    const b = { ...(binding(true) as object), firstOpen } as never;
    const first = render(<PublicReelPage item={item} binding={b} onClose={jest.fn()} />);
    first.unmount(); // swiped away: the pager unmounts the page
    render(<PublicReelPage item={item} binding={b} onClose={jest.fn()} />); // and back
    expect(viewed()).toEqual([{ highlight_id: "p-1", own: false, source: "public" }]);
    expect(firstOpen).toHaveBeenCalledTimes(2);
  });

  it("sends nothing for a reel that is not found or has no render yet", () => {
    mockPub = { ...mockPub, notFound: true };
    render(<PublicReelPage item={item} binding={binding(true)} onClose={jest.fn()} />);
    mockPub = { ...mockPub, notFound: false, source: null };
    render(<PublicReelPage item={item} binding={binding(true)} onClose={jest.fn()} />);
    expect(viewed()).toEqual([]);
  });
});
