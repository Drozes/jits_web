/**
 * The feed's player never plays an audio track (specs/home-feed 5.4). iOS
 * takes that per item, once attached, and can stop for a moment when a player
 * already told to play loses the track.
 */
import { createFeedPlayer } from "@/lib/home-feed/autoplay/create-feed-player";
import { FeedPlaybackController } from "@/lib/home-feed/autoplay/playback-controller";
import { resetFakeVideo, type FakePlayer } from "../../support/fake-expo-video";
import { createHarness, feedPost, urlFor, type Harness } from "../../support/feed-autoplay-fakes";

jest.mock("expo-video", () => require("../../support/fake-expo-video"));

const A = feedPost("a");
const B = feedPost("b");
const FADE_MS = 240;
const START_MS = 6_000;
const RETRY_MS = 1_000;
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

/** iOS's order: the load settles, play() is called, then the item attaches. */
async function playThenAttach(): Promise<FakePlayer> {
  h.attachLater = true;
  controller.setTarget(A);
  await advance(FADE_MS);
  expect(player().wantsPlay).toBe(true);
  h.attach();
  return player();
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

describe.each(["loading", "readyToPlay", "paused"] as const)("the stop a deselect can cause (%s)", (stop) => {
  beforeEach(() => {
    h.deselectStop = stop;
  });

  it("costs nothing: the video shows, and the one restart is still unspent", async () => {
    const p = await playThenAttach();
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
    expect(p.playing).toBe(true);
    h.stopByItself(p);
    expect(p.playing).toBe(false);
  });

  it("does not hide a stop that comes later", async () => {
    const p = await playThenAttach();
    showFrame();
    await advance(WINDOW_MS);
    h.stopByItself(p);
    expect(p.playing).toBe(true);
    h.stopByItself(p);
    expect(p.playing).toBe(false);
    await advance(START_MS + 1_000);
    // Retired, and the post tried again on a fresh player.
    expect(h.players).toHaveLength(2);
  });
});

describe("a deselect before play()", () => {
  it("leaves the next stop counted as usual", async () => {
    controller.setTarget(A); // the item is attached when the load settles
    await advance(FADE_MS);
    showFrame();
    h.stopByItself(player());
    expect(player().playing).toBe(true);
    h.stopByItself(player());
    expect(player().playing).toBe(false);
  });
});
