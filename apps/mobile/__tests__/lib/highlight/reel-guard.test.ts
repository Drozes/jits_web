/**
 * The stories viewer's guard for callbacks outside React's error boundary
 * (jits-19w7.3 C4): a throw is reported under `reels.guard` and swallowed.
 */
const mockCaptureException = jest.fn();
jest.mock("@/lib/error-tracking/sentry", () => ({ captureException: (...a: unknown[]) => mockCaptureException(...a) }));

import { guardReels, REELS_GUARD_TAG } from "@/lib/highlight/reel-guard";

beforeEach(() => mockCaptureException.mockReset());

it("passes the arguments through and reports nothing when the callback runs", () => {
  const fn = jest.fn();
  guardReels("gesture.tap", fn)("next", 2);
  expect(fn).toHaveBeenCalledWith("next", 2);
  expect(mockCaptureException).not.toHaveBeenCalled();
});

it("catches a throw and reports it with the reels.guard tag naming the callback", () => {
  const error = new Error("boom");
  const guarded = guardReels("player.status", () => {
    throw error;
  });
  expect(() => guarded()).not.toThrow();
  expect(REELS_GUARD_TAG).toBe("reels.guard");
  expect(mockCaptureException).toHaveBeenCalledWith(error, undefined, { "reels.guard": "player.status" });
});

it("never throws even when reporting fails", () => {
  mockCaptureException.mockImplementation(() => {
    throw new Error("sentry down");
  });
  const guarded = guardReels("load_retry", () => {
    throw new Error("boom");
  });
  expect(() => guarded()).not.toThrow();
});
