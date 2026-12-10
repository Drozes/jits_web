/**
 * The lane hosts (specs/matches-tab 6.1, 7, 13): MatchesReelCarousel builds
 * its tiles from a lane result (title C-M2, paging, hidden with clips off or a
 * failed read), both hosts open the swipe viewer through the one
 * `openReelFromLane` seam (ready items only, the right index, the lane's
 * `loadMore`), clear the ring at once, and log `home_card_tapped` /
 * `matches_reel_tapped`. `laneLoadMore` pages past the tiles.
 */
import * as React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, navigate: jest.fn() }),
  useFocusEffect: (cb: () => (() => void) | void) => {
    const R = require("react");
    R.useEffect(() => cb(), [cb]);
  },
}));
jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  return new Proxy({}, { get: (_t, prop) => (prop === "__esModule" ? true : () => R.createElement(RN.View)) });
});
jest.mock("expo-image", () => {
  const R = require("react");
  const RN = require("react-native");
  return { Image: (props: Record<string, unknown>) => R.createElement(RN.View, props) };
});
jest.mock("@/components/reels/reel-motion", () => ({ runRingPulse: jest.fn(), runReveal: jest.fn(), runShimmer: jest.fn() }));
jest.mock("@/lib/motion/haptics", () => ({ haptics: { reelRevealed: jest.fn(() => Promise.resolve()) } }));
const mockOpenViewer = jest.fn();
jest.mock("@/lib/highlight/reel-viewer-session", () => ({ openReelViewer: (...a: unknown[]) => mockOpenViewer(...a) }));
const mockFetchPage = jest.fn();
jest.mock("@/lib/highlight/use-reel-lane", () => ({ fetchReelPage: (...a: unknown[]) => mockFetchPage(...a) }));
const mockFetchPublic = jest.fn();
jest.mock("@/lib/highlight/use-public-reel-lane", () => ({ fetchPublicPage: (...a: unknown[]) => mockFetchPublic(...a) }));
const mockLog = jest.fn();
jest.mock("@/lib/highlight/highlight-event", () => ({ logHighlightEvent: (...a: unknown[]) => mockLog(...a) }));

import { HomeHighlightsCarousel, MatchesReelCarousel, matchesLaneTiles } from "@/components/reels/lane-carousels";
import { laneLoadMore, openReelFromLane } from "@/components/reels/open-reel";
import { buildLaneTiles } from "@/lib/highlight/reel-lane";
import type { UseReelLaneResult } from "@/lib/highlight/use-reel-lane";
import { reelItem } from "../../support/reel-tile-fixtures";
import { __resetBlocksForTests } from "@/lib/moderation/block-store";

function lane(over: Partial<UseReelLaneResult> = {}): UseReelLaneResult {
  return {
    items: [],
    inFlight: [],
    clipsEnabled: true,
    loading: false,
    error: null,
    loadMoreError: null,
    hasMore: false,
    loadingMore: false,
    cursor: null,
    loadMore: jest.fn(),
    refetch: jest.fn(),
    markSeenLocally: jest.fn(),
    ...over,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockFetchPage.mockReset();
  mockFetchPublic.mockReset();
  mockOpenViewer.mockReturnValue("tok");
});

describe("openReelFromLane (the viewer seam)", () => {
  it("opens the swipe viewer at startIndex with the lane and its loadMore", () => {
    const router = { push: jest.fn() };
    const items = [reelItem("a"), reelItem("b")];
    const loadMore = jest.fn();
    expect(openReelFromLane(router, { items, startIndex: 1, lane: "matches", loadMore })).toBe(true);
    expect(mockOpenViewer).toHaveBeenCalledWith({ items, startIndex: 1, lane: "matches", loadMore, originRect: null });
    expect(router.push).not.toHaveBeenCalled();
  });

  it("passes the tapped tile's rect through to the session (the zoom open, spec 8.4)", () => {
    const router = { push: jest.fn() };
    const items = [reelItem("a")];
    const originRect = { x: 12, y: 300, width: 104, height: 185 };
    openReelFromLane(router, { items, startIndex: 0, lane: "home", originRect });
    expect(mockOpenViewer).toHaveBeenCalledWith(expect.objectContaining({ originRect }));
  });

  it("falls back to the single-reel route only when the viewer declines", () => {
    mockOpenViewer.mockReturnValue(null);
    const router = { push: jest.fn() };
    const items = [reelItem("a"), reelItem("b")];
    expect(openReelFromLane(router, { items, startIndex: 1, lane: "home" })).toBe(true);
    expect(router.push).toHaveBeenCalledWith("/highlight/b?source=home");
    expect(openReelFromLane(router, { items, startIndex: 5, lane: "home" })).toBe(false);
  });
});

describe("laneLoadMore", () => {
  const cursor = { before: "2026-10-06T10:00:00.123456+00:00", beforeId: "x" };

  it("is undefined when the lane holds nothing more", () => {
    expect(laneLoadMore([reelItem("a")], { loaded: [reelItem("a")], cursor: null, viewerId: "me" })).toBeUndefined();
  });

  it("first hands over loaded reels past the tiles, then pages from the cursor, then reports exhaustion", async () => {
    const shown = [reelItem("a"), reelItem("b")];
    const loaded = [...shown, reelItem("c")];
    mockFetchPage
      .mockResolvedValueOnce({ items: [reelItem("c")], cursor: { before: "t2", beforeId: "c" } }) // all known: skipped
      .mockResolvedValueOnce({ items: [reelItem("d"), reelItem("e")], cursor: null });
    const more = laneLoadMore(shown, { loaded, cursor, viewerId: "me" })!;
    expect((await more()).map((i) => i.highlightId)).toEqual(["c"]);
    expect(mockFetchPage).not.toHaveBeenCalled();
    expect((await more()).map((i) => i.highlightId)).toEqual(["d", "e"]);
    expect(mockFetchPage).toHaveBeenNthCalledWith(1, cursor, undefined, "me");
    expect(mockFetchPage).toHaveBeenNthCalledWith(2, { before: "t2", beforeId: "c" }, undefined, "me");
    expect(await more()).toEqual([]);
  });

  it("rejects on a failed read and retries from the same cursor", async () => {
    mockFetchPage.mockResolvedValueOnce(null).mockResolvedValueOnce({ items: [reelItem("z")], cursor: null });
    const more = laneLoadMore([reelItem("a")], { loaded: [reelItem("a")], cursor, viewerId: null })!;
    await expect(more()).rejects.toThrow();
    expect((await more()).map((i) => i.highlightId)).toEqual(["z"]);
    expect(mockFetchPage).toHaveBeenLastCalledWith(cursor, undefined, null);
  });
});

describe("MatchesReelCarousel", () => {
  it("titles itself Your highlights and opens a reel with matches_reel_tapped", async () => {
    const l = lane({ items: [reelItem("a", { unseen: true }), reelItem("b"), reelItem("c")] });
    const { getByText, getByTestId } = render(<MatchesReelCarousel lane={l} viewerId="me" />);
    expect(getByText("Your highlights")).toBeTruthy();
    fireEvent.press(getByTestId("reel-tile-ready:a"));
    await waitFor(() => expect(mockOpenViewer).toHaveBeenCalledWith(expect.objectContaining({ items: l.items, startIndex: 0, lane: "matches" })));
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockLog).toHaveBeenCalledWith("a", "matches_reel_tapped", { source: "matches", position: 0, unseen: true });
    expect(l.markSeenLocally).toHaveBeenCalledWith("a");
  });

  it("is hidden with clips off and after a failed read with nothing cached", () => {
    expect(render(<MatchesReelCarousel lane={lane({ clipsEnabled: false })} />).toJSON()).toBeNull();
    expect(
      render(<MatchesReelCarousel lane={lane({ error: { code: "UNKNOWN", message: "offline" } })} />).toJSON(),
    ).toBeNull();
  });

  it("zero matches picks the first-highlight ghosts", () => {
    const { getByLabelText } = render(<MatchesReelCarousel lane={lane()} matchCount={0} />);
    expect(getByLabelText("Your first highlight lands here")).toBeTruthy();
  });

  it("keeps the skeletons while the match count is loading, instead of flashing the wrong ghosts", () => {
    expect(matchesLaneTiles(lane(), "loading").map((t) => t.kind)).toEqual(["skeleton", "skeleton", "skeleton", "skeleton"]);
    const { getByLabelText, queryByLabelText } = render(<MatchesReelCarousel lane={lane()} matchCount="loading" />);
    expect(getByLabelText("Loading")).toBeTruthy();
    expect(queryByLabelText("Record your next match to get a highlight")).toBeNull();
    // Reels already loaded draw at once.
    expect(matchesLaneTiles(lane({ items: [reelItem("a"), reelItem("b"), reelItem("c")] }), "loading").map((t) => t.kind)).toEqual(["ready", "ready", "ready"]);
    // A failed lane read still hides it (no skeleton forever).
    expect(render(<MatchesReelCarousel lane={lane({ error: { code: "UNKNOWN", message: "x" } })} matchCount="loading" />).toJSON()).toBeNull();
  });

  it("the Matches lane never draws a CTA tile (its CTAs live in the hero)", () => {
    expect(matchesLaneTiles(lane(), 0).some((t) => t.kind === "cta")).toBe(false);
    expect(matchesLaneTiles(lane(), 2).some((t) => t.kind === "cta")).toBe(false);
  });

  it("pages near the end only when more exist and no load is running or failed", () => {
    const items = [reelItem("a"), reelItem("b"), reelItem("c")];
    const more = lane({ items, hasMore: true });
    const list = render(<MatchesReelCarousel lane={more} />).getByLabelText("Your highlights");
    expect(list.props.onEndReached).toBeDefined();
    const busy = render(<MatchesReelCarousel lane={lane({ items, hasMore: true, loadingMore: true })} />).getAllByLabelText("Your highlights");
    expect(busy[busy.length - 1].props.onEndReached).toBeUndefined();
    // After a failed page, scrolling on retries (the hook guards a running load).
    const failed = render(
      <MatchesReelCarousel lane={lane({ items, hasMore: true, loadMoreError: { code: "UNKNOWN", message: "x" } })} />,
    ).getAllByLabelText("Your highlights");
    expect(failed[failed.length - 1].props.onEndReached).toBeDefined();
  });
});

describe("laneLoadMore on Home with the public feed (contract D6)", () => {
  const ownCursor = { before: "t-own", beforeId: "o" };
  const closeCursor = { before: "t-close", beforeId: "c" };
  const othersCursor = { before: "t-others", beforeId: "x" };
  const friend = (id: string, over: Record<string, unknown> = {}) =>
    reelItem(id, { source: "friend", isOwn: false, matchId: `fm-${id}`, ...over });
  const other = (id: string, over: Record<string, unknown> = {}) =>
    reelItem(id, { source: "public", isOwn: false, matchId: `pm-${id}`, ...over });
  const home = (over: Record<string, unknown> = {}) => ({
    own: [] as ReturnType<typeof reelItem>[],
    close: [] as ReturnType<typeof reelItem>[],
    others: [] as ReturnType<typeof reelItem>[],
    closeCursor: null as typeof closeCursor | null,
    othersCursor: null as typeof othersCursor | null,
    wasUnseen: (i: { unseen: boolean }) => i.unseen,
    ...over,
  });
  const ids = (items: { highlightId: string }[]) => items.map((i) => i.highlightId);

  it("is defined with only a public cursor, undefined with nothing anywhere", () => {
    const a = [reelItem("a")];
    expect(laneLoadMore(a, { loaded: a, cursor: null, home: home({ own: a, closeCursor }), viewerId: "me" })).toBeDefined();
    expect(laneLoadMore(a, { loaded: a, cursor: null, home: home({ own: a }), viewerId: "me" })).toBeUndefined();
  });

  it("reads own and close at once, never others while close has pages; new reels come in D6 order", async () => {
    const shown = [reelItem("a", { unseen: true }), friend("f0")];
    mockFetchPage.mockResolvedValueOnce({ items: [reelItem("o1", { readyAt: "2026-09-01T10:00:00Z" })], cursor: null });
    mockFetchPublic.mockResolvedValueOnce({ items: [friend("f1", { readyAt: "2026-09-05T10:00:00Z" })], cursor: null });
    const src = home({ own: [shown[0]], close: [shown[1]], others: [other("x0", { readyAt: "2026-09-03T10:00:00Z" })], closeCursor, othersCursor });
    const more = laneLoadMore(shown, { loaded: shown, cursor: ownCursor, home: src, viewerId: "me" })!;
    // Close ran out on this read, so tier 3 follows: own seen o1 and others x0, newest first.
    expect(ids(await more())).toEqual(["f1", "x0", "o1"]);
    expect(mockFetchPage).toHaveBeenCalledWith(ownCursor, undefined, "me");
    expect(mockFetchPublic).toHaveBeenCalledTimes(1);
    expect(mockFetchPublic).toHaveBeenCalledWith(closeCursor, "close", undefined, "me");
    // Close is done: the others slice pages next.
    mockFetchPublic.mockResolvedValueOnce({ items: [other("x1")], cursor: null });
    expect(ids(await more())).toEqual(["x1"]);
    expect(mockFetchPublic).toHaveBeenLastCalledWith(othersCursor, "others", undefined, "me");
    expect(await more()).toEqual([]);
  });

  it("hands over tier 3 held back by the carousel once close is exhausted, without a read", async () => {
    const shown = [reelItem("a", { unseen: true }), friend("f0")];
    const src = home({ own: [shown[0], reelItem("s", { readyAt: "2026-09-01T10:00:00Z" })], close: [shown[1]], others: [other("x0", { readyAt: "2026-09-02T10:00:00Z" })] });
    const more = laneLoadMore(shown, { loaded: shown, cursor: null, home: src, viewerId: "me" })!;
    expect(ids(await more())).toEqual(["x0", "s"]);
    expect(mockFetchPage).not.toHaveBeenCalled();
    expect(mockFetchPublic).not.toHaveBeenCalled();
    expect(await more()).toEqual([]);
  });

  it("keeps both reels of one match the viewer timed (never collapsed by match)", async () => {
    const shown = [reelItem("a")];
    mockFetchPublic.mockResolvedValueOnce({
      items: [
        reelItem("t-win", { source: "timed", isOwn: false, matchId: "tm", readyAt: "2026-09-05T10:00:00Z" }),
        reelItem("t-loss", { source: "timed", isOwn: false, matchId: "tm", readyAt: "2026-09-05T10:01:00Z" }),
      ],
      cursor: null,
    });
    const more = laneLoadMore(shown, { loaded: shown, cursor: null, home: home({ own: shown, closeCursor }), viewerId: "me" })!;
    expect(ids(await more())).toEqual(["t-loss", "t-win"]);
  });

  it("a failed public read never holds up own paging: own reels come back, the cursor is kept and retried", async () => {
    const a = [reelItem("a")];
    mockFetchPage.mockResolvedValueOnce({ items: [reelItem("o1")], cursor: { before: "t-own2", beforeId: "o1" } });
    mockFetchPublic.mockResolvedValueOnce(null);
    const more = laneLoadMore(a, { loaded: a, cursor: ownCursor, home: home({ own: a, closeCursor }), viewerId: "me" })!;
    expect(ids(await more())).toEqual(["o1"]);
    // A throw is the same as a failed read.
    mockFetchPage.mockResolvedValueOnce({ items: [reelItem("o2")], cursor: null });
    mockFetchPublic.mockRejectedValueOnce(new Error("offline"));
    expect(ids(await more())).toEqual(["o2"]);
    // The close cursor was kept for the retry.
    mockFetchPublic.mockResolvedValueOnce({ items: [friend("f1")], cursor: null });
    expect(ids(await more())).toEqual(["f1"]);
    expect(mockFetchPublic.mock.calls.map((c) => c[0])).toEqual([closeCursor, closeCursor, closeCursor]);
    expect(await more()).toEqual([]);
  });

  it("returns own reels at once when the close read fails while close has nothing to wait for", async () => {
    const a = [reelItem("a")];
    mockFetchPage.mockResolvedValueOnce({ items: [reelItem("o1", { unseen: true })], cursor: null });
    mockFetchPublic.mockResolvedValueOnce(null);
    const more = laneLoadMore(a, { loaded: a, cursor: ownCursor, home: home({ own: a, closeCursor }), viewerId: "me" })!;
    // o1 entered unseen: tier 1 never waits for close.
    expect(ids(await more())).toEqual(["o1"]);
  });

  it("rejects when the own read fails (even if public answered)", async () => {
    mockFetchPage.mockResolvedValueOnce(null);
    mockFetchPublic.mockResolvedValueOnce({ items: [friend("f1")], cursor: null });
    const a = [reelItem("a")];
    const more = laneLoadMore(a, { loaded: a, cursor: ownCursor, home: home({ own: a, closeCursor }), viewerId: "me" })!;
    await expect(more()).rejects.toThrow();
  });

  it("rejects when public is the only source left and it fails", async () => {
    mockFetchPublic.mockResolvedValueOnce(null);
    const a = [reelItem("a")];
    const more = laneLoadMore(a, { loaded: a, cursor: null, home: home({ own: a, othersCursor }), viewerId: "me" })!;
    await expect(more()).rejects.toThrow();
    expect(mockFetchPage).not.toHaveBeenCalled();
  });

  it("a later public page leaves out reels about, or against, someone in a block with me", async () => {
    __resetBlocksForTests({ athleteId: "me", ids: new Set(["w-blocked", "l-blocked"]) });
    mockFetchPublic.mockResolvedValueOnce({
      items: [
        other("p-ok", { subjectAthleteId: "w-ok", opponentAthleteId: "l-ok" }),
        other("p-subject", { subjectAthleteId: "w-blocked", opponentAthleteId: "l-ok" }),
        other("p-opponent", { subjectAthleteId: "w-ok2", opponentAthleteId: "l-blocked" }),
      ],
      cursor: null,
    });
    const a = [reelItem("a")];
    const more = laneLoadMore(a, { loaded: a, cursor: null, home: home({ own: a, othersCursor }), viewerId: "me" })!;
    expect(ids(await more())).toEqual(["p-ok"]);
    __resetBlocksForTests();
  });
});

describe("HomeHighlightsCarousel", () => {
  it.each(["public", "friend", "timed"] as const)("a %s tile opens the viewer but logs nothing to the own-only funnel (spec 22.6)", async (source) => {
    const items = [reelItem("a"), reelItem("p", { source, isOwn: false, opponentName: "Dana" })];
    const tiles = buildLaneTiles({ laneKey: "home", items, building: [], clipsEnabled: true, loading: false, hasMore: false });
    const pageSource = { loaded: items, cursor: null, viewerId: "me" };
    const { getByTestId } = render(<HomeHighlightsCarousel tiles={tiles} pageSource={pageSource} markSeenLocally={jest.fn()} />);
    fireEvent.press(getByTestId("reel-tile-ready:p"));
    await waitFor(() => expect(mockOpenViewer).toHaveBeenCalledWith(expect.objectContaining({ items, startIndex: 1, lane: "home" })));
    expect(mockLog).not.toHaveBeenCalled();
  });

  it("opens a reel with home_card_tapped (surface carousel, position, unseen, reel_source)", async () => {
    const items = [reelItem("a"), reelItem("b", { unseen: true })];
    const tiles = buildLaneTiles({ laneKey: "home", items, building: [], clipsEnabled: true, loading: false, hasMore: false });
    const markSeen = jest.fn();
    const pageSource = { loaded: items, cursor: { before: "t", beforeId: "b" }, viewerId: "me" };
    const { getByText, getByTestId } = render(<HomeHighlightsCarousel tiles={tiles} pageSource={pageSource} markSeenLocally={markSeen} />);
    expect(getByText("Highlights")).toBeTruthy();
    fireEvent.press(getByTestId("reel-tile-ready:b"));
    // The test renderer never answers measureInWindow: the open falls back to no rect (a fade).
    await waitFor(() => expect(mockOpenViewer).toHaveBeenCalledWith({ items, startIndex: 1, lane: "home", loadMore: expect.any(Function), originRect: null }));
    expect(mockLog).toHaveBeenCalledWith("b", "home_card_tapped", {
      source: "home",
      surface: "carousel",
      position: 1,
      unseen: true,
      reel_source: "own",
    });
    expect(markSeen).toHaveBeenCalledWith("b");
  });

  it("renders nothing with no tiles", () => {
    const pageSource = { loaded: [], cursor: null, viewerId: null };
    expect(render(<HomeHighlightsCarousel tiles={[]} pageSource={pageSource} markSeenLocally={jest.fn()} />).toJSON()).toBeNull();
  });
});
