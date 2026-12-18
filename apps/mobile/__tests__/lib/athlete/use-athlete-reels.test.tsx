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
  compareInstant,
  LOAD_MORE_AUTO_RETRIES,
  LOAD_MORE_COOLDOWN_MS,
  mergeHead,
  pastCursor,
  PROFILE_PAGE_SIZE,
  toProfileReels,
  reloadLimit,
  resetAthleteReels,
  SEEN_SETTLE_MS,
  useAthleteReels,
} from "@/lib/athlete/use-athlete-reels";
import { __resetBlocksForTests } from "@/lib/moderation/block-store";
import { resetHighlightStore } from "@/lib/highlight/highlight-store";
import type { ReelItem } from "@/lib/highlight/reel-types";
import { markPublicSeenLocally } from "@/lib/highlight/use-public-reel-lane";

const FLAGS = (publicEnabled = true) => ({ ok: true, data: { clipsEnabled: true, shareEnabled: true, publicEnabled } });

/**
 * Each test reel's `ready_at`, newest first like the server: new uploads
 * `nK` (n1 newest), then `rN` (r0 newest), then single letters (a newest).
 */
const T0 = Date.UTC(2026, 11, 14, 10);
function at(id: string): string {
  const min = 60_000;
  const n = /^n(\d+)$/.exec(id);
  if (n) return new Date(T0 + (100 - Number(n[1])) * min).toISOString();
  const r = /^r(\d+)$/.exec(id);
  if (r) return new Date(T0 - Number(r[1]) * min).toISOString();
  return new Date(T0 - (1000 + id.charCodeAt(0)) * min).toISOString();
}
/** The server's cursor after the reel `id` (its `ready_at` and id). */
const cur = (id: string) => ({ before: at(id), beforeId: id });

function pub(id: string, over: Record<string, unknown> = {}) {
  return {
    highlightId: id,
    matchId: `m-${id}`,
    matchVideoId: `v-${id}`,
    version: 1,
    durationS: 21,
    storagePath: `${id}.mp4`,
    posterPath: `${id}.jpg`,
    readyAt: at(id),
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

/** A page of `ids`; any `next` label means more follow, with the server's cursor after the last reel. */
function page(ids: string[], next: string | null, over: Record<string, unknown> = {}) {
  const last = ids[ids.length - 1];
  const after = next && last ? cur(last) : null;
  return {
    ok: true,
    data: { enabled: true, total: 30, items: ids.map((id) => pub(id)), nextBefore: after?.before ?? null, nextBeforeId: after?.beforeId ?? null, ...over },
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
    expect(mockGetWall).toHaveBeenLastCalledWith({}, "rival", { limit: 12, ...cur("r11") });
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

/** Loads `pages` more pages of 12 after the first (ids r0..). */
async function grow(result: { current: ReturnType<typeof useAthleteReels> }, pages: number) {
  for (let p = 1; p <= pages; p++) {
    mockGetWall.mockResolvedValueOnce(page(ids(12, p * 12), `t${p + 1}`));
    act(() => result.current.loadMore());
    await settle();
  }
}

const focus = () =>
  act(() => {
    mockFocus[mockFocus.length - 1]();
  });

describe("useAthleteReels: re-reads merge, never shrink", () => {
  it("more than 50 loaded: the re-read reads the head (50) and keeps the tail and its cursor", async () => {
    mockGetWall.mockResolvedValueOnce(page(ids(12), "t1"));
    const { result } = renderHook(() => useAthleteReels("rival", "me", true));
    await settle();
    await grow(result, 4);
    expect(result.current.reels).toHaveLength(60);
    // The head comes back with a ring cleared on r3.
    const head = { ...page(ids(50), "t-head").data, items: ids(50).map((id) => pub(id, { unseen: id === "r3" ? false : true })) };
    mockGetWall.mockResolvedValueOnce({ ok: true, data: head });
    focus();
    await settle();
    expect(mockGetWall).toHaveBeenLastCalledWith({}, "rival", { limit: 50, before: null, beforeId: null });
    expect(result.current.reels).toHaveLength(60);
    expect(result.current.items.map((i) => i.highlightId)).toEqual(ids(60));
    expect(result.current.items[3].unseen).toBe(false);
    expect(result.current.items[4].unseen).toBe(true);
    // The wall's own cursor carries on (not the head's).
    mockGetWall.mockResolvedValueOnce(page(ids(2, 60), null));
    act(() => result.current.loadMore());
    await settle();
    expect(mockGetWall).toHaveBeenLastCalledWith({}, "rival", { limit: 12, ...cur("r59") });
    expect(result.current.reels).toHaveLength(62);
  });

  it("a page that lands DURING a re-read is kept (the re-read merges into the grown wall)", async () => {
    mockGetWall.mockResolvedValueOnce(page(ids(12), "t1"));
    const { result } = renderHook(() => useAthleteReels("rival", "me", true));
    await settle();
    let reread!: (v: unknown) => void;
    mockGetWall.mockReturnValueOnce(new Promise((r) => (reread = r)));
    focus();
    mockGetWall.mockResolvedValueOnce(page(ids(12, 12), "t2"));
    act(() => result.current.loadMore());
    await settle();
    expect(result.current.reels).toHaveLength(24);
    reread(page(ids(12), "t1"));
    await settle();
    expect(result.current.items.map((i) => i.highlightId)).toEqual(ids(24));
    expect(result.current.hasMore).toBe(true);
    mockGetWall.mockResolvedValueOnce(page(ids(1, 24), null));
    act(() => result.current.loadMore());
    await settle();
    expect(mockGetWall).toHaveBeenLastCalledWith({}, "rival", { limit: 12, ...cur("r23") });
  });

  it("a page that lands AFTER a re-read still appends (an equal cursor is the same position)", async () => {
    mockGetWall.mockResolvedValueOnce(page(ids(12), "t1"));
    const { result } = renderHook(() => useAthleteReels("rival", "me", true));
    await settle();
    let more!: (v: unknown) => void;
    mockGetWall.mockReturnValueOnce(new Promise((r) => (more = r)));
    act(() => result.current.loadMore());
    mockGetWall.mockResolvedValueOnce(page(ids(12), "t1"));
    focus();
    await settle();
    more(page(ids(12, 12), "t2"));
    await settle();
    expect(result.current.items.map((i) => i.highlightId)).toEqual(ids(24));
  });

  it("new reels on top push older ones past the head: nothing drops off the wall", async () => {
    mockGetWall.mockResolvedValueOnce(page(ids(12), "t1"));
    const { result } = renderHook(() => useAthleteReels("rival", "me", true));
    await settle();
    mockGetWall.mockResolvedValueOnce(page(["n1", "n2", ...ids(10)], "t-new"));
    focus();
    await settle();
    expect(result.current.items.map((i) => i.highlightId)).toEqual(["n1", "n2", ...ids(12)]);
    // The wall's cursor (past r11) carries on, so r12 is next.
    mockGetWall.mockResolvedValueOnce(page(ids(1, 12), null));
    act(() => result.current.loadMore());
    await settle();
    expect(mockGetWall).toHaveBeenLastCalledWith({}, "rival", { limit: 12, ...cur("r11") });
  });

  it("the last loaded reel deleted on the server drops on the re-read (the tail stops at the head's cursor)", async () => {
    mockGetWall.mockResolvedValueOnce(page(ids(12), "t1"));
    const { result } = renderHook(() => useAthleteReels("rival", "me", true));
    await settle();
    // r11 is gone; the head of 12 now reaches r12.
    mockGetWall.mockResolvedValueOnce(page([...ids(11), "r12"], "t-head"));
    focus();
    await settle();
    expect(result.current.items.map((i) => i.highlightId)).toEqual([...ids(11), "r12"]);
    // The head's cursor carries on (past r12), so paging does not repeat it.
    mockGetWall.mockResolvedValueOnce(page(ids(2, 13), null));
    act(() => result.current.loadMore());
    await settle();
    expect(mockGetWall).toHaveBeenLastCalledWith({}, "rival", { limit: 12, ...cur("r12") });
    expect(result.current.items.map((i) => i.highlightId)).toEqual([...ids(11), "r12", "r13", "r14"]);
  });

  it("13 new uploads: a head disjoint from the wall replaces it (no gap where n13 would be missing)", async () => {
    mockGetWall.mockResolvedValueOnce(page(ids(12), "t1"));
    const { result } = renderHook(() => useAthleteReels("rival", "me", true));
    await settle();
    const fresh = Array.from({ length: 12 }, (_, i) => `n${i + 1}`);
    mockGetWall.mockResolvedValueOnce(page(fresh, "t-head"));
    focus();
    await settle();
    expect(result.current.items.map((i) => i.highlightId)).toEqual(fresh);
    expect(result.current.hasMore).toBe(true);
    mockGetWall.mockResolvedValueOnce(page(["n13", ...ids(11)], "t2"));
    act(() => result.current.loadMore());
    await settle();
    expect(mockGetWall).toHaveBeenLastCalledWith({}, "rival", { limit: 12, ...cur("n12") });
    expect(result.current.items.map((i) => i.highlightId)).toEqual([...fresh, "n13", ...ids(11)]);
  });
});

describe("useAthleteReels: paging cool-down", () => {
  it("after a failed page, end-reached waits out the cool-down, then retries once", async () => {
    jest.useFakeTimers();
    try {
      mockGetWall.mockResolvedValueOnce(page(ids(3), "t1"));
      const { result } = renderHook(() => useAthleteReels("rival", "me", true));
      await settle();
      mockGetWall.mockResolvedValueOnce({ ok: false, error: { code: "UNKNOWN", message: "x" } });
      act(() => result.current.loadMore());
      await settle();
      expect(mockGetWall).toHaveBeenCalledTimes(2);
      // Hammering end-reached during the cool-down sends nothing.
      act(() => {
        result.current.loadMore();
        result.current.loadMore();
      });
      await settle();
      expect(mockGetWall).toHaveBeenCalledTimes(2);
      // One failure is still inside the automatic retries: no Retry yet.
      expect(result.current.loadStalled).toBe(false);
      mockGetWall.mockResolvedValueOnce(page(ids(2, 3), null));
      await act(async () => {
        jest.advanceTimersByTime(LOAD_MORE_COOLDOWN_MS);
      });
      await settle();
      expect(mockGetWall).toHaveBeenCalledTimes(3);
      expect(result.current.reels).toHaveLength(5);
    } finally {
      jest.useRealTimers();
    }
  });

  it("a wall shorter than the screen (no second end-reached) retries by itself, a bounded number of times", async () => {
    jest.useFakeTimers();
    try {
      mockGetWall.mockResolvedValueOnce(page(ids(3), "t1"));
      const { result } = renderHook(() => useAthleteReels("rival", "me", true));
      await settle();
      mockGetWall.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } });
      act(() => result.current.loadMore());
      await settle();
      for (let i = 0; i < LOAD_MORE_AUTO_RETRIES + 2; i++) {
        await act(async () => {
          jest.advanceTimersByTime(LOAD_MORE_COOLDOWN_MS);
        });
        await settle();
      }
      // The first try plus the bounded automatic retries, then it stops.
      expect(mockGetWall).toHaveBeenCalledTimes(2 + LOAD_MORE_AUTO_RETRIES);
      // Then the wall offers Retry; a tap reads again at once and clears it on success.
      expect(result.current.loadStalled).toBe(true);
      mockGetWall.mockResolvedValueOnce(page(ids(2, 3), null));
      act(() => result.current.retryLoadMore());
      await settle();
      expect(mockGetWall).toHaveBeenCalledTimes(3 + LOAD_MORE_AUTO_RETRIES);
      expect(result.current.loadStalled).toBe(false);
      expect(result.current.reels).toHaveLength(5);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("useAthleteReels: sign-out during a page", () => {
  it("is not a failed read: no cool-down, no automatic retry", async () => {
    jest.useFakeTimers();
    try {
      mockGetWall.mockResolvedValueOnce(page(ids(3), "t1"));
      const { result } = renderHook(() => useAthleteReels("rival", "me", true));
      await settle();
      let resolve!: (v: unknown) => void;
      mockGetWall.mockReturnValueOnce(new Promise((r) => (resolve = r)));
      act(() => result.current.loadMore());
      expect(mockGetWall).toHaveBeenCalledTimes(2);
      act(() => resetAthleteReels());
      resolve(page(ids(2, 3), null));
      await settle();
      for (let i = 0; i < LOAD_MORE_AUTO_RETRIES + 2; i++) {
        await act(async () => {
          jest.advanceTimersByTime(LOAD_MORE_COOLDOWN_MS);
        });
        await settle();
      }
      expect(mockGetWall).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("useAthleteReels: local seen", () => {
  it("a reel watched in the viewer clears its ring at once, before any re-read", async () => {
    mockGetWall.mockResolvedValueOnce({ ok: true, data: { ...page(["a", "b"], null).data, items: [pub("a", { unseen: true }), pub("b", { unseen: true })] } });
    const { result } = renderHook(() => useAthleteReels("rival", "me", true));
    await settle();
    const calls = mockGetWall.mock.calls.length;
    const tileB = result.current.reels[1];
    act(() => markPublicSeenLocally("a", 1));
    expect(result.current.items.map((i) => i.unseen)).toEqual([false, true]);
    expect(mockGetWall.mock.calls.length).toBe(calls);
    // The untouched tile keeps its identity (memoised tiles stay put).
    expect(result.current.reels[1]).toBe(tileB);
  });

  it("a re-read racing the server's mark cannot bring the ring back; a new render (version) can", async () => {
    mockGetWall.mockResolvedValueOnce({ ok: true, data: { ...page(["a"], null).data, items: [pub("a", { unseen: true })] } });
    const { result } = renderHook(() => useAthleteReels("rival", "me", true));
    await settle();
    act(() => markPublicSeenLocally("a", 1));
    mockGetWall.mockResolvedValueOnce({ ok: true, data: { ...page(["a"], null).data, items: [pub("a", { unseen: true })] } });
    focus();
    await settle();
    expect(result.current.items[0].unseen).toBe(false);
    mockGetWall.mockResolvedValueOnce({ ok: true, data: { ...page(["a"], null).data, items: [pub("a", { unseen: true, version: 2 })] } });
    focus();
    await settle();
    expect(result.current.items[0].unseen).toBe(true);
  });
});

describe("mergeHead", () => {
  const wallOf = (list: string[]) => toProfileReels(list.map((id) => pub(id)) as never, new Map());
  const c = cur;
  const idsOf = (out: { reels: { item: ReelItem }[] }) => out.reels.map((r) => r.item.highlightId);

  it("the head is the whole list (no cursor): the head is the wall", () => {
    const out = mergeHead(wallOf(["a", "b", "c"]), c("c"), wallOf(["a", "c"]), null);
    expect(idsOf(out)).toEqual(["a", "c"]);
    expect(out.cursor).toBeNull();
  });

  it("a reel gone from inside the head range drops; the tail past the head's cursor and the wall's cursor stay", () => {
    const out = mergeHead(wallOf(["a", "b", "c", "d", "e"]), c("e"), wallOf(["a", "c"]), c("c"));
    expect(idsOf(out)).toEqual(["a", "c", "d", "e"]);
    expect(out.cursor).toEqual(c("e"));
  });

  it("the wall's last reel gone: the head reaches past it, so it drops and the head's cursor carries on", () => {
    const out = mergeHead(wallOf(["a", "b", "c"]), c("c"), wallOf(["a", "b", "d"]), c("d"));
    expect(idsOf(out)).toEqual(["a", "b", "d"]);
    expect(out.cursor).toEqual(c("d"));
  });

  it("no tail: the head's cursor carries on", () => {
    const out = mergeHead(wallOf(["a", "b"]), c("b"), wallOf(["a", "b"]), c("b"));
    expect(out.cursor).toEqual(c("b"));
  });

  it("a head that shares no reel with the wall replaces it, with the head's cursor", () => {
    const out = mergeHead(wallOf(["r0", "r1"]), c("r1"), wallOf(["n1", "n2"]), c("n2"));
    expect(idsOf(out)).toEqual(["n1", "n2"]);
    expect(out.cursor).toEqual(c("n2"));
  });

  it("the cursor's tie-break: the same instant keeps only reels with a lower id", () => {
    const same = "2026-12-14T09:00:00.123456+00:00";
    const reel = (id: string, readyAt: string) => toProfileReels([pub(id, { readyAt })] as never, new Map())[0];
    // Server order at one instant is id DESC: p, m, k, c.
    const wall = [reel("a", "2026-12-14T09:00:01Z"), reel("p", same), reel("m", same), reel("k", same), reel("c", same)];
    const out = mergeHead(wall, { before: same, beforeId: "c" }, [reel("a", "2026-12-14T09:00:01Z"), reel("m", same)], { before: same, beforeId: "m" });
    // p sits inside the head's range (a higher id than m) and is gone; k and c sit past it.
    expect(idsOf(out)).toEqual(["a", "m", "k", "c"]);
    expect(out.cursor).toEqual({ before: same, beforeId: "c" });
  });

  it("keeps the old objects for unchanged reels", () => {
    const prev = wallOf(["a", "b"]);
    const out = mergeHead(prev, c("b"), wallOf(["a", "b"]), c("b"));
    expect(out.reels[0]).toBe(prev[0]);
  });
});

describe("compareInstant / pastCursor", () => {
  it("orders microseconds within one millisecond", () => {
    expect(compareInstant("2026-12-14T09:00:00.123456+00:00", "2026-12-14T09:00:00.123457+00:00")).toBeLessThan(0);
    expect(compareInstant("2026-12-14T09:00:00.1235+00:00", "2026-12-14T09:00:00.123456+00:00")).toBeGreaterThan(0);
    expect(compareInstant("2026-12-14T09:00:00Z", "2026-12-14T09:00:00.000+00:00")).toBe(0);
  });

  it("a cursor without an id is time-only (strictly older)", () => {
    const item = { readyAt: "2026-12-14T09:00:00Z", highlightId: "a" };
    expect(pastCursor(item, { before: "2026-12-14T09:00:00Z", beforeId: null })).toBe(false);
    expect(pastCursor(item, { before: "2026-12-14T09:00:01Z", beforeId: null })).toBe(true);
    expect(pastCursor(item, { before: "2026-12-14T09:00:00Z", beforeId: "b" })).toBe(true);
    expect(pastCursor(item, { before: "2026-12-14T09:00:00Z", beforeId: "a" })).toBe(false);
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
