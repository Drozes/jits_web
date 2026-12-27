/**
 * Fakes for the feed autoplay suites: the shared fake expo-video player with a
 * scripted `replaceAsync` (each load waits until the test settles it), a
 * clock that moves `currentTime` while it plays, and a signer whose answers
 * the test can hold back or fail.
 *
 * Native behaviour the controller has to survive, all opt-in:
 * - `attachLater`: `replaceAsync` settles before the item is on the player
 *   (iOS applies it on the main queue later, Android resolves right after
 *   `prepare()`); the item arrives on `attach()`, or never (a stalled network).
 * - `neverPlays`: the load settles and nothing ever plays; the player that
 *   took such an item stays wedged, as a stuck AVPlayer does.
 * - `frozenClock`: the item loads, its view renders a frame and the player
 *   reports playing, but `currentTime` stays at 0 (seen with AVPlayer on an
 *   item with an audio track); the player that took it stays frozen.
 *   `bufferGrowth` lets its buffer grow meanwhile, as a download does, and
 *   `unfreezeAfterMs` lets its clock start by itself that long after the
 *   item arrived.
 * - `audioStall`: the same frozen clock, but only while the item's audio
 *   track is selected (every new item starts selected, as on iOS).
 * - `audioTrack = null`: recorded in `deselects` with the item then attached
 *   (null: none, where iOS does nothing). `deselectStop` makes a deselect
 *   stop a playing item, as iOS can, a moment after the call: "loading" and
 *   "readyToPlay" come back by themselves, "paused" stays until play().
 *   "silent" drops the play intent of a player already told to play, with no
 *   event at all.
 * - `playFirstDelayMs`: an `attachLater` item that arrives on a player already
 *   told to play, its audio track selected, is ready only that much later.
 * - `earlyPlays`: play() calls made before the current load's item was both
 *   attached and deselected.
 * - `oneFramePerItem`: Android sends one first-frame event per media item,
 *   whichever view is attached (`renderFrame`).
 * - `stopByItself()`: the player pauses without being asked.
 * - `loopOnce()`: the end of a loop as iOS plays it: a stop is reported while
 *   the player is paused at the end, then it seeks to 0 and plays again by
 *   itself `resumeMs` later (no play() call reaches the mock).
 */
import type { FeedPlaybackEntry } from "@/lib/home-feed/autoplay/playback-store";
import type { SignedSource } from "@/lib/home-feed/autoplay/sign-feed-reel";
import type { AutoplayPost } from "@/lib/home-feed/autoplay/types";
import { createVideoPlayer, type FakePlayer } from "./fake-expo-video";

export function feedPost(id: string, over: Partial<AutoplayPost["reel"]> = {}): AutoplayPost {
  return {
    id,
    reel: {
      highlightId: `h-${id}`,
      matchId: id,
      matchVideoId: `v-${id}`,
      source: "public",
      isOwn: false,
      version: 1,
      durationS: 20,
      posterPath: null,
      posterUrl: null,
      opponentName: null,
      readyAt: "2026-12-19T15:00:00Z",
      unseen: true,
      ...over,
    },
  };
}

export const urlFor = (id: string) => `https://cdn.test/h-${id}.mp4`;

export interface PendingLoad {
  player: FakePlayer;
  source: { uri: string } | null;
  ok: () => void;
  fail: (message?: string) => void;
}

export interface Harness {
  players: FakePlayer[];
  loads: PendingLoad[];
  /** Views the test holds per player, and releases that happened while held. */
  held: Map<FakePlayer, number>;
  releasedWhileHeld: number;
  createPlayer: () => any;
  entry: () => FeedPlaybackEntry | null;
  publish: (entry: FeedPlaybackEntry | null) => void;
  sign: jest.Mock<Promise<SignedSource | null>, [AutoplayPost["reel"], { force: boolean }]>;
  /** When true, loads settle only when the test says. */
  holdLoads: boolean;
  attachLater: boolean;
  /** The items of settled `attachLater` loads arrive on their players. */
  attach: () => void;
  neverPlays: boolean;
  frozenClock: boolean;
  /** Seconds of media buffered per second, from the item's arrival. */
  bufferGrowth: number;
  unfreezeAfterMs: number | null;
  audioStall: boolean;
  deselectStop: "loading" | "readyToPlay" | "paused" | "silent" | null;
  playFirstDelayMs: number | null;
  earlyPlays: number;
  /** The item of the player's latest load is on it. */
  isAttached: (player: FakePlayer) => boolean;
  deselectThrows: boolean;
  deselects: { player: FakePlayer; uri: string | null }[];
  oneFramePerItem: boolean;
  /** What a mounted view reports: a frame of the entry's item (see `oneFramePerItem`). */
  renderFrame: (entry: FeedPlaybackEntry) => void;
  stopByItself: (player: FakePlayer, status?: "readyToPlay" | "loading") => void;
  loopOnce: (player: FakePlayer, resumeMs?: number) => void;
}

/** `currentTime` moves with the (fake) clock while the player plays. */
function withClock(player: FakePlayer): void {
  let time = 0;
  let readAt = Date.now();
  Object.defineProperty(player, "currentTime", {
    configurable: true,
    get: () => {
      const now = Date.now();
      if (player.playing && !(player as FakePlayer & { frozen?: boolean }).frozen) time += (now - readAt) / 1000;
      readAt = now;
      return time;
    },
    set: (value: number) => {
      time = value;
      readAt = Date.now();
      player.seeks.push(value);
    },
  });
}

export function createHarness(): Harness {
  let current: FeedPlaybackEntry | null = null;
  const unattached: (() => void)[] = [];
  /** Loaded items per player, and the last one a frame was reported for. */
  const loaded = new Map<FakePlayer, number>();
  const framed = new Map<FakePlayer, number>();
  const wedged = new Set<FakePlayer>();
  /** For each player's latest load: its item arrived, and was deselected. */
  const attached = new Set<FakePlayer>();
  const silenced = new Set<FakePlayer>();
  const harness: Harness = {
    players: [],
    loads: [],
    held: new Map(),
    releasedWhileHeld: 0,
    holdLoads: false,
    attachLater: false,
    neverPlays: false,
    frozenClock: false,
    bufferGrowth: 0,
    unfreezeAfterMs: null,
    audioStall: false,
    deselectStop: null,
    playFirstDelayMs: null,
    earlyPlays: 0,
    isAttached: (player) => attached.has(player),
    deselectThrows: false,
    deselects: [],
    oneFramePerItem: false,
    attach: () => unattached.splice(0).forEach((arrive) => arrive()),
    renderFrame: (entry) => {
      const player = entry.player as unknown as FakePlayer;
      const item = loaded.get(player) ?? 0;
      if (harness.oneFramePerItem && framed.get(player) === item) return;
      framed.set(player, item);
      entry.controls.firstFrame(entry.epoch);
    },
    stopByItself: (player, status = "readyToPlay") => {
      void player.currentTime; // what played up to now counts
      player.status = status;
      player.playing = false;
      player.wantsPlay = false;
      player.emit("playingChange", { isPlaying: false });
    },
    loopOnce: (player, resumeMs = 20) => {
      void player.currentTime;
      player.playing = false;
      player.emit("playingChange", { isPlaying: false });
      const pauses = player.pause.mock.calls.length;
      setTimeout(() => {
        if (player.released || player.pause.mock.calls.length !== pauses) return;
        void player.currentTime;
        player.currentTime = 0;
        player.playing = true;
        player.emit("playingChange", { isPlaying: true });
        player.emit("playToEnd");
      }, resumeMs);
    },
    entry: () => current,
    publish: (entry) => {
      current = entry;
    },
    sign: jest.fn(async (reel: AutoplayPost["reel"], _options: { force: boolean }) => ({
      url: `https://cdn.test/${reel.highlightId}.mp4`,
      signedAt: Date.now(),
      maxAgeMs: 12 * 60_000,
    })),
    createPlayer: () => {
      const player = createVideoPlayer(null);
      let inFlight = 0;
      let stuck = false;
      let buffered = 0;
      let growth = 0;
      let arrivedAt = Date.now();
      let loads = 0;
      player.replaceAsync = jest.fn((source: { uri: string } | null) => {
        if (player.released) throw new Error("replaceAsync on a released player");
        if (inFlight > 0) throw new Error("two loads in flight on one player");
        inFlight += 1;
        const load = ++loads;
        attached.delete(player);
        silenced.delete(player);
        return new Promise<void>((resolve, reject) => {
          const later = harness.attachLater && source !== null;
          const arrive = () => {
            // A newer load has replaced this one before it got here.
            if (player.released || load !== loads) return;
            player.source = source;
            if (source) attached.add(player);
            if (source) {
              loaded.set(player, (loaded.get(player) ?? 0) + 1);
              player.currentTime = 0;
              if (harness.neverPlays) wedged.add(player);
              if (harness.frozenClock) {
                stuck = true;
                if (harness.unfreezeAfterMs !== null) {
                  setTimeout(() => {
                    void player.currentTime; // nothing played while it was frozen
                    stuck = false;
                    (player as FakePlayer & { frozen?: boolean }).frozen = false;
                  }, harness.unfreezeAfterMs);
                }
              }
              (player as FakePlayer & { frozen?: boolean }).frozen = stuck || harness.audioStall;
              buffered = 0;
              arrivedAt = Date.now();
              growth = harness.bufferGrowth;
              const ready = () => {
                if (player.released || load !== loads) return;
                player.status = "readyToPlay";
                if (wedged.has(player)) player.buffering = true;
                else if (later) player.buffering = false;
                player.emit("sourceLoad", { videoSource: source });
                // play() was called before the item arrived: it starts now.
                if (later && player.wantsPlay && !player.buffering) {
                  player.playing = true;
                  player.emit("playingChange", { isPlaying: true });
                }
              };
              if (later && player.wantsPlay && harness.playFirstDelayMs !== null) {
                player.status = "loading";
                setTimeout(ready, harness.playFirstDelayMs);
              } else ready();
            } else {
              player.releases += 1;
              player.playing = false;
            }
          };
          const ok = () => {
            inFlight -= 1;
            if (later) {
              player.status = "loading";
              player.buffering = true;
              unattached.push(arrive);
            } else arrive();
            resolve();
          };
          const fail = (message = "load failed") => {
            inFlight -= 1;
            reject(new Error(message));
          };
          if (harness.holdLoads) harness.loads.push({ player, source, ok, fail });
          else void Promise.resolve().then(ok);
        });
      });
      withClock(player);
      Object.defineProperty(player, "bufferedPosition", {
        configurable: true,
        get: () => buffered + (growth * (Date.now() - arrivedAt)) / 1000,
        set: (value: number) => {
          buffered = value;
          growth = 0;
        },
      });
      Object.defineProperty(player, "audioTrack", {
        configurable: true,
        get: () => null,
        set: (value: unknown) => {
          if (player.released) throw new Error("audioTrack set on a released player");
          if (value !== null) throw new Error("the feed only ever deselects");
          if (attached.has(player)) silenced.add(player);
          if (harness.deselectThrows) throw new Error("audioTrack threw");
          const uri = player.source?.uri ?? null;
          harness.deselects.push({ player, uri });
          if (uri === null) return;
          if (harness.audioStall && !stuck) (player as FakePlayer & { frozen?: boolean }).frozen = false;
          const stop = harness.deselectStop;
          if (!stop) return;
          if (stop === "silent") {
            if (!player.wantsPlay) return;
            void player.currentTime;
            player.playing = false;
            player.wantsPlay = false;
            return;
          }
          // The stop lands, and its events reach JS, after the call returns.
          setTimeout(() => {
            if (!player.wantsPlay) return;
            if (stop === "paused") {
              harness.stopByItself(player);
              return;
            }
            void player.currentTime;
            player.status = stop;
            player.playing = false;
            player.emit("playingChange", { isPlaying: false });
            setTimeout(() => {
              if (player.released || !player.wantsPlay) return;
              void player.currentTime;
              // iOS reports the status first, while it still is not playing.
              if (player.status !== "readyToPlay") {
                player.status = "readyToPlay";
                player.emit("statusChange", { status: "readyToPlay" });
              }
              player.playing = true;
              player.emit("playingChange", { isPlaying: true });
            }, 50);
          }, 10);
        },
      });
      const play = player.play;
      player.play = jest.fn(() => {
        if (player.released) throw new Error("play on a released player");
        void player.currentTime; // nothing played while it was paused
        if (!silenced.has(player)) harness.earlyPlays += 1;
        play();
      });
      const release = player.release;
      player.release = jest.fn(() => {
        if ((harness.held.get(player) ?? 0) > 0) harness.releasedWhileHeld += 1;
        player.playing = false;
        release();
      });
      harness.players.push(player);
      return player as any;
    },
  };
  return harness;
}
