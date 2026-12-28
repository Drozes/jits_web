/**
 * The feed's player never plays an audio track (specs/home-feed 5.4). iOS
 * takes that per item, once attached, so play() waits for the item to load
 * and follows the deselect. A deselect can still stop a playing item for a
 * moment.
 */
import { createFeedPlayer } from "@/lib/home-feed/autoplay/create-feed-player";
import { FeedPlaybackController } from "@/lib/home-feed/autoplay/playback-controller";
import type { SignedSource } from "@/lib/home-feed/autoplay/sign-feed-reel";
import { resetFakeVideo, type FakePlayer } from "../../support/fake-expo-video";
import { createHarness, feedPost, urlFor, type Harness } from "../../support/feed-autoplay-fakes";

jest.mock("expo-video", () => require("../../support/fake-expo-video"));

const A = feedPost("a");
const B = feedPost("b");
const FADE_MS = 240;
const START_MS = 6_000;
const RETRY_MS = 1_000;
/** A signed URL older than this is signed again. */
const STALE_MS = 13 * 60_000;
/** A stop this soon after the deselect is taken as caused by it. */
const WINDOW_MS = 2_000;

let h: Harness;
let controller: FeedPlaybackController;

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  resetFakeVideo();
  h = createHarness();
  controller = new FeedPlaybackController({ createPlayer: h.createPlayer, sign: h.sign, publish: h.publish, current: h.entry });
});

afterEach(() => {
  controller.dispose();
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const advance = (ms = 0) => jest.advanceTimersByTimeAsync(ms);
const player = (i = 0) => h.players[i];
const attachedDeselects = () => h.deselects.filter((d) => d.uri !== null).map((d) => d.uri);

function showFrame(): void {
  const entry = h.entry()!;
  entry.controls.bindView(entry.player);
  h.renderFrame(entry);
}

/** iOS's order: the load settles, and the item attaches and loads later. */
async function settleLoad(): Promise<FakePlayer> {
  h.attachLater = true;
  controller.setTarget(A);
  await advance(FADE_MS);
  return player();
}

async function loadThenAttach(): Promise<FakePlayer> {
  const p = await settleLoad();
  expect(p.play).not.toHaveBeenCalled();
  h.attach();
  return p;
}

/** A stop is left this long before the one restart. */
const SETTLE_MS = 500;

/** How many of three stops in a row were restarted: the deselect's one, then the one restart. */
async function restartsOfThreeStops(p: FakePlayer): Promise<number> {
  let restarted = 0;
  for (let i = 0; i < 3; i++) {
    h.stopByItself(p);
    await advance(SETTLE_MS);
    if (!p.playing) break;
    restarted += 1;
  }
  return restarted;
}

describe("the audio track", () => {
  it("is dropped by the feed player as it is made, and it stays muted", () => {
    const made = createFeedPlayer() as unknown as { audioTrack?: unknown; muted: boolean };
    expect(made.audioTrack).toBeNull();
    expect(made.muted).toBe(true);
  });

  it("is dropped for every item once attached, including a retried one", async () => {
    controller.setTarget(A);
    await advance(FADE_MS);
    controller.setTarget(B);
    await advance(FADE_MS);
    player().emit("statusChange", { status: "error", error: { message: "x" } });
    await advance(RETRY_MS + FADE_MS);
    expect(attachedDeselects()).toEqual([urlFor("a"), urlFor("b"), urlFor("b")]);
  });

  it("is dropped before the video is revealed", async () => {
    h.attachLater = true;
    controller.setTarget(A);
    await advance(FADE_MS);
    showFrame();
    expect(h.entry()).toMatchObject({ visible: false });
    let visibleAtDeselect: boolean | undefined;
    const push = h.deselects.push.bind(h.deselects);
    h.deselects.push = (entry) => {
      visibleAtDeselect = h.entry()?.visible;
      return push(entry);
    };
    h.attach();
    expect(visibleAtDeselect).toBe(false);
    expect(h.entry()).toMatchObject({ visible: true });
  });

  it("lets a clip play on a system that holds a selected track at zero", async () => {
    h.audioStall = true;
    controller.setTarget(A);
    await advance(FADE_MS);
    showFrame();
    await advance(START_MS + RETRY_MS);
    expect(h.players).toHaveLength(1);
    expect(player().currentTime).toBeGreaterThan(5);
    expect(h.entry()).toMatchObject({ visible: true });
  });

  it("is left alone for a source that is not the current item, and after the player is gone", async () => {
    controller.setTarget(A);
    await advance(FADE_MS);
    const before = h.deselects.length;
    player().emit("sourceLoad", { videoSource: { uri: urlFor("other") } });
    expect(h.deselects).toHaveLength(before);
    controller.dispose();
    await advance(1_000);
    player().emit("sourceLoad", { videoSource: { uri: urlFor("a") } });
    expect(h.deselects).toHaveLength(before);
  });

  it("that cannot be dropped still leaves the video playing", async () => {
    h.deselectThrows = true;
    controller.setTarget(A);
    await advance(FADE_MS);
    showFrame();
    await advance(START_MS);
    expect(h.players).toHaveLength(1);
    expect(h.entry()).toMatchObject({ visible: true });
  });
});

describe("play() waits for the loaded item", () => {
  it("is not called until the item has loaded and lost its track", async () => {
    const p = await settleLoad();
    showFrame();
    expect(p.play).not.toHaveBeenCalled();
    expect(h.entry()).toMatchObject({ postId: "a", visible: false });
    let playsAtDeselect = -1;
    const push = h.deselects.push.bind(h.deselects);
    h.deselects.push = (entry) => {
      playsAtDeselect = p.play.mock.calls.length;
      return push(entry);
    };
    h.attach();
    expect(playsAtDeselect).toBe(0);
    expect(p.play).toHaveBeenCalledTimes(1);
    expect(h.entry()).toMatchObject({ visible: true });
    expect(h.earlyPlays).toBe(0);
  });

  it("so a system slow to ready a clip played first shows it at once", async () => {
    h.playFirstDelayMs = 13_800;
    const p = await settleLoad();
    h.attach();
    showFrame();
    expect(p.playing).toBe(true);
    expect(h.entry()).toMatchObject({ visible: true });
    await advance(START_MS + RETRY_MS);
    expect(h.players).toHaveLength(1);
    expect(h.sign).toHaveBeenCalledTimes(1);
  });

  it("so a deselect that pauses without an event never meets a player told to play", async () => {
    h.deselectStop = "silent";
    const p = await settleLoad();
    h.attach();
    showFrame();
    await advance(START_MS + RETRY_MS);
    expect(p.playing).toBe(true);
    expect(h.players).toHaveLength(1);
    expect(h.entry()).toMatchObject({ visible: true });
  });

  it("neither does a return to an item that has not loaded", async () => {
    const p = await settleLoad();
    controller.setTarget(null);
    controller.setTarget(A);
    await advance(FADE_MS);
    expect(p.play).not.toHaveBeenCalled();
    h.attach();
    expect(p.playing).toBe(true);
    expect(p.replaceAsync).toHaveBeenCalledTimes(1);
    expect(h.earlyPlays).toBe(0);
  });

  it("an item that loaded while the athlete was away plays at once on the return", async () => {
    const p = await settleLoad();
    controller.setTarget(null);
    h.attach();
    expect(p.play).not.toHaveBeenCalled();
    controller.setTarget(A);
    expect(p.playing).toBe(true);
    expect(p.replaceAsync).toHaveBeenCalledTimes(1);
    expect(h.earlyPlays).toBe(0);
  });

  it("nor does a stop or a buffer report ahead of the load, which spends nothing", async () => {
    const p = await settleLoad();
    h.stopByItself(p, "loading");
    p.emit("statusChange", { status: "readyToPlay" });
    h.stopByItself(p);
    expect(p.play).not.toHaveBeenCalled();
    h.attach();
    showFrame();
    expect(await restartsOfThreeStops(p)).toBe(2);
  });

  it("nor does a retry, on its fresh player", async () => {
    const p = await loadThenAttach();
    p.emit("statusChange", { status: "error", error: { message: "x" } });
    await advance(RETRY_MS + FADE_MS);
    expect(h.players).toHaveLength(2);
    expect(player(1).play).not.toHaveBeenCalled();
    h.attach();
    expect(player(1).playing).toBe(true);
    expect(h.earlyPlays).toBe(0);
  });

  it("a load that never reports is given up on by the watch, never played", async () => {
    const p = await settleLoad();
    await advance(START_MS + RETRY_MS);
    expect(p.play).not.toHaveBeenCalled();
    expect(h.players).toHaveLength(2);
    expect(p.release).toHaveBeenCalledTimes(1);
    expect(h.sign).toHaveBeenLastCalledWith(A.reel, { force: true });
  });

  it("a play() that throws then retries on a fresh player", async () => {
    const p = await settleLoad();
    p.play.mockImplementationOnce(() => {
      throw new Error("gone");
    });
    h.attach();
    expect(h.entry()).toBeNull();
    await advance(RETRY_MS + FADE_MS);
    h.attach();
    expect(h.players).toHaveLength(2);
    expect(player(1).playing).toBe(true);
  });
});

describe("a reload of the same URL", () => {
  /** The card's view goes and the next one reloads the item. */
  async function recycle(): Promise<void> {
    const entry = h.entry()!;
    entry.controls.bindView(entry.player)();
    await advance(FADE_MS);
  }

  it("waits for its own load, not the one before", async () => {
    const p = await loadThenAttach();
    await recycle();
    expect(p.replaceAsync).toHaveBeenCalledTimes(2);
    expect(p.play).toHaveBeenCalledTimes(1);
    expect(p.playing).toBe(false);
    h.attach();
    expect(p.play).toHaveBeenCalledTimes(2);
    expect(h.earlyPlays).toBe(0);
  });

  it("does not believe a report that the load before still had on its way", async () => {
    const p = await settleLoad();
    h.holdLoads = true;
    await recycle(); // the first item never reported
    expect(p.replaceAsync).toHaveBeenCalledTimes(2);
    p.emit("sourceLoad", { videoSource: { uri: urlFor("a") } });
    h.loads.shift()!.ok();
    await advance();
    expect(p.play).not.toHaveBeenCalled();
    h.attach();
    expect(p.playing).toBe(true);
    expect(h.earlyPlays).toBe(0);
  });

  it("pauses an old item that started while its new URL was being signed", async () => {
    const p = await settleLoad();
    controller.setTarget(null);
    await advance(STALE_MS);
    let answer!: (signed: SignedSource) => void;
    h.sign.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    controller.setTarget(A);
    h.attach(); // the stale item loads at last, and is wanted
    expect(p.playing).toBe(true);
    let playingAtLoad: boolean | undefined;
    const replace = p.replaceAsync.getMockImplementation()!;
    p.replaceAsync.mockImplementationOnce((source: { uri: string }) => {
      playingAtLoad = p.playing;
      return replace(source);
    });
    answer({ url: urlFor("a2"), signedAt: Date.now(), maxAgeMs: 12 * 60_000 });
    await advance(FADE_MS);
    expect(playingAtLoad).toBe(false);
  });
});

describe.each(["loading", "readyToPlay", "paused"] as const)("the stop a deselect can cause (%s)", (stop) => {
  beforeEach(() => {
    h.deselectStop = stop;
  });

  it("costs nothing: the video shows, and the one restart is still unspent", async () => {
    const p = await loadThenAttach();
    await advance(10);
    await advance(100);
    showFrame();
    expect(p.playing).toBe(true);
    expect(h.entry()).toMatchObject({ visible: true });
    await advance(START_MS);
    expect(h.players).toHaveLength(1);
    expect(h.entry()).toMatchObject({ visible: true });
    expect(h.sign).toHaveBeenCalledTimes(1);

    h.stopByItself(p);
    await advance(SETTLE_MS);
    expect(p.playing).toBe(true);
    h.stopByItself(p);
    await advance(SETTLE_MS);
    expect(p.playing).toBe(false);
  });

  it("does not hide a stop that comes later", async () => {
    const p = await loadThenAttach();
    showFrame();
    await advance(WINDOW_MS);
    h.stopByItself(p);
    await advance(SETTLE_MS);
    expect(p.playing).toBe(true);
    h.stopByItself(p);
    await advance(SETTLE_MS);
    expect(p.playing).toBe(false);
    await advance(START_MS + 1_000);
    // Retired, and the post tried again on a fresh player.
    expect(h.players).toHaveLength(2);
  });
});

describe("the window after a deselect", () => {
  it("forgives one stop, not every stop in it", async () => {
    const p = await loadThenAttach();
    showFrame();
    expect(await restartsOfThreeStops(p)).toBe(2);
  });

  it("ends with its load: the next item's stops are counted as usual", async () => {
    await loadThenAttach();
    h.attachLater = false;
    controller.setTarget(feedPost("b")); // b reports as its load settles: no window of its own
    await advance(FADE_MS);
    showFrame();
    h.stopByItself(player());
    await advance(SETTLE_MS);
    expect(player().playing).toBe(true);
    h.stopByItself(player());
    await advance(SETTLE_MS);
    expect(player().playing).toBe(false);
  });

  it("is not opened by a deselect before the item is the one to play", async () => {
    controller.setTarget(A); // the item is attached when the load settles
    await advance(FADE_MS);
    showFrame();
    h.stopByItself(player());
    await advance(SETTLE_MS);
    expect(player().playing).toBe(true);
    h.stopByItself(player());
    await advance(SETTLE_MS);
    expect(player().playing).toBe(false);
  });
});
