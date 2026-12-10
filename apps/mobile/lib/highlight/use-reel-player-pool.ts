import * as React from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { useVideoPlayer, type VideoPlayer } from "expo-video";
import { usePlaybackTelemetry, type PlaybackTelemetry } from "@/lib/video/use-playback-telemetry";
import { ReelPoolController, type SlotSnapshot } from "./reel-player-pool";
import { getReelMuted, primeReelMuted, reelMutedLoaded, useReelMuted } from "./reel-prefs";
import * as tracking from "@/lib/error-tracking/sentry";
import { guardReels } from "./reel-guard";

/** A native swap still running after 5 s (jits-19w7.3 m1); tag `reels.current` says whether it is the visible page's. */
export const SWAP_STALLED_EVENT = "reels.swap_stalled";

/** The URL a `sourceLoad` reports (a source given as a string or as `{ uri }`). */
export function loadedSourceUri(source: unknown): string | null {
  if (typeof source === "string") return source;
  if (source && typeof source === "object" && typeof (source as { uri?: unknown }).uri === "string") return (source as { uri: string }).uri;
  return null;
}

const TELEMETRY_META = { surface: "highlight", videoId: null, angle: null, angleCount: null } as const;

/** Players never loop (spec 8.3): a reel that ends auto-advances, or holds on its last frame. */
function setup(p: VideoPlayer): void {
  p.loop = false;
  p.allowsExternalPlayback = false;
  p.timeUpdateEventInterval = 0.25;
}

/**
 * The viewer's three pooled expo-video players (previous, current, next) and
 * their controller (`reel-player-pool.ts`). Single-reel mode uses the same
 * pool with one page, so both modes play, pause, mute, end and cover alike.
 * `useVideoPlayer` releases each native player when the viewer unmounts.
 * Leaving the screen (blur) or the app (background) pauses. Focus and app
 * state are separate: foregrounding resumes only a focused viewer (never one
 * behind a pushed match detail). The first play waits for the mute pref.
 */
export function useReelPlayerPool(): ReelPoolController {
  const p0 = useVideoPlayer(null, setup);
  const p1 = useVideoPlayer(null, setup);
  const p2 = useVideoPlayer(null, setup);
  const t0 = usePlaybackTelemetry(p0, TELEMETRY_META);
  const t1 = usePlaybackTelemetry(p1, TELEMETRY_META);
  const t2 = usePlaybackTelemetry(p2, TELEMETRY_META);
  const telemetry = React.useRef<PlaybackTelemetry[]>([]);
  telemetry.current = [t0, t1, t2];

  const [pool] = React.useState(
    () =>
      new ReelPoolController([p0, p1, p2], {
        sourceAttached: (k, resigned) => {
          const t = telemetry.current[k];
          if (resigned) t?.resigned();
          t?.sourceAttached("highlight");
        },
        playIntent: (k, want) => telemetry.current[k]?.playIntent(want),
        firstFrame: (k) => telemetry.current[k]?.firstFrame(),
        swapStalled: (_k, current) => {
          try {
            tracking.captureMessage(SWAP_STALLED_EVENT, { level: "warning", tags: { "reels.current": current ? "yes" : "no" } });
          } catch {
            /* telemetry never fails playback */
          }
        },
      }),
  );

  const muted = useReelMuted();
  React.useEffect(() => pool.setMuted(muted), [pool, muted]);
  // No first play before the stored mute choice is known (a muted athlete never gets a blast of sound).
  React.useEffect(() => {
    let cancelled = false;
    if (!reelMutedLoaded()) pool.setReady(false);
    void primeReelMuted().then(() => {
      if (cancelled) return;
      pool.setMuted(getReelMuted());
      pool.setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [pool]);

  React.useEffect(() => {
    pool.start();
    // Native events run outside React's error boundary: a throw in the pool
    // (or the viewer it notifies) is reported under `reels.guard` and the
    // viewer carries on (jits-19w7.3 C4).
    const subs = pool.players.flatMap((player, k) => [
      player.addListener("statusChange", guardReels("player.status", ({ status }) => pool.statusChanged(k, status))),
      player.addListener("playingChange", guardReels("player.playing", ({ isPlaying }) => pool.playingChanged(k, isPlaying))),
      player.addListener("playToEnd", guardReels("player.play_to_end", () => pool.playedToEnd(k))),
      player.addListener("sourceLoad", guardReels("player.source_load", ({ videoSource }) => pool.sourceLoaded(k, loadedSourceUri(videoSource)))),
      player.addListener(
        "videoTrackChange",
        guardReels("player.video_track", ({ videoTrack }) => {
          if (videoTrack) pool.videoSize(k, videoTrack.size.width, videoTrack.size.height);
        }),
      ),
      player.addListener(
        "timeUpdate",
        guardReels("player.time_update", ({ currentTime }) => {
          let duration = 0;
          try {
            duration = player.duration;
          } catch {
            // Released.
          }
          pool.timeUpdate(k, currentTime, duration);
        }),
      ),
    ]);
    const app = AppState.addEventListener(
      "change",
      guardReels("app_state", (next) => {
        if (next === "background") pool.setAppActive(false);
        else if (next === "active") pool.setAppActive(true);
      }),
    );
    return () => {
      subs.forEach((s) => s.remove());
      app.remove();
      pool.release();
    };
  }, [pool]);

  useFocusEffect(
    React.useCallback(() => {
      pool.setFocused(true);
      return () => pool.setFocused(false);
    }, [pool]),
  );
  return pool;
}

const NO_POOL_SUB = () => () => undefined;
const NOT_LOADED = () => false;

/**
 * The page's slot holds its item (the stories viewer prefetched and offered
 * it): a neighbour page plays it on a cut even before its own progress read
 * (spec 8.8, first frame on the cut). False without a pool.
 */
export function useReelLoaded(pool: ReelPoolController | null, index: number): boolean {
  const get = React.useCallback(() => (pool ? pool.isLoaded(index) : false), [pool, index]);
  return React.useSyncExternalStore(pool ? pool.subscribe : NO_POOL_SUB, pool ? get : NOT_LOADED, pool ? get : NOT_LOADED);
}

export function useReelSlot(pool: ReelPoolController, index: number): SlotSnapshot {
  const get = React.useCallback(() => pool.snapshot(index), [pool, index]);
  return React.useSyncExternalStore(pool.subscribe, get, get);
}

export function useReelProgress(pool: ReelPoolController, index: number): number {
  const get = React.useCallback(() => pool.progress(index), [pool, index]);
  return React.useSyncExternalStore(pool.subscribeProgress, get, get);
}
