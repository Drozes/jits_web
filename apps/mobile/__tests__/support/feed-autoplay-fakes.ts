/**
 * Fakes for the feed autoplay suites: the shared fake expo-video player with a
 * scripted `replaceAsync` (each load waits until the test settles it) and a
 * signer whose answers the test can hold back or fail.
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
}

export function createHarness(): Harness {
  let current: FeedPlaybackEntry | null = null;
  const harness: Harness = {
    players: [],
    loads: [],
    held: new Map(),
    releasedWhileHeld: 0,
    holdLoads: false,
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
      player.replaceAsync = jest.fn((source: { uri: string } | null) => {
        if (player.released) throw new Error("replaceAsync on a released player");
        if (inFlight > 0) throw new Error("two loads in flight on one player");
        inFlight += 1;
        return new Promise<void>((resolve, reject) => {
          const ok = () => {
            inFlight -= 1;
            player.source = source;
            if (source) player.emit("sourceLoad", { videoSource: source });
            else {
              player.releases += 1;
              player.playing = false;
            }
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
      const play = player.play;
      player.play = jest.fn(() => {
        if (player.released) throw new Error("play on a released player");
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
