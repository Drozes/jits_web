/**
 * The one watched path (specs/matches-tab 8.9; S32 to S34): the 1 s rule,
 * at most once per viewer session, own reels through mark_highlight_seen,
 * other athletes' reels through mark_public_highlight_seen, fail-safe
 * without jr_be-iirf, and never a throw.
 */
jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "sb" } }));
const mockOwnMark = jest.fn();
const mockPublicMark = jest.fn();
jest.mock("@jits/shared/api/highlight-share", () => ({
  markHighlightSeen: (...a: unknown[]) => mockOwnMark(...a),
  markPublicHighlightSeen: (...a: unknown[]) => mockPublicMark(...a),
}));
const mockOwnLocal = jest.fn();
jest.mock("@/lib/highlight/use-reel-lane", () => ({ markOwnSeenLocally: (...a: unknown[]) => mockOwnLocal(...a) }));
const mockPublicLocal = jest.fn();
jest.mock("@/lib/highlight/use-public-reel-lane", () => ({ markPublicSeenLocally: (...a: unknown[]) => mockPublicLocal(...a) }));
const mockCapture = jest.fn();
jest.mock("@/lib/error-tracking/sentry", () => ({ captureMessage: (...a: unknown[]) => mockCapture(...a), captureException: (...a: unknown[]) => mockCapture(...a) }));
const mockNotify = jest.fn();
jest.mock("@/lib/highlight/highlight-store", () => ({ notifyHighlightsChanged: () => mockNotify() }));

import { countsAsWatched, createWatchedTracker, markReelWatched, REEL_WATCHED_MS } from "@/lib/highlight/reel-seen";

beforeEach(() => {
  jest.clearAllMocks();
  mockOwnMark.mockResolvedValue({ ok: true, data: null });
  mockPublicMark.mockResolvedValue({ ok: true, data: true });
});

describe("countsAsWatched (S32 amended, PM19)", () => {
  const base = { tapped: false, firstFrameShown: false, playedMs: 0, reachedEnd: false, failed: false };

  it("the tapped reel counts once its first frame shows, not at open", () => {
    expect(countsAsWatched({ ...base, tapped: true })).toBe(false);
    expect(countsAsWatched({ ...base, tapped: true, firstFrameShown: true })).toBe(true);
  });

  it("a first frame alone does not count for a reel that was not tapped", () => {
    expect(countsAsWatched({ ...base, firstFrameShown: true })).toBe(false);
  });

  it("any reel after 1 s of playback, or at its end", () => {
    expect(REEL_WATCHED_MS).toBe(1000);
    expect(countsAsWatched({ ...base, playedMs: 999 })).toBe(false);
    expect(countsAsWatched({ ...base, playedMs: 1000 })).toBe(true);
    expect(countsAsWatched({ ...base, playedMs: 400, reachedEnd: true })).toBe(true);
  });

  it("a reel that failed to play never counts", () => {
    expect(countsAsWatched({ tapped: true, firstFrameShown: true, playedMs: 5000, reachedEnd: true, failed: true })).toBe(false);
  });
});

describe("markReelWatched (S33, S34)", () => {
  it("an own reel: mark_highlight_seen, the own lanes' local set, and a re-read once it lands", async () => {
    await expect(markReelWatched({ highlightId: "h1", version: 3, isOwn: true })).resolves.toBe(true);
    expect(mockOwnLocal).toHaveBeenCalledWith("h1");
    expect(mockOwnMark).toHaveBeenCalledWith({ tag: "sb" }, "h1", 3);
    expect(mockPublicMark).not.toHaveBeenCalled();
    expect(mockNotify).toHaveBeenCalledTimes(1);
  });

  it("notify false (the viewer's tracker) records the own mark but leaves the re-read to the caller", async () => {
    await expect(markReelWatched({ highlightId: "h1", version: 3, isOwn: true }, { notify: false })).resolves.toBe(true);
    expect(mockOwnMark).toHaveBeenCalled();
    expect(mockNotify).not.toHaveBeenCalled();
  });

  it("an unknown owner (single-reel mode) takes the own path", async () => {
    await markReelWatched({ highlightId: "h1", version: 1, isOwn: null });
    expect(mockOwnMark).toHaveBeenCalled();
    expect(mockPublicMark).not.toHaveBeenCalled();
  });

  it("another athlete's reel: mark_public_highlight_seen and the public lanes' local set, never the own RPC, and never a re-read (the bell is own-only)", async () => {
    await expect(markReelWatched({ highlightId: "p1", version: 2, isOwn: false })).resolves.toBe(false);
    expect(mockPublicLocal).toHaveBeenCalledWith("p1", 2);
    expect(mockPublicMark).toHaveBeenCalledWith({ tag: "sb" }, "p1", 2);
    expect(mockOwnMark).not.toHaveBeenCalled();
    expect(mockOwnLocal).not.toHaveBeenCalled();
    expect(mockNotify).not.toHaveBeenCalled();
  });

  it("without jr_be-iirf (not recorded) the ring still clears locally, and no re-read is asked for", async () => {
    mockPublicMark.mockResolvedValue({ ok: true, data: false });
    await markReelWatched({ highlightId: "p1", version: 2, isOwn: false });
    expect(mockPublicLocal).toHaveBeenCalledWith("p1", 2);
    expect(mockNotify).not.toHaveBeenCalled();
  });

  it("a reel that became invisible while watched (HINT highlight_not_found, swallowed by the wrapper) is silent: local ring kept clear, no re-read, no report", async () => {
    // The shared wrapper maps that hint to "not recorded" (packages/shared highlight-share.test.ts);
    // even if it ever surfaced as an error result, nothing reaches Sentry or the UI.
    for (const res of [{ ok: true, data: false }, { ok: false, error: { code: "HIGHLIGHT_NOT_FOUND", message: "gone" } }]) {
      jest.clearAllMocks();
      mockPublicMark.mockResolvedValue(res);
      await expect(markReelWatched({ highlightId: "p1", version: 2, isOwn: false })).resolves.toBe(false);
      expect(mockPublicLocal).toHaveBeenCalledWith("p1", 2);
      expect(mockNotify).not.toHaveBeenCalled();
      expect(mockCapture).not.toHaveBeenCalled();
    }
  });

  it("a failed or throwing mark never rejects and asks for no re-read", async () => {
    mockOwnMark.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } });
    await expect(markReelWatched({ highlightId: "h1", version: 1, isOwn: true })).resolves.toBe(false);
    mockPublicMark.mockRejectedValue(new Error("network"));
    await expect(markReelWatched({ highlightId: "p1", version: 1, isOwn: false })).resolves.toBe(false);
    expect(mockNotify).not.toHaveBeenCalled();
  });

  it("no version: only the local ring clears, nothing is sent", async () => {
    await markReelWatched({ highlightId: "h1", version: null, isOwn: true });
    await markReelWatched({ highlightId: "p1", version: 0, isOwn: false });
    expect(mockOwnLocal).toHaveBeenCalledWith("h1");
    expect(mockPublicLocal).toHaveBeenCalledWith("p1", 0);
    expect(mockOwnMark).not.toHaveBeenCalled();
    expect(mockPublicMark).not.toHaveBeenCalled();
  });
});

describe("createWatchedTracker (at most once per viewer session, one re-read at close)", () => {
  const flushPromises = () => new Promise((r) => setTimeout(r, 0));

  it("marks each reel render once, without a per-reel re-read", () => {
    const mark = jest.fn(async () => true);
    const t = createWatchedTracker(mark);
    expect(t.track({ highlightId: "a", version: 1, isOwn: true })).toBe(true);
    expect(t.track({ highlightId: "a", version: 1, isOwn: true })).toBe(false);
    expect(t.track({ highlightId: "b", version: 1, isOwn: false })).toBe(true);
    // A regeneration that landed while the viewer was open is a new render (8.9 amended).
    expect(t.track({ highlightId: "a", version: 2, isOwn: true })).toBe(true);
    expect(t.track({ highlightId: "a", version: 2, isOwn: true })).toBe(false);
    expect(mark).toHaveBeenCalledTimes(3);
    expect(mark).toHaveBeenCalledWith({ highlightId: "a", version: 1, isOwn: true }, { notify: false });
  });

  it("a reel first reported without a version may be marked once more when its version is known", () => {
    const mark = jest.fn(async () => false);
    const t = createWatchedTracker(mark);
    expect(t.track({ highlightId: "s", version: null, isOwn: null })).toBe(true);
    expect(t.track({ highlightId: "s", version: null, isOwn: null })).toBe(false);
    expect(t.track({ highlightId: "s", version: 4, isOwn: null })).toBe(true);
    expect(t.track({ highlightId: "s", version: 4, isOwn: null })).toBe(false);
    expect(t.track({ highlightId: "s", version: null, isOwn: null })).toBe(false);
    expect(mark).toHaveBeenCalledTimes(2);
  });

  it("each tracker is its own viewer session", () => {
    const mark = jest.fn(async () => false);
    createWatchedTracker(mark).track({ highlightId: "a", version: 1, isOwn: true });
    createWatchedTracker(mark).track({ highlightId: "a", version: 1, isOwn: true });
    expect(mark).toHaveBeenCalledTimes(2);
  });

  it("flush re-reads once after every mark settles, only if an own mark was recorded, and only once", async () => {
    const mark = jest.fn(async (r: { isOwn: boolean | null }) => r.isOwn !== false);
    const t = createWatchedTracker(mark);
    t.track({ highlightId: "a", version: 1, isOwn: true });
    t.track({ highlightId: "b", version: 1, isOwn: true });
    t.track({ highlightId: "p", version: 1, isOwn: false });
    await flushPromises();
    expect(mockNotify).not.toHaveBeenCalled();
    t.flush();
    t.flush();
    await flushPromises();
    expect(mockNotify).toHaveBeenCalledTimes(1);
  });

  it("flush asks for nothing when only public reels (or failed marks) were watched, or nothing at all", async () => {
    const t = createWatchedTracker(jest.fn(async () => false));
    t.track({ highlightId: "p", version: 1, isOwn: false });
    t.flush();
    await flushPromises();
    expect(mockNotify).not.toHaveBeenCalled();
    createWatchedTracker(jest.fn(async () => true)).flush();
    await flushPromises();
    expect(mockNotify).not.toHaveBeenCalled();
  });

  it("an own mark tracked after the flush re-reads on its own", async () => {
    const t = createWatchedTracker(jest.fn(async () => true));
    t.flush();
    t.track({ highlightId: "late", version: 1, isOwn: true });
    await flushPromises();
    expect(mockNotify).toHaveBeenCalledTimes(1);
  });
});
