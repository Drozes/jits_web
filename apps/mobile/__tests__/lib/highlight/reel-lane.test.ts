/**
 * Pure carousel rules (specs/matches-tab 5, 7.2, 10.2 to 10.5, 12.3).
 */
import {
  __resetSessionPulses,
  appendReelPage,
  buildLaneTiles,
  claimSessionPulse,
  fallbackInFlight,
  landedReels,
  homeFeedOrder,
  mergeFirstPage,
  newestFirst,
  nextReelCursor,
  pagerItems,
  reelHiddenByBlock,
  reuseReels,
  unseenFirst,
  visibleBuilding,
  type BuildingReel,
  type LaneTileInputs,
} from "@/lib/highlight/reel-lane";
import type { ReelItem } from "@/lib/highlight/reel-types";
import type { CardPhase } from "@/lib/film-room/card-status";
import { libItem, libVideo } from "../../support/film-fixtures";

function reel(id: string, over: Partial<ReelItem> = {}): ReelItem {
  return {
    highlightId: id,
    matchId: `m-${id}`,
    matchVideoId: `v-${id}`,
    source: "own",
    isOwn: true,
    version: 1,
    durationS: 28,
    posterPath: `${id}.jpg`,
    posterUrl: `https://signed/${id}.jpg`,
    opponentName: "Ana",
    readyAt: "2026-10-06T10:00:00.123456+00:00",
    unseen: false,
    ...over,
  };
}

function building(matchId: string, over: Partial<BuildingReel> = {}): BuildingReel {
  return {
    matchId,
    matchVideoId: null,
    highlightId: null,
    reelState: "rendering",
    step: 2,
    waitDeadlineAt: null,
    serverNow: null,
    opponentName: "Ana",
    playedAt: null,
    posterPath: null,
    posterUrl: null,
    ...over,
  };
}

const ids = (items: ReelItem[]) => items.map((i) => i.highlightId);
const kinds = (input: LaneTileInputs) => buildLaneTiles(input).map((t) => (t.kind === "ghost" ? `ghost:${t.variant}${t.faint ? ":faint" : ""}` : t.kind === "cta" ? `cta:${t.variant}` : t.kind));

describe("nextReelCursor", () => {
  it("passes the B1 cursor strings back verbatim", () => {
    expect(
      nextReelCursor({ items: [reel("a")], nextBefore: "2026-10-06T10:00:00.123456+00:00", nextBeforeId: "a" }, 10),
    ).toEqual({ before: "2026-10-06T10:00:00.123456+00:00", beforeId: "a" });
  });

  it("is null on a short page (last page, either backend)", () => {
    expect(nextReelCursor({ items: [reel("a")], nextBefore: null, nextBeforeId: null }, 10)).toBeNull();
    expect(nextReelCursor({ items: [], nextBefore: null, nextBeforeId: null }, 10)).toBeNull();
  });

  it("falls back to the last item's readyAt (time only) on a full page from an older backend", () => {
    const items = [reel("a"), reel("b", { readyAt: "2026-10-05T09:00:00.5+00:00" })];
    expect(nextReelCursor({ items, nextBefore: null, nextBeforeId: null }, 2)).toEqual({
      before: "2026-10-05T09:00:00.5+00:00",
      beforeId: null,
    });
  });
});

describe("ordering", () => {
  it("puts unseen first and keeps newest-first within each group", () => {
    const items = [reel("1"), reel("2", { unseen: true }), reel("3"), reel("4", { unseen: true })];
    expect(ids(unseenFirst(items))).toEqual(["2", "4", "1", "3"]);
  });

  it("appends a page without moving tiles on screen, de-duplicated", () => {
    const current = [reel("1", { unseen: true }), reel("2")];
    const page = [reel("2"), reel("3"), reel("4", { unseen: true })];
    expect(ids(appendReelPage(current, page))).toEqual(["1", "2", "4", "3"]);
  });

  it("first load (nothing on screen) orders the first page unseen first", () => {
    const out = mergeFirstPage([], [reel("1"), reel("2", { unseen: true })], false);
    expect(ids(out.items)).toEqual(["2", "1"]);
    expect(out.keptTail).toBe(false);
  });

  it("keeps on-screen order across a refetch; new reels enter at the front, unseen first among new", () => {
    const current = [reel("2", { unseen: true }), reel("1")];
    // Server order (newest first): 4, 3 are new; 2 was watched meanwhile.
    const page = [reel("4"), reel("3", { unseen: true }), reel("2", { unseen: false }), reel("1")];
    const out = mergeFirstPage(current, page, false);
    expect(ids(out.items)).toEqual(["3", "4", "2", "1"]);
    expect(out.items.find((i) => i.highlightId === "2")?.unseen).toBe(false);
  });

  it("a watched tile does not move on the next refetch", () => {
    const current = [reel("a", { unseen: true }), reel("b", { unseen: true }), reel("c")];
    const page = [reel("a", { unseen: true }), reel("b"), reel("c")];
    expect(ids(mergeFirstPage(current, page, false).items)).toEqual(["a", "b", "c"]);
  });

  it("drops a reel that left the first page's range, and duplicates", () => {
    const out = mergeFirstPage([reel("1"), reel("2")], [reel("1"), reel("1")], false);
    expect(ids(out.items)).toEqual(["1"]);
  });

  it("20 loaded + a full 10-item first page whose last item is on screen: keeps the tail (and the old cursor)", () => {
    const at = (i: number) => new Date(Date.UTC(2026, 9, 1) - i * 60_000).toISOString();
    const old = Array.from({ length: 20 }, (_, i) => reel(`o${i}`, { readyAt: at(i + 2) }));
    // Two new reels arrive; the new first page is n0, n1, o0..o7 (o7 is on screen).
    const page = [reel("n0", { readyAt: at(0) }), reel("n1", { readyAt: at(1) }), ...old.slice(0, 8)];
    const out = mergeFirstPage(old, page, true);
    expect(out.keptTail).toBe(true);
    expect(out.items).toHaveLength(22);
    expect(ids(out.items).slice(0, 3)).toEqual(["n0", "n1", "o0"]);
    expect(ids(out.items).slice(-1)).toEqual(["o19"]);
  });

  it("keeps on-screen reels without parsing timestamps: an unparseable readyAt never drops them", () => {
    const old = Array.from({ length: 15 }, (_, i) => reel(`o${i}`, { readyAt: "not a timestamp" }));
    const page = [reel("n0", { readyAt: "also junk" }), ...old.slice(0, 9)];
    const out = mergeFirstPage(old, page, true);
    expect(out.keptTail).toBe(true);
    expect(ids(out.items)).toEqual(["n0", ...ids(old)]);
  });

  it("regression: an unseen reel shown before the anchor is never lost (probe)", () => {
    // Loaded A..J (only J unseen) then tail K, L: the screen reads J, A..I, K, L.
    const letters = "ABCDEFGHIJ".split("");
    const first = mergeFirstPage([], letters.map((l) => reel(l, { unseen: l === "J" })), true).items;
    const screen = appendReelPage(first, [reel("K"), reel("L")]);
    expect(ids(screen)).toEqual(["J", "A", "B", "C", "D", "E", "F", "G", "H", "I", "K", "L"]);
    // A new reel N arrives; the full new first page is N, A..I (anchor I).
    const page = [reel("N"), ..."ABCDEFGHI".split("").map((l) => reel(l))];
    const out = mergeFirstPage(screen, page, true);
    expect(out.keptTail).toBe(true);
    expect(ids(out.items)).toEqual(["N", "J", "A", "B", "C", "D", "E", "F", "G", "H", "I", "K", "L"]);
  });

  const at = (i: number) => new Date(Date.UTC(2026, 9, 1) - i * 60_000).toISOString();
  const twenty = () => "ABCDEFGHIJKLMNOPQRST".split("").map((l, i) => reel(l, { matchId: `m${l}`, readyAt: at(i + 1) }));

  it("supersede probe: a reel replaced by another of its match is dropped, the new one kept", () => {
    const old = twenty();
    // The server replaced C (match mC) with C2: the full new first page is A, B, C2, D..J.
    const c2 = reel("C2", { matchId: "mC", readyAt: at(3) });
    const page = [old[0], old[1], c2, ...old.slice(3, 10)];
    const out = mergeFirstPage(old, page, true);
    expect(ids(out.items)).not.toContain("C");
    expect(ids(out.items).filter((id) => id === "C2")).toHaveLength(1);
    expect(out.items.filter((i) => i.matchId === "mC")).toHaveLength(1);
    expect(ids(out.items).slice(-1)).toEqual(["T"]);
    expect(out.keptTail).toBe(true);
  });

  it("regression: two reels of one match (multi-angle gate off) are both kept across the page edge", () => {
    // J and K share match mJ and sit next to each other.
    const old = twenty().map((r) => (r.highlightId === "K" ? { ...r, matchId: "mJ" } : r));
    // On screen: B..T. A new reel N pushes K just past the full first page N, B..J (anchor J).
    const page = [reel("N", { matchId: "mN", readyAt: at(0) }), ...old.slice(1, 10)];
    expect(page[page.length - 1].highlightId).toBe("J");
    const out = mergeFirstPage(old.slice(1), page, true);
    expect(ids(out.items)).toContain("K");
    expect(out.items.filter((i) => i.matchId === "mJ")).toHaveLength(2);
    expect(out.keptTail).toBe(true);
  });

  it("delete probe: a reel newer than the anchor and missing from the page is dropped", () => {
    const old = twenty();
    // A was deleted: the full new first page is B..K.
    const out = mergeFirstPage(old, old.slice(1, 11), true);
    expect(ids(out.items)).toEqual(ids(old.slice(1)));
    expect(out.keptTail).toBe(true);
  });

  it("an equal or unparseable time never drops a missing reel", () => {
    const old = [reel("x", { readyAt: at(5) }), reel("y", { readyAt: "junk" }), reel("a", { readyAt: at(5) })];
    const out = mergeFirstPage(old, [reel("n", { readyAt: at(0) }), reel("a", { readyAt: at(5) })], true);
    expect(ids(out.items)).toEqual(["n", "x", "y", "a"]);
  });

  it("keptTail is false when no on-screen reel outside the new page was kept", () => {
    const old = [reel("a"), reel("b")];
    // Every reel on screen is in the new page: nothing extra kept, so the new first cursor applies.
    expect(mergeFirstPage(old, [reel("n"), reel("a"), reel("b")], true).keptTail).toBe(false);
    // Anchor not on screen: missing reels are dropped.
    expect(mergeFirstPage(old, [reel("n"), reel("m")], true)).toMatchObject({ keptTail: false });
    expect(ids(mergeFirstPage(old, [reel("n"), reel("m")], true).items)).toEqual(["n", "m"]);
    // A short (last) page never keeps a tail.
    expect(mergeFirstPage(old, [reel("a")], false)).toEqual({ items: [old[0]], keptTail: false });
  });

  it("reuses objects only when opponent and duration are unchanged too", () => {
    const a = reel("a");
    expect(reuseReels([a], [reel("a", { opponentName: "Bo" })])[0]).not.toBe(a);
    expect(reuseReels([a], [reel("a", { durationS: 30 })])[0]).not.toBe(a);
  });

  it("20 loaded + a full first page of 10 brand-new reels: drops the tail (new first cursor)", () => {
    const old = Array.from({ length: 20 }, (_, i) => reel(`o${i}`, { readyAt: "2026-09-01T00:00:00Z" }));
    const page = Array.from({ length: 10 }, (_, i) => reel(`n${i}`, { readyAt: "2026-10-01T00:00:00Z" }));
    const out = mergeFirstPage(old, page, true);
    expect(out.keptTail).toBe(false);
    expect(ids(out.items)).toEqual(ids(page));
  });

  it("reuses unchanged reel objects and replaces changed ones", () => {
    const a = reel("a");
    const b = reel("b", { unseen: true });
    const next = reuseReels([a, b], [reel("a"), reel("b", { unseen: false }), reel("c")]);
    expect(next[0]).toBe(a);
    expect(next[1]).not.toBe(b);
    expect(next[1].unseen).toBe(false);
    expect(reuseReels([a], [reel("a", { posterUrl: "https://new" })])[0]).not.toBe(a);
    expect(reuseReels([a], [reel("a", { version: 2 })])[0]).not.toBe(a);
  });
});

describe("building tiles", () => {
  it("hides a building tile whose match already has a ready reel, and duplicates", () => {
    const out = visibleBuilding([building("m-1"), building("m-x"), building("m-x")], [reel("1")]);
    expect(out.map((b) => b.matchId)).toEqual(["m-x"]);
  });

  it("finds reels that landed since the last read", () => {
    expect(ids(landedReels([building("m-1"), building("m-9")], [], [reel("1"), reel("2")]))).toEqual(["1"]);
    expect(landedReels([], [], [reel("1")])).toEqual([]);
  });

  it("a lagging phase (building tile hidden because the reel was already ready) never lands again", () => {
    expect(landedReels([building("m-1")], [reel("1")], [reel("1")])).toEqual([]);
  });

  it("a reel already ready last time does not land, even if a building entry lingered", () => {
    // The hidden building tile was not shown, so nothing lands; and a new version of a ready reel is not a reveal.
    expect(landedReels([building("m-1")], [reel("1")], [reel("1", { version: 2 })])).toEqual([]);
  });
});

describe("fallbackInFlight (no B2)", () => {
  const now = Date.parse("2026-10-06T10:00:00Z");
  const phase = (p: Partial<CardPhase>): CardPhase => ({ phase: "building", reason: null, waitRemainingMs: null, ownReel: null, ...p });

  it("maps building to rendering and waiting_for_angle to waiting with a device deadline", () => {
    const items = [
      libItem({ match_id: "a", videos: [libVideo({ video_id: "va", thumbnail_key: "a.jpg" })] }),
      libItem({ match_id: "b", videos: [libVideo({ video_id: "vb", thumbnail_key: null }), libVideo({ video_id: "vb2", thumbnail_key: "b2.jpg" })] }),
    ];
    const out = fallbackInFlight(items, { a: phase({}), b: phase({ phase: "waiting_for_angle", waitRemainingMs: 90_000 }) }, now);
    expect(out).toEqual([
      expect.objectContaining({ matchId: "a", matchVideoId: "va", reelState: "rendering", step: 2, waitDeadlineAt: null, posterPath: "a.jpg", opponentName: "Mina Park" }),
      expect.objectContaining({ matchId: "b", reelState: "waiting", step: 1, waitDeadlineAt: "2026-10-06T10:01:30.000Z", posterPath: "b2.jpg" }),
    ]);
  });

  it("skips settled phases, final own reels, unknown phases and anything past the newest six", () => {
    const items = Array.from({ length: 8 }, (_, i) => libItem({ match_id: `m${i}` }));
    const phases: Record<string, CardPhase> = {
      m0: phase({ phase: "ready" }),
      m1: phase({ ownReel: "ready" }),
      m2: phase({ ownReel: "failed" }),
      m3: phase({ ownReel: "building" }),
      m4: phase({ phase: "collecting" }),
      m6: phase({}),
      m7: phase({}),
    };
    expect(fallbackInFlight(items, phases, now).map((r) => r.matchId)).toEqual(["m3"]);
  });

  it("handles a match with no videos and a negative wait", () => {
    const out = fallbackInFlight([libItem({ match_id: "z", videos: [] })], { z: phase({ phase: "waiting_for_angle", waitRemainingMs: -5 }) }, now);
    expect(out[0]).toMatchObject({ matchVideoId: null, posterPath: null, waitDeadlineAt: "2026-10-06T10:00:00.000Z" });
  });
});

describe("buildLaneTiles", () => {
  const base: LaneTileInputs = { laneKey: "home", items: [], building: [], clipsEnabled: true, loading: false, hasMore: false };

  it("is empty with clips off (the carousel is hidden), even with items", () => {
    expect(buildLaneTiles({ ...base, clipsEnabled: false, items: [reel("1")] })).toEqual([]);
    expect(buildLaneTiles({ ...base, laneKey: "matches", clipsEnabled: false })).toEqual([]);
  });

  it("shows skeletons while the first read is in flight (3 on Home, 4 on Matches)", () => {
    expect(kinds({ ...base, clipsEnabled: false, loading: true })).toEqual(["skeleton", "skeleton", "skeleton"]);
    expect(kinds({ ...base, laneKey: "matches", clipsEnabled: false, loading: true })).toHaveLength(4);
  });

  it("is empty after a failed read with nothing to show", () => {
    expect(buildLaneTiles({ ...base, failed: true })).toEqual([]);
  });

  it("Home with zero matches: CTA first highlight then the C-Z2 ghost", () => {
    expect(kinds({ ...base, matchCount: 0 })).toEqual(["cta:first_highlight", "ghost:first_highlight"]);
  });

  it("Home with matches but no reels (or an unknown count): CTA find a match then the C-L5 ghost", () => {
    expect(kinds({ ...base, matchCount: 4 })).toEqual(["cta:find_match", "ghost:next_highlight"]);
    expect(kinds({ ...base, matchCount: null })).toEqual(["cta:find_match", "ghost:next_highlight"]);
  });

  it("Matches with no reels: one ghost and two faint ghosts, copy by match count", () => {
    expect(kinds({ ...base, laneKey: "matches", matchCount: 0 })).toEqual([
      "ghost:first_highlight",
      "ghost:first_highlight:faint",
      "ghost:first_highlight:faint",
    ]);
    expect(kinds({ ...base, laneKey: "matches", matchCount: 2 })[0]).toBe("ghost:next_highlight");
  });

  it("orders building tiles before ready reels and never appends a ghost to building only", () => {
    expect(kinds({ ...base, building: [building("m-x")] })).toEqual(["building"]);
    const tiles = buildLaneTiles({ ...base, items: [reel("1"), reel("2"), reel("3")], building: [building("m-x")] });
    expect(tiles.map((t) => t.key)).toEqual(["building:m-x", "ready:1", "ready:2", "ready:3"]);
  });

  it.each([
    [1, true],
    [2, true],
    [3, false],
  ])("%p ready reels -> trailing C-L5 ghost: %p (owner Q7)", (n, ghost) => {
    const items = Array.from({ length: n }, (_, i) => reel(String(i)));
    const out = kinds({ ...base, laneKey: "matches", items });
    expect(out[out.length - 1] === "ghost:next_highlight").toBe(ghost);
  });

  it("Home caps at 10 ready tiles then see_all when more exist", () => {
    const items = Array.from({ length: 12 }, (_, i) => reel(String(i)));
    const out = kinds({ ...base, items });
    expect(out.filter((k) => k === "ready")).toHaveLength(10);
    expect(out[out.length - 1]).toBe("see_all");
    expect(kinds({ ...base, items: items.slice(0, 10), hasMore: true }).slice(-1)).toEqual(["see_all"]);
    expect(kinds({ ...base, items: items.slice(0, 10) })).not.toContain("see_all");
  });

  it("Matches never shows see_all", () => {
    const items = Array.from({ length: 12 }, (_, i) => reel(String(i)));
    expect(kinds({ ...base, laneKey: "matches", items, hasMore: true })).not.toContain("see_all");
  });

  it("keeps content on screen while refetching (loading with items)", () => {
    expect(kinds({ ...base, loading: true, items: [reel("1"), reel("2"), reel("3")] })).toEqual(["ready", "ready", "ready"]);
  });

  it("pager pages are the ready items only, in tile order", () => {
    const tiles = buildLaneTiles({ ...base, items: [reel("1"), reel("2")], building: [building("m-x")] });
    expect(ids(pagerItems(tiles))).toEqual(["1", "2"]);
  });
});

describe("claimSessionPulse", () => {
  beforeEach(() => __resetSessionPulses());
  it("pulses each reel once per session", () => {
    expect(claimSessionPulse("a")).toBe(true);
    expect(claimSessionPulse("a")).toBe(false);
    expect(claimSessionPulse("b")).toBe(true);
  });
});

describe("laneShowsRecordingHelper (C-L6 dedupe, spec 10.3)", () => {
  const { laneShowsRecordingHelper: shows, buildLaneTiles: build } = require("@/lib/highlight/reel-lane") as typeof import("@/lib/highlight/reel-lane");
  const base = { laneKey: "matches" as const, building: [], clipsEnabled: true, loading: false, hasMore: false };
  it("is true for the no-reels ghosts with matches, and for a short shelf", () => {
    expect(shows(build({ ...base, items: [], matchCount: 3 }))).toBe(true);
    const { reelItem } = require("../../support/reel-tile-fixtures");
    expect(shows(build({ ...base, items: [reelItem("a")] }))).toBe(true);
  });
  it("is false for zero matches (C-Z2 ghosts), three reels, skeletons and clips off", () => {
    const { reelItem } = require("../../support/reel-tile-fixtures");
    expect(shows(build({ ...base, items: [], matchCount: 0 }))).toBe(false);
    expect(shows(build({ ...base, items: [reelItem("a"), reelItem("b"), reelItem("c")] }))).toBe(false);
    expect(shows(build({ ...base, items: [], loading: true }))).toBe(false);
    expect(shows(build({ ...base, items: [], clipsEnabled: false }))).toBe(false);
  });
});

// ---- Home sources (home feed contract D6) ------------------------------------------

function pub(id: string, over: Partial<ReelItem> = {}): ReelItem {
  return reel(id, { source: "public", isOwn: false, matchId: `pm-${id}`, opponentName: "Dana", ...over });
}
function friend(id: string, over: Partial<ReelItem> = {}): ReelItem {
  return pub(id, { source: "friend", ...over });
}
function timed(id: string, over: Partial<ReelItem> = {}): ReelItem {
  return pub(id, { source: "timed", ...over });
}

/** `homeFeedOrder` with close exhausted (the common first page). */
function order(own: ReelItem[], close: ReelItem[], others: ReelItem[], wasUnseen?: (i: ReelItem) => boolean): ReelItem[] {
  return homeFeedOrder({ own, close, closeDone: true, others }, wasUnseen);
}

describe("homeFeedOrder (contract D6)", () => {
  it("own unseen, then close (friend and timed) newest first, then others and own seen newest first", () => {
    const own = [
      reel("o2", { unseen: true, readyAt: "2026-10-04T10:00:00Z" }),
      reel("o1", { unseen: true, readyAt: "2026-10-01T10:00:00Z" }),
      reel("o3", { readyAt: "2026-10-09T10:00:00Z" }),
    ];
    const close = [friend("f1", { readyAt: "2026-10-02T10:00:00Z" }), timed("t1", { readyAt: "2026-10-03T10:00:00Z" })];
    const others = [pub("p2", { readyAt: "2026-10-02T10:00:00Z" }), pub("p1", { readyAt: "2026-10-12T10:00:00Z" })];
    expect(ids(order(own, close, others))).toEqual(["o2", "o1", "t1", "f1", "p1", "o3", "p2"]);
  });

  it("a close reel older than an own seen reel and every other reel still comes first (tiers, not one sort)", () => {
    const own = [reel("o-seen", { readyAt: "2026-10-10T10:00:00Z" })];
    const close = [friend("f-old", { readyAt: "2026-01-01T10:00:00Z" })];
    const others = [pub("p-new", { readyAt: "2026-10-11T10:00:00Z" })];
    expect(ids(order(own, close, others))).toEqual(["f-old", "p-new", "o-seen"]);
  });

  it("keeps both reels of a match the viewer timed (dedupe by highlightId only, never by match)", () => {
    const close = [timed("t-win", { matchId: "TM", readyAt: "2026-10-05T10:00:00Z" }), timed("t-loss", { matchId: "TM", readyAt: "2026-10-05T10:00:01Z" })];
    expect(ids(order([reel("o1", { unseen: true })], close, []))).toEqual(["o1", "t-loss", "t-win"]);
  });

  it("two other reels of one match are both kept too", () => {
    expect(ids(order([], [], [pub("a", { matchId: "M" }), pub("b", { matchId: "M" })]))).toEqual(["b", "a"]);
  });

  it("de-duplicates by highlightId: own wins over close, close over others", () => {
    const merged = order([reel("x")], [friend("x"), friend("y")], [pub("y"), pub("z")]);
    expect(ids(merged).sort()).toEqual(["x", "y", "z"]);
    expect(merged.find((i) => i.highlightId === "x")?.source).toBe("own");
    expect(merged.find((i) => i.highlightId === "y")?.source).toBe("friend");
  });

  it("an own reel of a match beside another athlete's reel of the same match: both show (no match dedupe)", () => {
    const merged = order([reel("mine", { matchId: "M" })], [], [pub("theirs", { matchId: "M" })]);
    expect(ids(merged).sort()).toEqual(["mine", "theirs"]);
  });

  it("while close still has pages, tier 3 (others and own seen) is held back", () => {
    const own = [reel("o-unseen", { unseen: true }), reel("o-seen")];
    const res = homeFeedOrder({ own, close: [friend("f1")], closeDone: false, others: [pub("p1")] });
    expect(ids(res)).toEqual(["o-unseen", "f1"]);
  });

  it("M2: marking a reel seen (unseen flips) never moves its tile when the entry state is remembered", () => {
    const entry = new Map([["o1", true], ["o2", false]]);
    const before = [reel("o1", { unseen: true, readyAt: "2026-10-01T10:00:00Z" }), reel("o2", { readyAt: "2026-10-03T10:00:00Z" })];
    const others = [pub("p1", { readyAt: "2026-10-05T10:00:00Z" })];
    const close = [friend("f1", { readyAt: "2026-09-01T10:00:00Z" })];
    const wasUnseen = (i: ReelItem) => entry.get(i.highlightId) ?? i.unseen;
    const first = ids(order(before, close, others, wasUnseen));
    expect(first).toEqual(["o1", "f1", "p1", "o2"]);
    const watched = [{ ...before[0], unseen: false }, before[1]];
    expect(ids(order(watched, close, others, wasUnseen))).toEqual(first);
    // Without the remembered state the watched reel would drop behind the close and newer reels.
    expect(ids(order(watched, close, others))).toEqual(["f1", "p1", "o1", "o2"]);
  });

  it("a seen reel that arrived in front of an unseen one never lets another tile jump ahead of the unseen reel (PA-2)", () => {
    const own = [
      reel("n-seen", { readyAt: "2026-10-06T10:00:00Z" }),
      reel("a-unseen", { unseen: true, readyAt: "2026-10-01T10:00:00Z" }),
      reel("b", { readyAt: "2026-09-30T10:00:00Z" }),
    ];
    expect(ids(order(own, [friend("f")], [pub("p", { readyAt: "2026-10-03T10:00:00Z" })]))).toEqual(["n-seen", "a-unseen", "f", "p", "b"]);
  });

  it("own reels always keep the own lane's relative order", () => {
    const own = [reel("o-old", { readyAt: "2026-10-01T10:00:00Z" }), reel("o-new", { readyAt: "2026-10-05T10:00:00Z" })];
    const merged = ids(order(own, [friend("f")], [pub("p", { readyAt: "2026-10-03T10:00:00Z" })]));
    expect(merged.filter((id) => id.startsWith("o"))).toEqual(["o-old", "o-new"]);
  });

  it("with no close or other reel, returns the own list itself (Home without the public feed is today's lane)", () => {
    const own = [reel("o-old", { readyAt: "2026-10-01T10:00:00Z" }), reel("o-new", { readyAt: "2026-10-05T10:00:00Z" })];
    expect(order(own, [], [])).toBe(own);
    expect(homeFeedOrder({ own, close: [], closeDone: false, others: [] })).toBe(own);
    expect(order(own, [friend("o-old")], [])).toBe(own);
  });

  it("ties on readyAt break by highlightId descending", () => {
    const at = "2026-10-06T10:00:00.123456+00:00";
    expect(ids(order([reel("b", { readyAt: at })], [], [pub("c", { readyAt: at }), pub("a", { readyAt: at })]))).toEqual(["c", "b", "a"]);
  });

  it("compares microsecond instants (not string order across offsets)", () => {
    const own = [reel("o", { readyAt: "2026-10-06T10:00:00.000001+00:00" })];
    const later = [pub("p", { readyAt: "2026-10-06T06:00:00.5-04:00" })];
    expect(ids(order(own, [], later))).toEqual(["p", "o"]);
    expect(newestFirst(own[0], later[0])).toBeGreaterThan(0);
  });

  it("an own loser reel still shows for its owner beside other athletes' reels", () => {
    expect(ids(order([reel("my-loss", { readyAt: "2026-10-01T10:00:00Z" })], [], [pub("p1")]))).toContain("my-loss");
  });
});

describe("reelHiddenByBlock", () => {
  const blocked = (id: string) => id === "x";
  it("hides a non-own reel whose subject OR opponent is blocked, never an own reel", () => {
    expect(reelHiddenByBlock(pub("a", { subjectAthleteId: "x", opponentAthleteId: "y" }), blocked)).toBe(true);
    expect(reelHiddenByBlock(pub("a", { subjectAthleteId: "y", opponentAthleteId: "x" }), blocked)).toBe(true);
    expect(reelHiddenByBlock(timed("a", { subjectAthleteId: "y", opponentAthleteId: "z" }), blocked)).toBe(false);
    expect(reelHiddenByBlock(reel("a", { subjectAthleteId: "x" }), blocked)).toBe(false);
  });
});

describe("buildLaneTiles on Home with the public feed (contract D2, D6)", () => {
  const home = (over: Partial<LaneTileInputs>): ReturnType<typeof buildLaneTiles> =>
    buildLaneTiles({ laneKey: "home", items: [], building: [], clipsEnabled: true, loading: false, hasMore: false, matchCount: 3, ...over });
  const kinds = (tiles: ReturnType<typeof buildLaneTiles>) => tiles.map((t) => (t.kind === "ready" ? `ready:${t.item.highlightId}` : t.kind === "cta" ? `cta:${t.variant}` : t.kind));

  it("PA-6: no own reel and nothing building: today's CTA then the public reels, no ghost, no See all", () => {
    expect(kinds(home({ items: [pub("p1"), pub("p2")] }))).toEqual(["cta:find_match", "ready:p1", "ready:p2"]);
    expect(kinds(home({ items: [pub("p1")], matchCount: 0 }))).toEqual(["cta:first_highlight", "ready:p1"]);
    expect(kinds(home({ items: [pub("p1")], hasMore: true }))).toEqual(["cta:find_match", "ready:p1"]);
  });

  it("PA-6: no own reel and more than 10 public reels: CTA plus the first 10 only", () => {
    const many = Array.from({ length: 12 }, (_, i) => pub(`p${i}`));
    const tiles = home({ items: many });
    expect(tiles[0].kind).toBe("cta");
    expect(tiles.filter((t) => t.kind === "ready")).toHaveLength(10);
  });

  it("a building own reel with public items: building first, then the ready items, no CTA", () => {
    const tiles = home({ items: [pub("p1"), pub("p2"), pub("p3")], building: [building("mb")] });
    expect(kinds(tiles)).toEqual(["building", "ready:p1", "ready:p2", "ready:p3"]);
  });

  it("F2: at most 10 ready tiles; a longer merged list with 10 or fewer own reels shows no See all", () => {
    const items = [reel("o1"), ...Array.from({ length: 10 }, (_, i) => pub(`p${i}`))];
    const tiles = home({ items });
    expect(tiles.filter((t) => t.kind === "ready")).toHaveLength(10);
    expect(tiles.some((t) => t.kind === "see_all")).toBe(false);
  });

  it("F2: See all when OWN reels have more: more own pages, or more than 10 own items", () => {
    expect(kinds(home({ items: [reel("o1"), pub("p1")], hasMore: true }))).toEqual(["ready:o1", "ready:p1", "see_all"]);
    const elevenOwn = Array.from({ length: 11 }, (_, i) => reel(`o${i}`));
    expect(kinds(home({ items: [pub("p"), ...elevenOwn] })).at(-1)).toBe("see_all");
  });

  it("Q7 ghost: a merged list of 1 or 2 with no source having more gets one ghost; 3 gets none", () => {
    expect(kinds(home({ items: [reel("o1"), pub("p1")] }))).toEqual(["ready:o1", "ready:p1", "ghost"]);
    expect(kinds(home({ items: [reel("o1"), pub("p1"), pub("p2")] }))).toEqual(["ready:o1", "ready:p1", "ready:p2"]);
  });

  it("no public items: Home is unchanged (own-only CTA and ghost, skeletons)", () => {
    expect(kinds(home({}))).toEqual(["cta:find_match", "ghost"]);
    expect(kinds(home({ loading: true })).every((k) => k === "skeleton")).toBe(true);
    expect(kinds(home({ items: [reel("o1")] }))).toEqual(["ready:o1", "ghost"]);
  });

  it("D2: own tiles chip YOU only when a visible tile is another athlete's", () => {
    const chips = (tiles: ReturnType<typeof buildLaneTiles>) => tiles.flatMap((t) => (t.kind === "ready" ? [`${t.item.highlightId}:${t.ownChip === true}`] : []));
    expect(chips(home({ items: [reel("o1"), friend("f1")] }))).toEqual(["o1:true", "f1:false"]);
    expect(chips(home({ items: [reel("o1"), reel("o2")] }))).toEqual(["o1:false", "o2:false"]);
    // Only the visible 10 count: an 11th other reel past the cut does not chip the own tiles.
    const tenOwn = Array.from({ length: 10 }, (_, i) => reel(`o${i}`));
    expect(chips(home({ items: [...tenOwn, pub("p")] })).every((c) => c.endsWith(":false"))).toBe(true);
  });

  it("the Matches lane never chips YOU", () => {
    const tiles = buildLaneTiles({ laneKey: "matches", items: [reel("o1"), pub("p1")], building: [], clipsEnabled: true, loading: false, hasMore: false });
    expect(tiles.some((t) => t.kind === "ready" && t.ownChip)).toBe(false);
  });

  it("the Matches lane never takes the public CTA branch", () => {
    const tiles = buildLaneTiles({ laneKey: "matches", items: [pub("p1")], building: [], clipsEnabled: true, loading: false, hasMore: false });
    expect(tiles.some((t) => t.kind === "cta")).toBe(false);
  });
});

describe("buildLaneTiles on an athlete profile's wall (PFA M-1)", () => {
  const wall = (over: Partial<LaneTileInputs>) =>
    buildLaneTiles({ laneKey: "profile", items: [], building: [], clipsEnabled: true, loading: false, hasMore: false, matchCount: 0, ...over });

  it("ready reels only: no building tiles, CTA, ghosts, See all or YOU chip", () => {
    const tiles = wall({ items: [pub("p1"), pub("p2")], building: [building("m-x")], hasMore: true });
    expect(tiles.map((t) => t.kind)).toEqual(["ready", "ready"]);
    expect(tiles.some((t) => t.kind === "ready" && t.ownChip)).toBe(false);
  });

  it("more than 10 reels are all kept (no Home cap, no See all)", () => {
    const items = Array.from({ length: 14 }, (_, i) => pub(`p${i}`));
    expect(wall({ items, hasMore: true })).toHaveLength(14);
  });

  it("no reels: no tiles (the wall draws its own empty state)", () => {
    expect(wall({})).toEqual([]);
    expect(wall({ matchCount: 3 })).toEqual([]);
  });

  it("keeps the shared loading and off rules", () => {
    expect(wall({ loading: true }).every((t) => t.kind === "skeleton")).toBe(true);
    expect(wall({ clipsEnabled: false, items: [pub("p1")] })).toEqual([]);
  });
});
