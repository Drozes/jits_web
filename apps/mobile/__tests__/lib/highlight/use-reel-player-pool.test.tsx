/**
 * The reel pool hook's native player lifecycle (jits-19w7.5, review round 3),
 * with the fake expo-video and the real `ReelVideo`: a fresh player is made
 * with `createVideoPlayer` when the visible reel's player breaks, the view
 * moves to it, and a retired fresh player is released only once no mounted
 * VideoView still renders it (a native player released under a bound
 * VideoView is a crash risk). The viewer's own useVideoPlayer players are
 * never released here (their hook does it): a retired one only drops its
 * item. On unmount the fresh players are released after their views are gone.
 */
import * as React from "react";
import { act, render } from "@testing-library/react-native";
import { AppState } from "react-native";

jest.mock("expo-video", () => require("../../support/fake-expo-video"));
jest.mock("expo-router", () => ({
  useFocusEffect: (cb: () => void | (() => void)) => {
    const R = require("react");
    R.useEffect(cb, [cb]);
  },
}));
jest.mock("expo-image", () => {
  const R = require("react");
  const RN = require("react-native");
  const Image = (props: Record<string, unknown>) => R.createElement(RN.View, props);
  Image.prefetch = () => Promise.resolve(true);
  Image.loadAsync = () => Promise.resolve({ release: jest.fn() });
  return { Image };
});
jest.mock("@/lib/video/use-playback-telemetry", () => ({
  usePlaybackTelemetry: () => ({ sourceAttached: jest.fn(), resigned: jest.fn(), playIntent: jest.fn(), firstFrame: jest.fn() }),
}));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
const mockCapture = jest.fn();
jest.mock("@/lib/error-tracking/sentry", () => ({
  captureMessage: (...a: unknown[]) => mockCapture(...a),
  captureException: jest.fn(),
}));

import { emitStatus, fakePlayers, fakeViews, resetFakeVideo, VideoView, type FakePlayer } from "../../support/fake-expo-video";
import { ReelVideo } from "@/components/highlight-viewer/reel-video";
import {
  REEL_RECOVERED_EVENT,
  RETIRED_RELEASE_DELAY_MS,
  UNMOUNT_RELEASE_DELAY_MS,
  useReelPlayerPool,
  useReelViewBinding,
} from "@/lib/highlight/use-reel-player-pool";
import type { ReelPoolController } from "@/lib/highlight/reel-player-pool";
import { __resetReelPrefsForTests } from "@/lib/highlight/reel-prefs";
import type { HighlightSource } from "@/lib/highlight/use-my-highlight";

function src(query = ""): HighlightSource {
  return { url: `https://signed/r0.mp4${query}`, posterUrl: null, posterPath: null, version: 1, durationS: 28, generation: 0 };
}

/** A view that still renders `player` (one that has not moved to the slot's new player yet). */
function Pin({ pool, player }: { pool: ReelPoolController; player: FakePlayer }) {
  useReelViewBinding(pool, player as never);
  return <VideoView player={player} testID="pinned-view" />;
}

function Harness({ onPool, pin }: { onPool: (pool: ReelPoolController) => void; pin?: FakePlayer | null }) {
  const pool = useReelPlayerPool();
  onPool(pool);
  return (
    <>
      {[0, 1, 2].map((k) => (
        <ReelVideo key={k} pool={pool} slot={k} index={k === 0 ? 0 : null} poster={null} mode={k === 0 ? "video" : "hidden"} />
      ))}
      {pin ? <Pin pool={pool} player={pin} /> : null}
    </>
  );
}

async function flush() {
  for (let i = 0; i < 5; i++) await Promise.resolve();
}

const recoveredSteps = () => mockCapture.mock.calls.filter((c) => c[0] === REEL_RECOVERED_EVENT).map((c) => c[1].tags["reels.step"]);

describe("useReelPlayerPool: fresh players and release safety (review round 3)", () => {
  let warn: jest.SpyInstance;
  beforeEach(() => {
    jest.useFakeTimers();
    resetFakeVideo();
    __resetReelPrefsForTests();
    mockCapture.mockClear();
    warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    warn.mockRestore();
  });

  async function mount() {
    let pool!: ReelPoolController;
    const onPool = (p: ReelPoolController) => {
      pool = p;
    };
    const view = render(<Harness onPool={onPool} />);
    const onError = jest.fn();
    await act(async () => {
      await flush();
      pool.onError(0, onError);
      pool.offer(0, "h0:1", src());
      pool.setActive(0, 1);
      await flush();
    });
    const originals = fakePlayers.slice(0, 3);
    return { view, pool: () => pool, onPool, onError, originals };
  }

  /** The player the slot-0 ReelVideo renders now (its last VideoView render). */
  function renderedPlayer(): FakePlayer {
    const reel = fakeViews.props.filter((p) => p.testID !== "pinned-view");
    // Three ReelVideos render per pass; slot 0 is the first of the last pass.
    return reel[reel.length - 3].player;
  }

  async function errorOn(player: FakePlayer, message = "decode failed") {
    await act(async () => {
      emitStatus(fakePlayers.indexOf(player), "error", message);
      await flush();
    });
  }

  it("a broken visible player gets a fresh one the view moves to; the original only drops its item and is never released here", async () => {
    const { pool, originals, onError } = await mount();
    const p0 = originals[0];
    expect(p0.source).toBe("https://signed/r0.mp4");
    await errorOn(p0);
    const fresh = pool().playerOf(0) as unknown as FakePlayer;
    expect(fresh).not.toBe(p0);
    expect(fakePlayers).toContain(fresh);
    expect(renderedPlayer()).toBe(fresh);
    expect(fresh.replaceAsync).toHaveBeenCalledWith("https://signed/r0.mp4");
    expect(recoveredSteps()).toEqual(["fresh_player"]);
    expect(onError).not.toHaveBeenCalled();
    // The retired original stops downloading (its item is dropped) but is not released by the pool.
    expect(p0.replaceAsync).toHaveBeenLastCalledWith(null);
    // A late error from the retired original is not this slot's any more.
    await errorOn(p0, "late");
    expect(recoveredSteps()).toEqual(["fresh_player"]);
    expect(onError).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(10 * RETIRED_RELEASE_DELAY_MS);
      await flush();
    });
    expect(p0.release).not.toHaveBeenCalled();
  });

  it("a retired fresh player is never released while a mounted VideoView still renders it; released RETIRED_RELEASE_DELAY_MS after the last one moves off", async () => {
    const { view, pool, onPool, originals, onError } = await mount();
    await errorOn(originals[0]);
    const f1 = pool().playerOf(0) as unknown as FakePlayer;
    // A view that has not moved off f1 yet.
    view.rerender(<Harness onPool={onPool} pin={f1} />);
    await errorOn(f1, "again");
    expect(onError).toHaveBeenCalledTimes(1);
    // The page's re-sign: load -> issue -> a fresh player (the load path).
    await act(async () => {
      pool().offer(0, "h0:1", src("?resigned"));
      await flush();
    });
    const f2 = pool().playerOf(0) as unknown as FakePlayer;
    expect(f2).not.toBe(f1);
    expect(renderedPlayer()).toBe(f2);
    expect(f1.replaceAsync).toHaveBeenLastCalledWith(null);
    await act(async () => {
      jest.advanceTimersByTime(10 * RETIRED_RELEASE_DELAY_MS);
      await flush();
    });
    expect(f1.release).not.toHaveBeenCalled();
    // The last view moves off: released after the delay, never while held.
    view.rerender(<Harness onPool={onPool} pin={null} />);
    await act(async () => {
      jest.advanceTimersByTime(RETIRED_RELEASE_DELAY_MS - 1);
    });
    expect(f1.release).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(f1.release).toHaveBeenCalledTimes(1);
    expect(f2.release).not.toHaveBeenCalled();
    expect(fakeViews.heldAtRelease).toEqual([]);
  });

  it("the load path's fresh player reaches the view before the retired one can be released (no pinned view needed)", async () => {
    const { pool, originals } = await mount();
    await errorOn(originals[0]);
    const f1 = pool().playerOf(0) as unknown as FakePlayer;
    await errorOn(f1, "again");
    await act(async () => {
      pool().offer(0, "h0:1", src("?resigned"));
      await flush();
      // Timers run inside the same act scope, before React commits the re-render.
      jest.advanceTimersByTime(10 * RETIRED_RELEASE_DELAY_MS);
      await flush();
    });
    const f2 = pool().playerOf(0) as unknown as FakePlayer;
    expect(renderedPlayer()).toBe(f2);
    await act(async () => {
      jest.advanceTimersByTime(RETIRED_RELEASE_DELAY_MS);
    });
    expect(f1.release).toHaveBeenCalledTimes(1);
    expect(fakeViews.heldAtRelease).toEqual([]);
  });

  it("on unmount the fresh players are released only after their views unmounted, UNMOUNT_RELEASE_DELAY_MS later; the originals never by the pool", async () => {
    const { view, pool, originals } = await mount();
    await errorOn(originals[0]);
    const f1 = pool().playerOf(0) as unknown as FakePlayer;
    view.unmount();
    expect(f1.release).not.toHaveBeenCalled();
    act(() => {
      jest.advanceTimersByTime(UNMOUNT_RELEASE_DELAY_MS - 1);
    });
    expect(f1.release).not.toHaveBeenCalled();
    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(f1.release).toHaveBeenCalledTimes(1);
    originals.forEach((p) => expect(p.release).not.toHaveBeenCalled());
    expect(fakeViews.heldAtRelease).toEqual([]);
  });

  it("a fresh player still bound to a view at unmount waits for that view too", async () => {
    // Defensive: every reel view unmounts with the viewer, but a view that outlives it still holds the player.
    const { view, pool, originals } = await mount();
    await errorOn(originals[0]);
    const p = pool();
    const f1 = p.playerOf(0) as unknown as FakePlayer;
    const unbind = p.bindView(f1 as never);
    view.unmount();
    act(() => {
      jest.advanceTimersByTime(20 * UNMOUNT_RELEASE_DELAY_MS);
    });
    expect(f1.release).not.toHaveBeenCalled();
    unbind();
    act(() => {
      jest.advanceTimersByTime(UNMOUNT_RELEASE_DELAY_MS);
    });
    expect(f1.release).toHaveBeenCalledTimes(1);
  });
});

describe("useReelPlayerPool: app state (jits-19w7.5 round 5)", () => {
  beforeEach(() => {
    resetFakeVideo();
    __resetReelPrefsForTests();
  });

  it("inactive marks the pool inactive without pausing it; background pauses; active clears both", async () => {
    const handlers: ((s: string) => void)[] = [];
    const spy = jest.spyOn(AppState, "addEventListener").mockImplementation(((_e: unknown, h: (s: string) => void) => {
      handlers.push(h);
      return { remove: jest.fn() };
    }) as never);
    try {
      let pool!: ReelPoolController;
      render(<Harness onPool={(p) => (pool = p)} />);
      await act(async () => {
        await flush();
      });
      const setInactive = jest.spyOn(pool, "setInactive");
      const setAppActive = jest.spyOn(pool, "setAppActive");
      const emit = (s: string) => act(() => handlers.forEach((h) => h(s)));
      emit("inactive");
      expect(setInactive).toHaveBeenLastCalledWith(true);
      expect(setAppActive).not.toHaveBeenCalled();
      emit("background");
      expect(setAppActive).toHaveBeenLastCalledWith(false);
      emit("active");
      expect(setInactive).toHaveBeenLastCalledWith(false);
      expect(setAppActive).toHaveBeenLastCalledWith(true);
    } finally {
      spy.mockRestore();
    }
  });
});
