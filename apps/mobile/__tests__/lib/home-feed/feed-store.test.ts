/** The feed's lists: throttle, held-back pages, paging, sign-out. */
import {
  applyHeld,
  FEED_EMPTY_PAGES,
  getFeedState,
  loadMoreFeed,
  refreshFeed,
  resetHomeFeed,
  resignPoster,
  setFeedAtTop,
  FEED_READ_THROTTLE_MS,
} from "@/lib/home-feed/feed-store";
import { __resetBlocksForTests, noteBlocked } from "@/lib/moderation/block-store";
import { runHighlightStoreResets } from "@/lib/highlight/reset-registry";
import { rawPage, type RawPageSpec, type RawPostSpec } from "../../support/home-feed";

const mockFeed = jest.fn();
jest.mock("@/lib/supabase/client", () => ({
  supabase: {
    rpc: (name: string, args?: Record<string, unknown>) =>
      name === "get_home_feed"
        ? mockFeed(args)
        : Promise.resolve({ data: { feed: true, autoplay: false, nearby_ask: false }, error: null }),
  },
}));
const mockSign = jest.fn(async (keys: string[]): Promise<(string | null)[]> => keys.map((k) => `https://signed/${k}`));
jest.mock("@jits/shared/api/poster-signing", () => ({
  signPosterKeys: (_c: unknown, keys: string[]) => mockSign(keys),
}));

const page = (spec: RawPageSpec) => Promise.resolve({ data: rawPage(spec), error: null });
const A: RawPostSpec = { id: "a" };
const B: RawPostSpec = { id: "b", athletes: ["me", "sam"] };
const N: RawPostSpec = { id: "n", athletes: ["derek", "ali"], day: "2026-12-20" };
const CURSOR = { at: "x", id: "b" };
const ids = () => getFeedState("me", "for_you").posts.map((p) => p.id);

let now = 1_000_000;

beforeEach(() => {
  resetHomeFeed();
  __resetBlocksForTests({ athleteId: "me", loaded: true, settled: true });
  jest.spyOn(Date, "now").mockImplementation(() => now);
  jest.spyOn(console, "warn").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});
  now += 100_000;
  mockFeed.mockReset();
  mockFeed.mockImplementation(() => page({ posts: [A, B], cursor: CURSOR }));
});

afterEach(() => jest.restoreAllMocks());

describe("reading the first page", () => {
  it("skips an automatic read inside the throttle, but not a real signal or a pull", async () => {
    await refreshFeed("me", "for_you");
    await refreshFeed("me", "for_you");
    expect(mockFeed).toHaveBeenCalledTimes(1);
    await refreshFeed("me", "for_you", { signal: true });
    await refreshFeed("me", "for_you", { signal: true });
    expect(mockFeed).toHaveBeenCalledTimes(3);
    now += FEED_READ_THROTTLE_MS;
    await refreshFeed("me", "for_you");
    expect(mockFeed).toHaveBeenCalledTimes(4);
  });

  it("shares a read in flight", async () => {
    await Promise.all([refreshFeed("me", "for_you"), refreshFeed("me", "for_you")]);
    expect(mockFeed).toHaveBeenCalledTimes(1);
  });

  it("reads once more after a signal that lands during a read", async () => {
    let answer: (v: unknown) => void = () => {};
    mockFeed.mockImplementationOnce(() => new Promise((r) => (answer = r)));
    const first = refreshFeed("me", "for_you");
    mockFeed.mockImplementation(() => page({ posts: [N, A, B] }));
    const second = refreshFeed("me", "for_you", { signal: true });
    const third = refreshFeed("me", "for_you", { signal: true });
    answer({ data: rawPage({ posts: [A, B] }), error: null });
    await Promise.all([first, second, third]);
    // Both signals are answered by one further read.
    expect(mockFeed).toHaveBeenCalledTimes(2);
    expect(ids()).toEqual(["n", "a", "b"]);
  });

  it("changes nothing when a read brings no news, at the top or not", async () => {
    await refreshFeed("me", "for_you");
    const before = getFeedState("me", "for_you");
    await refreshFeed("me", "for_you", { signal: true });
    expect(getFeedState("me", "for_you")).toBe(before);
    setFeedAtTop("me", "for_you", false);
    await refreshFeed("me", "for_you", { signal: true });
    expect(getFeedState("me", "for_you")).toBe(before);
    expect(mockFeed).toHaveBeenCalledTimes(3);
  });

  it("keeps the two scopes apart and sends the time zone", async () => {
    await refreshFeed("me", "for_you");
    await refreshFeed("me", "my_gym");
    expect(mockFeed).toHaveBeenLastCalledWith(
      expect.objectContaining({ p_scope: "my_gym", p_tz: expect.any(String) }),
    );
    expect(getFeedState("me", "my_gym")).not.toBe(getFeedState("me", "for_you"));
  });

  it("re-reads as much of the list as the server allows", async () => {
    await refreshFeed("me", "for_you");
    expect(mockFeed).toHaveBeenLastCalledWith(expect.objectContaining({ p_limit: 10 }));
  });

  it("keeps the list when a later read fails", async () => {
    await refreshFeed("me", "for_you");
    mockFeed.mockImplementation(() => Promise.resolve({ data: null, error: { message: "boom" } }));
    await refreshFeed("me", "for_you", { signal: true });
    expect(getFeedState("me", "for_you")).toMatchObject({ status: "ready" });
    expect(ids()).toEqual(["a", "b"]);
  });

  it("keeps a poster that could not be re-signed", async () => {
    await refreshFeed("me", "for_you");
    const before = new Map(getFeedState("me", "for_you").posters);
    mockSign.mockImplementationOnce(async (keys) => keys.map(() => null));
    now += 13 * 60 * 1000;
    await refreshFeed("me", "for_you");
    expect(getFeedState("me", "for_you").posters).toEqual(before);
  });
});

describe("new posts while the reader is further down", () => {
  beforeEach(async () => {
    await refreshFeed("me", "for_you");
    setFeedAtTop("me", "for_you", false);
    mockFeed.mockImplementation(() => page({ posts: [N, A, B] }));
  });

  it("are held, and applied when asked", async () => {
    await refreshFeed("me", "for_you", { signal: true });
    expect(ids()).toEqual(["a", "b"]);
    expect(getFeedState("me", "for_you").held?.posts.map((p) => p.id)).toEqual(["n", "a", "b"]);
    applyHeld("me", "for_you");
    expect(ids()).toEqual(["n", "a", "b"]);
    expect(getFeedState("me", "for_you")).toMatchObject({ held: null, cursor: null });
  });

  it("decide on the scroll position when the answer arrives, not when asked", async () => {
    const read = refreshFeed("me", "for_you", { signal: true });
    setFeedAtTop("me", "for_you", true);
    await read;
    expect(ids()).toEqual(["n", "a", "b"]);
    expect(getFeedState("me", "for_you").held).toBeNull();
  });

  it("hold nothing when an older post only fills the page after a removal", async () => {
    mockFeed.mockImplementation(() => page({ posts: [A, { id: "older", day: "2026-12-01" }] }));
    await refreshFeed("me", "for_you", { signal: true });
    expect(getFeedState("me", "for_you")).toMatchObject({ held: null, removed: new Set(["b"]) });
  });

  it("hold nothing when no post is new", async () => {
    mockFeed.mockImplementation(() => page({ posts: [B] }));
    await refreshFeed("me", "for_you", { signal: true });
    expect(getFeedState("me", "for_you").held).toBeNull();
    expect(ids()).toEqual(["a", "b"]);
  });
});

describe("the next page", () => {
  beforeEach(async () => {
    await refreshFeed("me", "for_you");
    mockFeed.mockClear();
  });

  it("is appended once, sharing a read in flight", async () => {
    mockFeed.mockImplementation(() => page({ posts: [B, N] }));
    const [first, second] = await Promise.all([loadMoreFeed("me", "for_you"), loadMoreFeed("me", "for_you")]);
    expect(mockFeed).toHaveBeenCalledTimes(1);
    expect(first).toBe(second);
    expect(first?.map((p) => p.id)).toEqual(["n"]);
    expect(ids()).toEqual(["a", "b", "n"]);
    await expect(loadMoreFeed("me", "for_you")).resolves.toEqual([]);
    expect(mockFeed).toHaveBeenCalledTimes(1);
  });

  it("starts over from the top when the server refuses the cursor", async () => {
    mockFeed.mockImplementation((args: { p_cursor?: unknown }) =>
      args.p_cursor
        ? Promise.resolve({ data: null, error: { message: "bad", hint: "invalid_cursor" } })
        : page({ posts: [A, B, N] }),
    );
    await loadMoreFeed("me", "for_you");
    expect(ids()).toEqual(["a", "b", "n"]);
    expect(getFeedState("me", "for_you").loadMoreFailed).toBe(false);
  });

  it("pages on from the fresh cursor when the cursor is refused further down", async () => {
    const fresh = { at: "y", id: "b" };
    setFeedAtTop("me", "for_you", false);
    mockFeed.mockImplementation((args: { p_cursor?: { at: string } }) => {
      if (!args.p_cursor) return page({ posts: [N, A, B], cursor: fresh });
      return args.p_cursor.at === "x"
        ? Promise.resolve({ data: null, error: { message: "bad", hint: "invalid_cursor" } })
        : page({ posts: [{ id: "later" }] });
    });
    const added = await loadMoreFeed("me", "for_you");
    expect(added?.map((p) => p.id)).toEqual(["later"]);
    // The new post waits for the reader; it is not appended at the end.
    expect(ids()).toEqual(["a", "b", "later"]);
    expect(getFeedState("me", "for_you").held?.posts.map((p) => p.id)).toEqual(["n", "a", "b"]);
    expect(mockFeed).toHaveBeenLastCalledWith(expect.objectContaining({ p_cursor: fresh }));
  });

  it("keeps older posts reachable when the fresh list has no cursor", async () => {
    setFeedAtTop("me", "for_you", false);
    mockFeed.mockImplementation((args: { p_cursor?: unknown }) =>
      args.p_cursor
        ? Promise.resolve({ data: null, error: { message: "bad", hint: "invalid_cursor" } })
        : page({ posts: [N, A, B, { id: "older", day: "2026-12-01" }] }),
    );
    const added = await loadMoreFeed("me", "for_you");
    expect(added?.map((p) => p.id)).toEqual(["older"]);
    expect(ids()).toEqual(["a", "b", "older"]);
    expect(getFeedState("me", "for_you")).toMatchObject({ cursor: null, loadingMore: false });
  });

  it("gives up with a retry after pages that add nothing", async () => {
    mockFeed.mockImplementation(() => page({ posts: [A], cursor: CURSOR }));
    await expect(loadMoreFeed("me", "for_you")).resolves.toBeNull();
    expect(mockFeed).toHaveBeenCalledTimes(FEED_EMPTY_PAGES);
    expect(getFeedState("me", "for_you")).toMatchObject({ loadMoreFailed: true, loadingMore: false });
  });

  it("is not dropped by a poll that brings no news", async () => {
    let answer: (v: unknown) => void = () => {};
    mockFeed.mockImplementationOnce(() => new Promise((r) => (answer = r)));
    const more = loadMoreFeed("me", "for_you");
    await refreshFeed("me", "for_you", { signal: true });
    answer({ data: rawPage({ posts: [N] }), error: null });
    await expect(more).resolves.toHaveLength(1);
    expect(ids()).toEqual(["a", "b", "n"]);
  });

  it("is dropped when the list was replaced while it loaded", async () => {
    let answer: (v: unknown) => void = () => {};
    mockFeed.mockImplementationOnce(() => new Promise((r) => (answer = r)));
    const more = loadMoreFeed("me", "for_you");
    mockFeed.mockImplementation(() => page({ posts: [A] }));
    await refreshFeed("me", "for_you", { signal: true });
    answer({ data: rawPage({ posts: [N] }), error: null });
    await expect(more).resolves.toBeNull();
    expect(ids()).toEqual(["a"]);
  });

  it("says when it failed", async () => {
    mockFeed.mockImplementation(() => Promise.resolve({ data: null, error: { message: "boom" } }));
    await expect(loadMoreFeed("me", "for_you")).resolves.toBeNull();
    expect(getFeedState("me", "for_you")).toMatchObject({ loadMoreFailed: true, loadingMore: false });
  });
});

describe("a list longer than one re-read", () => {
  const many = (from: number, to: number): RawPostSpec[] =>
    Array.from({ length: to - from + 1 }, (_, i) => ({ id: `p${from + i}` }));
  const cursor = (n: number) => ({ at: `p${n}`, id: `p${n}` });

  beforeEach(async () => {
    mockFeed.mockImplementation((args: { p_cursor?: { at: string } }) => {
      const from = args.p_cursor ? Number(args.p_cursor.at.slice(1)) + 1 : 1;
      return page({ posts: many(from, from + 9), cursor: cursor(from + 9) });
    });
    await refreshFeed("me", "for_you");
    for (let i = 0; i < 3; i++) await loadMoreFeed("me", "for_you");
    expect(ids()).toHaveLength(40);
  });

  it("keeps its tail and its cursor through a re-read with no news", async () => {
    mockFeed.mockImplementation(() => page({ posts: many(1, 30), cursor: cursor(30) }));
    const before = getFeedState("me", "for_you");
    await refreshFeed("me", "for_you", { signal: true });
    expect(mockFeed).toHaveBeenLastCalledWith(expect.objectContaining({ p_limit: 30 }));
    expect(getFeedState("me", "for_you")).toBe(before);
    expect(ids()).toHaveLength(40);
    expect(before.cursor).toEqual(cursor(40));
  });

  it("is replaced when the re-read brings news", async () => {
    mockFeed.mockImplementation(() => page({ posts: [N, ...many(1, 29)], cursor: cursor(29) }));
    await refreshFeed("me", "for_you", { signal: true });
    expect(ids()).toHaveLength(30);
    expect(getFeedState("me", "for_you").cursor).toEqual(cursor(29));
  });
});

describe("an unblock while the reader is further down", () => {
  const S: RawPostSpec = { id: "s", athletes: ["derek", "sam"] };

  it("holds a post that was hidden at the top like a new one", async () => {
    mockFeed.mockImplementation(() => page({ posts: [S, A] }));
    await refreshFeed("me", "for_you");
    noteBlocked("derek", "Derek Conter");
    setFeedAtTop("me", "for_you", false);
    expect(ids()).toEqual(["a"]);
    __resetBlocksForTests({ athleteId: "me", loaded: true, settled: true });
    await refreshFeed("me", "for_you", { signal: true });
    expect(ids()).toEqual(["a"]);
    expect(getFeedState("me", "for_you").held?.posts.map((p) => p.id)).toEqual(["s", "a"]);
  });
});

describe("a cover that failed to load", () => {
  const path = () => getFeedState("me", "for_you").posts[0].reel.posterPath as string;

  it("may be signed again after a signing that failed, and only once when it worked", async () => {
    await refreshFeed("me", "for_you");
    mockSign.mockClear();
    mockSign.mockImplementationOnce(async (keys) => keys.map(() => null));
    await resignPoster("me", "for_you", path());
    mockSign.mockImplementationOnce(async (keys) => keys.map(() => "https://signed/second"));
    await resignPoster("me", "for_you", path());
    expect(getFeedState("me", "for_you").posters.get(path())).toBe("https://signed/second");
    // The new URL failing too is a broken image, not an expired one.
    await resignPoster("me", "for_you", path());
    expect(mockSign).toHaveBeenCalledTimes(2);
  });
});

describe("a read in flight across a sign-out", () => {
  // Signed covers are cached across feed resets: each case signs its own.
  beforeEach(() => runHighlightStoreResets());

  /** A list on screen, then a re-read left waiting. */
  async function reading() {
    await refreshFeed("me", "for_you");
    let answer: (v: unknown) => void = () => {};
    mockFeed.mockImplementationOnce(() => new Promise((r) => (answer = r)));
    const run = refreshFeed("me", "for_you", { signal: true });
    return { run, answer };
  }

  it("counts for nothing when refused", async () => {
    const { run, answer } = await reading();
    resetHomeFeed();
    answer({ data: null, error: { message: "boom" } });
    await expect(run).resolves.toBe("none");
  });

  it("counts for nothing when the sign-out lands while covers are signed", async () => {
    const { run, answer } = await reading();
    mockSign.mockImplementationOnce(async (keys) => {
      resetHomeFeed();
      return keys.map((k) => `https://signed/${k}`);
    });
    answer({ data: rawPage({ posts: [N, A, B] }), error: null });
    await expect(run).resolves.toBe("none");
    expect(ids()).toEqual([]);
  });

  it("counts for nothing when it throws", async () => {
    const { run, answer } = await reading();
    mockSign.mockImplementationOnce(async () => {
      resetHomeFeed();
      throw new TypeError("Network request failed");
    });
    answer({ data: rawPage({ posts: [N, A, B] }), error: null });
    await expect(run).resolves.toBe("none");
  });
});

describe("how a re-read ends", () => {
  beforeEach(() => runHighlightStoreResets());

  it("is failed when it throws, with the list kept", async () => {
    await refreshFeed("me", "for_you");
    mockFeed.mockImplementation(() => page({ posts: [N, A, B] }));
    mockSign.mockImplementationOnce(() => Promise.reject(new TypeError("Network request failed")));
    await expect(refreshFeed("me", "for_you", { signal: true })).resolves.toBe("failed");
    expect(ids()).toEqual(["a", "b"]);
  });

  it("is none when the server says the feed is off", async () => {
    await refreshFeed("me", "for_you");
    mockFeed.mockImplementation(() => page({ posts: [], enabled: false }));
    await expect(refreshFeed("me", "for_you", { signal: true })).resolves.toBe("none");
  });
});
