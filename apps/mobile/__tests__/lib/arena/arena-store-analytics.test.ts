/**
 * PostHog events 7 and 8 (specs/posthog-analytics section 7): `went_live`
 * and `go_live_failed` fire from the go-live driver only for an explicit tap,
 * once per attempt that decides the tap, never for an app-decided intent.
 *
 * Source: apps/mobile/lib/arena/arena-store.ts (drive)
 */
const mockTrack = jest.fn();
jest.mock("@/lib/analytics", () => ({
  track: (...a: unknown[]) => mockTrack(...a),
  trackOnce: jest.fn(),
}));

import { act } from "@testing-library/react-native";
import {
  IDLE_ARENA_STATE,
  __resetArenaStoreForTests,
  liveSwitch,
  publishArenaState,
  registerArenaController,
  setAppLiveIntent,
  type ArenaController,
} from "@/lib/arena/arena-store";
import { LIVE_SWITCH_COOLDOWN_MS } from "@/lib/arena/constants";

function liveController(goLive: ArenaController["goLive"]): ArenaController {
  let live = false;
  return {
    toggle: jest.fn().mockResolvedValue(undefined),
    goOffline: jest.fn(async () => {
      live = false;
      publishArenaState({ ...IDLE_ARENA_STATE, isLive: false });
      return true;
    }),
    goLive: jest.fn(async () => {
      const r = await goLive();
      if (r === true) {
        live = true;
        publishArenaState({ ...IDLE_ARENA_STATE, isLive: true });
      }
      return r;
    }),
    sendChallenge: jest.fn().mockResolvedValue(undefined),
    cancelOutgoing: jest.fn().mockResolvedValue(undefined),
    clearCap: jest.fn(),
    tuckIncoming: jest.fn(),
    reopenIncoming: jest.fn(),
    committed: () => ({ live, settled: true }),
  };
}

function liveEvents() {
  return mockTrack.mock.calls.filter(([e]) => e === "went_live" || e === "go_live_failed");
}

beforeEach(() => {
  jest.useRealTimers();
  __resetArenaStoreForTests();
  mockTrack.mockReset();
});

describe("went_live / go_live_failed", () => {
  it("a tapped go-live that lands sends went_live once, with only attempt: tap", async () => {
    registerArenaController(liveController(async () => true));
    let r: unknown;
    await act(async () => {
      r = await liveSwitch.goLive();
    });
    expect(r).toBe(true);
    expect(liveEvents()).toEqual([["went_live", { attempt: "tap" }]]);
  });

  it("a tapped go-live whose write fails sends go_live_failed (error) and no went_live", async () => {
    registerArenaController(liveController(async () => false));
    await act(async () => {
      await liveSwitch.goLive();
    });
    expect(liveEvents()).toEqual([["go_live_failed", { reason: "error" }]]);
  });

  it("a thrown attempt counts as an error", async () => {
    registerArenaController(
      liveController(async () => {
        throw new Error("net");
      }),
    );
    await act(async () => {
      await liveSwitch.goLive();
    });
    expect(liveEvents()).toEqual([["go_live_failed", { reason: "error" }]]);
  });

  it("a location sheet the athlete closed (ignored) sends go_live_failed (ignored)", async () => {
    registerArenaController(liveController(async () => "ignored"));
    await act(async () => {
      await liveSwitch.goLive();
    });
    expect(liveEvents()).toEqual([["go_live_failed", { reason: "ignored" }]]);
  });

  it("an attempt overtaken by an app-decided live intent sends nothing (not a tap)", async () => {
    jest.useFakeTimers();
    let release!: (v: boolean) => void;
    let calls = 0;
    registerArenaController(
      liveController(() => {
        calls += 1;
        // First attempt hangs until released; the second (the app's intent) lands.
        return calls === 1 ? new Promise<boolean>((r) => (release = r)) : Promise.resolve(true);
      }),
    );
    let p!: Promise<unknown>;
    act(() => {
      p = liveSwitch.goLive();
    });
    // The app (a restore) decides live meanwhile: the intent is no longer the athlete's tap.
    act(() => setAppLiveIntent(true));
    await act(async () => {
      // The tapped attempt fails, then the driver's next attempt (for the app's intent) lands.
      release(false);
      await p;
      // The driver waits out the cooldown before its next attempt.
      await jest.advanceTimersByTimeAsync(LIVE_SWITCH_COOLDOWN_MS + 100);
    });
    expect(calls).toBe(2);
    expect(liveEvents()).toEqual([]);
  });

  it("no owner: the tap is ignored before any attempt and nothing is sent", async () => {
    await expect(liveSwitch.goLive()).resolves.toBe("ignored");
    expect(liveEvents()).toEqual([]);
  });
});
