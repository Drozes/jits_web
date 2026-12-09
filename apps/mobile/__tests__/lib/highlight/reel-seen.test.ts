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

describe("countsAsWatched (S32, PM19)", () => {
  it("the tapped reel counts at open", () => {
    expect(countsAsWatched({ tapped: true, playedMs: 0, reachedEnd: false, failed: false })).toBe(true);
  });

  it("any other reel after 1 s of playback, or at its end", () => {
    expect(REEL_WATCHED_MS).toBe(1000);
    expect(countsAsWatched({ tapped: false, playedMs: 999, reachedEnd: false, failed: false })).toBe(false);
    expect(countsAsWatched({ tapped: false, playedMs: 1000, reachedEnd: false, failed: false })).toBe(true);
    expect(countsAsWatched({ tapped: false, playedMs: 400, reachedEnd: true, failed: false })).toBe(true);
  });

  it("a reel that failed to play never counts", () => {
    expect(countsAsWatched({ tapped: true, playedMs: 5000, reachedEnd: true, failed: true })).toBe(false);
  });
});

describe("markReelWatched (S33, S34)", () => {
  it("an own reel: mark_highlight_seen, the own lanes' local set, and a re-read once it lands", async () => {
    await markReelWatched({ highlightId: "h1", version: 3, isOwn: true });
    expect(mockOwnLocal).toHaveBeenCalledWith("h1");
    expect(mockOwnMark).toHaveBeenCalledWith({ tag: "sb" }, "h1", 3);
    expect(mockPublicMark).not.toHaveBeenCalled();
    expect(mockNotify).toHaveBeenCalledTimes(1);
  });

  it("an unknown owner (single-reel mode) takes the own path", async () => {
    await markReelWatched({ highlightId: "h1", version: 1, isOwn: null });
    expect(mockOwnMark).toHaveBeenCalled();
    expect(mockPublicMark).not.toHaveBeenCalled();
  });

  it("another athlete's reel: mark_public_highlight_seen and the public lanes' local set, never the own RPC", async () => {
    await markReelWatched({ highlightId: "p1", version: 2, isOwn: false });
    expect(mockPublicLocal).toHaveBeenCalledWith("p1", 2);
    expect(mockPublicMark).toHaveBeenCalledWith({ tag: "sb" }, "p1", 2);
    expect(mockOwnMark).not.toHaveBeenCalled();
    expect(mockOwnLocal).not.toHaveBeenCalled();
    expect(mockNotify).toHaveBeenCalledTimes(1);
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
      await expect(markReelWatched({ highlightId: "p1", version: 2, isOwn: false })).resolves.toBeUndefined();
      expect(mockPublicLocal).toHaveBeenCalledWith("p1", 2);
      expect(mockNotify).not.toHaveBeenCalled();
      expect(mockCapture).not.toHaveBeenCalled();
    }
  });

  it("a failed or throwing mark never rejects and asks for no re-read", async () => {
    mockOwnMark.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } });
    await expect(markReelWatched({ highlightId: "h1", version: 1, isOwn: true })).resolves.toBeUndefined();
    mockPublicMark.mockRejectedValue(new Error("network"));
    await expect(markReelWatched({ highlightId: "p1", version: 1, isOwn: false })).resolves.toBeUndefined();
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

describe("createWatchedTracker (at most once per viewer session)", () => {
  it("marks each reel once", () => {
    const mark = jest.fn(async () => undefined);
    const track = createWatchedTracker(mark);
    expect(track({ highlightId: "a", version: 1, isOwn: true })).toBe(true);
    expect(track({ highlightId: "a", version: 1, isOwn: true })).toBe(false);
    expect(track({ highlightId: "b", version: 1, isOwn: false })).toBe(true);
    expect(track({ highlightId: "a", version: 2, isOwn: true })).toBe(false);
    expect(mark).toHaveBeenCalledTimes(2);
  });

  it("a reel first reported without a version may be marked once more when its version is known", () => {
    const mark = jest.fn(async () => undefined);
    const track = createWatchedTracker(mark);
    expect(track({ highlightId: "s", version: null, isOwn: null })).toBe(true);
    expect(track({ highlightId: "s", version: null, isOwn: null })).toBe(false);
    expect(track({ highlightId: "s", version: 4, isOwn: null })).toBe(true);
    expect(track({ highlightId: "s", version: 4, isOwn: null })).toBe(false);
    expect(mark).toHaveBeenCalledTimes(2);
  });

  it("each tracker is its own viewer session", () => {
    const mark = jest.fn(async () => undefined);
    createWatchedTracker(mark)({ highlightId: "a", version: 1, isOwn: true });
    createWatchedTracker(mark)({ highlightId: "a", version: 1, isOwn: true });
    expect(mark).toHaveBeenCalledTimes(2);
  });
});
