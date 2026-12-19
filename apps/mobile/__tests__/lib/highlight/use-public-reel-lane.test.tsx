/**
 * usePublicReelLane (home feed contract D6): one slice (`close` or `others`)
 * of the public feed. Fail closed on the flags (no RPC call), the first
 * page and its cursor, the relation mapped to the tile source, one 900 s poster
 * batch with the 12-minute re-sign, the block filter on subject AND
 * opponent, a silent failure, the server kill switch and sign-out.
 */
import { act, renderHook } from "@testing-library/react-native";

const mockFocus: (() => void)[] = [];
jest.mock("expo-router", () => ({
  useFocusEffect: (cb: () => void) => {
    const R = require("react");
    R.useEffect(() => {
      mockFocus.push(cb);
      cb();
    }, [cb]);
  },
}));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
let mockExits = 0;
jest.mock("@/lib/arena/arena-store", () => ({ useMatchExitCount: () => mockExits }));

const mockSign = jest.fn();
jest.mock("@jits/shared/api/poster-signing", () => ({
  signPosterKeys: (...a: unknown[]) => mockSign(...a),
}));
const mockGetFlags = jest.fn();
const mockGetPublic = jest.fn();
jest.mock("@jits/shared/api/highlight-share", () => ({
  getHighlightFlags: (...a: unknown[]) => mockGetFlags(...a),
  getPublicHighlights: (...a: unknown[]) => mockGetPublic(...a),
}));

import {
  __setPublicReadThrottleForTests,
  fetchPublicPage,
  isPublicSeenLocally,
  markPublicSeenLocally,
  PUBLIC_RESIGN_AFTER_MS,
  PUBLIC_SIGN_TTL_S,
  subscribePublicSeen,
  usePublicReelLane,
} from "@/lib/highlight/use-public-reel-lane";
import { notifyHighlightsChanged, resetHighlightStore } from "@/lib/highlight/highlight-store";
import { useHighlightFlags } from "@/lib/highlight/use-highlight-flags";

/** The lane as Home mounts it: one flag read decides `enabled`. */
function useLane(athleteId: string | undefined, circle: "close" | "others") {
  const f = useHighlightFlags();
  return usePublicReelLane(athleteId, circle, f.publicEnabled && f.clipsEnabled);
}
import { __resetBlocksForTests } from "@/lib/moderation/block-store";

const FLAGS = (over: Record<string, boolean> = {}) => ({
  ok: true,
  data: { clipsEnabled: true, shareEnabled: true, publicEnabled: true, ...over },
});

function pub(id: string, over: Record<string, unknown> = {}) {
  return {
    highlightId: id,
    matchId: `pm-${id}`,
    matchVideoId: `pv-${id}`,
    version: 1,
    durationS: 22,
    storagePath: `${id}.mp4`,
    posterPath: `${id}.jpg`,
    readyAt: "2026-10-23T10:00:00.123456+00:00",
    playedAt: "2026-10-23T09:00:00Z",
    matchType: "ranked",
    subject: { athleteId: `w-${id}`, displayName: "Dana Okafor", instagramHandle: null },
    opponent: { athleteId: `l-${id}`, displayName: "Sam Lee" },
    scope: "match",
    sourceVideoIds: null,
    audioMode: null,
    relation: "other",
    ...over,
  };
}

function page(items: unknown[], over: Record<string, unknown> = {}) {
  return { ok: true, data: { enabled: true, items, nextBefore: null, nextBeforeId: null, ...over } };
}

async function settle() {
  await act(async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });
}

let now = 1_800_000_000_000;

beforeEach(() => {
  resetHighlightStore();
  __setPublicReadThrottleForTests(0);
  __resetBlocksForTests();
  jest.clearAllMocks();
  mockFocus.length = 0;
  mockExits = 0;
  now = 1_800_000_000_000;
  jest.spyOn(Date, "now").mockImplementation(() => now);
  mockSign.mockImplementation(async (_c: unknown, keys: string[]) => keys.map((k) => `https://signed/${k}`));
  mockGetFlags.mockResolvedValue(FLAGS());
  mockGetPublic.mockResolvedValue(page([pub("p1"), pub("p2")]));
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("usePublicReelLane: fail closed", () => {
  it("makes no RPC call before the flag read lands, and returns nothing", async () => {
    mockGetFlags.mockReturnValue(new Promise(() => undefined));
    const { result } = renderHook(() => useLane("ath-1", "others"));
    await settle();
    expect(mockGetPublic).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ items: [], hasMore: false, loading: false });
  });

  it.each([
    ["public off", FLAGS({ publicEnabled: false })],
    ["clips off", FLAGS({ clipsEnabled: false })],
    ["an older backend (no key)", { ok: true, data: { clipsEnabled: true, shareEnabled: true } }],
    ["a failed flag read", { ok: false, error: { code: "UNKNOWN", message: "x" } }],
  ])("%s: no call, nothing shown, even on focus and a forced refresh", async (_label, flags) => {
    mockGetFlags.mockResolvedValue(flags);
    const { result } = renderHook(() => useLane("ath-1", "others"));
    await settle();
    act(() => {
      mockFocus.forEach((cb) => cb());
      result.current.refetch(true);
      notifyHighlightsChanged();
    });
    await settle();
    expect(mockGetPublic).not.toHaveBeenCalled();
    expect(result.current.items).toEqual([]);
  });

  it("does nothing without an athlete", async () => {
    renderHook(() => useLane(undefined, "others"));
    await settle();
    expect(mockGetPublic).not.toHaveBeenCalled();
  });
});

describe("usePublicReelLane: reads", () => {
  it("with the flag on reads the first page (limit 10) and maps public items", async () => {
    const { result } = renderHook(() => useLane("ath-1", "others"));
    await settle();
    expect(mockGetPublic).toHaveBeenCalledWith({}, { circle: "others", limit: 10 });
    expect(result.current.items.map((i) => i.highlightId)).toEqual(["p1", "p2"]);
    expect(result.current.items[0]).toMatchObject({
      source: "public",
      isOwn: false,
      unseen: false,
      posterUrl: "https://signed/p1.jpg",
      subjectAthleteId: "w-p1",
      opponentAthleteId: "l-p1",
    });
    expect(result.current).toMatchObject({ hasMore: false, cursor: null, loading: false });
  });

  it("keeps the server cursor verbatim and reports more", async () => {
    mockGetPublic.mockResolvedValue(page([pub("p1")], { nextBefore: "2026-10-23T10:00:00.123456+00:00", nextBeforeId: "p1" }));
    const { result } = renderHook(() => useLane("ath-1", "others"));
    await settle();
    expect(result.current.hasMore).toBe(true);
    expect(result.current.cursor).toEqual({ before: "2026-10-23T10:00:00.123456+00:00", beforeId: "p1" });
  });

  it("fetchPublicPage passes the cursor back verbatim and signs that page's posters", async () => {
    mockGetPublic.mockResolvedValue(page([pub("p3")]));
    const res = await fetchPublicPage({ before: "2026-10-23T10:00:00.123456+00:00", beforeId: "p2" }, "others", 10, "ath-1");
    expect(mockGetPublic).toHaveBeenCalledWith({}, { circle: "others", limit: 10, before: "2026-10-23T10:00:00.123456+00:00", beforeId: "p2" });
    expect(res?.items.map((i) => i.highlightId)).toEqual(["p3"]);
    expect(res?.cursor).toBeNull();
  });

  it("fetchPublicPage: null on a failed read, an empty last page with the flag off server side", async () => {
    mockGetPublic.mockResolvedValueOnce({ ok: false, error: { code: "UNKNOWN", message: "x" } });
    expect(await fetchPublicPage({ before: "t", beforeId: null }, "others")).toBeNull();
    mockGetPublic.mockResolvedValueOnce(page([], { enabled: false }));
    expect(await fetchPublicPage({ before: "t", beforeId: null }, "others")).toEqual({ items: [], cursor: null });
  });

  it("signs every poster of a read in ONE batch, with the 900 s TTL", async () => {
    renderHook(() => useLane("ath-1", "others"));
    await settle();
    expect(PUBLIC_SIGN_TTL_S).toBe(900);
    expect(mockSign).toHaveBeenCalledTimes(1);
    expect(mockSign).toHaveBeenCalledWith({}, ["p1.jpg", "p2.jpg"], 900);
  });

  it("re-signs a kept poster only once it is 12 minutes old", async () => {
    const { result } = renderHook(() => useLane("ath-1", "others"));
    await settle();
    expect(mockSign).toHaveBeenCalledTimes(1);
    now += PUBLIC_RESIGN_AFTER_MS - 1;
    act(() => result.current.refetch(true));
    await settle();
    expect(mockSign).toHaveBeenCalledTimes(1);
    now += 1;
    expect(PUBLIC_RESIGN_AFTER_MS).toBe(12 * 60_000);
    mockSign.mockImplementation(async (_c: unknown, keys: string[]) => keys.map((k) => `https://resigned/${k}`));
    act(() => result.current.refetch(true));
    await settle();
    expect(mockSign).toHaveBeenCalledTimes(2);
    expect(mockSign).toHaveBeenLastCalledWith({}, ["p1.jpg", "p2.jpg"], 900);
    expect(result.current.items[0].posterUrl).toBe("https://resigned/p1.jpg");
  });

  it("re-reads on focus, on match exit and (forced) on notifyHighlightsChanged", async () => {
    const { rerender } = renderHook(() => useLane("ath-1", "others"));
    await settle();
    const base = mockGetPublic.mock.calls.length;
    act(() => mockFocus[mockFocus.length - 1]());
    await settle();
    mockExits += 1;
    rerender({});
    await settle();
    act(() => notifyHighlightsChanged());
    await settle();
    expect(mockGetPublic.mock.calls.length).toBe(base + 3);
  });
});

describe("usePublicReelLane: circles and relations", () => {
  it("reads each slice with its own p_circle and keeps them apart", async () => {
    mockGetPublic.mockImplementation(async (_c: unknown, opts: { circle: string }) =>
      opts.circle === "close" ? page([pub("f1", { relation: "friend" }), pub("t1", { relation: "timed_by_you" })]) : page([pub("x1")]),
    );
    const close = renderHook(() => useLane("ath-1", "close"));
    const others = renderHook(() => useLane("ath-1", "others"));
    await settle();
    expect(mockGetPublic).toHaveBeenCalledWith({}, { circle: "close", limit: 10 });
    expect(mockGetPublic).toHaveBeenCalledWith({}, { circle: "others", limit: 10 });
    expect(close.result.current.items.map((i) => [i.highlightId, i.source])).toEqual([
      ["f1", "friend"],
      ["t1", "timed"],
    ]);
    expect(others.result.current.items.map((i) => [i.highlightId, i.source])).toEqual([["x1", "public"]]);
  });

  it("maps a timed loss reel like any other (never yours, never unseen, plays from the item)", async () => {
    mockGetPublic.mockResolvedValue(page([pub("t-loss", { relation: "timed_by_you", outcome: "loss" })]));
    const { result } = renderHook(() => useLane("ath-1", "close"));
    await settle();
    expect(result.current.items[0]).toMatchObject({ source: "timed", isOwn: false, unseen: false, playback: { storagePath: "t-loss.mp4" } });
  });

  it("the RPC missing on the backend (the wrapper's disabled result) shows nothing and has no more", async () => {
    mockGetPublic.mockResolvedValue(page([], { enabled: false }));
    const { result } = renderHook(() => useLane("ath-1", "close"));
    await settle();
    expect(result.current).toMatchObject({ items: [], hasMore: false, cursor: null });
  });
});

describe("usePublicReelLane: blocks, failures, kill switch, sign-out", () => {
  it("PA-7: hides a reel whose subject OR opponent is in a block with me, at once, with no re-read", async () => {
    mockGetPublic.mockResolvedValue(page([pub("p1"), pub("p2"), pub("p3")]));
    const { result } = renderHook(() => useLane("ath-1", "others"));
    await settle();
    const calls = mockGetPublic.mock.calls.length;
    act(() => __resetBlocksForTests({ athleteId: "ath-1", ids: new Set(["w-p1", "l-p3"]) }));
    expect(result.current.items.map((i) => i.highlightId)).toEqual(["p2"]);
    expect(mockGetPublic.mock.calls.length).toBe(calls);
  });

  it("a failed first read is silent and shows nothing, but counts as answered", async () => {
    mockGetPublic.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "offline" } });
    const { result } = renderHook(() => useLane("ath-1", "others"));
    await settle();
    expect(result.current).toMatchObject({ items: [], hasMore: false, loading: false, answered: true });
  });

  it("is not answered while its first read is in flight, answered once a page lands", async () => {
    let resolve: (v: unknown) => void = () => undefined;
    mockGetPublic.mockImplementationOnce(() => new Promise((r) => (resolve = r)));
    const { result } = renderHook(() => useLane("ath-1", "close"));
    await settle();
    expect(result.current.answered).toBe(false);
    await act(async () => resolve(page([pub("p1")])));
    await settle();
    expect(result.current.answered).toBe(true);
  });

  it("enabled false is off: answered, nothing shown, no call", async () => {
    const { result } = renderHook(() => usePublicReelLane("ath-1", "close", false));
    await settle();
    expect(mockGetPublic).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ items: [], answered: true });
  });

  it("a failed re-read keeps what is on screen; a throw is silent too", async () => {
    const { result } = renderHook(() => useLane("ath-1", "others"));
    await settle();
    mockGetPublic.mockResolvedValueOnce({ ok: false, error: { code: "UNKNOWN", message: "offline" } });
    act(() => result.current.refetch(true));
    await settle();
    expect(result.current.items.map((i) => i.highlightId)).toEqual(["p1", "p2"]);
    mockGetPublic.mockRejectedValueOnce(new Error("boom"));
    act(() => result.current.refetch(true));
    await settle();
    expect(result.current.items).toHaveLength(2);
  });

  it("the server answering enabled false (the kill switch) clears the lane", async () => {
    const { result } = renderHook(() => useLane("ath-1", "others"));
    await settle();
    mockGetPublic.mockResolvedValue(page([], { enabled: false }));
    act(() => result.current.refetch(true));
    await settle();
    expect(result.current.items).toEqual([]);
  });

  it("sign-out (resetHighlightStore) forgets the lane: nothing shows", async () => {
    const { result } = renderHook(() => useLane("ath-1", "others"));
    await settle();
    expect(result.current.items).toHaveLength(2);
    act(() => resetHighlightStore());
    await settle();
    expect(result.current.items).toEqual([]);
  });

  it("m6: a sign-out while a read and its poster signing are in flight writes nothing and caches no poster", async () => {
    let resolveSign: (v: string[]) => void = () => undefined;
    mockSign.mockImplementationOnce(() => new Promise((r) => (resolveSign = r)));
    const { result } = renderHook(() => useLane("ath-1", "others"));
    await settle();
    expect(mockSign).toHaveBeenCalledTimes(1);
    act(() => resetHighlightStore());
    await act(async () => resolveSign(["https://old-account/p1.jpg", "https://old-account/p2.jpg"]));
    await settle();
    expect(result.current.items).toEqual([]);
    // Nothing of the old account was cached: the next account's read signs afresh.
    mockSign.mockClear();
    mockGetPublic.mockResolvedValue(page([pub("p1")]));
    const res = await fetchPublicPage({ before: "t", beforeId: null }, "others", 10, "ath-2");
    expect(mockSign).toHaveBeenCalledWith({}, ["p1.jpg"], 900);
    expect(res?.items[0].posterUrl).toBe("https://signed/p1.jpg");
  });

  it("m6: a later page read that a sign-out overtook returns nothing", async () => {
    let resolveRead: (v: unknown) => void = () => undefined;
    mockGetPublic.mockImplementationOnce(() => new Promise((r) => (resolveRead = r)));
    const pending = fetchPublicPage({ before: "t", beforeId: null }, "others", 10, "ath-1");
    resetHighlightStore();
    resolveRead(page([pub("p9")]));
    expect(await pending).toBeNull();
  });
});

describe("usePublicReelLane: seen state for public reels (specs/matches-tab 8.9, jits-19w7.2)", () => {
  it("draws the ring from the feed's unseen key, and markPublicSeenLocally clears it in every slice at once", async () => {
    mockGetPublic.mockResolvedValue(page([pub("p1", { unseen: true }), pub("p2", { unseen: true })]));
    const close = renderHook(() => useLane("ath-1", "close"));
    const others = renderHook(() => useLane("ath-1", "others"));
    await settle();
    expect(close.result.current.items.map((i) => i.unseen)).toEqual([true, true]);
    act(() => markPublicSeenLocally("p1"));
    expect(close.result.current.items.map((i) => i.unseen)).toEqual([false, true]);
    expect(others.result.current.items.map((i) => i.unseen)).toEqual([false, true]);
    // Order never changes: only the ring goes.
    expect(close.result.current.items.map((i) => i.highlightId)).toEqual(["p1", "p2"]);
  });

  it("the ring stays off across a re-read that still says unseen (a backend without jr_be-iirf, or a racing read)", async () => {
    mockGetPublic.mockResolvedValue(page([pub("p1", { unseen: true })]));
    const { result } = renderHook(() => useLane("ath-1", "others"));
    await settle();
    act(() => markPublicSeenLocally("p1"));
    act(() => notifyHighlightsChanged());
    await settle();
    expect(result.current.items[0].unseen).toBe(false);
  });

  it("a re-render (a new version) brings the ring back; a reel the lanes do not hold is remembered by its version", async () => {
    markPublicSeenLocally("p1", 1);
    mockGetPublic.mockResolvedValue(page([pub("p1", { unseen: true, version: 2 })]));
    const { result } = renderHook(() => useLane("ath-1", "others"));
    await settle();
    expect(result.current.items[0].unseen).toBe(true);
    markPublicSeenLocally("p1", 2);
    act(() => notifyHighlightsChanged());
    await settle();
    expect(result.current.items[0].unseen).toBe(false);
  });

  it("sign-out forgets the local seen marks", async () => {
    markPublicSeenLocally("p1", 1);
    resetHighlightStore();
    mockGetPublic.mockResolvedValue(page([pub("p1", { unseen: true })]));
    const { result } = renderHook(() => useLane("ath-1", "others"));
    await settle();
    expect(result.current.items[0].unseen).toBe(true);
  });
});

describe("local seen read and subscribe (PFA M-1: the athlete profile wall)", () => {
  it("isPublicSeenLocally reads the session's seen set per render", () => {
    expect(isPublicSeenLocally("w1", 1)).toBe(false);
    markPublicSeenLocally("w1", 1);
    expect(isPublicSeenLocally("w1", 1)).toBe(true);
    expect(isPublicSeenLocally("w1", 2)).toBe(false);
    expect(isPublicSeenLocally("w1", null)).toBe(false);
  });

  it("subscribers hear a NEW local mark and sign-out, not a repeat; unsubscribe stops it", () => {
    const heard = jest.fn();
    const off = subscribePublicSeen(heard);
    markPublicSeenLocally("w2", 1);
    expect(heard).toHaveBeenCalledTimes(1);
    markPublicSeenLocally("w2", 1);
    expect(heard).toHaveBeenCalledTimes(1);
    resetHighlightStore();
    expect(heard).toHaveBeenCalledTimes(2);
    expect(isPublicSeenLocally("w2", 1)).toBe(false);
    off();
    markPublicSeenLocally("w3", 1);
    expect(heard).toHaveBeenCalledTimes(2);
  });
});
