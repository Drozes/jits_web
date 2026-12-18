/**
 * useAthleteReels (PFA M-1, contract 6): an athlete profile's reel wall.
 * Fail closed on the flags, the server's `enabled:false`, your own profile
 * and a failed read; pages of 12 with a single in-flight loadMore; the
 * viewer's loadMore (leftovers first, then pages, [] when exhausted, rejects
 * on a failed read); the focus re-read that clears a watched ring, with the
 * second read after the viewer closes; the block filter; sign-out.
 */
import { act, renderHook } from "@testing-library/react-native";

const mockFocus: (() => void | (() => void))[] = [];
jest.mock("expo-router", () => ({
  useFocusEffect: (cb: () => void | (() => void)) => {
    const R = require("react");
    R.useEffect(() => {
      mockFocus.push(cb);
      return cb();
    }, [cb]);
  },
}));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));

const mockSign = jest.fn();
jest.mock("@jits/shared/api/poster-signing", () => ({
  signPosterKeys: (...a: unknown[]) => mockSign(...a),
}));
const mockGetFlags = jest.fn();
const mockGetWall = jest.fn();
jest.mock("@jits/shared/api/highlight-share", () => ({
  getHighlightFlags: (...a: unknown[]) => mockGetFlags(...a),
  getAthletePublicHighlights: (...a: unknown[]) => mockGetWall(...a),
}));

import {
  appendReels,
  PROFILE_PAGE_SIZE,
  reloadLimit,
  resetAthleteReels,
  SEEN_SETTLE_MS,
  useAthleteReels,
} from "@/lib/athlete/use-athlete-reels";
import { __resetBlocksForTests } from "@/lib/moderation/block-store";
import { resetHighlightStore } from "@/lib/highlight/highlight-store";
import type { ReelItem } from "@/lib/highlight/reel-types";

const FLAGS = (publicEnabled = true) => ({ ok: true, data: { clipsEnabled: true, shareEnabled: true, publicEnabled } });

function pub(id: string, over: Record<string, unknown> = {}) {
  return {
    highlightId: id,
    matchId: `m-${id}`,
    matchVideoId: `v-${id}`,
    version: 1,
    durationS: 21,
    storagePath: `${id}.mp4`,
    posterPath: `${id}.jpg`,
    readyAt: "2026-12-14T10:00:00Z",
    playedAt: "2026-12-14T09:00:00Z",
    matchType: "ranked",
    subject: { athleteId: "rival", displayName: "Dana Okafor", instagramHandle: null, profilePhotoUrl: null },
    opponent: { athleteId: `opp-${id}`, displayName: `Opp ${id}`, profilePhotoUrl: null },
    scope: "match",
    sourceVideoIds: null,
    audioMode: null,
    relation: "other",
    unseen: false,
    ...over,
  };
}

function page(ids: string[], next: string | null, over: Record<string, unknown> = {}) {
  return {
    ok: true,
    data: { enabled: true, total: 30, items: ids.map((id) => pub(id)), nextBefore: next, nextBeforeId: next ? `id-${next}` : null, ...over },
  };
}

const ids = (n: number, from = 0) => Array.from({ length: n }, (_, i) => `r${from + i}`);

async function settle() {
  await act(async () => {
    for (let i = 0; i < 12; i++) await Promise.resolve();
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockFocus.length = 0;
  resetAthleteReels();
  resetHighlightStore();
  __resetBlocksForTests({ athleteId: "me", loaded: true, settled: true });
  mockGetFlags.mockResolvedValue(FLAGS());
  mockSign.mockImplementation((_c: unknown, keys: string[]) => Promise.resolve(keys.map((k) => `https://signed/${k}`)));
});

describe("useAthleteReels: visibility", () => {
  it("your own profile (active false): off, nothing read", async () => {
    const { result } = renderHook(() => useAthleteReels("me", "me", false));
    await settle();
    expect(result.current.phase).toBe("off");
    expect(mockGetFlags).not.toHaveBeenCalled();
    expect(mockGetWall).not.toHaveBeenCalled();
  });

  it("public highlights flag off: off, the wall RPC is never called", async () => {
    mockGetFlags.mockResolvedValue(FLAGS(false));
    const { result } = renderHook(() => useAthleteReels("rival", "me", true));
    await settle();
    expect(result.current.phase).toBe("off");
    expect(mockGetWall).not.toHaveBeenCalled();
  });

  it("a failed flag read fails closed", async () => {
    mockGetFlags.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } });
    const { result } = renderHook(() => useAthleteReels("rival", "me", true));
    await settle();
    expect(result.current.phase).toBe("off");
  });

  it("the server answers enabled:false: off", async () => {
    mockGetWall.mockResolvedValue({ ok: true, data: { enabled: false, total: 0, items: [], nextBefore: null, nextBeforeId: null } });
    const { result } = renderHook(() => useAthleteReels("rival", "me", true));
    await settle();
    expect(result.current.phase).toBe("off");
  });

  it("a failed first read: error (the tab stays hidden)", async () => {
    mockGetWall.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } });
    const { result } = renderHook(() => useAthleteReels("rival", "me", true));
    expect(result.current.phase).toBe("loading");
    await settle();
    expect(result.current.phase).toBe("error");
  });

  it("an empty wall is ready with no reels (the empty state)", async () => {
    mockGetWall.mockResolvedValue(page([], null, { total: 0 }));
    const { result } = renderHook(() => useAthleteReels("rival", "me", true));
    await settle();
    expect(result.current.phase).toBe("ready");
    expect(result.current.reels).toEqual([]);
    expect(result.current.hasMore).toBe(false);
  });
});

describe("useAthleteReels: the first page", () => {
  it("reads 12, signs the posters, maps to lane items with the opponent's name for the caption", async () => {
    mockGetWall.mockResolvedValue(page(ids(12), "t1"));
    const { result } = renderHook(() => useAthleteReels("rival", "me", true));
    await settle();
    expect(mockGetWall).toHaveBeenCalledWith({}, "rival", { limit: PROFILE_PAGE_SIZE, before: null, beforeId: null });
    expect(result.current.phase).toBe("ready");
    expect(result.current.total).toBe(30);
    expect(result.current.reels).toHaveLength(12);
    const first = result.current.reels[0];
    expect(first.opponentName).toBe("Opp r0");
    expect(first.item.isOwn).toBe(false);
    expect(first.item.opponentName).toBe("Dana Okafor");
    expect(first.item.posterUrl).toBe("https://signed/r0.jpg");
    expect(result.current.items.map((i) => i.highlightId)).toEqual(ids(12));
    expect(result.current.hasMore).toBe(true);
  });

  it("leaves out a reel whose opponent is in a block with me", async () => {
    mockGetWall.mockResolvedValue(page(["a", "b"], null));
    __resetBlocksForTests({ athleteId: "me", loaded: true, settled: true, ids: new Set(["opp-b"]) });
    const { result } = renderHook(() => useAthleteReels("rival", "me", true));
    await settle();
    expect(result.current.items.map((i) => i.highlightId)).toEqual(["a"]);
  });
});

describe("useAthleteReels: paging", () => {
  it("loadMore appends the next page from the cursor, once while in flight", async () => {
    mockGetWall.mockResolvedValueOnce(page(ids(12), "t1"));
    const { result } = renderHook(() => useAthleteReels("rival", "me", true));
    await settle();
    let resolve!: (v: unknown) => void;
    mockGetWall.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    act(() => {
      result.current.loadMore();
      result.current.loadMore();
    });
    expect(mockGetWall).toHaveBeenCalledTimes(2);
    expect(mockGetWall).toHaveBeenLastCalledWith({}, "rival", { limit: 12, before: "t1", beforeId: "id-t1" });
    resolve(page(ids(12, 12), "t2"));
    await settle();
    expect(result.current.reels).toHaveLength(24);
    expect(result.current.hasMore).toBe(true);
  });

  it("the last page ends paging", async () => {
    mockGetWall.mockResolvedValueOnce(page(ids(12), "t1")).mockResolvedValueOnce(page(ids(3, 12), null));
    const { result } = renderHook(() => useAthleteReels("rival", "me", true));
    await settle();
    act(() => result.current.loadMore());
    await settle();
    expect(result.current.reels).toHaveLength(15);
    expect(result.current.hasMore).toBe(false);
    act(() => result.current.loadMore());
    await settle();
    expect(mockGetWall).toHaveBeenCalledTimes(2);
  });

  it("the viewer's loadMore: wall reels past the shown ones first, then pages, then []", async () => {
    mockGetWall.mockResolvedValueOnce(page(ids(12), "t1"));
    const { result } = renderHook(() => useAthleteReels("rival", "me", true));
    await settle();
    const shown = result.current.items.slice(0, 8);
    const more = result.current.viewerLoadMore(shown);
    expect(more).toBeDefined();
    let got: ReelItem[] = [];
    await act(async () => {
      got = await more!();
    });
    expect(got.map((i) => i.highlightId)).toEqual(ids(4, 8));
    mockGetWall.mockResolvedValueOnce(page(ids(2, 12), null));
    await act(async () => {
      got = await more!();
    });
    expect(got.map((i) => i.highlightId)).toEqual(ids(2, 12));
    // The page the viewer pulled also landed on the wall.
    expect(result.current.reels).toHaveLength(14);
    await act(async () => {
      got = await more!();
    });
    expect(got).toEqual([]);
  });

  it("the viewer's loadMore rejects on a failed read so the pager can retry", async () => {
    mockGetWall.mockResolvedValueOnce(page(ids(12), "t1"));
    const { result } = renderHook(() => useAthleteReels("rival", "me", true));
    await settle();
    const more = result.current.viewerLoadMore(result.current.items);
    mockGetWall.mockResolvedValueOnce({ ok: false, error: { code: "UNKNOWN", message: "x" } });
    await expect(more!()).rejects.toThrow("Couldn't load more highlights.");
    mockGetWall.mockResolvedValueOnce(page(["z"], null));
    let got: ReelItem[] = [];
    await act(async () => {
      got = await more!();
    });
    expect(got.map((i) => i.highlightId)).toEqual(["z"]);
  });

  it("the viewer's loadMore is undefined when the wall has nothing more", async () => {
    mockGetWall.mockResolvedValueOnce(page(ids(3), null));
    const { result } = renderHook(() => useAthleteReels("rival", "me", true));
    await settle();
    expect(result.current.viewerLoadMore(result.current.items)).toBeUndefined();
  });
});

describe("useAthleteReels: seen rings", () => {
  it("each focus re-reads the loaded window, so a ring the viewer cleared is gone on return", async () => {
    mockGetWall.mockResolvedValueOnce({ ok: true, data: { ...page(["a", "b"], null).data, items: [pub("a", { unseen: true }), pub("b", { unseen: true })] } });
    const { result } = renderHook(() => useAthleteReels("rival", "me", true));
    await settle();
    expect(result.current.items.map((i) => i.unseen)).toEqual([true, true]);
    mockGetWall.mockResolvedValueOnce({ ok: true, data: { ...page(["a", "b"], null).data, items: [pub("a"), pub("b", { unseen: true })] } });
    act(() => {
      mockFocus[mockFocus.length - 1]();
    });
    await settle();
    expect(result.current.items.map((i) => i.unseen)).toEqual([false, true]);
    expect(mockGetWall).toHaveBeenLastCalledWith({}, "rival", { limit: 12, before: null, beforeId: null });
  });

  it("after the viewer, a second read lands once the last seen mark has had time", async () => {
    jest.useFakeTimers();
    try {
      mockGetWall.mockResolvedValue(page(["a"], null));
      const { result } = renderHook(() => useAthleteReels("rival", "me", true));
      await settle();
      const before = mockGetWall.mock.calls.length;
      act(() => result.current.noteViewerOpened());
      act(() => {
        mockFocus[mockFocus.length - 1]();
      });
      await settle();
      expect(mockGetWall.mock.calls.length).toBe(before + 1);
      act(() => {
        jest.advanceTimersByTime(SEEN_SETTLE_MS);
      });
      await settle();
      expect(mockGetWall.mock.calls.length).toBe(before + 2);
      // A plain focus later reads once.
      act(() => {
        mockFocus[mockFocus.length - 1]();
      });
      act(() => {
        jest.advanceTimersByTime(SEEN_SETTLE_MS);
      });
      await settle();
      expect(mockGetWall.mock.calls.length).toBe(before + 3);
    } finally {
      jest.useRealTimers();
    }
  });

  it("a failed re-read keeps the wall on screen", async () => {
    mockGetWall.mockResolvedValueOnce(page(["a"], null)).mockResolvedValueOnce({ ok: false, error: { code: "UNKNOWN", message: "x" } });
    const { result } = renderHook(() => useAthleteReels("rival", "me", true));
    await settle();
    act(() => {
      mockFocus[mockFocus.length - 1]();
    });
    await settle();
    expect(result.current.phase).toBe("ready");
    expect(result.current.reels).toHaveLength(1);
  });
});

describe("useAthleteReels: sign-out", () => {
  it("forgets the warm wall", async () => {
    mockGetWall.mockResolvedValue(page(["a"], null));
    const first = renderHook(() => useAthleteReels("rival", "me", true));
    await settle();
    first.unmount();
    // Warm: a revisit paints at once.
    const warm = renderHook(() => useAthleteReels("rival", "me", true));
    expect(warm.result.current.phase).toBe("ready");
    warm.unmount();
    resetHighlightStore();
    const cold = renderHook(() => useAthleteReels("rival", "me", true));
    expect(cold.result.current.phase).toBe("loading");
    await settle();
  });
});

describe("helpers", () => {
  it("reloadLimit: one page at least, the RPC cap at most", () => {
    expect(reloadLimit(0)).toBe(12);
    expect(reloadLimit(30)).toBe(30);
    expect(reloadLimit(80)).toBe(50);
  });

  it("appendReels drops reels the wall already holds", () => {
    const r = (id: string) => ({ item: { highlightId: id } as ReelItem, opponentName: null });
    expect(appendReels([r("a")], [r("a"), r("b")]).map((x) => x.item.highlightId)).toEqual(["a", "b"]);
  });
});
