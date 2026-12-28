/**
 * The feed's one player (specs/home-feed 5.4): sequencing, errors, release
 * safety and the invariants over a long random run.
 */
import {
  FeedPlaybackController,
  LOAD_TIMEOUT_MS,
  RELEASE_DELAY_MS,
  RETRY_DELAY_MS,
} from "@/lib/home-feed/autoplay/playback-controller";
import type { AutoplayPost } from "@/lib/home-feed/autoplay/types";
import { resetFakeVideo } from "../../support/fake-expo-video";
import { createHarness, feedPost, urlFor, type Harness } from "../../support/feed-autoplay-fakes";

jest.mock("expo-video", () => require("../../support/fake-expo-video"));

const A = feedPost("a");
const B = feedPost("b");
const C = feedPost("c");
const FADE_MS = 240;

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

/** What the card does: mount a view on the published player and report a frame. */
function mountView(): () => void {
  const entry = h.entry()!;
  h.held.set(entry.player as any, (h.held.get(entry.player as any) ?? 0) + 1);
  const unbind = entry.controls.bindView(entry.player);
  entry.controls.firstFrame(entry.epoch);
  return () => {
    h.held.set(entry.player as any, (h.held.get(entry.player as any) ?? 1) - 1);
    unbind();
  };
}

async function play(post: AutoplayPost): Promise<() => void> {
  controller.setTarget(post);
  await advance(FADE_MS);
  return mountView();
}

const playing = () => h.players.filter((p) => p.playing && !p.released);

describe("playing a post", () => {
  it("keeps the poster until this item loaded, a frame rendered and it is playing", async () => {
    controller.setTarget(A);
    expect(h.entry()).toBeNull();
    await advance();
    expect(h.players).toHaveLength(1);
    expect(h.entry()).toMatchObject({ postId: "a", visible: false });
    expect(playing()).toHaveLength(1);
    mountView();
    expect(h.entry()).toMatchObject({ postId: "a", visible: true });
  });

  it("ignores a first frame from another load's view", async () => {
    controller.setTarget(A);
    await advance();
    const entry = h.entry()!;
    entry.controls.firstFrame(entry.epoch - 1);
    expect(h.entry()!.visible).toBe(false);
  });

  it("waits for playingChange when the player is still buffering", async () => {
    h.holdLoads = true;
    controller.setTarget(A);
    await advance();
    const player = h.players[0];
    player.buffering = true;
    h.loads.shift()!.ok();
    await advance();
    mountView();
    expect(h.entry()!.visible).toBe(false);
    player.buffering = false;
    player.playing = true;
    player.emit("playingChange", { isPlaying: true });
    expect(h.entry()!.visible).toBe(true);
  });

  it("moves the same player to the next post, once the old one has faded", async () => {
    await play(A);
    controller.setTarget(B);
    expect(h.entry()).toMatchObject({ postId: "a", visible: false });
    expect(playing()).toHaveLength(0);
    await advance(FADE_MS - 1);
    expect(h.players[0].replaceAsync).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(h.players[0].replaceAsync).toHaveBeenLastCalledWith({ uri: urlFor("b") });
    expect(h.entry()).toMatchObject({ postId: "b" });
    expect(h.players).toHaveLength(1);
    expect(playing()).toHaveLength(1);
  });

  it("leaving the zone pauses and fades; coming back resumes with no reload", async () => {
    await play(A);
    controller.setTarget(null);
    expect(h.entry()).toMatchObject({ postId: "a", visible: false });
    expect(playing()).toHaveLength(0);
    controller.setTarget(A);
    expect(h.entry()).toMatchObject({ postId: "a", visible: true });
    expect(playing()).toHaveLength(1);
    expect(h.players[0].replaceAsync).toHaveBeenCalledTimes(1);
    expect(h.sign).toHaveBeenCalledTimes(1);
  });

  it("re-signs a held item that went stale", async () => {
    await play(A);
    controller.setTarget(null);
    await advance(13 * 60_000);
    controller.setTarget(A);
    await advance(FADE_MS);
    expect(h.sign).toHaveBeenCalledTimes(2);
    expect(h.players[0].replaceAsync).toHaveBeenCalledTimes(2);
  });

  it("a recycled card goes back to its poster and reloads for its new view", async () => {
    const unmount = await play(A);
    unmount();
    expect(h.entry()).toMatchObject({ postId: "a", visible: false });
    await advance(FADE_MS);
    mountView();
    expect(h.entry()!.visible).toBe(true);
    expect(h.players[0].replaceAsync).toHaveBeenCalledTimes(2);
  });
});

describe("swap sequencing", () => {
  beforeEach(() => {
    h.holdLoads = true;
  });

  it("A, B, A while A loads: one load, A plays", async () => {
    controller.setTarget(A);
    await advance();
    controller.setTarget(B);
    controller.setTarget(A);
    await advance();
    h.loads.shift()!.ok();
    await advance(FADE_MS);
    expect(h.players[0].replaceAsync).toHaveBeenCalledTimes(1);
    expect(h.entry()).toMatchObject({ postId: "a" });
    expect(playing()).toHaveLength(1);
  });

  it("a superseded load is never played", async () => {
    controller.setTarget(A);
    await advance();
    controller.setTarget(B);
    await advance();
    controller.setTarget(C);
    await advance();
    h.loads.shift()!.ok();
    await advance();
    // Only the latest wish is loaded next: B was dropped.
    expect(h.players[0].play).not.toHaveBeenCalled();
    expect(h.players[0].replaceAsync).toHaveBeenLastCalledWith({ uri: urlFor("c") });
    h.loads.shift()!.ok();
    await advance();
    expect(h.entry()).toMatchObject({ postId: "c" });
    expect(h.players[0].play).toHaveBeenCalledTimes(1);
  });

  it("a superseded signature is dropped", async () => {
    const gate: ((v: unknown) => void)[] = [];
    h.sign.mockImplementation(
      (reel) =>
        new Promise((resolve) => {
          gate.push(() => resolve({ url: `https://cdn.test/${reel.highlightId}.mp4`, signedAt: Date.now(), maxAgeMs: 1e6 }));
        }),
    );
    h.holdLoads = false;
    controller.setTarget(A);
    controller.setTarget(B);
    gate[1](null);
    await advance();
    gate[0](null);
    await advance();
    expect(h.players[0].replaceAsync).toHaveBeenCalledTimes(1);
    expect(h.players[0].replaceAsync).toHaveBeenCalledWith({ uri: urlFor("b") });
  });
});

describe("stopping", () => {
  it("stop pauses at once, removes the view and drops the item", async () => {
    await play(A);
    controller.stop();
    expect(h.entry()).toBeNull();
    expect(playing()).toHaveLength(0);
    await advance();
    expect(h.players[0].replaceAsync).toHaveBeenLastCalledWith(null);
    expect(h.players[0].releases).toBe(1);
  });

  it("stop during a load drops the item afterwards and never plays it", async () => {
    h.holdLoads = true;
    controller.setTarget(A);
    await advance();
    controller.stop();
    expect(h.players[0].replaceAsync).toHaveBeenCalledTimes(1);
    h.loads.shift()!.ok();
    await advance();
    expect(h.players[0].replaceAsync).toHaveBeenLastCalledWith(null);
    h.loads.shift()!.ok();
    await advance();
    expect(h.players[0].play).not.toHaveBeenCalled();
    expect(h.entry()).toBeNull();
  });

  it("plays again after a stop", async () => {
    await play(A);
    controller.stop();
    await advance();
    await play(A);
    expect(h.entry()).toMatchObject({ postId: "a", visible: true });
    expect(h.players).toHaveLength(1);
  });

  it("dispose releases the player only after its view unmounted", async () => {
    const unmount = await play(A);
    controller.dispose();
    await advance(RELEASE_DELAY_MS * 4);
    expect(h.players[0].release).not.toHaveBeenCalled();
    unmount();
    await advance(RELEASE_DELAY_MS);
    expect(h.players[0].release).toHaveBeenCalledTimes(1);
    expect(h.releasedWhileHeld).toBe(0);
  });

  it("dispose mid-load publishes nothing afterwards and releases once the load settled", async () => {
    h.holdLoads = true;
    controller.setTarget(A);
    await advance();
    controller.dispose();
    await advance(RELEASE_DELAY_MS * 2);
    expect(h.players[0].release).not.toHaveBeenCalled();
    h.loads.shift()!.ok();
    await advance(RELEASE_DELAY_MS);
    expect(h.entry()).toBeNull();
    expect(h.players[0].play).not.toHaveBeenCalled();
    expect(h.players[0].release).toHaveBeenCalledTimes(1);
  });

  it("dispose while signing makes no player", async () => {
    controller.setTarget(A);
    controller.dispose();
    await advance(1000);
    expect(h.players).toHaveLength(0);
  });
});

describe("failures", () => {
  it("retries a player error once, on a fresh player with a new signature, then cools down", async () => {
    const unmount = await play(A);
    h.players[0].emit("statusChange", { status: "error", error: { message: "403" } });
    expect(h.entry()).toBeNull();
    unmount();
    await advance(RETRY_DELAY_MS);
    expect(h.sign).toHaveBeenLastCalledWith(A.reel, { force: true });
    expect(h.players).toHaveLength(2);
    expect(h.players[0].release).toHaveBeenCalledTimes(1);
    expect(h.players[0].replaceAsync).toHaveBeenCalledTimes(1);

    h.players[1].emit("statusChange", { status: "error", error: { message: "403" } });
    expect(h.entry()).toBeNull();
    await advance(RETRY_DELAY_MS * 5);
    controller.setTarget(null);
    controller.setTarget(A);
    await advance(RETRY_DELAY_MS * 5);
    expect(h.sign).toHaveBeenCalledTimes(2);
    expect(h.players).toHaveLength(2);
    expect(h.entry()).toBeNull();
    expect(h.releasedWhileHeld).toBe(0);
  });

  it("a second attempt after leaving and returning signs again", async () => {
    h.sign.mockResolvedValueOnce(null);
    controller.setTarget(A);
    await advance();
    controller.setTarget(null);
    controller.setTarget(A);
    await advance();
    expect(h.sign).toHaveBeenLastCalledWith(A.reel, { force: true });
    expect(h.entry()).toMatchObject({ postId: "a" });
  });

  it("another post still plays after one gave up", async () => {
    h.sign.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    controller.setTarget(A);
    await advance(RETRY_DELAY_MS * 2);
    await play(B);
    expect(h.entry()).toMatchObject({ postId: "b", visible: true });
  });

  it("a failed signature is tried once more straight away and makes no player", async () => {
    h.sign.mockResolvedValue(null);
    controller.setTarget(A);
    await advance(RETRY_DELAY_MS * 10);
    expect(h.sign).toHaveBeenCalledTimes(2);
    expect(h.players).toHaveLength(0);
    expect(h.entry()).toBeNull();
  });

  it("a signer that throws is a failed signature", async () => {
    h.sign.mockImplementationOnce(() => {
      throw new Error("boom");
    });
    controller.setTarget(A);
    await advance(RETRY_DELAY_MS);
    expect(h.entry()).toMatchObject({ postId: "a" });
  });

  it("no retry once the athlete moved on", async () => {
    h.sign.mockResolvedValueOnce(null);
    controller.setTarget(A);
    await advance();
    controller.setTarget(null);
    await advance(RETRY_DELAY_MS * 3);
    expect(h.sign).toHaveBeenCalledTimes(1);
  });

  it("a rejected load retires the player", async () => {
    h.holdLoads = true;
    controller.setTarget(A);
    await advance();
    h.loads.shift()!.fail();
    await advance(RETRY_DELAY_MS);
    expect(h.players).toHaveLength(2);
    expect(h.players[0].release).toHaveBeenCalledTimes(1);
  });

  it("a load that never settles is given up on, and the next post still plays", async () => {
    h.holdLoads = true;
    controller.setTarget(A);
    await advance();
    controller.setTarget(B);
    h.holdLoads = false; // A's load stays pending for ever
    await advance(LOAD_TIMEOUT_MS);
    expect(h.entry()).toMatchObject({ postId: "b" });
    expect(h.players).toHaveLength(2);
    expect(playing()).toHaveLength(1);
    // The hung player is released only when its load finally settles.
    expect(h.players[0].release).not.toHaveBeenCalled();
    h.loads.shift()!.ok();
    await advance(RELEASE_DELAY_MS);
    expect(h.players[0].release).toHaveBeenCalledTimes(1);
  });

  it("reset forgets failures and releases the player", async () => {
    h.sign.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    controller.setTarget(A);
    await advance(RETRY_DELAY_MS * 2);
    await play(B);
    controller.reset();
    await advance(RELEASE_DELAY_MS);
    // The test never unmounted its view: nothing is released under it.
    expect(h.releasedWhileHeld).toBe(0);
    await play(A);
    expect(h.entry()).toMatchObject({ postId: "a" });
  });
});

describe("a long random run", () => {
  function mulberry32(seed: number) {
    let a = seed;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Set false after each run: a run that timed out must not drive the next one's timers. */
  let alive = { current: true };
  afterEach(() => {
    alive.current = false;
  });

  const SEEDS = [1, 7, 1337, 20261219];

  it.each([
    ...SEEDS.map((seed) => [seed, "items attached as their loads settle"] as const),
    ...SEEDS.map((seed) => [seed, "items often attached after, as on iOS"] as const),
  ])("holds the invariants over 3000 events (seed %i, %s)", async (seed, order) => {
    const late = order === "items often attached after, as on iOS";
    const run = (alive = { current: true });
    // Its own harness and controller, never the shared ones the next test replaces.
    const h = createHarness();
    const controller = new FeedPlaybackController({ createPlayer: h.createPlayer, sign: h.sign, publish: h.publish, current: h.entry });
    const playing = () => h.players.filter((p) => p.playing && !p.released);
    const random = mulberry32(seed);
    const posts = ["a", "b", "c", "d", "e"].map((id) => feedPost(id));
    const int = (n: number) => Math.floor(random() * n);
    const signs: (() => void)[] = [];
    let holdSigns = false;
    h.holdLoads = true;
    h.sign.mockImplementation((reel) => {
      const ok = random() > 0.1;
      const answer = () =>
        ok ? { url: `https://cdn.test/${reel.highlightId}.mp4`, signedAt: Date.now(), maxAgeMs: 60_000 } : null;
      if (!holdSigns) return Promise.resolve(answer());
      return new Promise((resolve) => signs.push(() => resolve(answer())));
    });

    let view = null as (() => void) | null;
    let viewKey = "";
    /** The card: a view follows the published entry, sometimes late. */
    const syncView = () => {
      const entry = h.entry();
      const key = entry ? `${entry.postId}:${entry.epoch}` : "";
      if (key === viewKey) return;
      view?.();
      view = null;
      viewKey = key;
      if (!entry) return;
      const player = entry.player as any;
      h.held.set(player, (h.held.get(player) ?? 0) + 1);
      const unbind = entry.controls.bindView(entry.player);
      // A real view usually renders its first frame right away.
      if (random() < 0.7) entry.controls.firstFrame(entry.epoch);
      view = () => {
        h.held.set(player, (h.held.get(player) ?? 1) - 1);
        unbind();
      };
    };

    let target: string | null = null;
    let played = 0;
    const check = (step: string) => {
      const audible = playing();
      expect({ step, playing: audible.length <= 1 }).toEqual({ step, playing: true });
      if (audible.length === 1) {
        // Whatever plays is the wanted post.
        expect({ step, url: audible[0].source?.uri }).toEqual({ step, url: urlFor(target ?? "nothing") });
      }
      const entry = h.entry();
      if (entry) expect((entry.player as any).released).toBe(false);
      if (entry?.visible) {
        played += 1;
        expect({ step, postId: entry.postId }).toEqual({ step, postId: target });
        expect((entry.player as any).playing).toBe(true);
      }
      expect({ step, releasedWhileHeld: h.releasedWhileHeld }).toEqual({ step, releasedWhileHeld: 0 });
      // Nothing is ever told to play with its audio track still selected.
      expect({ step, earlyPlays: h.earlyPlays }).toEqual({ step, earlyPlays: 0 });
    };

    for (let i = 0; i < 3000 && run.current; i++) {
      const roll = int(100);
      let step = `${i}`;
      if (roll < 22) {
        const post = posts[int(posts.length)];
        target = post.id;
        step += ` target ${post.id}`;
        controller.setTarget(post);
      } else if (roll < 30) {
        step += " leave";
        target = null;
        controller.setTarget(null);
      } else if (roll < 35) {
        step += " stop";
        target = null;
        controller.stop();
      } else if (roll < 54) {
        step += " settle load";
        if (h.loads.length) {
          const load = h.loads.splice(int(h.loads.length), 1)[0];
          if (random() < 0.12) load.fail();
          else load.ok();
        }
      } else if (roll < 60) {
        step += " settle sign";
        if (signs.length) signs.splice(int(signs.length), 1)[0]();
      } else if (roll < 62) {
        step += " hold signs";
        holdSigns = !holdSigns;
      } else if (roll < 72) {
        step += " frame";
        const entry = h.entry();
        entry?.controls.firstFrame(entry.epoch);
      } else if (roll < 76) {
        step += " player event";
        const player = h.players[int(h.players.length)];
        if (player && !player.released) {
          const kind = int(3);
          if (kind === 0) player.emit("statusChange", { status: "error", error: { message: "x" } });
          else if (kind === 1) player.emit("playingChange", { isPlaying: player.playing });
          else if (h.isAttached(player)) player.emit("sourceLoad", { videoSource: player.source });
        }
      } else if (late && roll < 77) {
        step += " attach";
        h.attach();
        h.attachLater = random() < 0.5;
      } else if (roll < 79) {
        step += " recycle view";
        view?.();
        view = null;
        viewKey = "";
      } else if (roll < 80) {
        step += " sign out";
        target = null;
        controller.reset();
      } else if (roll < 83) {
        // A recut: the same post gets a new version (and a fresh retry budget).
        const at = int(posts.length);
        const post = posts[at];
        step += ` recut ${post.id}`;
        posts[at] = feedPost(post.id, { version: post.reel.version + 1 });
      } else if (roll < 97) {
        const ms = int(400);
        step += ` wait ${ms}`;
        await advance(ms);
      } else {
        step += " long wait";
        await advance(20_000);
      }
      await advance();
      syncView();
      check(step);
    }

    // Everything settles: the last wish plays, on the one live player.
    holdSigns = false;
    h.holdLoads = false;
    h.attachLater = false;
    signs.splice(0).forEach((s) => s());
    h.loads.splice(0).forEach((load) => load.ok());
    h.attach();
    controller.reset();
    h.sign.mockImplementation(async (reel) => ({
      url: `https://cdn.test/${reel.highlightId}.mp4`,
      signedAt: Date.now(),
      maxAgeMs: 60_000,
    }));
    await advance(RELEASE_DELAY_MS);
    syncView();
    target = "c";
    controller.setTarget(posts[2]);
    await advance(LOAD_TIMEOUT_MS);
    syncView();
    h.entry()?.controls.firstFrame(h.entry()!.epoch);
    check("settled");
    expect(h.entry()).toMatchObject({ postId: "c", visible: true });
    expect(played).toBeGreaterThan(late ? 20 : 50);

    controller.dispose();
    await advance();
    syncView();
    await advance(LOAD_TIMEOUT_MS);
    h.loads.splice(0).forEach((load) => load.ok());
    await advance(RELEASE_DELAY_MS);
    // Every player made was released, and none was released under a view.
    expect(h.players.filter((p) => !p.released)).toHaveLength(0);
    expect(h.releasedWhileHeld).toBe(0);
  }, 30_000);
});
