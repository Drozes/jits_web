/**
 * The swipe viewer's player pool controller (jits-a4fw.5, spec 8.3): slot
 * assignment on index change, only the visible page plays, neighbours paused
 * at 0 with the poster until a first frame, tap to pause, sheets and blur
 * pause, in-place swaps, error routing and the legacy-aspect fit.
 */
const mockCaptureException = jest.fn();
jest.mock("@/lib/error-tracking/sentry", () => ({ captureException: (...a: unknown[]) => mockCaptureException(...a), captureMessage: jest.fn() }));

import {
  isReelAspect,
  MAX_FRESH_PLAYERS,
  MAX_FRESH_PLAYERS_PER_VIEWER,
  NEIGHBOUR_LOAD_DELAY_MS,
  PLAY_START_MAX_WAIT_MS,
  PLAY_START_TIMEOUT_MS,
  STALL_ESCALATE_MS,
  STALL_NUDGE_MAX,
  STALL_RESUME_MS,
  redactReelUrl,
  ReelPoolController,
  sanitizeReelError,
  SWAP_STALL_REPORT_MS,
  SWAP_STALL_SKIP_MS,
} from "@/lib/highlight/reel-player-pool";
import type { HighlightSource } from "@/lib/highlight/use-my-highlight";
import { PUBLIC_SIGN_REUSE_MS, signReuseMs } from "@/lib/highlight/reel-pager-math";

// Every pool a test makes is released after it: a stuck swap keeps its stall
// watch armed while its slot is the visible page.
const pools: ReelPoolController[] = [];
class TestPool extends ReelPoolController {
  constructor(...args: ConstructorParameters<typeof ReelPoolController>) {
    super(...args);
    pools.push(this);
  }
}
afterEach(() => pools.splice(0).forEach((p) => p.release()));

type Fake = {
  url: string | null;
  playing: boolean;
  /** Buffering: play() leaves playing false (iOS and Android report it so while loading). */
  buffering: boolean;
  currentTime: number;
  muted: boolean;
  status: string;
  /** expo-video's `bufferOptions` (set by the pool when it has buffer options). */
  bufferOptions?: unknown;
  /** expo-video's `bufferedPosition` (read by the start watch). */
  bufferedPosition?: number;
  play: jest.Mock;
  pause: jest.Mock;
  replaceAsync: jest.Mock;
};

function fakePlayer(): Fake {
  const p: Fake = {
    url: null,
    playing: false,
    buffering: false,
    currentTime: 0,
    muted: false,
    status: "idle",
    play: jest.fn(() => {
      if (!p.buffering) p.playing = true;
    }),
    pause: jest.fn(() => {
      p.playing = false;
    }),
    replaceAsync: jest.fn((url: string) => {
      p.url = url;
      p.playing = false;
      p.currentTime = 0;
      return Promise.resolve();
    }),
  };
  return p;
}

function src(n: number, over: Partial<HighlightSource> = {}): HighlightSource {
  return { url: `https://signed/r${n}.mp4`, posterUrl: null, posterPath: null, version: 1, durationS: 28, generation: 0, ...over };
}

async function flush() {
  await Promise.resolve();
  await Promise.resolve();
}

function setup(count = 5, start = 0, now: () => number = Date.now) {
  const players = [fakePlayer(), fakePlayer(), fakePlayer()];
  const hooks = { sourceAttached: jest.fn(), playIntent: jest.fn(), firstFrame: jest.fn() };
  const pool = new TestPool(players as never, hooks, now);
  for (let i = 0; i < count; i++) pool.offer(i, `h${i}:1`, src(i));
  pool.setActive(start, count);
  return { pool, players, hooks };
}

function deferredPlayers() {
  const players = [fakePlayer(), fakePlayer(), fakePlayer()];
  const pending = players.map(() => [] as Array<{ url: string; resolve: () => void; reject: () => void }>);
  let maxInFlight = 0;
  players.forEach((p, k) => {
    p.replaceAsync.mockImplementation(
      (url: string) =>
        new Promise<void>((resolve, reject) => {
          pending[k].push({ url, resolve: () => { p.url = url; resolve(); }, reject: () => reject(new Error("x")) });
          maxInFlight = Math.max(maxInFlight, pending[k].length);
        }),
    );
  });
  const settleOne = async (k: number, ok = true) => {
    const next = pending[k].shift();
    if (!next) return false;
    if (ok) next.resolve();
    else next.reject();
    await flush();
    return true;
  };
  return { players, pending, settleOne, maxInFlight: () => maxInFlight };
}

describe("ReelPoolController", () => {
  it("loads the visible page and its neighbours into their slots; only the visible one plays", async () => {
    const { pool, players } = setup(5, 1);
    await flush();
    expect(players.map((p) => p.url)).toEqual(["https://signed/r0.mp4", "https://signed/r1.mp4", "https://signed/r2.mp4"]);
    expect(players[1].playing).toBe(true);
    expect(players[0].playing).toBe(false);
    expect(players[2].playing).toBe(false);
    expect(pool.slotOf(1)).toBe(1);
    expect(pool.slotOf(4)).toBeNull();
  });

  it("a swipe re-points ONE slot; the page swiped to plays its preloaded item, the one left pauses at 0", async () => {
    const { pool, players } = setup(5, 1);
    await flush();
    players.forEach((p) => p.replaceAsync.mockClear());
    players[1].currentTime = 12;
    pool.setActive(2, 5);
    await flush();
    expect(players[0].replaceAsync).toHaveBeenCalledWith("https://signed/r3.mp4");
    expect(players[1].replaceAsync).not.toHaveBeenCalled();
    expect(players[2].replaceAsync).not.toHaveBeenCalled();
    expect(players[2].playing).toBe(true);
    expect(players[1].playing).toBe(false);
    expect(players[1].currentTime).toBe(0);
    expect(players[0].playing).toBe(false);
  });

  /** The player loaded its current item (`sourceLoad`), then its view drew a frame of it. */
  function frameOf(pool: ReelPoolController, players: Fake[], k: number) {
    pool.sourceLoaded(k, players[k].url);
    pool.firstFrame(k);
  }

  it("B4: covers a page with its poster until a frame of its item is up, never on readyToPlay or playingChange alone", async () => {
    const { pool, players } = setup(3, 0);
    await flush();
    expect(pool.snapshot(0).covered).toBe(true);
    pool.statusChanged(0, "readyToPlay");
    pool.playingChanged(0, true);
    // Ready and playing, but no frame drawn yet: the poster stays (an AVPlayerLayer can still be black).
    expect(pool.snapshot(0).covered).toBe(true);
    frameOf(pool, players, 0);
    expect(pool.snapshot(0).covered).toBe(false);
    expect(pool.snapshot(4)).toMatchObject({ slot: null, player: null, covered: true });
  });

  it("M3: a preloaded neighbour keeps its poster, even with a frame drawn, until it has played as the visible page", async () => {
    const { pool, players } = setup(5, 1);
    await flush();
    // The next reel's paused, never played layer drew its frame 0 off screen: it may be black on iOS.
    frameOf(pool, players, 2);
    expect(pool.snapshot(2).covered).toBe(true);
    // Landing on it: the visible page uses the frame rule alone, so its poster drops at once.
    pool.setActive(2, 5);
    expect(pool.snapshot(2).covered).toBe(false);
  });

  it("m2: a superseded item's late first frame never drops the poster of the item now wanted", async () => {
    const { players, settleOne } = deferredPlayers();
    const pool = new TestPool(players as never);
    pool.offer(0, "h0:1", src(0));
    pool.setActive(0, 3);
    // A new version is wanted while the first swap runs.
    pool.offer(0, "h0:2", src(0, { url: "https://signed/r0-v2.mp4", version: 2 }));
    await settleOne(0); // the old item lands: the latest goes out
    pool.sourceLoaded(0, "https://signed/r0.mp4");
    pool.firstFrame(0); // the old item's frame, late
    expect(pool.snapshot(0).covered).toBe(true);
    await settleOne(0);
    pool.firstFrame(0); // before its sourceLoad: not proven to be the new item
    expect(pool.snapshot(0).covered).toBe(true);
    pool.sourceLoaded(0, "https://signed/r0-v2.mp4");
    pool.firstFrame(0);
    expect(pool.snapshot(0).covered).toBe(false);
  });

  it("round 3 m1: a first frame that reaches JS before its sourceLoad uncovers once the sourceLoad arrives (either order)", async () => {
    const { pool, players } = setup(3, 0);
    await flush();
    // Frame first, then sourceLoad (iOS sends sourceLoad from a Task after an await).
    pool.firstFrame(0);
    expect(pool.snapshot(0).covered).toBe(true);
    pool.sourceLoaded(0, players[0].url);
    expect(pool.snapshot(0).covered).toBe(false);
    // sourceLoad first, then the frame.
    pool.setActive(1, 3);
    pool.sourceLoaded(1, players[1].url);
    expect(pool.snapshot(1).covered).toBe(true);
    pool.firstFrame(1);
    expect(pool.snapshot(1).covered).toBe(false);
  });

  it("round 3 m1: a frame kept for one load never counts for the next one", async () => {
    const { players, settleOne } = deferredPlayers();
    const pool = new TestPool(players as never);
    pool.offer(0, "h0:1", src(0));
    pool.setActive(0, 3);
    await settleOne(0);
    pool.firstFrame(0); // kept for this load
    pool.offer(0, "h0:2", src(0, { url: "https://signed/r0-v2.mp4", version: 2 }));
    await settleOne(0);
    pool.sourceLoaded(0, "https://signed/r0-v2.mp4");
    expect(pool.snapshot(0).covered).toBe(true);
  });

  it("B4: playback that moved past 0 uncovers when onFirstFrameRender never arrives", async () => {
    const { pool } = setup(3, 0);
    await flush();
    pool.playingChanged(0, true);
    pool.timeUpdate(0, 0, 28);
    expect(pool.snapshot(0).covered).toBe(true);
    pool.timeUpdate(0, 0.25, 28);
    expect(pool.snapshot(0).covered).toBe(false);
  });

  it("B3: a page swiped back to is covered by its poster again until a frame after the rewind is up", async () => {
    const { pool, players, hooks } = setup(5, 1);
    await flush();
    pool.playingChanged(1, true);
    frameOf(pool, players, 1);
    expect(pool.snapshot(1).covered).toBe(false);
    expect(hooks.firstFrame).toHaveBeenCalledTimes(1);
    pool.setActive(2, 5); // page 1 paused and rewound to 0
    expect(players[1].currentTime).toBe(0);
    expect(pool.snapshot(1).covered).toBe(true);
    pool.setActive(1, 5); // back: the seek left the layer on an old (or black) frame
    expect(pool.snapshot(1).covered).toBe(true);
    // iOS fires no new onFirstFrameRender for the same item: playback past 0 proves the frame.
    pool.playingChanged(1, true);
    expect(pool.snapshot(1).covered).toBe(true);
    // One update could still be from before the seek: two moving forward prove playback.
    pool.timeUpdate(1, 0.25, 28);
    expect(pool.snapshot(1).covered).toBe(true);
    pool.timeUpdate(1, 0.5, 28);
    expect(pool.snapshot(1).covered).toBe(false);
    // A view that does report a frame (Android) uncovers too, without a second telemetry first frame.
    pool.restart(1);
    expect(pool.snapshot(1).covered).toBe(true);
    pool.firstFrame(1);
    expect(pool.snapshot(1).covered).toBe(false);
    expect(hooks.firstFrame).toHaveBeenCalledTimes(1);
  });

  it("m3: a re-sign of the playing reel keeps it playing and its frame up while the swap runs, then resumes where it was", async () => {
    const { players, settleOne } = deferredPlayers();
    const pool = new TestPool(players as never);
    pool.offer(0, "h0:1", src(0));
    pool.setActive(0, 3);
    await settleOne(0);
    pool.playingChanged(0, true);
    pool.sourceLoaded(0, "https://signed/r0.mp4");
    pool.firstFrame(0);
    expect(players[0].playing).toBe(true);
    players[0].currentTime = 9;
    players[0].pause.mockClear();
    pool.offer(0, "h0:1", src(0, { url: "https://signed/r0.mp4?resigned" }));
    expect(players[0].pause).not.toHaveBeenCalled();
    expect(players[0].playing).toBe(true);
    expect(pool.snapshot(0).covered).toBe(false);
    players[0].currentTime = 11; // it kept playing until the swap went out (at once here)
    await settleOne(0);
    expect(players[0].url).toBe("https://signed/r0.mp4?resigned");
    expect(players[0].playing).toBe(true);
    expect(pool.snapshot(0).covered).toBe(false);
    expect(players[0].currentTime).toBe(9);
  });

  it("tap toggles pause / play on the visible page only; a new landing plays again", async () => {
    const { pool, players, hooks } = setup(3, 0);
    await flush();
    pool.toggle(0);
    expect(players[0].playing).toBe(false);
    expect(pool.snapshot(0).paused).toBe(true);
    expect(hooks.playIntent).toHaveBeenLastCalledWith(0, false);
    pool.toggle(1);
    expect(players[1].playing).toBe(false);
    pool.toggle(0);
    expect(players[0].playing).toBe(true);
    pool.toggle(0);
    pool.setActive(1, 3);
    expect(players[1].playing).toBe(true);
    expect(pool.snapshot(1).paused).toBe(false);
  });

  it("an open sheet and a blur pause the visible page; closing resumes it", async () => {
    const { pool, players } = setup(2, 0);
    await flush();
    pool.setSuspended(true);
    expect(players[0].playing).toBe(false);
    pool.setSuspended(false);
    expect(players[0].playing).toBe(true);
    pool.setFocused(false);
    expect(players[0].playing).toBe(false);
    pool.setFocused(true);
    expect(players[0].playing).toBe(true);
  });

  it("a page offering its source later is loaded into its slot then", async () => {
    const players = [fakePlayer(), fakePlayer(), fakePlayer()];
    const pool = new TestPool(players as never);
    pool.setActive(0, 2);
    expect(players[0].replaceAsync).not.toHaveBeenCalled();
    pool.offer(0, "h0:1", src(0));
    await flush();
    expect(players[0].url).toBe("https://signed/r0.mp4");
    expect(players[0].playing).toBe(true);
  });

  it("the same URL is never reloaded; a re-sign keeps the position, a new version starts over", async () => {
    const { pool, players, hooks } = setup(2, 0);
    await flush();
    frameOf(pool, players, 0);
    players[0].replaceAsync.mockClear();
    pool.offer(0, "h0:1", src(0));
    expect(players[0].replaceAsync).not.toHaveBeenCalled();
    players[0].currentTime = 9;
    pool.offer(0, "h0:1", src(0, { url: "https://signed/r0.mp4?resigned" }));
    expect(hooks.sourceAttached).toHaveBeenLastCalledWith(0, true);
    await flush();
    expect(players[0].currentTime).toBe(9);
    pool.offer(0, "h0:2", src(0, { url: "https://signed/r0-v2.mp4", version: 2 }));
    expect(hooks.sourceAttached).toHaveBeenLastCalledWith(0, false);
    await flush();
    expect(players[0].currentTime).toBe(0);
    expect(players[0].playing).toBe(true);
  });

  it("routes a player error to the page that owns the slot (the visible one at once, a neighbour once it is visible)", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    const { pool } = setup(2, 0);
    await flush();
    const onError = jest.fn();
    const onError0 = jest.fn();
    pool.onError(0, onError0);
    pool.onError(1, onError);
    pool.statusChanged(0, "error");
    expect(onError0).toHaveBeenCalledTimes(1);
    // A neighbour's error only marks its slot (jits-19w7.5 review): its page hears of it on landing.
    pool.statusChanged(1, "error");
    expect(onError).not.toHaveBeenCalled();
    pool.setActive(1, 2);
    // No fresh player in this pool: the broken player gets nothing new, the page cannot play.
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith({ final: true });
    warn.mockRestore();
  });

  it("mutes every player; reports a preloaded page; stops driving players after release", async () => {
    const { pool, players } = setup(3, 0);
    pool.setMuted(true);
    expect(players.every((p) => p.muted)).toBe(true);
    await flush();
    expect(pool.isLoaded(1)).toBe(true);
    expect(pool.isLoaded(2)).toBe(false);
    pool.release();
    expect(players[0].playing).toBe(false);
    pool.setFocused(true);
    expect(players[0].playing).toBe(false);
  });

  it("a legacy asset off 9:16 renders contain; a 9:16 reel covers", async () => {
    const { pool } = setup(2, 0);
    await flush();
    expect(pool.snapshot(0).fit).toBe("cover");
    pool.videoSize(0, 1920, 1080);
    expect(pool.snapshot(0).fit).toBe("contain");
    pool.videoSize(0, 1080, 1920);
    expect(pool.snapshot(0).fit).toBe("cover");
    expect(isReelAspect(1080, 1920)).toBe(true);
    expect(isReelAspect(1080, 1800)).toBe(true);
    expect(isReelAspect(1080, 2340)).toBe(false);
    expect(isReelAspect(1080, 1350)).toBe(false);
    expect(isReelAspect(0, 0)).toBe(true);
  });

  it("progress follows only the visible page", async () => {
    const { pool } = setup(2, 0);
    await flush();
    const cb = jest.fn();
    pool.subscribeProgress(cb);
    pool.timeUpdate(0, 7, 28);
    expect(pool.progress(0)).toBe(0.25);
    pool.timeUpdate(1, 7, 28);
    expect(pool.progress(1)).toBe(0);
    expect(cb).toHaveBeenCalledTimes(1);
  });

  describe("intent, never player.playing (review B1)", () => {
    function buffering() {
      const r = setup(5, 1);
      r.players.forEach((p) => (p.buffering = true));
      return r;
    }

    it("tap to pause while the reel still buffers really pauses", async () => {
      const { pool, players } = buffering();
      await flush();
      expect(players[1].play).toHaveBeenCalledTimes(1);
      expect(players[1].playing).toBe(false);
      players[1].pause.mockClear();
      pool.toggle(1);
      expect(players[1].pause).toHaveBeenCalled();
      pool.toggle(1);
      expect(players[1].play).toHaveBeenCalledTimes(2);
    });

    it("a sheet, a blur and a background during the buffer each pause", async () => {
      const { pool, players } = buffering();
      await flush();
      for (const close of [
        () => pool.setSuspended(true),
        () => pool.setFocused(false),
        () => pool.setAppActive(false),
      ]) {
        players[1].pause.mockClear();
        close();
        expect(players[1].pause).toHaveBeenCalled();
        pool.setSuspended(false);
        pool.setFocused(true);
        pool.setAppActive(true);
      }
    });

    it("play() is not spammed: a second apply keeps the intent", async () => {
      const { pool, players, hooks } = buffering();
      await flush();
      pool.setMuted(true);
      pool.setSuspended(false);
      expect(players[1].play).toHaveBeenCalledTimes(1);
      expect(hooks.playIntent.mock.calls.filter((c) => c[0] === 1 && c[1] === true)).toHaveLength(1);
    });

    it("a two-page jump pauses the page left behind even mid-buffer", async () => {
      const { pool, players } = buffering();
      await flush();
      players[1].pause.mockClear();
      pool.setActive(3, 5);
      await flush();
      expect(players[1].pause).toHaveBeenCalled();
      // 3 mod 3 = slot 0 now plays (intent), nothing else is asked to.
      expect(players[0].play).toHaveBeenCalled();
      expect(players[2].play).not.toHaveBeenCalled();
    });
  });

  it("foregrounding never resumes a viewer that lost focus (review M1)", async () => {
    const { pool, players } = setup(2, 0);
    await flush();
    pool.setFocused(false); // match detail pushed over the viewer
    pool.setAppActive(false);
    players[0].play.mockClear();
    pool.setAppActive(true);
    expect(players[0].play).not.toHaveBeenCalled();
    pool.setFocused(true);
    expect(players[0].play).toHaveBeenCalledTimes(1);
  });

  it("holds the first play until the mute preference is read", async () => {
    const players = [fakePlayer(), fakePlayer(), fakePlayer()];
    const pool = new TestPool(players as never);
    pool.setReady(false);
    pool.offer(0, "h0:1", src(0));
    pool.setActive(0, 1);
    await flush();
    expect(players[0].play).not.toHaveBeenCalled();
    pool.setReady(true);
    expect(players[0].play).toHaveBeenCalledTimes(1);
  });

  it("re-pointing a slot makes its old item's in-flight swap and errors stale", async () => {
    const { pool } = setup(5, 1);
    const onError = jest.fn();
    pool.onError(3, onError);
    pool.setActive(2, 5); // slot 0 re-pointed from page 0 to page 3, its swap still in flight
    pool.statusChanged(0, "error");
    expect(onError).not.toHaveBeenCalled();
    await flush();
    pool.statusChanged(0, "error");
    // Page 3 is a neighbour: its page hears of the error once it is the visible page.
    expect(onError).not.toHaveBeenCalled();
    pool.setActive(3, 5);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  describe("one native swap per player at a time (C1, jits-19w7.3)", () => {
    it("30 landings with no swap settling keep at most 1 in flight per player; the latest wanted source wins", async () => {
      const { players, pending, settleOne, maxInFlight } = deferredPlayers();
      const pool = new TestPool(players as never);
      const count = 40;
      for (let i = 0; i < count; i++) pool.offer(i, `h${i}:1`, src(i));
      pool.setActive(0, count);
      for (let a = 1; a <= 30; a++) {
        pool.setActive(a, count);
        // A late offer for a page already in its slot (a re-sign arriving) must not start a second swap.
        pool.offer(a, `h${a}:1`, src(a, { url: `https://signed/r${a}.mp4?late` }));
        expect(pool.inFlight().every((n) => n <= 1)).toBe(true);
        expect(pending.every((q) => q.length <= 1)).toBe(true);
      }
      expect(maxInFlight()).toBe(1);
      // Each in-flight swap settles; only then does the slot's latest wanted source go out, once.
      for (let k = 0; k < 3; k++) {
        while (await settleOne(k)) expect(pending[k].length).toBeLessThanOrEqual(1);
      }
      expect(maxInFlight()).toBe(1);
      // Active 30: slots hold pages 30 (slot 0), 31 (slot 1) and 29 (slot 2), each its latest source.
      expect(players[0].url).toBe("https://signed/r30.mp4?late");
      expect(players[1].url).toBe("https://signed/r31.mp4");
      expect(players[2].url).toBe("https://signed/r29.mp4?late");
      // 2 swaps per player at most: the one that was running, then the latest. Nothing re-issued after.
      players.forEach((p) => expect(p.replaceAsync.mock.calls.length).toBeLessThanOrEqual(2));
      expect(players[0].playing).toBe(true);
    });

    it("a superseded swap is never re-issued from its settle (no stale-settle reload)", async () => {
      const { players, pending, settleOne } = deferredPlayers();
      const pool = new TestPool(players as never);
      pool.offer(0, "h0:1", src(0));
      pool.setActive(0, 3);
      pool.offer(0, "h0:2", src(0, { url: "https://signed/r0-v2.mp4", version: 2 }));
      pool.offer(0, "h0:3", src(0, { url: "https://signed/r0-v3.mp4", version: 3 }));
      expect(players[0].replaceAsync).toHaveBeenCalledTimes(1);
      await settleOne(0);
      expect(players[0].replaceAsync).toHaveBeenCalledTimes(2);
      expect(players[0].replaceAsync).toHaveBeenLastCalledWith("https://signed/r0-v3.mp4");
      await settleOne(0);
      expect(pending[0]).toHaveLength(0);
      expect(players[0].replaceAsync).toHaveBeenCalledTimes(2);
      expect(pool.loadedVersion(0)).toBe(3);
    });

    it("a failed running swap still hands over to the latest source; only the latest's failure is reported", async () => {
      const { players, settleOne } = deferredPlayers();
      const pool = new TestPool(players as never);
      const onError = jest.fn();
      pool.onError(0, onError);
      pool.offer(0, "h0:1", src(0));
      pool.setActive(0, 3);
      pool.offer(0, "h0:2", src(0, { url: "https://signed/r0-v2.mp4", version: 2 }));
      await settleOne(0, false);
      expect(onError).not.toHaveBeenCalled();
      expect(players[0].replaceAsync).toHaveBeenLastCalledWith("https://signed/r0-v2.mp4");
      await settleOne(0, false);
      expect(onError).toHaveBeenCalledTimes(1);
    });

    describe("m1: a stalled swap", () => {
      beforeEach(() => jest.useFakeTimers());
      afterEach(() => jest.useRealTimers());

      it("is reported once after 5 s, and the visible page goes to its error path every 8 s while it stays stuck; never a second native call", async () => {
        const { players } = deferredPlayers();
        const swapStalled = jest.fn();
        const pool = new TestPool(players as never, { swapStalled });
        const onError = jest.fn();
        pool.onError(0, onError);
        pool.offer(0, "h0:1", src(0));
        pool.setActive(0, 3);
        jest.advanceTimersByTime(SWAP_STALL_REPORT_MS - 1);
        expect(swapStalled).not.toHaveBeenCalled();
        jest.advanceTimersByTime(1);
        expect(swapStalled).toHaveBeenCalledWith(0, true);
        expect(onError).not.toHaveBeenCalled();
        jest.advanceTimersByTime(SWAP_STALL_SKIP_MS - SWAP_STALL_REPORT_MS);
        expect(onError).toHaveBeenCalledTimes(1);
        jest.advanceTimersByTime(SWAP_STALL_SKIP_MS);
        expect(onError).toHaveBeenCalledTimes(2);
        // Round 3 m4: it keeps watching while the page is visible (the page re-signs once, then fails and skips).
        jest.advanceTimersByTime(SWAP_STALL_SKIP_MS * 3);
        expect(onError).toHaveBeenCalledTimes(5);
        expect(swapStalled).toHaveBeenCalledTimes(1);
        expect(players[0].replaceAsync).toHaveBeenCalledTimes(1);
        // Once the viewer moves on, the slot is no longer watched.
        pool.setActive(3, 3);
        jest.advanceTimersByTime(60_000);
        expect(onError).toHaveBeenCalledTimes(5);
      });

      it("round 3 m3: a page error handler that throws on a stall is reported and the watch goes on", async () => {
        const { players } = deferredPlayers();
        const pool = new TestPool(players as never);
        const onError = jest.fn(() => {
          throw new Error("page");
        });
        pool.onError(0, onError);
        pool.offer(0, "h0:1", src(0));
        pool.setActive(0, 3);
        expect(() => jest.advanceTimersByTime(SWAP_STALL_SKIP_MS * 2)).not.toThrow();
        expect(onError).toHaveBeenCalledTimes(2);
        expect(mockCaptureException).toHaveBeenCalledWith(expect.any(Error), undefined, { "reels.guard": "player.swap_stall" });
      });

      it("round 3 m2: only the visible page's stall is reported, once per viewer session", async () => {
        const { players } = deferredPlayers();
        const swapStalled = jest.fn();
        const pool = new TestPool(players as never, { swapStalled });
        for (let i = 0; i < 5; i++) pool.offer(i, `h${i}:1`, src(i));
        pool.setActive(1, 5);
        jest.advanceTimersByTime(SWAP_STALL_REPORT_MS);
        expect(swapStalled.mock.calls).toEqual([[1, true]]);
        // Another stuck page later in the same session is not reported again.
        pool.setActive(2, 5);
        jest.advanceTimersByTime(60_000);
        expect(swapStalled).toHaveBeenCalledTimes(1);
      });

      it("round 3 m4: a page landed on while its preload is still stuck goes to its error path 8 s later", async () => {
        const { players, settleOne } = deferredPlayers();
        const pool = new TestPool(players as never);
        const onError = jest.fn();
        pool.onError(1, onError);
        for (let i = 0; i < 3; i++) pool.offer(i, `h${i}:1`, src(i));
        pool.setActive(0, 3);
        await settleOne(0);
        jest.advanceTimersByTime(30_000);
        expect(onError).not.toHaveBeenCalled();
        pool.setActive(1, 3);
        jest.advanceTimersByTime(SWAP_STALL_SKIP_MS - 1);
        expect(onError).not.toHaveBeenCalled();
        jest.advanceTimersByTime(1);
        expect(onError).toHaveBeenCalledTimes(1);
      });

      it("round 3 M1: a stall re-sign of a reel that never loaded is a new item: nothing plays the old item and it starts at 0", async () => {
        const { players, settleOne } = deferredPlayers();
        const pool = new TestPool(players as never);
        // Slot 0 shows reel A first (settled, a frame up, playing).
        pool.offer(0, "hA:1", src(0));
        pool.setActive(0, 1);
        await settleOne(0);
        pool.sourceLoaded(0, players[0].url);
        pool.firstFrame(0);
        expect(players[0].playing).toBe(true);
        players[0].currentTime = 12;
        // Re-pointed to reel B, whose first swap hangs.
        pool.offer(0, "hB:1", src(1));
        pool.onError(0, () => pool.offer(0, "hB:1", src(1, { url: "https://signed/r1.mp4?resigned" })));
        jest.advanceTimersByTime(SWAP_STALL_SKIP_MS);
        players[0].play.mockClear();
        // Anything that re-applies playback (a hold released, a sheet closed) never plays the old item.
        pool.setHeld(true);
        pool.setHeld(false);
        expect(players[0].play).not.toHaveBeenCalled();
        expect(pool.snapshot(0).covered).toBe(true);
        // The hung swap finally ends (the layer still at the old item's 12 s):
        // the re-signed URL goes out and starts at 0, never seeked to 12.
        await settleOne(0);
        players[0].currentTime = 0;
        await settleOne(0);
        expect(players[0].url).toBe("https://signed/r1.mp4?resigned");
        expect(players[0].currentTime).toBe(0);
      });

      it("a neighbour's stall is neither reported nor sent to its page, and a swap that settles in time is never reported", async () => {
        const { players, settleOne } = deferredPlayers();
        const swapStalled = jest.fn();
        const pool = new TestPool(players as never, { swapStalled });
        const onError = jest.fn();
        pool.onError(0, onError);
        pool.onError(2, onError);
        for (let i = 0; i < 5; i++) pool.offer(i, `h${i}:1`, src(i));
        pool.setActive(1, 5);
        await settleOne(1);
        // The visible reel plays (else its start watch would reload it, jits-19w7.5).
        pool.sourceLoaded(1, players[1].url);
        pool.firstFrame(1);
        pool.playingChanged(1, true);
        jest.advanceTimersByTime(30_000);
        expect(swapStalled).not.toHaveBeenCalled();
        expect(onError).not.toHaveBeenCalled();
      });
    });

    it("C4 (review M2): a page error handler that throws on a failed swap still re-applies playback and notifies", async () => {
      const { players, settleOne } = deferredPlayers();
      const pool = new TestPool(players as never);
      const listener = jest.fn();
      pool.subscribe(listener);
      pool.onError(0, () => {
        throw new Error("page");
      });
      pool.offer(0, "h0:1", src(0));
      pool.setActive(0, 3);
      listener.mockClear();
      const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
      await settleOne(0, false);
      expect(listener).toHaveBeenCalled();
      // The slot is free again (nothing in flight), but a rejected swap marks
      // its player broken (round 3): with no fresh player in this pool, a
      // re-signed source is never loaded into it.
      expect(pool.inFlight()).toEqual([0, 0, 0]);
      const page = jest.fn();
      pool.onError(0, page);
      pool.offer(0, "h0:1", src(0, { url: "https://signed/r0.mp4?again" }));
      expect(players[0].replaceAsync).toHaveBeenCalledTimes(1);
      expect(page).toHaveBeenCalledWith({ final: true });
      warn.mockRestore();
    });

    it("m4: a swap still running when the pool is released is issued again when it is re-armed", async () => {
      const { players, settleOne } = deferredPlayers();
      const pool = new TestPool(players as never);
      pool.offer(0, "h0:1", src(0));
      pool.setActive(0, 3);
      pool.release();
      await settleOne(0);
      pool.start();
      expect(players[0].replaceAsync).toHaveBeenCalledTimes(2);
      expect(players[0].replaceAsync).toHaveBeenLastCalledWith("https://signed/r0.mp4");
      await settleOne(0);
      expect(players[0].playing).toBe(true);
    });

    it("m1: a new version for the playing reel pauses the old item and uncovers on playback after it lands", async () => {
      const { pool, players } = setup(3, 0);
      await flush();
      pool.firstFrame(0);
      expect(players[0].playing).toBe(true);
      pool.offer(0, "h0:2", src(0, { url: "https://signed/r0-v2.mp4", version: 2 }));
      expect(players[0].playing).toBe(false);
      expect(pool.snapshot(0).covered).toBe(true);
      await flush();
      expect(players[0].playing).toBe(true);
      // No playingChange event arrives (the player never really stopped): two moving time updates still prove the frame.
      pool.timeUpdate(0, 0.25, 28);
      pool.timeUpdate(0, 0.5, 28);
      expect(pool.snapshot(0).covered).toBe(false);
    });

    it("a load queued while the pool is released goes out when it is re-armed", async () => {
      const { players, settleOne } = deferredPlayers();
      const pool = new TestPool(players as never);
      pool.offer(0, "h0:1", src(0));
      pool.setActive(0, 3);
      pool.offer(0, "h0:2", src(0, { url: "https://signed/r0-v2.mp4", version: 2 }));
      pool.release();
      await settleOne(0);
      expect(players[0].replaceAsync).toHaveBeenCalledTimes(1);
      pool.start();
      expect(players[0].replaceAsync).toHaveBeenLastCalledWith("https://signed/r0-v2.mp4");
    });
  });

  it("an offer older than the reuse window is not loaded; a fresh offer reports itself", async () => {
    let t = 1_000_000;
    const players = [fakePlayer(), fakePlayer(), fakePlayer()];
    const pool = new TestPool(players as never, {}, () => t);
    pool.offer(1, "h1:1", src(1), t - 46 * 60_000);
    expect(pool.hasFreshOffer(1)).toBe(false);
    pool.setActive(0, 3);
    expect(players[1].replaceAsync).not.toHaveBeenCalled();
    pool.offer(1, "h1:1", src(1, { url: "https://signed/r1.mp4?fresh" }), t);
    expect(pool.hasFreshOffer(1)).toBe(true);
    expect(players[1].replaceAsync).toHaveBeenCalledWith("https://signed/r1.mp4?fresh");
    t += 46 * 60_000;
    expect(pool.hasFreshOffer(1)).toBe(false);
  });

  it("m2: a public offer (900 s signature) carries its own shorter max age: stale after 12 minutes, not 45", async () => {
    let t = 1_000_000;
    const players = [fakePlayer(), fakePlayer(), fakePlayer()];
    const pool = new TestPool(players as never, {}, () => t);
    pool.offer(1, "p1:3", src(1), t, PUBLIC_SIGN_REUSE_MS);
    expect(PUBLIC_SIGN_REUSE_MS).toBe(12 * 60_000);
    expect(pool.hasFreshOffer(1)).toBe(true);
    t += 12 * 60_000;
    expect(pool.hasFreshOffer(1)).toBe(false);
    // An expired public offer is never loaded into a slot (the page re-signs).
    pool.offer(2, "p2:3", src(2), t - 13 * 60_000, PUBLIC_SIGN_REUSE_MS);
    pool.setActive(1, 3);
    expect(players[2].replaceAsync).not.toHaveBeenCalled();
    // An own offer of the same age is still fresh.
    pool.offer(0, "h0:1", src(0), t - 13 * 60_000);
    expect(pool.hasFreshOffer(0)).toBe(true);
  });

  it("a swipe resets the progress bar of the page left", async () => {
    const { pool } = setup(3, 0);
    await flush();
    const cb = jest.fn();
    pool.subscribeProgress(cb);
    pool.timeUpdate(0, 14, 28);
    pool.setActive(1, 3);
    expect(pool.progress(0)).toBe(0);
    expect(cb).toHaveBeenCalledTimes(2);
  });

  it("the loading page after the last reel plays nothing", async () => {
    const { pool, players } = setup(3, 2);
    await flush();
    pool.setActive(3, 3);
    expect(players.every((p) => !p.playing)).toBe(true);
  });
});

describe("signReuseMs (m3: the reuse window follows the TTL)", () => {
  it("is 45 minutes for the own hour and 12 minutes for the public 15", () => {
    expect(signReuseMs(3600)).toBe(45 * 60_000);
    expect(signReuseMs(900)).toBe(12 * 60_000);
    expect(signReuseMs(60)).toBe(0);
  });
});

describe("stories playback (jits-19w7.1, spec 8.3)", () => {
  async function playing() {
    const r = setup(5, 0);
    await flush();
    r.pool.setReady(true);
    r.pool.statusChanged(0, "readyToPlay");
    return r;
  }

  it("a hold pauses the current reel and releasing resumes it where it was (S3)", async () => {
    const { pool, players } = await playing();
    players[0].play.mockClear();
    pool.setHeld(true);
    expect(players[0].pause).toHaveBeenCalled();
    expect(players[0].playing).toBe(false);
    pool.setHeld(false);
    expect(players[0].play).toHaveBeenCalled();
  });

  it("counts playback only while it plays, and only the current reel's", async () => {
    const { pool } = await playing();
    pool.timeUpdate(0, 0.25, 28);
    pool.timeUpdate(0, 0.75, 28);
    expect(pool.playedSeconds(0)).toBeCloseTo(0.5);
    // A seek jump is not playback.
    pool.timeUpdate(0, 10, 28);
    expect(pool.playedSeconds(0)).toBeCloseTo(0.5);
    pool.setHeld(true);
    pool.timeUpdate(0, 10.5, 28);
    expect(pool.playedSeconds(0)).toBeCloseTo(0.5);
    expect(pool.playedSeconds(1)).toBe(0);
  });

  it("playToEnd holds the last frame, fills the segment and tells the viewer once (S8)", async () => {
    const { pool, players } = await playing();
    const ended = jest.fn();
    pool.onEnded(ended);
    pool.playedToEnd(0);
    pool.playedToEnd(0);
    expect(ended).toHaveBeenCalledTimes(1);
    expect(ended).toHaveBeenCalledWith(0);
    expect(pool.hasEnded(0)).toBe(true);
    expect(pool.progress(0)).toBe(1);
    expect(players[0].playing).toBe(false);
    // An ended reel is not resumed by a release.
    pool.setHeld(true);
    pool.setHeld(false);
    expect(players[0].playing).toBe(false);
    // A neighbour ending is not the viewer's business.
    pool.playedToEnd(1);
    expect(ended).toHaveBeenCalledTimes(1);
  });

  it("restart plays the reel again from 0 (left tap on the first reel)", async () => {
    const { pool, players } = await playing();
    pool.timeUpdate(0, 20, 28);
    pool.playedToEnd(0);
    pool.restart(0);
    expect(pool.hasEnded(0)).toBe(false);
    expect(pool.progress(0)).toBe(0);
    expect(players[0].currentTime).toBe(0);
    expect(players[0].playing).toBe(true);
  });

  it("the athlete's pause is separate from a hold", async () => {
    const { pool, players } = await playing();
    pool.toggle(0);
    expect(pool.isUserPaused()).toBe(true);
    pool.setHeld(true);
    pool.setHeld(false);
    expect(players[0].playing).toBe(false);
    pool.toggle(0);
    expect(pool.isUserPaused()).toBe(false);
    expect(players[0].playing).toBe(true);
  });
});

describe("stuck reels: start watch, recovery ladder, visible first (jits-19w7.5)", () => {
  let warn: jest.SpyInstance;
  beforeEach(() => {
    jest.useFakeTimers();
    warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    warn.mockRestore();
  });

  function stuckPool(opts: { url?: string; withFresh?: boolean } = {}) {
    const players = [fakePlayer(), fakePlayer(), fakePlayer()];
    const made: Fake[] = [];
    const freshPlayer = jest.fn(() => {
      const p = fakePlayer();
      made.push(p);
      return p;
    });
    const recovered = jest.fn();
    const retired = jest.fn();
    const pool = new TestPool(players as never, { recovered, retired, ...(opts.withFresh === false ? {} : { freshPlayer: freshPlayer as never }) });
    const onError = jest.fn();
    pool.onError(0, onError);
    pool.offer(0, "h0:1", src(0, opts.url ? { url: opts.url } : {}));
    pool.setActive(0, 1);
    return { pool, players, made, freshPlayer, recovered, retired, onError };
  }

  function plays(pool: ReelPoolController, url: string | null, k = 0) {
    pool.sourceLoaded(k, url);
    pool.firstFrame(k);
    pool.playingChanged(k, true);
  }

  const steps = (recovered: jest.Mock) => recovered.mock.calls.map((c) => c[1]);

  it("a settled visible reel with no playing frame is reloaded, then given a fresh player, then handed to its page, and never again for that load", async () => {
    const { pool, players, made, freshPlayer, recovered, onError } = stuckPool();
    await flush();
    expect(players[0].replaceAsync).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(PLAY_START_TIMEOUT_MS - 1);
    expect(recovered).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    // Step 1: the same item again, on the same player.
    expect(steps(recovered)).toEqual(["reload"]);
    expect(players[0].replaceAsync).toHaveBeenCalledTimes(2);
    expect(players[0].replaceAsync).toHaveBeenLastCalledWith("https://signed/r0.mp4");
    await flush();
    jest.advanceTimersByTime(PLAY_START_TIMEOUT_MS);
    // Step 2: a fresh native player for the slot; the broken one drops its item.
    expect(steps(recovered)).toEqual(["reload", "fresh_player"]);
    expect(freshPlayer).toHaveBeenCalledWith(0, players[0]);
    expect(pool.playerOf(0)).toBe(made[0]);
    expect(pool.snapshot(0).player).toBe(made[0]);
    expect(players[0].replaceAsync).toHaveBeenLastCalledWith(null);
    expect(made[0].replaceAsync).toHaveBeenCalledWith("https://signed/r0.mp4");
    await flush();
    expect(made[0].play).toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    jest.advanceTimersByTime(PLAY_START_TIMEOUT_MS);
    // Step 3: the page's error path (re-sign once, then cannot play).
    expect(steps(recovered)).toEqual(["reload", "fresh_player", "page"]);
    expect(onError).toHaveBeenCalledTimes(1);
    // Bounded: nothing more for this load, however long it sits.
    jest.advanceTimersByTime(120_000);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(recovered).toHaveBeenCalledTimes(3);
    expect(freshPlayer).toHaveBeenCalledTimes(1);
    expect(pool.snapshot(0).covered).toBe(true);
  });

  it("the page's re-sign is watched again, and a second stuck load goes back to the page (which then fails)", async () => {
    const { pool, recovered, onError } = stuckPool();
    await flush();
    for (let i = 0; i < 3; i++) {
      jest.advanceTimersByTime(PLAY_START_TIMEOUT_MS);
      await flush();
    }
    expect(onError).toHaveBeenCalledTimes(1);
    pool.offer(0, "h0:1", src(0, { url: "https://signed/r0.mp4?resigned" }));
    await flush();
    jest.advanceTimersByTime(PLAY_START_TIMEOUT_MS);
    expect(steps(recovered)).toEqual(["reload", "fresh_player", "page", "page"]);
    expect(onError).toHaveBeenCalledTimes(2);
    jest.advanceTimersByTime(120_000);
    expect(onError).toHaveBeenCalledTimes(2);
  });

  it("a reel whose buffer is still growing gets more time, up to PLAY_START_MAX_WAIT_MS, and is never reloaded (round 4: its download is kept)", async () => {
    const { players, made, recovered } = stuckPool();
    let buffered = 0;
    Object.defineProperty(players[0], "bufferedPosition", { get: () => (buffered += 1) });
    await flush();
    jest.advanceTimersByTime(PLAY_START_MAX_WAIT_MS - 1);
    expect(recovered).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    // Still downloading at the cap: the player is the suspect, so a fresh one (no reload of the same item first).
    expect(steps(recovered)).toEqual(["fresh_player"]);
    expect(players[0].replaceAsync.mock.calls.filter((c) => c[0] !== null)).toHaveLength(1);
    expect(made).toHaveLength(1);
    expect(warn).toHaveBeenCalledWith("[reel-pool] start_stuck", expect.stringContaining('"waitedMs":20000'));
    expect(warn).toHaveBeenCalledWith("[reel-pool] start_stuck", expect.stringContaining('"growing":true'));
  });

  it("a playing frame ends the watch and starts the ladder over", async () => {
    const { pool, players, recovered } = stuckPool();
    await flush();
    jest.advanceTimersByTime(PLAY_START_TIMEOUT_MS);
    await flush();
    expect(steps(recovered)).toEqual(["reload"]);
    plays(pool, players[0].url);
    jest.advanceTimersByTime(120_000);
    expect(recovered).toHaveBeenCalledTimes(1);
    // The ladder was reset: the next trouble starts at the bottom again (an error goes to a fresh player, not the page).
    pool.statusChanged(0, "error", "x");
    expect(steps(recovered)).toEqual(["reload", "fresh_player"]);
  });

  it("a hold, a pause or a blur stops the watch; it restarts when the reel may play again", async () => {
    const { pool, recovered } = stuckPool();
    await flush();
    jest.advanceTimersByTime(PLAY_START_TIMEOUT_MS - 1000);
    pool.setHeld(true);
    jest.advanceTimersByTime(60_000);
    expect(recovered).not.toHaveBeenCalled();
    pool.setHeld(false);
    jest.advanceTimersByTime(PLAY_START_TIMEOUT_MS - 1);
    expect(recovered).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(recovered).toHaveBeenCalledTimes(1);
  });

  it("Try again (resetRecovery) starts the ladder over for the page's current load", async () => {
    const { pool, recovered, onError } = stuckPool();
    await flush();
    for (let i = 0; i < 3; i++) {
      jest.advanceTimersByTime(PLAY_START_TIMEOUT_MS);
      await flush();
    }
    expect(onError).toHaveBeenCalledTimes(1);
    pool.resetRecovery(0);
    jest.advanceTimersByTime(PLAY_START_TIMEOUT_MS);
    expect(steps(recovered)).toEqual(["reload", "fresh_player", "page", "reload"]);
  });

  it("a player error goes straight to a fresh player, then to the page; the message is logged without the signed query", async () => {
    const { pool, made, recovered, onError } = stuckPool({ url: "https://x.supabase.co/storage/v1/object/sign/highlights/m1/4ae9976d.mp4?token=SECRET" });
    await flush();
    pool.statusChanged(0, "error", "The operation could not be completed (-11800)");
    expect(recovered).toHaveBeenLastCalledWith(0, "fresh_player", "error", "The operation could not be completed (-11800)");
    expect(onError).not.toHaveBeenCalled();
    const line = warn.mock.calls.find((c) => c[0] === "[reel-pool] player_error");
    expect(line?.[1]).toContain("-11800");
    expect(line?.[1]).toContain("m1/4ae9976d.mp4");
    for (const call of warn.mock.calls) expect(String(call[1])).not.toContain("SECRET");
    expect(warn).toHaveBeenCalledWith("[reel-pool] recover", expect.stringContaining('"step":"fresh_player"'));
    await flush();
    expect(made[0].replaceAsync).toHaveBeenCalledTimes(1);
    pool.statusChanged(0, "error", "again");
    expect(onError).toHaveBeenCalledTimes(1);
    expect(steps(recovered)).toEqual(["fresh_player", "page"]);
  });

  it("an error for an item that has not settled is logged (stale) but not acted on", async () => {
    const { players } = deferredPlayers();
    const recovered = jest.fn();
    const pool = new TestPool(players as never, { recovered, freshPlayer: jest.fn(() => fakePlayer()) as never });
    const onError = jest.fn();
    pool.onError(0, onError);
    pool.offer(0, "h0:1", src(0));
    pool.setActive(0, 1);
    pool.statusChanged(0, "error", "late");
    expect(warn).toHaveBeenCalledWith("[reel-pool] player_error", expect.stringContaining('"stale":true'));
    expect(recovered).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it("without a fresh player (none supplied), an error goes to the page at once, as before", async () => {
    const { pool, recovered, onError } = stuckPool({ withFresh: false });
    await flush();
    pool.statusChanged(0, "error", "x");
    expect(steps(recovered)).toEqual(["page"]);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("a native swap that never settles on the visible page gets a fresh player before its page's error path", async () => {
    const { players, settleOne } = deferredPlayers();
    const made: Fake[] = [];
    const recovered = jest.fn();
    const pool = new TestPool(players as never, {
      recovered,
      freshPlayer: jest.fn(() => {
        const p = fakePlayer();
        made.push(p);
        return p;
      }) as never,
    });
    const onError = jest.fn();
    pool.onError(0, onError);
    pool.offer(0, "h0:1", src(0));
    pool.setActive(0, 1);
    jest.advanceTimersByTime(SWAP_STALL_SKIP_MS);
    expect(steps(recovered)).toEqual(["fresh_player"]);
    expect(onError).not.toHaveBeenCalled();
    // The hung swap is abandoned (one swap per player): the broken player is not asked to clear its item.
    expect(players[0].replaceAsync).toHaveBeenCalledTimes(1);
    expect(made[0].replaceAsync).toHaveBeenCalledWith("https://signed/r0.mp4");
    await flush();
    expect(made[0].play).toHaveBeenCalled();
    // The broken player's late settle changes nothing for the slot...
    await settleOne(0);
    expect(pool.inFlight()).toEqual([0, 0, 0]);
    expect(pool.playerOf(0)).toBe(made[0]);
    plays(pool, made[0].url);
    expect(pool.snapshot(0).covered).toBe(false);
    // ...and the retired player now drops the abandoned item (review nit 4).
    expect(players[0].replaceAsync).toHaveBeenCalledTimes(2);
    expect(players[0].replaceAsync).toHaveBeenLastCalledWith(null);
  });

  it("a fresh player gets the athlete's mute and the visible buffer", async () => {
    const players = [fakePlayer(), fakePlayer(), fakePlayer()];
    const made: Fake[] = [];
    const buffer = { visible: { preferredForwardBufferDuration: 0 }, neighbour: { preferredForwardBufferDuration: 2 } };
    const pool = new TestPool(
      players as never,
      {
        freshPlayer: jest.fn(() => {
          const p = fakePlayer();
          made.push(p);
          return p;
        }) as never,
      },
      Date.now,
      { buffer },
    );
    pool.setMuted(true);
    pool.offer(0, "h0:1", src(0));
    pool.setActive(0, 3);
    await flush();
    pool.statusChanged(0, "error", "x");
    expect(made[0].muted).toBe(true);
    expect(made[0].bufferOptions).toEqual(buffer.visible);
  });

  describe("broken players and the fresh-player budget (review 2026-12-11)", () => {
    function lanePool(count = 5, start = 1, opts: { fresh?: boolean } = {}) {
      const players = [fakePlayer(), fakePlayer(), fakePlayer()];
      const made: Fake[] = [];
      const freshPlayer = jest.fn(() => {
        const p = fakePlayer();
        made.push(p);
        return p;
      });
      const recovered = jest.fn();
      const retired = jest.fn();
      const pool = new TestPool(players as never, { recovered, retired, ...(opts.fresh === false ? {} : { freshPlayer: freshPlayer as never }) });
      const onError = Array.from({ length: count }, () => jest.fn());
      onError.forEach((h, i) => pool.onError(i, h));
      for (let i = 0; i < count; i++) pool.offer(i, `h${i}:1`, src(i));
      pool.setActive(start, count);
      return { pool, players, made, freshPlayer, recovered, retired, onError };
    }

    it("a neighbour's error spends nothing and reaches no page; landing on it loads its item on a fresh player, never on the broken one", async () => {
      const { pool, players, made, freshPlayer, recovered, onError } = lanePool();
      await flush();
      const n = pool.slotOf(2)!;
      pool.statusChanged(n, "error", "decode failed");
      expect(recovered).not.toHaveBeenCalled();
      expect(freshPlayer).not.toHaveBeenCalled();
      expect(onError[2]).not.toHaveBeenCalled();
      expect(warn).toHaveBeenCalledWith("[reel-pool] player_error", expect.stringContaining('"visible":false'));
      pool.setActive(2, 5);
      expect(freshPlayer).toHaveBeenCalledTimes(1);
      expect(pool.playerOf(n)).toBe(made[0]);
      expect(made[0].replaceAsync).toHaveBeenCalledWith("https://signed/r2.mp4");
      // The broken player only dropped its item: no reload on it.
      expect(players[n].replaceAsync.mock.calls).toEqual([["https://signed/r2.mp4"], [null]]);
      expect(recovered.mock.calls).toEqual([[n, "fresh_player", "error", "decode failed"]]);
      expect(onError[2]).not.toHaveBeenCalled();
      await flush();
      plays(pool, made[0].url, n);
      expect(pool.snapshot(2).covered).toBe(false);
    });

    it("one media-services reset failing all three players costs one fresh player now, and each neighbour one only when it is reached", async () => {
      const { pool, players, made, freshPlayer, recovered, onError } = lanePool();
      await flush();
      const v = pool.slotOf(1)!;
      for (let k = 0; k < 3; k++) pool.statusChanged(k, "error", "media services were reset");
      expect(freshPlayer).toHaveBeenCalledTimes(1);
      expect(steps(recovered)).toEqual(["fresh_player"]);
      await flush();
      plays(pool, made[0].url, v);
      // A swipe re-points page 0's broken slot to page 3: it holds that load (nothing goes into the broken player).
      const s0 = pool.slotOf(0)!;
      pool.setActive(2, 5);
      expect(pool.slotOf(3)).toBe(s0);
      expect(players[s0].replaceAsync.mock.calls).toEqual([["https://signed/r0.mp4"]]);
      expect(freshPlayer).toHaveBeenCalledTimes(2);
      await flush();
      plays(pool, made[1].url, pool.slotOf(2)!);
      pool.setActive(3, 5);
      expect(freshPlayer).toHaveBeenCalledTimes(3);
      expect(pool.playerOf(s0)).toBe(made[2]);
      expect(made[2].replaceAsync).toHaveBeenCalledWith("https://signed/r3.mp4");
      expect(steps(recovered)).toEqual(["fresh_player", "fresh_player", "fresh_player"]);
      onError.forEach((h) => expect(h).not.toHaveBeenCalled());
    });

    it("after a fresh player, a second error hands the page its re-sign, and that re-sign lands on another fresh player", async () => {
      const { pool, made, recovered, onError } = stuckPool();
      await flush();
      pool.statusChanged(0, "error", "first");
      await flush();
      pool.statusChanged(0, "error", "second");
      expect(steps(recovered)).toEqual(["fresh_player", "page"]);
      // Budget left: the page re-signs as usual (no `final`).
      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError.mock.calls[0]).toEqual([]);
      pool.offer(0, "h0:1", src(0, { url: "https://signed/r0.mp4?resigned" }));
      expect(made).toHaveLength(2);
      expect(pool.playerOf(0)).toBe(made[1]);
      expect(made[1].replaceAsync).toHaveBeenCalledWith("https://signed/r0.mp4?resigned");
      // The errored player got nothing new: it only dropped its item.
      expect(made[0].replaceAsync.mock.calls).toEqual([["https://signed/r0.mp4"], [null]]);
      expect(steps(recovered)).toEqual(["fresh_player", "page", "fresh_player"]);
    });

    it("a re-sign that comes back with the SAME url still reloads the broken visible slot on a fresh player (and only once)", async () => {
      const { pool, made, recovered, onError } = stuckPool();
      await flush();
      pool.statusChanged(0, "error", "first");
      await flush();
      pool.statusChanged(0, "error", "second");
      expect(onError).toHaveBeenCalledTimes(1);
      pool.offer(0, "h0:1", src(0));
      expect(made).toHaveLength(2);
      expect(pool.playerOf(0)).toBe(made[1]);
      expect(made[1].replaceAsync).toHaveBeenCalledWith("https://signed/r0.mp4");
      expect(made[0].replaceAsync.mock.calls).toEqual([["https://signed/r0.mp4"], [null]]);
      expect(steps(recovered)).toEqual(["fresh_player", "page", "fresh_player"]);
      // The slot is no longer broken: offering the same url again changes nothing.
      pool.offer(0, "h0:1", src(0));
      expect(made).toHaveLength(2);
      expect(made[1].replaceAsync).toHaveBeenCalledTimes(1);
    });

    it("with no fresh player left, the page is told final at once and nothing is loaded into the broken player; Try again refills", async () => {
      const { pool, made, freshPlayer, onError } = stuckPool();
      await flush();
      // Every load fails before a frame: the first error takes the ladder's
      // fresh player, each later one goes to the page, whose re-sign takes another.
      pool.statusChanged(0, "error", "e0");
      await flush();
      for (let i = 1; i < MAX_FRESH_PLAYERS; i++) {
        pool.statusChanged(0, "error", `e${i}`);
        expect(onError).toHaveBeenCalledTimes(i);
        pool.offer(0, "h0:1", src(0, { url: `https://signed/r0.mp4?s=${i}` }));
        await flush();
      }
      expect(freshPlayer).toHaveBeenCalledTimes(MAX_FRESH_PLAYERS);
      const last = made[MAX_FRESH_PLAYERS - 1];
      const callsBefore = last.replaceAsync.mock.calls.length;
      onError.mockClear();
      pool.statusChanged(0, "error", "out of players");
      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith({ final: true });
      // Even a re-sign that still arrives never goes into the broken player (and the page is not told twice).
      pool.offer(0, "h0:1", src(0, { url: "https://signed/r0.mp4?late" }));
      await flush();
      expect(last.replaceAsync.mock.calls.length).toBe(callsBefore);
      expect(freshPlayer).toHaveBeenCalledTimes(MAX_FRESH_PLAYERS);
      // Try again: the ladder and the budget start over, the retry plays on a fresh player.
      pool.resetRecovery(0);
      pool.offer(0, "h0:1", src(0, { url: "https://signed/r0.mp4?retry" }));
      expect(freshPlayer).toHaveBeenCalledTimes(MAX_FRESH_PLAYERS + 1);
      expect(pool.playerOf(0).replaceAsync).toHaveBeenCalledWith("https://signed/r0.mp4?retry");
    });

    it("a playing frame refills the budget, but a viewer never makes more than MAX_FRESH_PLAYERS_PER_VIEWER", async () => {
      const { pool, freshPlayer, onError } = stuckPool();
      await flush();
      for (let i = 0; i < MAX_FRESH_PLAYERS_PER_VIEWER; i++) {
        pool.statusChanged(0, "error", "x");
        await flush();
        plays(pool, (pool.playerOf(0) as unknown as Fake).url);
      }
      expect(freshPlayer).toHaveBeenCalledTimes(MAX_FRESH_PLAYERS_PER_VIEWER);
      expect(onError).not.toHaveBeenCalled();
      pool.statusChanged(0, "error", "x");
      expect(freshPlayer).toHaveBeenCalledTimes(MAX_FRESH_PLAYERS_PER_VIEWER);
      expect(onError).toHaveBeenCalledWith({ final: true });
    });

    it("an error repeated for the same load takes one step, calls the page once and reports once", async () => {
      const { pool, recovered, onError } = stuckPool();
      await flush();
      pool.statusChanged(0, "error", "a");
      await flush();
      pool.statusChanged(0, "error", "b");
      pool.statusChanged(0, "error", "b");
      pool.statusChanged(0, "error", "b");
      expect(steps(recovered)).toEqual(["fresh_player", "page"]);
      expect(onError).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith("[reel-pool] player_error", expect.stringContaining('"repeat":true'));
    });

    it("without a fresh-player hook, a repeated error still reaches the page once", async () => {
      const { pool, onError } = stuckPool({ withFresh: false });
      await flush();
      pool.statusChanged(0, "error", "x");
      pool.statusChanged(0, "error", "x");
      expect(onError).toHaveBeenCalledTimes(1);
    });

    it("a retired player with nothing in flight drops its item at once and is handed to the hook", async () => {
      const { pool, players, retired } = stuckPool();
      await flush();
      pool.statusChanged(0, "error", "x");
      expect(players[0].replaceAsync).toHaveBeenLastCalledWith(null);
      expect(retired).not.toHaveBeenCalled();
      await flush();
      expect(retired).toHaveBeenCalledWith(players[0]);
    });

    it("a retired player whose swap was abandoned is cleared once it settles, then handed to the hook", async () => {
      const { players, settleOne, pending } = deferredPlayers();
      const retired = jest.fn();
      const pool = new TestPool(players as never, { retired, freshPlayer: jest.fn(() => fakePlayer()) as never });
      pool.offer(0, "h0:1", src(0));
      pool.setActive(0, 1);
      jest.advanceTimersByTime(SWAP_STALL_SKIP_MS);
      expect(pool.playerOf(0)).not.toBe(players[0]);
      expect(players[0].replaceAsync).toHaveBeenCalledTimes(1);
      await settleOne(0);
      expect(pending[0].map((c) => c.url)).toEqual([null]);
      expect(retired).not.toHaveBeenCalled();
      await settleOne(0);
      expect(retired).toHaveBeenCalledWith(players[0]);
    });
  });

  describe("round 3 review (2026-12-11)", () => {
    function rejectOnce(p: Fake, message = "HTTP 403") {
      p.replaceAsync.mockImplementationOnce(() => Promise.reject(new Error(message)));
    }

    function freshHooks() {
      const made: Fake[] = [];
      const freshPlayer = jest.fn(() => {
        const p = fakePlayer();
        made.push(p);
        return p;
      });
      return { made, freshPlayer, recovered: jest.fn(), retired: jest.fn() };
    }

    it("1: a rejected swap on the visible slot marks it broken and recovers like an error: a fresh player now, and the page's re-sign lands on another fresh one", async () => {
      const { players, settleOne } = deferredPlayers();
      const { made, freshPlayer, recovered, retired } = freshHooks();
      const pool = new TestPool(players as never, { recovered, retired, freshPlayer: freshPlayer as never });
      const onError = jest.fn();
      pool.onError(0, onError);
      pool.offer(0, "h0:1", src(0));
      pool.setActive(0, 1);
      await settleOne(0, false);
      expect(warn).toHaveBeenCalledWith("[reel-pool] swap_rejected", expect.stringContaining('"visible":true'));
      expect(recovered.mock.calls).toEqual([[0, "fresh_player", "error", "swap_rejected"]]);
      expect(onError).not.toHaveBeenCalled();
      // The rejected player only drops its item; the same reel goes out on the fresh one.
      expect(pool.playerOf(0)).toBe(made[0]);
      expect(players[0].replaceAsync.mock.calls.map((c) => c[0])).toEqual(["https://signed/r0.mp4", null]);
      expect(made[0].replaceAsync).toHaveBeenCalledWith("https://signed/r0.mp4");
      // The fresh player's swap is rejected too: the page re-signs (budget left, not final)...
      rejectOnce(made[0]);
      pool.offer(0, "h0:1", src(0, { url: "https://signed/r0.mp4?again" }));
      await flush();
      expect(steps(recovered)).toEqual(["fresh_player", "page"]);
      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError.mock.calls[0]).toEqual([]);
      // ...and its re-sign never goes into the player whose swap was rejected.
      const before = made[0].replaceAsync.mock.calls.length;
      pool.offer(0, "h0:1", src(0, { url: "https://signed/r0.mp4?resigned" }));
      expect(pool.playerOf(0)).toBe(made[1]);
      expect(made[1].replaceAsync).toHaveBeenCalledWith("https://signed/r0.mp4?resigned");
      expect(made[0].replaceAsync.mock.calls.length).toBe(before + 1);
      expect(made[0].replaceAsync).toHaveBeenLastCalledWith(null);
      await flush();
      expect(retired).toHaveBeenCalledWith(made[0]);
    });

    it("1: a neighbour's rejected swap only marks its slot (no page, no fresh player); landing on it loads on a fresh player", async () => {
      const players = [fakePlayer(), fakePlayer(), fakePlayer()];
      const { made, freshPlayer, recovered } = freshHooks();
      const pool = new TestPool(players as never, { recovered, freshPlayer: freshPlayer as never });
      const onError = [jest.fn(), jest.fn(), jest.fn()];
      onError.forEach((h, i) => pool.onError(i, h));
      pool.offer(1, "h1:1", src(1));
      pool.setActive(1, 3);
      await flush();
      const n = pool.slotOf(2)!;
      rejectOnce(players[n]);
      pool.offer(2, "h2:1", src(2));
      await flush();
      expect(warn).toHaveBeenCalledWith("[reel-pool] swap_rejected", expect.stringContaining('"visible":false'));
      expect(onError[2]).not.toHaveBeenCalled();
      expect(freshPlayer).not.toHaveBeenCalled();
      expect(recovered).not.toHaveBeenCalled();
      pool.setActive(2, 3);
      expect(pool.playerOf(n)).toBe(made[0]);
      expect(made[0].replaceAsync).toHaveBeenCalledWith("https://signed/r2.mp4");
      expect(players[n].replaceAsync.mock.calls).toEqual([["https://signed/r2.mp4"], [null]]);
    });

    it("1: a rejected swap and a status error for the same load take one step", async () => {
      const { players, settleOne } = deferredPlayers();
      const { recovered } = freshHooks();
      const pool = new TestPool(players as never, { recovered });
      const onError = jest.fn();
      pool.onError(0, onError);
      pool.offer(0, "h0:1", src(0));
      pool.setActive(0, 1);
      await settleOne(0, false);
      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith({ final: true });
      pool.statusChanged(0, "error", "same load");
      expect(onError).toHaveBeenCalledTimes(1);
      expect(recovered).toHaveBeenCalledTimes(1);
    });

    it("2: a fresh player installed on the load path notifies before the retired one is handed over, and the view is told first", async () => {
      const { pool, made, retired } = stuckPool();
      await flush();
      pool.statusChanged(0, "error", "first");
      await flush();
      pool.statusChanged(0, "error", "second");
      const log: string[] = [];
      pool.subscribe(() => log.push(`emit:${made.indexOf(pool.playerOf(0) as unknown as Fake)}`));
      retired.mockImplementation((p: Fake) => log.push(`retired:${made.indexOf(p)}`));
      // The page's re-sign with a new URL: load -> issue -> a fresh player (no other notification on this path).
      pool.offer(0, "h0:1", src(0, { url: "https://signed/r0.mp4?resigned" }));
      expect(log[0]).toBe("emit:1");
      await flush();
      expect(log).toContain("retired:0");
      expect(log.indexOf("emit:1")).toBeLessThan(log.indexOf("retired:0"));
    });

    it("2: view bindings: a player is free once its last view moves off; a repeated unbind counts once", () => {
      const { pool, players } = stuckPool();
      const p = players[0] as never;
      const ran = jest.fn();
      pool.whenUnbound(p, ran);
      expect(ran).toHaveBeenCalledTimes(1);
      const a = pool.bindView(p);
      const b = pool.bindView(p);
      expect(pool.isViewBound(p)).toBe(true);
      pool.whenUnbound(p, ran);
      a();
      a();
      expect(ran).toHaveBeenCalledTimes(1);
      expect(pool.isViewBound(p)).toBe(true);
      b();
      expect(ran).toHaveBeenCalledTimes(2);
      expect(pool.isViewBound(p)).toBe(false);
    });

    it("3: an error from the slot's own player while its swap is in flight marks it broken: the watchdog then skips the reload on that player", async () => {
      const { players, settleOne } = deferredPlayers();
      const { made, freshPlayer, recovered } = freshHooks();
      const pool = new TestPool(players as never, { recovered, freshPlayer: freshPlayer as never });
      const onError = jest.fn();
      pool.onError(0, onError);
      pool.offer(0, "h0:1", src(0));
      pool.setActive(0, 1);
      pool.statusChanged(0, "error", "failed while loading");
      expect(warn).toHaveBeenCalledWith("[reel-pool] player_error", expect.stringContaining('"inFlight":true'));
      // No step for an item that has not settled...
      expect(recovered).not.toHaveBeenCalled();
      expect(onError).not.toHaveBeenCalled();
      await settleOne(0);
      jest.advanceTimersByTime(PLAY_START_TIMEOUT_MS);
      // ...but the stuck start goes straight to a fresh player, never a reload on the errored one.
      expect(steps(recovered)).toEqual(["fresh_player"]);
      expect(recovered.mock.calls[0][3]).toBe("failed while loading");
      expect(players[0].replaceAsync.mock.calls.map((c) => c[0])).toEqual(["https://signed/r0.mp4", null]);
      expect(made[0].replaceAsync).toHaveBeenCalledWith("https://signed/r0.mp4");
    });

    it("3: an error during a swap superseded by a newer load still marks the player; the newer load goes to a fresh player", async () => {
      const { players, settleOne } = deferredPlayers();
      const { made, freshPlayer } = freshHooks();
      const pool = new TestPool(players as never, { freshPlayer: freshPlayer as never });
      pool.offer(0, "h0:1", src(0));
      pool.setActive(0, 1);
      pool.offer(0, "h0:2", src(0, { url: "https://signed/r0-v2.mp4", version: 2 }));
      pool.statusChanged(0, "error", "x");
      await settleOne(0);
      // The superseded swap settled: the latest load is never handed to the errored player.
      expect(players[0].replaceAsync.mock.calls.map((c) => c[0])).toEqual(["https://signed/r0.mp4", null]);
      expect(made[0].replaceAsync).toHaveBeenCalledWith("https://signed/r0-v2.mp4");
    });

    it("4: a same-URL offer for a broken visible slot with no fresh player left tells the page final (never silent)", async () => {
      const { players, settleOne } = deferredPlayers();
      const pool = new TestPool(players as never);
      const onError = jest.fn();
      pool.onError(0, onError);
      pool.offer(0, "h0:1", src(0));
      pool.setActive(0, 1);
      pool.statusChanged(0, "error", "x");
      await settleOne(0);
      expect(onError).not.toHaveBeenCalled();
      // The page offers the same source again (its effect re-ran, or its re-sign came back unchanged).
      pool.offer(0, "h0:1", src(0));
      expect(onError).toHaveBeenCalledWith({ final: true });
      expect(players[0].replaceAsync).toHaveBeenCalledTimes(1);
    });
  });

  it("sanitizeReelError strips URLs to their file, queries, tokens and hosts", () => {
    const raw =
      'Error Domain=NSURLErrorDomain Code=-1001 "The request timed out." UserInfo={NSErrorFailingURLStringKey=https://rzowigdcdojlovlwwpkx.supabase.co/storage/v1/object/sign/highlights/m1/4ae9976d.mp4?token=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.sig, _kCFStreamErrorDomainKey=4} host cdn.example.com said no ?token=abc&x=1';
    const out = sanitizeReelError(raw)!;
    expect(out).toContain("<url:m1/4ae9976d.mp4>");
    expect(out).toContain("<host>");
    expect(out).toContain("-1001");
    expect(out).not.toMatch(/supabase\.co|example\.com|eyJ|token=abc|rzowigdcdojlovlwwpkx/);
    expect(sanitizeReelError("The operation could not be completed (CoreMediaErrorDomain error -12939.)")).toBe(
      "The operation could not be completed (CoreMediaErrorDomain error -12939.)",
    );
    expect(sanitizeReelError(null)).toBeNull();
    expect(sanitizeReelError(undefined)).toBeNull();
    expect(sanitizeReelError("x".repeat(1000))!.length).toBeLessThanOrEqual(303);
  });

  describe("visible first", () => {
    function lane(start = 1) {
      const players = [fakePlayer(), fakePlayer(), fakePlayer()];
      const buffer = { visible: { preferredForwardBufferDuration: 0 }, neighbour: { preferredForwardBufferDuration: 2 } };
      const pool = new TestPool(players as never, {}, Date.now, { visibleFirst: true, buffer });
      for (let i = 0; i < 5; i++) pool.offer(i, `h${i}:1`, src(i));
      pool.setActive(start, 5);
      return { pool, players, buffer };
    }

    it("neighbours load only once the visible reel plays", async () => {
      const { pool, players } = lane();
      await flush();
      expect(players.map((p) => p.url)).toEqual([null, "https://signed/r1.mp4", null]);
      plays(pool, players[1].url, 1);
      await flush();
      expect(players.map((p) => p.url)).toEqual(["https://signed/r0.mp4", "https://signed/r1.mp4", "https://signed/r2.mp4"]);
      // Neighbours stay paused, covered by the poster.
      expect(players[0].playing).toBe(false);
      expect(players[2].playing).toBe(false);
    });

    it("or NEIGHBOUR_LOAD_DELAY_MS after the landing, if the visible reel has not started", async () => {
      const { players } = lane();
      await flush();
      jest.advanceTimersByTime(NEIGHBOUR_LOAD_DELAY_MS - 1);
      expect(players[0].replaceAsync).not.toHaveBeenCalled();
      jest.advanceTimersByTime(1);
      await flush();
      expect(players[0].url).toBe("https://signed/r0.mp4");
      expect(players[2].url).toBe("https://signed/r2.mp4");
    });

    it("a swipe plays the preloaded reel at once and holds the new far neighbour until it plays", async () => {
      const { pool, players } = lane();
      await flush();
      plays(pool, players[1].url, 1);
      await flush();
      players.forEach((p) => p.replaceAsync.mockClear());
      pool.setActive(2, 5);
      await flush();
      // The page swiped to was preloaded: it plays, nothing new loads for it.
      expect(players[2].playing).toBe(true);
      expect(players[0].replaceAsync).not.toHaveBeenCalled();
      plays(pool, players[2].url, 2);
      await flush();
      expect(players[0].replaceAsync).toHaveBeenCalledWith("https://signed/r3.mp4");
    });

    it("a held neighbour landed on before the reel plays loads at once, not when the gate timer opens (round 9)", async () => {
      const { pool, players } = lane(0);
      await flush();
      expect(players.map((p) => p.url)).toEqual(["https://signed/r0.mp4", null, null]);
      // Swiped on before reel 0 played and before NEIGHBOUR_LOAD_DELAY_MS.
      pool.setActive(1, 5);
      expect(players[1].replaceAsync).toHaveBeenCalledWith("https://signed/r1.mp4");
      await flush();
      expect(players[1].url).toBe("https://signed/r1.mp4");
      // The other held neighbour still waits for the gate.
      expect(players[2].replaceAsync).not.toHaveBeenCalled();
      plays(pool, players[1].url, 1);
      await flush();
      expect(players[1].playing).toBe(true);
      expect(players[2].url).toBe("https://signed/r2.mp4");
    });

    it("a double flick lands on a held reel and loads it at once (round 9)", async () => {
      const { pool, players } = lane(0);
      await flush();
      pool.setActive(1, 5);
      await flush();
      // On to reel 2 before reel 1 plays: its load was held at both landings.
      pool.setActive(2, 5);
      expect(players[2].replaceAsync).toHaveBeenCalledWith("https://signed/r2.mp4");
      await flush();
      expect(players[2].url).toBe("https://signed/r2.mp4");
      // The new far neighbour (reel 3, re-pointed onto slot 0) is still held.
      expect(players[0].replaceAsync).toHaveBeenCalledTimes(1);
      expect(players[0].url).toBe("https://signed/r0.mp4");
      plays(pool, players[2].url, 2);
      await flush();
      expect(players[2].playing).toBe(true);
      expect(players[0].url).toBe("https://signed/r3.mp4");
    });

    it("the visible slot gets the visible buffer, the others the neighbour one, following a swipe", async () => {
      const { pool, players, buffer } = lane();
      expect(players.map((p) => p.bufferOptions)).toEqual([buffer.neighbour, buffer.visible, buffer.neighbour]);
      pool.setActive(2, 5);
      expect(players.map((p) => p.bufferOptions)).toEqual([buffer.neighbour, buffer.neighbour, buffer.visible]);
    });

    it("without visibleFirst, every slot loads at once (the default)", async () => {
      const { players } = setup(5, 1);
      await flush();
      expect(players.every((p) => p.url !== null)).toBe(true);
      expect(players[0].bufferOptions).toBeUndefined();
    });
  });

  it("redactReelUrl keeps the last two path segments and drops the query", () => {
    expect(redactReelUrl("https://x.co/storage/v1/object/sign/b/m1/clip.mp4?token=abc")).toBe("m1/clip.mp4");
    expect(redactReelUrl(null)).toBeNull();
  });
});

describe("start now, hitch if needed (jits-19w7.5 round 4)", () => {
  let warn: jest.SpyInstance;
  beforeEach(() => {
    jest.useFakeTimers();
    warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    warn.mockRestore();
  });

  function pool1(count = 1) {
    const players = [fakePlayer(), fakePlayer(), fakePlayer()];
    const made: Fake[] = [];
    const freshPlayer = jest.fn(() => {
      const p = fakePlayer();
      made.push(p);
      return p;
    });
    const recovered = jest.fn();
    const pool = new TestPool(players as never, { recovered, freshPlayer: freshPlayer as never });
    for (let i = 0; i < count; i++) pool.offer(i, `h${i}:1`, src(i));
    pool.setActive(0, count);
    return { pool, players, made, recovered };
  }

  function plays(pool: ReelPoolController, url: string | null, k = 0) {
    pool.sourceLoaded(k, url);
    pool.firstFrame(k);
    pool.playingChanged(k, true);
  }

  const steps = (recovered: jest.Mock) => recovered.mock.calls.map((c) => c[1]);
  const stallLines = () => warn.mock.calls.filter((c) => c[0] === "[reel-pool] stall");

  it("a stall after the first playing frame is nudged until it plays (round 4); one that makes no progress for STALL_ESCALATE_MS is reloaded (round 5)", async () => {
    const { pool, players, recovered } = pool1();
    await flush();
    plays(pool, players[0].url);
    players[0].play.mockClear();
    // AVPlayer with waitsToMinimizeStalling off stops when its buffer runs dry (expo-video: loading).
    players[0].buffering = true;
    players[0].status = "loading";
    players[0].playing = false;
    pool.playingChanged(0, false);
    expect(players[0].play).not.toHaveBeenCalled();
    jest.advanceTimersByTime(STALL_RESUME_MS);
    expect(players[0].play).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(STALL_RESUME_MS * 3);
    expect(players[0].play).toHaveBeenCalledTimes(4);
    // It plays again: the nudges stop.
    pool.playingChanged(0, true);
    jest.advanceTimersByTime(STALL_RESUME_MS * 5);
    expect(players[0].play).toHaveBeenCalledTimes(4);
    expect(recovered).not.toHaveBeenCalled();
    // A second stall with no progress at all: STALL_NUDGE_MAX nudges, then the ladder at STALL_ESCALATE_MS.
    players[0].play.mockClear();
    pool.playingChanged(0, false);
    jest.advanceTimersByTime(STALL_ESCALATE_MS - STALL_RESUME_MS);
    expect(players[0].play).toHaveBeenCalledTimes(STALL_NUDGE_MAX);
    expect(recovered).not.toHaveBeenCalled();
    jest.advanceTimersByTime(STALL_RESUME_MS);
    expect(steps(recovered)).toEqual(["reload"]);
    expect(recovered.mock.calls[0][2]).toBe("playback_stall");
    expect(players[0].replaceAsync).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledWith("[reel-pool] stall_stuck", expect.stringContaining('"complete":false'));
    expect(stallLines()).toHaveLength(2);
    expect(stallLines()[0][1]).toContain('"count":1');
  });

  it("data arriving again (readyToPlay) resumes a stalled reel at once", async () => {
    const { pool, players } = pool1();
    await flush();
    plays(pool, players[0].url);
    pool.playingChanged(0, false);
    players[0].play.mockClear();
    pool.statusChanged(0, "loading");
    expect(players[0].play).not.toHaveBeenCalled();
    pool.statusChanged(0, "readyToPlay");
    expect(players[0].play).toHaveBeenCalledTimes(1);
  });

  it("a stop the controller asked for (the athlete's pause, a hold, the end) and a neighbour are never resumed", async () => {
    const { pool, players } = pool1(3);
    await flush();
    plays(pool, players[0].url);
    players[0].play.mockClear();
    // The athlete's pause.
    pool.toggle(0);
    pool.playingChanged(0, false);
    pool.statusChanged(0, "readyToPlay");
    jest.advanceTimersByTime(STALL_RESUME_MS * 5);
    expect(players[0].play).not.toHaveBeenCalled();
    pool.toggle(0);
    pool.playingChanged(0, true);
    players[0].play.mockClear();
    // A hold while a stall's nudge is pending cancels it.
    pool.playingChanged(0, false);
    pool.setHeld(true);
    jest.advanceTimersByTime(STALL_RESUME_MS * 5);
    expect(players[0].play).not.toHaveBeenCalled();
    pool.setHeld(false);
    pool.playingChanged(0, true);
    players[0].play.mockClear();
    // The end of the reel.
    pool.playedToEnd(0);
    pool.playingChanged(0, false);
    jest.advanceTimersByTime(STALL_RESUME_MS * 5);
    expect(players[0].play).not.toHaveBeenCalled();
    // A neighbour that stops is not the visible reel.
    pool.playingChanged(1, false);
    pool.statusChanged(1, "readyToPlay");
    jest.advanceTimersByTime(STALL_RESUME_MS * 5);
    expect(players[1].play).not.toHaveBeenCalled();
    // Only the stop before the hold was a stall (the athlete's pause, the end and the neighbour were not).
    expect(stallLines()).toHaveLength(1);
  });

  it("a release stops the nudges", async () => {
    const { pool, players } = pool1();
    await flush();
    plays(pool, players[0].url);
    pool.playingChanged(0, false);
    pool.release();
    players[0].play.mockClear();
    jest.advanceTimersByTime(STALL_RESUME_MS * 5);
    expect(players[0].play).not.toHaveBeenCalled();
  });

  it("a reel waiting to start with a growing buffer is nudged to play on each extension", async () => {
    const { pool, players, recovered } = pool1();
    let buffered = 0;
    Object.defineProperty(players[0], "bufferedPosition", { get: () => (buffered += 1) });
    players[0].buffering = true; // play() is only an intent, as while the item loads
    await flush();
    players[0].play.mockClear();
    jest.advanceTimersByTime(PLAY_START_TIMEOUT_MS);
    expect(players[0].play).toHaveBeenCalledTimes(1);
    expect(recovered).not.toHaveBeenCalled();
    // It starts: a playing frame ends the watch.
    plays(pool, players[0].url);
    jest.advanceTimersByTime(PLAY_START_MAX_WAIT_MS * 2);
    expect(recovered).not.toHaveBeenCalled();
  });

  it("a reel whose whole file is buffered but never plays skips the reload (nothing to download again) and gets a fresh player", async () => {
    const { pool, players, made, recovered } = pool1();
    Object.defineProperty(players[0], "bufferedPosition", { get: () => 28 });
    Object.defineProperty(players[0], "duration", { get: () => 28 });
    await flush();
    jest.advanceTimersByTime(PLAY_START_TIMEOUT_MS);
    expect(steps(recovered)).toEqual(["fresh_player"]);
    expect(made).toHaveLength(1);
    expect(warn).toHaveBeenCalledWith("[reel-pool] start_stuck", expect.stringContaining('"complete":true'));
    expect(pool.playerOf(0)).toBe(made[0]);
  });

  it("a partial download that stopped arriving is still reloaded first (a new request may get it going)", async () => {
    const { players, recovered } = pool1();
    Object.defineProperty(players[0], "bufferedPosition", { get: () => 3 });
    Object.defineProperty(players[0], "duration", { get: () => 28 });
    await flush();
    jest.advanceTimersByTime(PLAY_START_TIMEOUT_MS);
    expect(steps(recovered)).toEqual(["reload"]);
    expect(players[0].replaceAsync).toHaveBeenCalledTimes(2);
  });

  it("with the iOS options, the reel swiped to gets waitsToMinimizeStalling false before it is told to play", async () => {
    const players = [fakePlayer(), fakePlayer(), fakePlayer()];
    const order: string[] = [];
    players.forEach((p, k) => {
      let value: unknown;
      Object.defineProperty(p, "bufferOptions", {
        get: () => value,
        set: (v: unknown) => {
          value = v;
          order.push(`buffer${k}:${JSON.stringify(v)}`);
        },
      });
      const play = p.play;
      p.play = jest.fn(() => {
        order.push(`play${k}`);
        play();
      }) as never;
    });
    const buffer = {
      visible: { preferredForwardBufferDuration: 0, waitsToMinimizeStalling: false },
      neighbour: { preferredForwardBufferDuration: 2, waitsToMinimizeStalling: false },
    };
    const pool = new TestPool(players as never, {}, Date.now, { visibleFirst: true, buffer });
    for (let i = 0; i < 3; i++) pool.offer(i, `h${i}:1`, src(i));
    pool.setActive(0, 3);
    await flush();
    plays(pool, players[0].url);
    await flush();
    order.length = 0;
    pool.setActive(1, 3);
    const write = order.indexOf(`buffer1:${JSON.stringify(buffer.visible)}`);
    expect(write).toBeGreaterThanOrEqual(0);
    expect(order.indexOf("play1")).toBeGreaterThan(write);
    expect(players.every((p) => (p.bufferOptions as { waitsToMinimizeStalling: boolean }).waitsToMinimizeStalling === false)).toBe(true);
  });

  it("the start watch keys on a played frame: playback moving forward proves it, with no playingChange at all", async () => {
    const { pool, players, recovered } = pool1();
    await flush();
    pool.timeUpdate(0, 0.1, 28);
    pool.timeUpdate(0, 0.4, 28);
    jest.advanceTimersByTime(PLAY_START_MAX_WAIT_MS * 2);
    expect(recovered).not.toHaveBeenCalled();
    expect(pool.snapshot(0).covered).toBe(false);
    expect(players[0].replaceAsync).toHaveBeenCalledTimes(1);
  });
});

describe("only real stalls are nudged; OS pauses stay paused; mid-play stall watch (jits-19w7.5 round 5)", () => {
  let warn: jest.SpyInstance;
  beforeEach(() => {
    jest.useFakeTimers();
    warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    warn.mockRestore();
  });

  function playingPool(opts: { buffered?: () => number; duration?: number } = {}) {
    const players = [fakePlayer(), fakePlayer(), fakePlayer()];
    const made: Fake[] = [];
    const freshPlayer = jest.fn(() => {
      const p = fakePlayer();
      made.push(p);
      return p;
    });
    const recovered = jest.fn();
    const pool = new TestPool(players as never, { recovered, freshPlayer: freshPlayer as never });
    const onError = jest.fn();
    pool.onError(0, onError);
    pool.offer(0, "h0:1", src(0));
    pool.setActive(0, 1);
    if (opts.buffered) Object.defineProperty(players[0], "bufferedPosition", { get: opts.buffered });
    if (opts.duration) Object.defineProperty(players[0], "duration", { get: () => opts.duration });
    return { pool, players, made, recovered, onError };
  }

  async function startPlaying(pool: ReelPoolController, p: Fake, k = 0) {
    await flush();
    p.status = "readyToPlay";
    pool.sourceLoaded(k, p.url);
    pool.firstFrame(k);
    pool.playingChanged(k, true);
    p.play.mockClear();
  }

  /** The player stops on its own with `status` (expo-video's status at that moment). */
  function stops(pool: ReelPoolController, p: Fake, status: string, k = 0) {
    p.status = status;
    p.playing = false;
    p.buffering = status !== "readyToPlay";
    pool.playingChanged(k, false);
  }

  const steps = (recovered: jest.Mock) => recovered.mock.calls.map((c) => c[1]);
  const lines = (event: string) => warn.mock.calls.filter((c) => c[0] === `[reel-pool] ${event}`);

  describe("OS pauses (headphones unplugged, audio interruptions)", () => {
    it("a stop while the item stays readyToPlay is never nudged: the reel stays paused and shows it", async () => {
      const { pool, players, recovered } = playingPool();
      await startPlaying(pool, players[0]);
      const emitted = jest.fn();
      pool.subscribe(emitted);
      // AirPods out: Apple pauses the AVPlayer on the route change; the item can still play.
      stops(pool, players[0], "readyToPlay");
      // The route change can re-send readyToPlay: still no play().
      pool.statusChanged(0, "readyToPlay");
      jest.advanceTimersByTime(STALL_RESUME_MS);
      expect(players[0].play).not.toHaveBeenCalled();
      expect(pool.snapshot(0).paused).toBe(true);
      expect(pool.isUserPaused()).toBe(true);
      expect(emitted).toHaveBeenCalled();
      expect(lines("os_pause")).toHaveLength(1);
      // However long it sits there: no nudge, no recovery, no stall log.
      jest.advanceTimersByTime(120_000);
      pool.statusChanged(0, "readyToPlay");
      expect(players[0].play).not.toHaveBeenCalled();
      expect(players[0].pause).toHaveBeenCalled();
      expect(recovered).not.toHaveBeenCalled();
      expect(lines("stall")).toHaveLength(0);
    });

    it("the athlete resumes an OS pause: Play (accessibility, magic tap) or a hold released", async () => {
      const { pool, players } = playingPool();
      await startPlaying(pool, players[0]);
      stops(pool, players[0], "readyToPlay");
      jest.advanceTimersByTime(STALL_RESUME_MS);
      expect(pool.snapshot(0).paused).toBe(true);
      // Play (C-V14 / magic tap toggles it).
      pool.toggle(0);
      expect(players[0].play).toHaveBeenCalledTimes(1);
      expect(pool.snapshot(0).paused).toBe(false);
      pool.playingChanged(0, true);
      // The OS pauses it again; this time a hold, released, resumes it.
      players[0].play.mockClear();
      stops(pool, players[0], "readyToPlay");
      jest.advanceTimersByTime(STALL_RESUME_MS);
      expect(pool.snapshot(0).paused).toBe(true);
      pool.setHeld(true);
      expect(players[0].play).not.toHaveBeenCalled();
      pool.setHeld(false);
      expect(players[0].play).toHaveBeenCalledTimes(1);
      expect(pool.isUserPaused()).toBe(false);
    });

    it("a hold released while the player stays stopped (readyToPlay) is checked again: the OS still holds it, so it reads paused (the viewer draws its play glyph, round 6)", async () => {
      const { pool, players } = playingPool();
      await startPlaying(pool, players[0]);
      pool.setHeld(true);
      pool.playingChanged(0, false);
      players[0].play.mockImplementation(() => undefined); // play() does not take (an interruption is on)
      pool.setHeld(false);
      expect(players[0].play).toHaveBeenCalledTimes(1);
      jest.advanceTimersByTime(STALL_RESUME_MS);
      expect(players[0].play).toHaveBeenCalledTimes(1);
      expect(pool.snapshot(0).paused).toBe(true);
    });

    it("a quick hold whose stale playingChange(false) lands after the release is not an OS pause (it plays within the check)", async () => {
      const { pool, players } = playingPool();
      await startPlaying(pool, players[0]);
      pool.setHeld(true);
      pool.setHeld(false);
      // The pause's event arrives after the release, then the play's.
      pool.playingChanged(0, false);
      pool.playingChanged(0, true);
      jest.advanceTimersByTime(STALL_RESUME_MS * 5);
      expect(pool.snapshot(0).paused).toBe(false);
      expect(lines("os_pause")).toHaveLength(0);
    });

    it("the status catching up after the stop (loading) makes it a stall after all: nudged, never paused", async () => {
      const { pool, players } = playingPool();
      await startPlaying(pool, players[0]);
      stops(pool, players[0], "readyToPlay");
      // isPlaybackBufferEmpty's KVO lands after timeControlStatus's.
      players[0].status = "loading";
      players[0].buffering = true;
      pool.statusChanged(0, "loading");
      jest.advanceTimersByTime(STALL_RESUME_MS);
      expect(players[0].play).toHaveBeenCalledTimes(1);
      expect(pool.snapshot(0).paused).toBe(false);
      expect(lines("stall")).toHaveLength(1);
    });

    it("data back after a stall gives one nudge; a player that still does not play (an OS pause meanwhile) then reads paused (the viewer draws its play glyph, round 6), nudged no more", async () => {
      const { pool, players } = playingPool();
      await startPlaying(pool, players[0]);
      stops(pool, players[0], "loading");
      jest.advanceTimersByTime(STALL_RESUME_MS * 2);
      expect(players[0].play).toHaveBeenCalledTimes(2);
      players[0].play.mockClear();
      players[0].play.mockImplementation(() => undefined);
      players[0].status = "readyToPlay";
      pool.statusChanged(0, "readyToPlay");
      expect(players[0].play).toHaveBeenCalledTimes(1);
      pool.statusChanged(0, "readyToPlay");
      jest.advanceTimersByTime(STALL_RESUME_MS * 30);
      expect(players[0].play).toHaveBeenCalledTimes(1);
      expect(pool.snapshot(0).paused).toBe(true);
    });
  });

  describe("app inactive (Control Center, Siri, notification shade)", () => {
    it("inactive alone does not pause the reel", async () => {
      const { pool, players } = playingPool();
      await startPlaying(pool, players[0]);
      players[0].pause.mockClear();
      pool.setInactive(true);
      expect(players[0].pause).not.toHaveBeenCalled();
      expect(pool.snapshot(0).paused).toBe(false);
    });

    it("a stall while inactive is never nudged nor escalated; the clock starts when active again", async () => {
      const { pool, players, recovered } = playingPool();
      await startPlaying(pool, players[0]);
      pool.setInactive(true);
      stops(pool, players[0], "loading");
      jest.advanceTimersByTime(STALL_ESCALATE_MS * 4);
      expect(players[0].play).not.toHaveBeenCalled();
      expect(recovered).not.toHaveBeenCalled();
      // Data back while inactive: not resumed either (Music may own the audio now).
      pool.setInactive(false);
      jest.advanceTimersByTime(STALL_RESUME_MS);
      expect(players[0].play).toHaveBeenCalledTimes(1);
      jest.advanceTimersByTime(STALL_ESCALATE_MS - STALL_RESUME_MS * 2);
      expect(recovered).not.toHaveBeenCalled();
      jest.advanceTimersByTime(STALL_RESUME_MS);
      expect(steps(recovered)).toEqual(["reload"]);
    });

    it("data back while inactive is not resumed: once active, the stopped reel reads paused (the viewer draws its play glyph, round 6)", async () => {
      const { pool, players } = playingPool();
      await startPlaying(pool, players[0]);
      stops(pool, players[0], "loading");
      pool.setInactive(true);
      players[0].status = "readyToPlay";
      pool.statusChanged(0, "readyToPlay");
      jest.advanceTimersByTime(STALL_RESUME_MS * 10);
      expect(players[0].play).not.toHaveBeenCalled();
      pool.setInactive(false);
      jest.advanceTimersByTime(STALL_RESUME_MS * 10);
      expect(players[0].play).not.toHaveBeenCalled();
      expect(pool.snapshot(0).paused).toBe(true);
    });

    it("an OS pause while inactive (Siri, Control Center Music) is not resumed and reads paused (the viewer draws its play glyph, round 6) once active", async () => {
      const { pool, players } = playingPool();
      await startPlaying(pool, players[0]);
      pool.setInactive(true);
      stops(pool, players[0], "readyToPlay");
      jest.advanceTimersByTime(30_000);
      expect(players[0].play).not.toHaveBeenCalled();
      pool.setInactive(false);
      jest.advanceTimersByTime(STALL_RESUME_MS);
      expect(players[0].play).not.toHaveBeenCalled();
      expect(pool.snapshot(0).paused).toBe(true);
    });

    it("the start watch neither nudges nor recovers while inactive", async () => {
      const { pool, players, recovered } = playingPool({ buffered: (() => { let b = 0; return () => (b += 1); })() });
      players[0].buffering = true;
      players[0].status = "loading";
      await flush();
      players[0].play.mockClear();
      pool.setInactive(true);
      jest.advanceTimersByTime(PLAY_START_MAX_WAIT_MS * 3);
      expect(players[0].play).not.toHaveBeenCalled();
      expect(recovered).not.toHaveBeenCalled();
      pool.setInactive(false);
      jest.advanceTimersByTime(PLAY_START_TIMEOUT_MS);
      expect(players[0].play).toHaveBeenCalledTimes(1);
    });
  });

  describe("nudge cap and mid-play stall watch", () => {
    it("a stall is nudged at most STALL_NUDGE_MAX times by timer; data coming back still nudges", async () => {
      let b = 0;
      const { pool, players, recovered } = playingPool({ buffered: () => (b += 0.5) });
      await startPlaying(pool, players[0]);
      stops(pool, players[0], "loading");
      jest.advanceTimersByTime(120_000);
      expect(players[0].play).toHaveBeenCalledTimes(STALL_NUDGE_MAX);
      // Slow but arriving: never escalated.
      expect(recovered).not.toHaveBeenCalled();
      players[0].status = "readyToPlay";
      pool.statusChanged(0, "readyToPlay");
      expect(players[0].play).toHaveBeenCalledTimes(STALL_NUDGE_MAX + 1);
    });

    it("a slow download whose playback still creeps forward is never escalated", async () => {
      let t = 3;
      const { pool, players, recovered } = playingPool();
      Object.defineProperty(players[0], "currentTime", { get: () => (t += 0.2), set: () => undefined, configurable: true });
      await startPlaying(pool, players[0]);
      stops(pool, players[0], "loading");
      jest.advanceTimersByTime(STALL_ESCALATE_MS * 8);
      expect(recovered).not.toHaveBeenCalled();
    });

    it("a stall that never progresses climbs the ladder across playing frames: reload, fresh player, then the page", async () => {
      const { pool, players, made, recovered, onError } = playingPool();
      await startPlaying(pool, players[0]);
      stops(pool, players[0], "loading");
      jest.advanceTimersByTime(STALL_ESCALATE_MS);
      expect(steps(recovered)).toEqual(["reload"]);
      // The reload plays (a playing frame resets the start ladder, not the stall one), then stalls again.
      players[0].buffering = false;
      await startPlaying(pool, players[0]);
      stops(pool, players[0], "loading");
      jest.advanceTimersByTime(STALL_ESCALATE_MS);
      expect(steps(recovered)).toEqual(["reload", "fresh_player"]);
      expect(pool.playerOf(0)).toBe(made[0]);
      await startPlaying(pool, made[0]);
      stops(pool, made[0], "loading");
      jest.advanceTimersByTime(STALL_ESCALATE_MS);
      expect(steps(recovered)).toEqual(["reload", "fresh_player", "page"]);
      expect(recovered.mock.calls.map((c) => c[2])).toEqual(["playback_stall", "playback_stall", "playback_stall"]);
      expect(onError).toHaveBeenCalledTimes(1);
    });

    it("a stalled reel whose whole file is buffered skips the reload (fresh player first)", async () => {
      const { pool, players, recovered } = playingPool({ buffered: () => 28, duration: 28 });
      await startPlaying(pool, players[0]);
      stops(pool, players[0], "loading");
      jest.advanceTimersByTime(STALL_ESCALATE_MS);
      expect(steps(recovered)).toEqual(["fresh_player"]);
      expect(warn).toHaveBeenCalledWith("[reel-pool] stall_stuck", expect.stringContaining('"complete":true'));
    });

    it("Try again and a new page start the stall ladder over", async () => {
      const { pool, players, recovered } = playingPool();
      await startPlaying(pool, players[0]);
      stops(pool, players[0], "loading");
      jest.advanceTimersByTime(STALL_ESCALATE_MS);
      expect(steps(recovered)).toEqual(["reload"]);
      pool.resetRecovery(0);
      players[0].buffering = false;
      await startPlaying(pool, players[0]);
      stops(pool, players[0], "loading");
      jest.advanceTimersByTime(STALL_ESCALATE_MS);
      expect(steps(recovered)).toEqual(["reload", "reload"]);
    });

    it("a hold, a sheet, a blur or the background during a stall stop the watch; the clock starts over after", async () => {
      const { pool, players, recovered } = playingPool();
      await startPlaying(pool, players[0]);
      stops(pool, players[0], "loading");
      jest.advanceTimersByTime(STALL_ESCALATE_MS - STALL_RESUME_MS);
      pool.setSuspended(true);
      jest.advanceTimersByTime(STALL_ESCALATE_MS * 2);
      expect(recovered).not.toHaveBeenCalled();
      pool.setAppActive(false);
      pool.setSuspended(false);
      jest.advanceTimersByTime(STALL_ESCALATE_MS * 2);
      expect(recovered).not.toHaveBeenCalled();
      pool.setAppActive(true);
      // Re-wanted: checked again, a fresh stall clock (the check, then STALL_ESCALATE_MS).
      jest.advanceTimersByTime(STALL_ESCALATE_MS);
      expect(recovered).not.toHaveBeenCalled();
      jest.advanceTimersByTime(STALL_RESUME_MS);
      expect(steps(recovered)).toEqual(["reload"]);
    });
  });
});
