/**
 * ReelWall (PFA M-1, board SHIP-PH-1): the empty state copy, the count
 * label, the unseen ring, poster-only tiles, and a tap that opens the one
 * stories viewer on lane `profile` with the wall's paging, registering the
 * `profile` row for the zoom open and close.
 */
import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";

jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
jest.mock("lucide-react-native", () => {
  const R = require("react");
  const RN = require("react-native");
  const stub = () => R.createElement(RN.View);
  return new Proxy({}, { get: (_t, p) => (p === "__esModule" ? true : stub) });
});
const mockOpen = jest.fn((..._a: unknown[]) => "token-1");
jest.mock("@/lib/highlight/reel-viewer-session", () => ({
  openReelViewer: (...a: unknown[]) => mockOpen(...a),
}));

import { FlatList, Text } from "react-native";
import { END_REACHED_THRESHOLD, ReelWall, reelCountLabel, REEL_WALL_COPY, wallPosterWidth } from "@/components/athlete/reel-wall";
import { wallDate } from "@/components/athlete/reel-wall-tile";
import { getReelRow, __resetReelRowsForTests } from "@/lib/highlight/reel-row-registry";
import type { ProfileReel, UseAthleteReelsResult } from "@/lib/athlete/use-athlete-reels";
import type { ReelItem } from "@/lib/highlight/reel-types";

function item(id: string, over: Partial<ReelItem> = {}): ReelItem {
  return {
    highlightId: id,
    matchId: `m-${id}`,
    matchVideoId: `v-${id}`,
    source: "public",
    isOwn: false,
    version: 1,
    durationS: 28,
    posterPath: `${id}.jpg`,
    posterUrl: `https://signed/${id}.jpg`,
    opponentName: "Dana Okafor",
    readyAt: "2026-12-14T10:00:00Z",
    playedAt: "2026-12-14T09:00:00Z",
    unseen: false,
    ...over,
  };
}

function wall(reels: ProfileReel[], over: Partial<UseAthleteReelsResult> = {}): UseAthleteReelsResult {
  return {
    phase: "ready",
    total: reels.length,
    reels,
    items: reels.map((r) => r.item),
    hasMore: false,
    loadMore: jest.fn(),
    viewerLoadMore: jest.fn(() => undefined),
    noteViewerOpened: jest.fn(),
    ...over,
  };
}

function renderWall(w: UseAthleteReelsResult, props: { showGrid?: boolean; footer?: React.ReactNode } = {}) {
  return render(<ReelWall wall={w} showGrid={props.showGrid ?? true} header={<Text testID="profile-header">Header</Text>} footer={props.footer} />);
}

const reel = (id: string, over: Partial<ReelItem> = {}): ProfileReel => ({ item: item(id, over), opponentName: `Opp ${id}` });

beforeEach(() => {
  jest.clearAllMocks();
  __resetReelRowsForTests();
});

describe("ReelWall", () => {
  it("no reels: the empty state", () => {
    const s = renderWall(wall([]));
    expect(s.getByText("NO PUBLIC REELS YET")).toBeTruthy();
    expect(s.getByText("Next win, next reel.")).toBeTruthy();
    expect(REEL_WALL_COPY.emptyBody).toBe("Next win, next reel.");
    expect(s.queryByTestId("athlete-reel-wall")).toBeNull();
  });

  it("the count label reads the server total, and each tile its caption, date and duration", () => {
    const s = renderWall(wall([reel("a"), reel("b")], { total: 31 }));
    expect(s.getByTestId("athlete-reel-count").props.children).toBe("31 REELS");
    expect(s.getByText("vs Opp a")).toBeTruthy();
    expect(s.getAllByText("DEC 14")).toHaveLength(2);
    expect(s.getAllByText("28s")).toHaveLength(2);
  });

  it("draws the unseen ring only on unwatched reels", () => {
    const s = renderWall(wall([reel("a", { unseen: true }), reel("b")]));
    expect(s.getAllByTestId("reel-tile-ring")).toHaveLength(1);
    expect(s.getByTestId("athlete-reel-a").props.accessibilityLabel).toBe("Watch Dana Okafor's highlight vs Opp a, unwatched");
  });

  it("a tap opens the stories viewer on lane profile at that reel, with the wall's paging", async () => {
    const more = jest.fn(async () => [] as ReelItem[]);
    const w = wall([reel("a"), reel("b"), reel("c")], { viewerLoadMore: jest.fn(() => more) });
    const s = renderWall(w);
    await act(async () => {
      fireEvent.press(s.getByTestId("athlete-reel-b"));
      await new Promise((r) => setTimeout(r, 120));
    });
    expect(mockOpen).toHaveBeenCalledTimes(1);
    const args = mockOpen.mock.calls[0][0] as { items: ReelItem[]; startIndex: number; lane: string; loadMore: unknown };
    expect(args.lane).toBe("profile");
    expect(args.startIndex).toBe(1);
    expect(args.items.map((i) => i.highlightId)).toEqual(["a", "b", "c"]);
    expect(args.loadMore).toBe(more);
    expect(w.viewerLoadMore).toHaveBeenCalledWith(w.items);
    expect(w.noteViewerOpened).toHaveBeenCalledTimes(1);
  });

  it("a double tap opens one viewer", async () => {
    const s = renderWall(wall([reel("a")]));
    await act(async () => {
      fireEvent.press(s.getByTestId("athlete-reel-a"));
      fireEvent.press(s.getByTestId("athlete-reel-a"));
      await new Promise((r) => setTimeout(r, 120));
    });
    expect(mockOpen).toHaveBeenCalledTimes(1);
  });

  it("registers the profile row: the viewer hides the lifted tile and shows it again", () => {
    const s = renderWall(wall([reel("a"), reel("b")]));
    const row = getReelRow("profile");
    expect(row).not.toBeNull();
    act(() => row!.setHidden("b"));
    expect(s.getByTestId("athlete-reel-b").props.style).toEqual(expect.arrayContaining([{ opacity: 0 }]));
    act(() => row!.setHidden(null));
    expect(s.getByTestId("athlete-reel-b").props.style).not.toEqual(expect.arrayContaining([{ opacity: 0 }]));
    s.unmount();
    expect(getReelRow("profile")).toBeNull();
  });
});

describe("ReelWall: the profile's one virtualized scroll", () => {
  it("a three-column FlatList with the profile header above the grid", () => {
    const s = renderWall(wall([reel("a"), reel("b"), reel("c"), reel("d")]));
    const list = s.UNSAFE_getByType(FlatList);
    expect(list.props.numColumns).toBe(3);
    expect(s.getByTestId("profile-header")).toBeTruthy();
    expect(s.getByTestId("athlete-reel-d")).toBeTruthy();
  });

  it("end reached (with a threshold, so a short wall pages too) loads the next page", () => {
    const w = wall([reel("a")], { hasMore: true });
    const s = renderWall(w);
    const list = s.UNSAFE_getByType(FlatList);
    expect(list.props.onEndReachedThreshold).toBe(END_REACHED_THRESHOLD);
    act(() => list.props.onEndReached({ distanceFromEnd: 0 }));
    expect(w.loadMore).toHaveBeenCalledTimes(1);
  });

  it("no paging once the wall has no more", () => {
    const s = renderWall(wall([reel("a")], { hasMore: false }));
    expect(s.UNSAFE_getByType(FlatList).props.onEndReached).toBeUndefined();
  });

  it("Head to head (showGrid false): no grid, no count, no empty state, no paging; the footer shows", () => {
    const w = wall([reel("a")], { hasMore: true });
    const s = renderWall(w, { showGrid: false, footer: <Text testID="h2h">H2H</Text> });
    expect(s.queryByTestId("athlete-reel-a")).toBeNull();
    expect(s.queryByTestId("athlete-reel-count")).toBeNull();
    expect(s.queryByTestId("athlete-reels-empty")).toBeNull();
    expect(s.getByTestId("h2h")).toBeTruthy();
    expect(s.getByTestId("profile-header")).toBeTruthy();
    expect(s.UNSAFE_getByType(FlatList).props.onEndReached).toBeUndefined();
  });
});

describe("helpers", () => {
  it("reelCountLabel", () => {
    expect(reelCountLabel(1)).toBe("1 REEL");
    expect(reelCountLabel(0)).toBe("0 REELS");
    expect(reelCountLabel(12)).toBe("12 REELS");
  });

  it("wallDate: DEC 14, null when missing or bad", () => {
    expect(wallDate("2026-12-14T15:00:00")).toBe("DEC 14");
    expect(wallDate(null)).toBeNull();
    expect(wallDate("nope")).toBeNull();
  });

  it("three posters fit a 390 pt screen inside the 16 pt padding, 8 pt apart", () => {
    const w = wallPosterWidth(390);
    expect(w).toBe(114);
    expect(3 * w + 2 * 8).toBeLessThanOrEqual(390 - 32);
  });
});
