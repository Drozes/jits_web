import * as React from "react";
import { AppState, Platform } from "react-native";
import { useFocusEffect } from "expo-router";
import { createVideoPlayer, useVideoPlayer, type VideoPlayer } from "expo-video";
import { usePlaybackTelemetry, type PlaybackTelemetry } from "@/lib/video/use-playback-telemetry";
import { ReelPoolController, sanitizeReelError, type PoolOptions, type SlotSnapshot } from "./reel-player-pool";
import { getReelMuted, primeReelMuted, reelMutedLoaded, useReelMuted } from "./reel-prefs";
import * as tracking from "@/lib/error-tracking/sentry";
import { guardReels } from "./reel-guard";

/** A native swap still running after 5 s (jits-19w7.3 m1); tag `reels.current` says whether it is the visible page's. */
export const SWAP_STALLED_EVENT = "reels.swap_stalled";
/** The pool took a recovery step for a reel that would not play (jits-19w7.5); tags `reels.step` and `reels.reason`. */
export const REEL_RECOVERED_EVENT = "reels.recovered";

/**
 * Visible first (jits-19w7.5). iOS (round 4, owner device logs): every
 * player has AVPlayer's `automaticallyWaitsToMinimizeStalling` OFF
 * (`waitsToMinimizeStalling: false`). With it on, a visible progressive MP4
 * sat in `timeControlStatus` waiting (`AVPlayerWaitingToMinimizeStallsReason`,
 * `...WhileEvaluatingBufferingRate`) for as long as AVPlayer predicted it
 * could not play through on a 130 ms RTT link with three reels downloading,
 * with no error: the frozen first frame. Off, the reel starts as soon as a
 * frame can be decoded and may hitch; a stall that stops the player is
 * resumed by the pool (`STALL_RESUME_MS`). expo-video applies the flag to the
 * AVPlayer itself (VideoPlayer.swift `bufferOptions.didSet`), so it holds for
 * every item the player gets and takes effect at once. Neighbours carry the
 * same flag (it only matters once a player plays, and a neighbour plays only
 * after the swipe gave it the visible options in the same pass), so no
 * player ever reaches a visible play still waiting.
 * The visible reel's forward buffer stays automatic (0: AVPlayer fetches
 * ahead as fast as the link allows, which is what keeps a hitching reel
 * going); a few seconds' cap would only starve the reel on screen.
 * Neighbours buffer only 2 s ahead, enough for an instant first frame on a
 * swipe without three full reels downloading at once.
 * Android: ExoPlayer has no such flag and rebuffers on its own; no forward
 * target for the visible reel and expo-video's default 1 s start buffer
 * (DefaultLoadControl DEFAULT_BUFFER_FOR_PLAYBACK_MS = 1000), neighbours 2 s
 * ahead. Every set of options is applied in full on a swipe (expo-video's
 * native record defaults any missing field, `waitsToMinimizeStalling` to
 * true), so a neighbour's 2 s target never sticks to a reel that becomes
 * visible.
 */
export const REEL_POOL_OPTIONS: PoolOptions = {
  visibleFirst: true,
  buffer:
    Platform.OS === "ios"
      ? {
          visible: {
            preferredForwardBufferDuration: 0,
            waitsToMinimizeStalling: false,
          },
          neighbour: {
            preferredForwardBufferDuration: 2,
            waitsToMinimizeStalling: false,
          },
        }
      : {
          visible: { minBufferForPlayback: 1 },
          neighbour: {
            preferredForwardBufferDuration: 2,
            minBufferForPlayback: 1,
          },
        },
};

/** The URL a `sourceLoad` reports (a source given as a string or as `{ uri }`). */
export function loadedSourceUri(source: unknown): string | null {
  if (typeof source === "string") return source;
  if (source && typeof source === "object" && typeof (source as { uri?: unknown }).uri === "string") return (source as { uri: string }).uri;
  return null;
}

const TELEMETRY_META = { surface: "highlight", videoId: null, angle: null, angleCount: null } as const;

/** A retired fresh player is released this long after it dropped its item and its last VideoView moved to another player. */
export const RETIRED_RELEASE_DELAY_MS = 2_000;
/** On unmount, the fresh players are released this long after their VideoViews unmounted (the native views go first). */
export const UNMOUNT_RELEASE_DELAY_MS = 500;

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
  // A slot whose player broke gets a fresh one (jits-19w7.5); telemetry follows it.
  const [fresh, setFresh] = React.useState<(VideoPlayer | null)[]>([null, null, null]);
  const t0 = usePlaybackTelemetry(fresh[0] ?? p0, TELEMETRY_META);
  const t1 = usePlaybackTelemetry(fresh[1] ?? p1, TELEMETRY_META);
  const t2 = usePlaybackTelemetry(fresh[2] ?? p2, TELEMETRY_META);
  const freshPlayer = React.useRef<((k: number) => VideoPlayer | null) | null>(null);
  const retirePlayer = React.useRef<((player: VideoPlayer) => void) | null>(null);
  const telemetry = React.useRef<PlaybackTelemetry[]>([]);
  telemetry.current = [t0, t1, t2];

  const [pool] = React.useState(
    () =>
      new ReelPoolController(
        [p0, p1, p2],
        {
          sourceAttached: (k, resigned) => {
            const t = telemetry.current[k];
            if (resigned) t?.resigned();
            t?.sourceAttached("highlight");
          },
          playIntent: (k, want) => telemetry.current[k]?.playIntent(want),
          firstFrame: (k) => telemetry.current[k]?.firstFrame(),
          swapStalled: (_k, current) => {
            try {
              tracking.captureMessage(SWAP_STALLED_EVENT, {
                level: "warning",
                tags: { "reels.current": current ? "yes" : "no" },
              });
            } catch {
              /* telemetry never fails playback */
            }
          },
          freshPlayer: (k) => freshPlayer.current?.(k) ?? null,
          retired: (player) => retirePlayer.current?.(player),
          recovered: (_k, step, reason, message) => {
            try {
              tracking.captureMessage(REEL_RECOVERED_EVENT, {
                level: "warning",
                tags: { "reels.step": step, "reels.reason": reason },
                // The pool passes it sanitised; sanitised again so no URL, host or token reaches Sentry.
                extra: { message: sanitizeReelError(message) },
              });
            } catch {
              /* telemetry never fails playback */
            }
          },
        },
        Date.now,
        REEL_POOL_OPTIONS,
      ),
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
    // A slot's listeners follow its current player; a retired one's late events are ignored.
    const bind = (player: VideoPlayer, k: number) => [
      player.addListener(
        "statusChange",
        guardReels("player.status", ({ status, error }) => {
          // The native message can carry the signed URL or the storage host: sanitised before any log.
          if (pool.playerOf(k) === player) pool.statusChanged(k, status, sanitizeReelError(error?.message));
        }),
      ),
      player.addListener(
        "playingChange",
        guardReels("player.playing", ({ isPlaying }) => {
          if (pool.playerOf(k) === player) pool.playingChanged(k, isPlaying);
        }),
      ),
      player.addListener(
        "playToEnd",
        guardReels("player.play_to_end", () => {
          if (pool.playerOf(k) === player) pool.playedToEnd(k);
        }),
      ),
      player.addListener(
        "sourceLoad",
        guardReels("player.source_load", ({ videoSource }) => {
          if (pool.playerOf(k) === player) pool.sourceLoaded(k, loadedSourceUri(videoSource));
        }),
      ),
      player.addListener(
        "videoTrackChange",
        guardReels("player.video_track", ({ videoTrack }) => {
          if (videoTrack && pool.playerOf(k) === player) pool.videoSize(k, videoTrack.size.width, videoTrack.size.height);
        }),
      ),
      player.addListener(
        "timeUpdate",
        guardReels("player.time_update", ({ currentTime }) => {
          if (pool.playerOf(k) !== player) return;
          let duration = 0;
          try {
            duration = player.duration;
          } catch {
            // Released.
          }
          pool.timeUpdate(k, currentTime, duration);
        }),
      ),
    ];
    const subs = pool.players.map((player, k) => bind(player, k));
    // Fresh players this viewer made (released here; the first three are useVideoPlayer's).
    const created: VideoPlayer[] = [];
    freshPlayer.current = (k) => {
      let player: VideoPlayer;
      try {
        player = createVideoPlayer(null);
        setup(player);
      } catch {
        return null;
      }
      subs[k]?.forEach((s) => s.remove());
      subs[k] = bind(player, k);
      created.push(player);
      setFresh((prev) => prev.map((p, i) => (i === k ? player : p)));
      return player;
    };
    // A fresh player a later recovery replaced is released once it dropped its
    // item and no mounted VideoView renders it any more, RETIRED_RELEASE_DELAY_MS
    // after its last view moved off it (review round 3: a native player is
    // never released while a VideoView still holds it). useVideoPlayer's three
    // are never released here (their hook does it on unmount).
    let closed = false;
    const releaseTimers = new Set<ReturnType<typeof setTimeout>>();
    const releaseWhenFree = (player: VideoPlayer) => {
      if (closed) return; // the unmount release below takes it
      const t = setTimeout(() => {
        releaseTimers.delete(t);
        if (closed || !created.includes(player)) return;
        // A view still (or again) renders it: wait for that view to move off, then the delay again.
        if (pool.isViewBound(player)) {
          pool.whenUnbound(player, () => releaseWhenFree(player));
          return;
        }
        created.splice(created.indexOf(player), 1);
        try {
          player.release();
        } catch {
          // Already gone.
        }
      }, RETIRED_RELEASE_DELAY_MS);
      releaseTimers.add(t);
    };
    retirePlayer.current = (player) => {
      if (!created.includes(player)) return;
      pool.whenUnbound(player, () => releaseWhenFree(player));
    };
    const app = AppState.addEventListener(
      "change",
      guardReels("app_state", (next) => {
        // "inactive" (Control Center, Siri, the notification shade, a call
        // banner) does not pause the reel, but nothing is nudged or resumed
        // while it lasts (round 5: the audio may belong to someone else).
        if (next === "background") pool.setAppActive(false);
        else if (next === "active") {
          pool.setInactive(false);
          pool.setAppActive(true);
        } else if (next === "inactive") pool.setInactive(true);
      }),
    );
    return () => {
      closed = true;
      freshPlayer.current = null;
      retirePlayer.current = null;
      releaseTimers.forEach(clearTimeout);
      releaseTimers.clear();
      subs.forEach((slot) => slot.forEach((s) => s.remove()));
      app.remove();
      pool.release();
      // The fresh players this viewer made are released only after their
      // VideoViews have unmounted (this cleanup can run before the native
      // views are gone), UNMOUNT_RELEASE_DELAY_MS after the last one let go.
      for (const p of created.splice(0)) {
        pool.whenUnbound(p, () => {
          setTimeout(() => {
            try {
              p.release();
            } catch {
              // Already gone.
            }
          }, UNMOUNT_RELEASE_DELAY_MS);
        });
      }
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

/** The slot's current player (it changes when a recovery gives the slot a fresh one, jits-19w7.5). */
export function useReelPlayer(pool: ReelPoolController, slot: number): VideoPlayer {
  const get = React.useCallback(() => pool.playerOf(slot), [pool, slot]);
  return React.useSyncExternalStore(pool.subscribe, get, get);
}

/**
 * Tells the pool which player this mounted VideoView renders (review round
 * 3): bound in a layout effect, so from the commit that hands the view the
 * player until the commit that moves it off (or unmounts it). The pool's
 * hook releases a retired player only once no view is bound to it.
 */
export function useReelViewBinding(pool: ReelPoolController, player: VideoPlayer): void {
  React.useLayoutEffect(() => pool.bindView(player), [pool, player]);
}

export function useReelProgress(pool: ReelPoolController, index: number): number {
  const get = React.useCallback(() => pool.progress(index), [pool, index]);
  return React.useSyncExternalStore(pool.subscribeProgress, get, get);
}
