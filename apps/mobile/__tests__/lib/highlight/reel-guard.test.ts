/**
 * The stories viewer's guard for callbacks outside React's error boundary
 * (jits-19w7.3 C4): a throw is reported under `reels.guard` and swallowed.
 */
const mockCaptureException = jest.fn();
jest.mock("@/lib/error-tracking/sentry", () => ({ captureException: (...a: unknown[]) => mockCaptureException(...a) }));

import { beginReelsGuardSession, guardReels, REELS_GUARD_TAG } from "@/lib/highlight/reel-guard";

let consoleError: jest.SpyInstance;
beforeEach(() => {
  mockCaptureException.mockReset();
  beginReelsGuardSession();
  consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => consoleError.mockRestore());

it("passes the arguments through and reports nothing when the callback runs", () => {
  const fn = jest.fn((..._args: unknown[]) => 7);
  expect(guardReels("gesture.tap", fn)("next", 2)).toBe(7);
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

it("returns the fallback when the callback throws (a back handler still consumes back)", () => {
  const back = guardReels(
    "shell.back",
    (): boolean => {
      throw new Error("boom");
    },
    true,
  );
  expect(back()).toBe(true);
});

it("m6: reports each callback once per viewer session, not once per throw", () => {
  const tick = guardReels("player.time_update", () => {
    throw new Error("boom");
  });
  const tap = guardReels("gesture.tap", () => {
    throw new Error("tap");
  });
  for (let i = 0; i < 12; i++) tick();
  tap();
  tap();
  expect(mockCaptureException).toHaveBeenCalledTimes(2);
  beginReelsGuardSession();
  tick();
  expect(mockCaptureException).toHaveBeenCalledTimes(3);
});

it("m7: logs every throw to the console in development", () => {
  const error = new Error("boom");
  const guarded = guardReels("load_retry", () => {
    throw error;
  });
  guarded();
  guarded();
  expect(consoleError).toHaveBeenCalledTimes(2);
  expect(consoleError).toHaveBeenCalledWith("[reels] load_retry threw", error);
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
