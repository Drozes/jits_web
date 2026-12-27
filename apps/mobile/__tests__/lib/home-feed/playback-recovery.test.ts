/**
 * Recovery of the feed's one player (specs/home-feed 5.4): a start that never
 * happens, a hung signature, a network that comes back, Android's one first
 * frame per item, a player that stops by itself, two controllers at once.
 */
import { FeedPlaybackController } from "@/lib/home-feed/autoplay/playback-controller";
import type { AutoplayPost } from "@/lib/home-feed/autoplay/types";
import { resetFakeVideo, type FakePlayer } from "../../support/fake-expo-video";
import { createHarness, feedPost, urlFor, type Harness } from "../../support/feed-autoplay-fakes";

jest.mock("expo-video", () => require("../../support/fake-expo-video"));

const A = feedPost("a");
const B = feedPost("b");
const FADE_MS = 240;
/** Nothing has moved for this long: the start failed. */
const START_MS = 6_000;
/** The longest a start may take while its buffer grows. */
const START_MAX_MS = 20_000;
/** A moving clock behind a view that shows nothing is given this long. */
const SHOW_MS = 4_000;
const SIGN_MS = 10_000;
/** A load that has not settled by now is a failed one. */
const LOAD_MS = 15_000;
const RETRY_MS = 1_000;
const COOLDOWN_MS = 30_000;
/** A hung load stops counting against the cap on new players. */
const EXPIRY_MS = 60_000;
/** A stop is left this long before the one restart. */
const SETTLE_MS = 500;
/** Player errors a post gets until the feed comes back. */
const MAX_ERRORS = 6;

let h: Harness;
let controller: FeedPlaybackController;
const controllers: FeedPlaybackController[] = [];

function makeController(): FeedPlaybackController {
  const made = new FeedPlaybackController({ createPlayer: h.createPlayer, sign: h.sign, publish: h.publish, current: h.entry });
  controllers.push(made);
  return made;
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  resetFakeVideo();
  h = createHarness();
  controller = makeController();
});

afterEach(() => {
  controllers.splice(0).forEach((c) => c.dispose());
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const advance = (ms = 0) => jest.advanceTimersByTimeAsync(ms);
const playing = () => h.players.filter((p) => p.playing && !p.released);
const playingUrls = () => playing().map((p) => p.source?.uri);

/** What the card does: mount a view on the published player and report its frame, if the platform sends one. */
function mountView(): () => void {
  const entry = h.entry()!;
  const player = entry.player as unknown as FakePlayer;
  h.held.set(player, (h.held.get(player) ?? 0) + 1);
  const unbind = entry.controls.bindView(entry.player);
  h.renderFrame(entry);
  return () => {
    h.held.set(player, (h.held.get(player) ?? 1) - 1);
    unbind();
  };
}

async function play(post: AutoplayPost): Promise<() => void> {
  controller.setTarget(post);
  await advance(FADE_MS);
  return mountView();
}

describe("a start that never happens", () => {
  it("a load that settles and never attaches retires the player and retries on a fresh one", async () => {
    h.attachLater = true; // and attach() is never called: a stalled network
    controller.setTarget(A);
    await advance(START_MS - 1000);
    expect(h.players).toHaveLength(1);
    h.attachLater = false;
    await advance(1000 + RETRY_MS);
    expect(h.players).toHaveLength(2);
    expect(h.players[0].release).toHaveBeenCalledTimes(1);
    expect(h.sign).toHaveBeenLastCalledWith(A.reel, { force: true });
    expect(playingUrls()).toEqual([urlFor("a")]);
  });

  it("a wedged player does not take the next post with it", async () => {
    h.neverPlays = true;
    controller.setTarget(A);
    await advance(FADE_MS);
    h.neverPlays = false;
    controller.setTarget(B);
    await advance(START_MS + RETRY_MS + 1000);
    expect(playingUrls()).toEqual([urlFor("b")]);
    expect(h.players).toHaveLength(2);
    mountView();
    expect(h.entry()).toMatchObject({ postId: "b", visible: true });
  });

  it("gives a slow start longer while its buffer grows", async () => {
    h.attachLater = true;
    controller.setTarget(A);
    await advance();
    const player = h.players[0] as FakePlayer & { bufferedPosition: number };
    for (let i = 0; i < 10; i++) {
      player.bufferedPosition += 0.5;
      await advance(1000);
    }
    h.attach();
    await advance(START_MS);
    expect(h.players).toHaveLength(1);
    expect(playingUrls()).toEqual([urlFor("a")]);
  });

  it("stops waiting for a growing buffer in the end", async () => {
    h.attachLater = true;
    controller.setTarget(A);
    await advance();
    const player = h.players[0] as FakePlayer & { bufferedPosition: number };
    for (let i = 0; i < START_MAX_MS / 1000 + 1; i++) {
      player.bufferedPosition += 0.5;
      await advance(1000);
    }
    expect(player.released).toBe(true);
  });

  it("time moving is proof, even with no view to reveal", async () => {
    controller.setTarget(A);
    await advance(START_MAX_MS * 3);
    expect(h.players).toHaveLength(1);
    expect(h.players[0].pause).not.toHaveBeenCalled();
    expect(playing()).toHaveLength(1);
  });

  it("leaving the post ends the wait", async () => {
    h.attachLater = true;
    controller.setTarget(A);
    await advance(1000);
    controller.setTarget(null);
    await advance(START_MAX_MS);
    expect(h.players).toHaveLength(1);
    expect(h.players[0].release).not.toHaveBeenCalled();
    expect(h.sign).toHaveBeenCalledTimes(1);
  });

  it("a signature that hangs is given up on, and its late answer is ignored", async () => {
    let late: (() => void) | null = null;
    h.sign.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          late = () => resolve({ url: "https://cdn.test/late.mp4", signedAt: Date.now(), maxAgeMs: 1e6 });
        }),
    );
    controller.setTarget(A);
    await advance(SIGN_MS + RETRY_MS);
    expect(h.sign).toHaveBeenLastCalledWith(A.reel, { force: true });
    expect(playingUrls()).toEqual([urlFor("a")]);
    late!();
    await advance(FADE_MS);
    expect(h.players[0].replaceAsync).toHaveBeenCalledTimes(1);
  });
});

describe("a start that only looks like one", () => {
  /** A card whose view is mounted but has reported no frame. */
  function mountBlankView(): () => void {
    const entry = h.entry()!;
    const player = entry.player as unknown as FakePlayer;
    h.held.set(player, (h.held.get(player) ?? 0) + 1);
    const unbind = entry.controls.bindView(entry.player);
    return () => {
      h.held.set(player, (h.held.get(player) ?? 1) - 1);
      unbind();
    };
  }

  it("a video revealed on a clock that never moves is retired and tried again", async () => {
    h.frozenClock = true;
    const unmount = await play(A);
    // The first frame and `playing` were enough to show it.
    expect(h.entry()).toMatchObject({ postId: "a", visible: true });
    h.frozenClock = false;
    await advance(START_MS);
    expect(h.entry()).toBeNull(); // back to the poster
    unmount();
    await advance(RETRY_MS);
    expect(h.players).toHaveLength(2);
    expect(h.players[0].release).toHaveBeenCalledTimes(1);
    expect(h.releasedWhileHeld).toBe(0);
    expect(h.sign).toHaveBeenLastCalledWith(A.reel, { force: true });
    mountView();
    await advance(START_MS);
    expect(h.entry()).toMatchObject({ postId: "a", visible: true });
    expect(h.players).toHaveLength(2);
    expect(playingUrls()).toEqual([urlFor("a")]);
  });

  it("a clock that moves while the view never reports a frame is retired, and never shows", async () => {
    controller.setTarget(A);
    await advance(FADE_MS);
    const unmount = mountBlankView();
    await advance(SHOW_MS);
    expect(h.players).toHaveLength(1);
    expect(h.entry()).toMatchObject({ visible: false });
    await advance(1_000); // the clock was first seen moving at the first check
    expect(h.entry()).toBeNull();
    unmount();
    await advance(RETRY_MS);
    expect(h.players).toHaveLength(2);
    expect(h.players[0].release).toHaveBeenCalledTimes(1);
    expect(h.releasedWhileHeld).toBe(0);
    mountView();
    expect(h.entry()).toMatchObject({ postId: "a", visible: true });
  });

  it("a view that comes after the clock moved, and reports no frame, is retired too", async () => {
    controller.setTarget(A);
    await advance(START_MS); // playing, with no view: nothing to show it on
    expect(h.players).toHaveLength(1);
    const unmount = mountBlankView();
    await advance(SHOW_MS + 1_000);
    expect(h.entry()).toBeNull();
    unmount();
    await advance(RETRY_MS);
    expect(h.players).toHaveLength(2);
    expect(h.releasedWhileHeld).toBe(0);
  });

  it("a frame that is only late costs nothing", async () => {
    controller.setTarget(A);
    await advance(FADE_MS);
    mountBlankView();
    await advance(SHOW_MS - 1_000);
    h.renderFrame(h.entry()!);
    await advance(START_MS * 2);
    expect(h.players).toHaveLength(1);
    expect(h.entry()).toMatchObject({ postId: "a", visible: true });
  });
});

describe("a stall behind a view with no frame yet", () => {
  /** Plays long enough to start the limit on showing, then the network stops. */
  async function stallBeforeTheFrame(): Promise<FakePlayer> {
    controller.setTarget(A);
    await advance(FADE_MS);
    const entry = h.entry()!;
    const player = entry.player as unknown as FakePlayer;
    entry.controls.bindView(entry.player);
    await advance(1_500);
    h.stopByItself(player, "loading");
    return player;
  }

  /** A mounted view holds the release back, so retiring shows in what is published. */
  const inUse = (player: FakePlayer) => h.entry()?.player === (player as unknown);

  function comeBack(player: FakePlayer): void {
    void player.currentTime;
    player.status = "readyToPlay";
    player.playing = true;
    player.emit("statusChange", { status: "readyToPlay" });
    player.emit("playingChange", { isPlaying: true });
  }

  it("with nothing buffering is left to the 6 s limit, not the 4 s one", async () => {
    const player = await stallBeforeTheFrame();
    await advance(SHOW_MS + 1_000);
    expect(inUse(player)).toBe(true);
    await advance(START_MS - SHOW_MS + 1_000);
    expect(inUse(player)).toBe(false);
  });

  it("with a growing buffer keeps the download, and the video then shows", async () => {
    const player = await stallBeforeTheFrame();
    for (let second = 1; second <= 10; second += 1) {
      (player as unknown as { bufferedPosition: number }).bufferedPosition = second;
      await advance(1_000);
    }
    expect(inUse(player)).toBe(true);
    comeBack(player);
    await advance(2_000);
    h.renderFrame(h.entry()!);
    expect(h.entry()).toMatchObject({ visible: true });
    await advance(START_MS);
    expect(h.players).toHaveLength(1);
  });

  it("still needs a frame once the clock moves again, 4 s from then", async () => {
    const player = await stallBeforeTheFrame();
    await advance(3_000);
    comeBack(player);
    await advance(SHOW_MS - 500);
    expect(inUse(player)).toBe(true);
    await advance(2_000);
    expect(inUse(player)).toBe(false);
  });
});

describe("a clock stuck at zero, closer to native", () => {
  it("is retired at the longest wait even while its buffer grows", async () => {
    h.frozenClock = true;
    h.bufferGrowth = 1;
    const unmount = await play(A);
    await advance(START_MAX_MS - 2_000);
    expect(h.entry()).toMatchObject({ postId: "a", visible: true });
    await advance(2_000);
    expect(h.entry()).toBeNull();
    unmount();
    await advance(RETRY_MS);
    expect(h.players[0].release).toHaveBeenCalledTimes(1);
  });

  it("is kept when it starts by itself after 5 s", async () => {
    h.frozenClock = true;
    h.unfreezeAfterMs = 5_000;
    await play(A);
    await advance(START_MAX_MS + RETRY_MS);
    expect(h.players).toHaveLength(1);
    expect(h.players[0].release).not.toHaveBeenCalled();
    expect(h.players[0].currentTime).toBeGreaterThan(1);
    expect(h.entry()).toMatchObject({ postId: "a", visible: true });
  });
});

describe("failures are forgiven", () => {
  it("a post that played gets its retry back", async () => {
    h.sign.mockResolvedValueOnce(null);
    controller.setTarget(A);
    await advance(RETRY_MS + FADE_MS);
    const unmount = mountView();
    expect(h.entry()).toMatchObject({ visible: true });
    await advance(6_000);
    h.players[0].emit("statusChange", { status: "error", error: { message: "x" } });
    unmount();
    await advance(RETRY_MS);
    expect(playingUrls()).toEqual([urlFor("a")]);
  });

  it("after two failures the post cools down, then is tried once more", async () => {
    h.sign.mockResolvedValue(null); // offline
    controller.setTarget(A);
    await advance(RETRY_MS);
    expect(h.sign).toHaveBeenCalledTimes(2);
    await advance(COOLDOWN_MS - 1);
    expect(h.sign).toHaveBeenCalledTimes(2);
    await advance(1);
    expect(h.sign).toHaveBeenCalledTimes(3);
    expect(h.sign).toHaveBeenLastCalledWith(A.reel, { force: true });
    await advance(RETRY_MS * 3);
    expect(h.sign).toHaveBeenCalledTimes(3); // one probe per cooldown
  });

  it("leaving and returning during the cooldown signs nothing, and it still ends", async () => {
    h.sign.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    controller.setTarget(A);
    await advance(RETRY_MS);
    controller.setTarget(null);
    await advance(10_000);
    controller.setTarget(A);
    await advance(RETRY_MS * 3);
    expect(h.sign).toHaveBeenCalledTimes(2);
    await advance(COOLDOWN_MS);
    expect(playingUrls()).toEqual([urlFor("a")]);
  });

  it("forgive() clears the counts at once", async () => {
    h.sign.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    controller.setTarget(A);
    await advance(RETRY_MS);
    controller.stop();
    controller.forgive();
    controller.setTarget(A);
    await advance(FADE_MS);
    expect(playingUrls()).toEqual([urlFor("a")]);
  });
});

/** The player on the card errors. */
const breakPlayer = () =>
  (h.entry()!.player as unknown as FakePlayer).emit("statusChange", { status: "error", error: { message: "x" } });

/** The post showed and errored once; its retry is loaded and about to be shown. */
async function failedOnce(): Promise<FakePlayer> {
  await play(A);
  expect(h.entry()).toMatchObject({ visible: true });
  breakPlayer();
  await advance(RETRY_MS);
  return h.players[1];
}

describe("a post that shows and then errors", () => {
  it("reaches the cooldown instead of retrying for ever", async () => {
    await failedOnce();
    mountView();
    expect(h.entry()).toMatchObject({ visible: true });
    breakPlayer();
    await advance(RETRY_MS * 3);
    expect(h.players).toHaveLength(2);
    await advance(COOLDOWN_MS);
    expect(h.players).toHaveLength(3);
  });

  it("is not forgiven by four seconds of playback", async () => {
    await failedOnce();
    mountView();
    await advance(4_000);
    breakPlayer();
    await advance(RETRY_MS * 3);
    expect(h.players).toHaveLength(2);
  });

  it("is forgiven after five seconds of playback", async () => {
    await failedOnce();
    mountView();
    await advance(6_000);
    breakPlayer();
    await advance(RETRY_MS);
    expect(h.players).toHaveLength(3);
  });

  it("is forgiven by one full loop, however short", async () => {
    const player = await failedOnce();
    player.currentTime = 18;
    mountView();
    player.currentTime = 0; // it wrapped
    await advance(1_000);
    breakPlayer();
    await advance(RETRY_MS);
    expect(h.players).toHaveLength(3);
  });
});

describe("a file that breaks after it has played on", () => {
  /** Plays past the proof, then errors, `times` times over. */
  async function breakAfterPlaying(times: number): Promise<void> {
    let unmount = await play(A);
    for (let i = 0; i < times; i++) {
      await advance(6_000);
      breakPlayer();
      unmount();
      await advance(RETRY_MS);
      if (h.entry()) unmount = mountView();
    }
  }

  it("is given up on after six errors, and keeps the poster", async () => {
    await breakAfterPlaying(MAX_ERRORS);
    expect(h.players).toHaveLength(MAX_ERRORS);
    await advance(COOLDOWN_MS * 4);
    expect(h.players).toHaveLength(MAX_ERRORS);
    expect(h.entry()).toBeNull();
    for (const player of h.players) expect(player.release).toHaveBeenCalledTimes(1);
  });

  it("stays given up across leaving and returning, and does not take the next post with it", async () => {
    await breakAfterPlaying(MAX_ERRORS);
    await play(B);
    expect(playingUrls()).toEqual([urlFor("b")]);
    const signed = h.sign.mock.calls.length;
    controller.setTarget(A);
    await advance(COOLDOWN_MS * 2);
    expect(h.sign).toHaveBeenCalledTimes(signed);
    expect(playing()).toHaveLength(0);
    expect(h.entry()?.visible).not.toBe(true);
  });

  it("is tried again when the feed comes back", async () => {
    await breakAfterPlaying(MAX_ERRORS);
    controller.stop();
    controller.forgive();
    await play(A);
    expect(playingUrls()).toEqual([urlFor("a")]);
  });

  it("is tried at once when the network comes back", async () => {
    await breakAfterPlaying(MAX_ERRORS);
    controller.reconnected();
    await advance(FADE_MS);
    mountView();
    expect(playingUrls()).toEqual([urlFor("a")]);
    expect(h.sign).toHaveBeenLastCalledWith(A.reel, { force: true });
  });

  it("does not wait out a cooldown once the network is back", async () => {
    h.sign.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    controller.setTarget(A);
    await advance(RETRY_MS);
    controller.reconnected();
    await advance(FADE_MS);
    expect(playingUrls()).toEqual([urlFor("a")]);
    await advance(COOLDOWN_MS * 2);
    expect(h.sign).toHaveBeenCalledTimes(3); // the old retry timer is gone
  });

  it("leaves a playing post alone when the network comes back", async () => {
    await play(A);
    const signed = h.sign.mock.calls.length;
    const pauses = h.players[0].pause.mock.calls.length;
    controller.reconnected();
    await advance(FADE_MS);
    expect(h.sign).toHaveBeenCalledTimes(signed);
    expect(h.players[0].pause).toHaveBeenCalledTimes(pauses);
    expect(h.entry()).toMatchObject({ visible: true });
  });

  it("does not count failed signatures, which cost no player", async () => {
    h.sign.mockResolvedValue(null); // offline
    controller.setTarget(A);
    await advance(RETRY_MS + COOLDOWN_MS * MAX_ERRORS);
    const signed = h.sign.mock.calls.length;
    expect(signed).toBeGreaterThan(MAX_ERRORS);
    await advance(COOLDOWN_MS);
    expect(h.sign).toHaveBeenCalledTimes(signed + 1);
  });
});

describe("a stall", () => {
  it("that does not end after the video showed falls back to the poster and retries", async () => {
    await play(A);
    await advance(2_000);
    h.stopByItself(h.players[0], "loading");
    await advance(START_MS - 1_000);
    expect(h.players).toHaveLength(1);
    await advance(1_000);
    expect(h.entry()?.visible).not.toBe(true);
    await advance(RETRY_MS);
    expect(h.players).toHaveLength(2);
    expect(playingUrls()).toEqual([urlFor("a")]);
  });

  it("that is short costs nothing", async () => {
    await play(A);
    const player = h.players[0];
    h.stopByItself(player, "loading");
    await advance(2_000);
    player.status = "readyToPlay";
    player.emit("statusChange", { status: "readyToPlay" });
    await advance(START_MS * 2);
    expect(h.players).toHaveLength(1);
    expect(h.entry()).toMatchObject({ postId: "a", visible: true });
  });

  it.each([
    ["long after", 2_000],
    ["right after", 500],
  ])("that begins %s the clock moved, before anything showed, is given up on", async (_label, movedMs) => {
    controller.setTarget(A);
    await advance(movedMs); // no view yet, so nothing is revealed
    h.stopByItself(h.players[0], "loading");
    await advance(START_MS + 1_000 + RETRY_MS); // the wait can start at the next check
    expect(h.players).toHaveLength(2);
    expect(playingUrls()).toEqual([urlFor("a")]);
  });
});

describe("loads that never settle", () => {
  /** Two players, each stuck in a load that timed out. */
  async function twoHungLoads(): Promise<void> {
    h.holdLoads = true;
    controller.setTarget(A);
    await advance(LOAD_MS + RETRY_MS + LOAD_MS);
    expect(h.players).toHaveLength(2);
  }

  it("stop new players at two, until one settles", async () => {
    await twoHungLoads();
    await advance(20_000); // still short of the 60 s after which the first stops counting
    expect(h.players).toHaveLength(2);
    controller.setTarget(B);
    await advance(1_000);
    expect(h.players).toHaveLength(2);
    for (const player of h.players) expect(player.release).not.toHaveBeenCalled();
    h.loads[0].ok();
    await advance(1_000);
    expect(h.players).toHaveLength(3);
    expect(h.players[0].release).toHaveBeenCalledTimes(1);
    expect(h.players[1].release).not.toHaveBeenCalled();
    h.loads[2].ok();
    await advance(FADE_MS);
    expect(playingUrls()).toEqual([urlFor("b")]);
  });

  it("stop counting after 60 s, and are still not released", async () => {
    await twoHungLoads();
    controller.setTarget(B); // signed, and waiting on the cap
    // The first load began at 0 and the second timed out just now.
    const now = LOAD_MS + RETRY_MS + LOAD_MS;
    await advance(EXPIRY_MS - now - 1);
    expect(h.players).toHaveLength(2);
    await advance(1);
    expect(h.players).toHaveLength(3);
    for (const player of h.players) expect(player.release).not.toHaveBeenCalled();
    h.loads[2].ok();
    await advance(FADE_MS);
    expect(playingUrls()).toEqual([urlFor("b")]);
    // The expired load settles at last: only now is its player released.
    h.loads[0].ok();
    await advance(1_000);
    expect(h.players[0].release).toHaveBeenCalledTimes(1);
    expect(h.players[1].release).not.toHaveBeenCalled();
    expect(playing()).toHaveLength(1);
    expect(h.releasedWhileHeld).toBe(0);
  });

  it("an expiry does nothing for a feed that has stopped", async () => {
    await twoHungLoads();
    controller.setTarget(B);
    await advance(1_000);
    controller.stop();
    await advance(EXPIRY_MS * 2);
    expect(h.players).toHaveLength(2);
    expect(playing()).toHaveLength(0);
    for (const player of h.players) expect(player.release).not.toHaveBeenCalled();
  });

  it("never have more than four players out, however often the feed comes back", async () => {
    h.holdLoads = true;
    for (let i = 0; i < 10; i++) {
      controller.forgive();
      controller.setTarget(i % 2 ? B : A);
      await advance(LOAD_MS + RETRY_MS);
    }
    await advance(EXPIRY_MS * 2);
    expect(h.players).toHaveLength(4);
    for (const player of h.players) expect(player.release).not.toHaveBeenCalled();
    // One settling makes room, and the post that was waiting gets it.
    h.loads[0].ok();
    await advance(1_000);
    expect(h.players).toHaveLength(5);
    h.loads[4].ok();
    await advance(FADE_MS);
    expect(playing()).toHaveLength(1);
  });

  it("do not stop a feed that was turned off and on again", async () => {
    await twoHungLoads();
    controller.setTarget(B);
    await advance(1_000);
    expect(h.players).toHaveLength(2);
    controller.stop();
    controller.forgive();
    controller.setTarget(B);
    await advance(FADE_MS);
    expect(h.players).toHaveLength(3);
    for (const player of h.players) expect(player.release).not.toHaveBeenCalled();
  });
});

describe("one first frame per item (Android)", () => {
  beforeEach(() => {
    h.oneFramePerItem = true;
  });

  it("a recycled card reloads the item, so its new view gets a frame", async () => {
    const unmount = await play(A);
    expect(h.entry()).toMatchObject({ visible: true });
    unmount();
    await advance(FADE_MS);
    mountView();
    await advance(FADE_MS);
    expect(h.entry()).toMatchObject({ postId: "a", visible: true });
    expect(h.players[0].replaceAsync).toHaveBeenCalledTimes(2);
    expect(h.sign).toHaveBeenLastCalledWith(A.reel, { force: false });
    expect(playing()).toHaveLength(1);
  });

  it("a card remounted in place recovers too", async () => {
    const unmount = await play(A);
    unmount();
    const remounted = mountView(); // same commit: the old entry, no new frame
    await advance(FADE_MS);
    remounted();
    mountView();
    expect(h.entry()).toMatchObject({ postId: "a", visible: true });
  });

  it("a card recycled after the athlete left it reloads on the return", async () => {
    const unmount = await play(A);
    controller.setTarget(null);
    unmount();
    await advance(FADE_MS);
    expect(h.players[0].replaceAsync).toHaveBeenCalledTimes(1);
    await play(A);
    expect(h.entry()).toMatchObject({ postId: "a", visible: true });
    expect(h.players[0].replaceAsync).toHaveBeenCalledTimes(2);
  });

  it("a stop still drops a spent item", async () => {
    const unmount = await play(A);
    controller.setTarget(null);
    unmount();
    controller.stop();
    await advance();
    expect(h.players[0].replaceAsync).toHaveBeenLastCalledWith(null);
  });
});

describe("a player that stops by itself", () => {
  it("is started again once, after a moment", async () => {
    await play(A);
    h.stopByItself(h.players[0]);
    expect(h.players[0].play).toHaveBeenCalledTimes(1);
    await advance(SETTLE_MS);
    expect(playingUrls()).toEqual([urlFor("a")]);
    expect(h.players[0].play).toHaveBeenCalledTimes(2);
    await advance(START_MAX_MS);
    expect(h.players).toHaveLength(1);
  });

  it("is retired when it will not stay started", async () => {
    const unmount = await play(A);
    h.stopByItself(h.players[0]);
    await advance(SETTLE_MS);
    h.stopByItself(h.players[0]);
    await advance(SETTLE_MS);
    expect(h.players[0].play).toHaveBeenCalledTimes(2);
    await advance(START_MS);
    unmount();
    await advance(RETRY_MS);
    expect(h.players).toHaveLength(2);
    expect(h.players[0].release).toHaveBeenCalledTimes(1);
    expect(playingUrls()).toEqual([urlFor("a")]);
  });

  it("loops for as long as it likes with no play() call, and keeps its restart", async () => {
    await play(A);
    const player = h.players[0];
    for (let i = 0; i < 20; i++) {
      await advance(8_000);
      h.loopOnce(player);
    }
    await advance(START_MS);
    expect(player.play).toHaveBeenCalledTimes(1);
    expect(h.players).toHaveLength(1);
    expect(h.entry()).toMatchObject({ postId: "a", visible: true });
    // A real stall after the loops is still started again.
    h.stopByItself(player);
    await advance(SETTLE_MS);
    expect(player.play).toHaveBeenCalledTimes(2);
    expect(playing()).toHaveLength(1);
    // And only once.
    await advance(1_500);
    h.stopByItself(player);
    await advance(SETTLE_MS);
    expect(player.play).toHaveBeenCalledTimes(2);
  });

  it("is retired after its one restart even while loops are reported in between", async () => {
    const unmount = await play(A);
    const player = h.players[0];
    h.stopByItself(player);
    await advance(SETTLE_MS);
    await advance(8_000);
    h.loopOnce(player);
    await advance(2_000);
    h.stopByItself(player);
    await advance(START_MS);
    expect(player.play).toHaveBeenCalledTimes(2);
    unmount();
    await advance(RETRY_MS);
    expect(h.players).toHaveLength(2);
  });

  it("times each stop anew when it carries on by itself", async () => {
    await play(A);
    const player = h.players[0];
    h.loopOnce(player, 100);
    await advance(SETTLE_MS - 100);
    // Stopped again as the first wait would end: that one gets its own wait.
    h.loopOnce(player, 200);
    await advance(SETTLE_MS);
    expect(player.play).toHaveBeenCalledTimes(1);
  });

  it("is one for each post the player moves to", async () => {
    const unmountA = await play(A);
    const player = h.players[0];
    h.stopByItself(player);
    await advance(SETTLE_MS);
    expect(player.play).toHaveBeenCalledTimes(2); // A's is spent
    controller.setTarget(B);
    await advance(FADE_MS);
    unmountA();
    mountView();
    expect(h.entry()).toMatchObject({ postId: "b", player, visible: true });
    const before = player.play.mock.calls.length;
    h.stopByItself(player);
    await advance(SETTLE_MS);
    expect(player.play).toHaveBeenCalledTimes(before + 1);
    expect(playingUrls()).toEqual([urlFor("b")]);
  });

  it("on a shown video is timed from the stop, not from the start", async () => {
    h.frozenClock = true;
    await play(A);
    const player = h.players[0] as FakePlayer & { frozen?: boolean };
    await advance(START_MS - 200 - FADE_MS); // shown, its clock not yet moving
    h.stopByItself(player);
    await advance(SETTLE_MS); // past the limit counted from the start
    expect(h.entry()).toMatchObject({ postId: "a", visible: true });
    expect(player.play).toHaveBeenCalledTimes(2);
    player.frozen = false;
    await advance(START_MS);
    expect(h.players).toHaveLength(1);
    expect(playingUrls()).toEqual([urlFor("a")]);
  });

  it("forgets a pending restart when the post is left", async () => {
    await play(A);
    const player = h.players[0];
    h.stopByItself(player);
    controller.setTarget(null);
    await advance(SETTLE_MS * 2);
    expect(player.play).toHaveBeenCalledTimes(1);
    expect(playing()).toHaveLength(0);
  });

  it("waits out a buffer that begins while the stop is being watched", async () => {
    await play(A);
    const player = h.players[0];
    h.stopByItself(player);
    player.status = "loading";
    await advance(SETTLE_MS);
    expect(player.play).toHaveBeenCalledTimes(1);
    player.status = "readyToPlay";
    player.emit("statusChange", { status: "readyToPlay" });
    await advance(SETTLE_MS);
    expect(player.play).toHaveBeenCalledTimes(2);
  });

  it("is left alone while buffering, and started if it comes back paused", async () => {
    await play(A);
    const player = h.players[0];
    h.stopByItself(player, "loading");
    expect(player.play).toHaveBeenCalledTimes(1);
    player.status = "readyToPlay";
    player.emit("statusChange", { status: "readyToPlay" });
    await advance(SETTLE_MS);
    expect(player.play).toHaveBeenCalledTimes(2);
    expect(playingUrls()).toEqual([urlFor("a")]);
  });

  it("is not started when the feed paused it", async () => {
    await play(A);
    controller.setTarget(null);
    h.players[0].emit("playingChange", { isPlaying: false });
    expect(h.players[0].play).toHaveBeenCalledTimes(1);
    controller.stop();
    h.players[0].emit("playingChange", { isPlaying: false });
    expect(h.players[0].play).toHaveBeenCalledTimes(1);
    expect(playing()).toHaveLength(0);
  });
});

describe("a clip about as long as the start check", () => {
  /** iOS loops `ms` long, `times` over: each reports a stop and plays again by itself. */
  async function loop(player: FakePlayer, ms: number, times: number): Promise<void> {
    for (let i = 0; i < times; i++) {
      await advance(ms);
      h.loopOnce(player);
      await advance(20);
    }
  }

  async function spendRestart(): Promise<FakePlayer> {
    await play(A);
    h.stopByItself(h.players[0]);
    await advance(SETTLE_MS);
    expect(h.players[0].play).toHaveBeenCalledTimes(2);
    return h.players[0];
  }

  function expectStillPlaying(player: FakePlayer, plays: number): void {
    expect(h.players).toHaveLength(1);
    expect(player.release).not.toHaveBeenCalled();
    expect(player.play).toHaveBeenCalledTimes(plays);
    expect(h.entry()).toMatchObject({ postId: "a", visible: true });
    expect(playingUrls()).toEqual([urlFor("a")]);
  }

  it.each([1000, 1100])("of %i ms loops on with its restart unspent", async (ms) => {
    await play(A);
    const player = h.players[0];
    await loop(player, ms, 30);
    expectStillPlaying(player, 1);
  });

  it.each([1000, 1100])("of %i ms loops on after its restart is spent", async (ms) => {
    const player = await spendRestart();
    await loop(player, ms, 30);
    expectStillPlaying(player, 2);
  });

  it("is still retired when its clock sticks at zero after a loop", async () => {
    const player = (await spendRestart()) as FakePlayer & { frozen?: boolean };
    await loop(player, 1000, 3);
    await advance(1000);
    h.loopOnce(player);
    player.frozen = true; // it seeks to zero, says it plays, and stays there
    await advance(START_MS);
    expect(h.entry()).toBeNull();
  });

  it("stuck at zero is retired although the clip before it was further on", async () => {
    const unmountA = await play(A);
    await advance(5_000);
    h.attachLater = true; // the watch first reads the old item's clock
    h.frozenClock = true;
    controller.setTarget(B);
    await advance(FADE_MS);
    h.attach();
    unmountA();
    mountView();
    expect(h.entry()).toMatchObject({ postId: "b", visible: true });
    await advance(START_MS);
    expect(h.entry()).toBeNull();
  });

  it("gets no more time from a clock that goes back while it is stopped", async () => {
    const player = await spendRestart();
    await advance(2_000);
    h.stopByItself(player);
    await advance(START_MS - 2_000);
    player.currentTime = 0.5;
    await advance(2_000);
    expect(h.entry()).toBeNull();
  });
});

describe("two controllers", () => {
  it("an idle one never clears the other's entry", async () => {
    await play(A);
    const other = makeController();
    other.stop();
    other.dispose();
    expect(h.entry()).toMatchObject({ postId: "a", visible: true });
    controller.stop();
    expect(h.entry()).toBeNull();
  });
});
