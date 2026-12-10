import { Dimensions, PixelRatio } from "react-native";
import { Image, type ImageLoadOptions } from "expo-image";
import { supabase } from "@/lib/supabase/client";
import {
  getHighlightProgress,
  signHighlightPlayback,
  type HighlightPlayback,
  type HighlightPlaybackUrls,
  type HighlightProgress,
} from "@jits/shared/api/highlights";
import type { Result } from "@jits/shared/api/errors";
import type { ReelItem, ReelPlayback } from "./reel-types";
import type { HighlightSource } from "./use-my-highlight";
import { PUBLIC_SIGN_REUSE_MS, PUBLIC_SIGN_TTL_S, REEL_PROGRESS_TTL_MS, REEL_SIGN_REUSE_MS, signReuseMs } from "./reel-pager-math";
import { onHighlightStoreReset } from "./reset-registry";
import { highlightPosterCacheKey } from "./poster-cache-key";

export { REEL_SIGN_REUSE_MS };

/**
 * Signed-URL cache shared by the viewer's prefetch and the page's own reel
 * hook (`useMyHighlight(..., { preferCached: true })`), so a prefetched page
 * and its mounted player load the SAME URL: the player never reloads an item
 * it already buffered. Keyed by the live render (`version:storagePath`); an
 * entry is reused while younger than `REEL_SIGN_REUSE_MS` (45 min, see
 * `reel-pager-math.ts`). Progress reads (the prefetch's and the current
 * page's) are cached per match video: the prefetch reuses one for
 * `REEL_PROGRESS_TTL_MS`, so moving back and forth costs no RPC, and a page
 * that is not current draws from the cached read instead of reading and
 * subscribing itself (spec 8.3, `peekHighlightProgress`). Posters of the
 * next two reels are warmed under the one poster cache key (spec 8.5).
 * Everything is forgotten on sign-out (`onHighlightStoreReset`).
 *
 * A public reel (jr_be spec 025 section 14) is signed for `PUBLIC_SIGN_TTL_S` (900 s) and its
 * entry reused only while younger than `signReuseMs(900)` (12 min); it is
 * signed straight from the lane item's `playback`, never from a progress read
 * (`get_highlight_progress` is own-only).
 */
export { PUBLIC_SIGN_REUSE_MS, PUBLIC_SIGN_TTL_S, signReuseMs };

interface Entry {
  urls: HighlightPlaybackUrls;
  signedAt: number;
  /** How long this entry may be reused (it depends on the TTL it was signed with). */
  reuseMs: number;
}

export interface PrefetchedReel {
  source: HighlightSource;
  signedAt: number;
  /** How long the pool may still load this signature (it depends on the TTL it was signed with). */
  maxAgeMs: number;
}

const signed = new Map<string, Entry>();
const signing = new Map<string, Promise<Result<HighlightPlaybackUrls> & { signedAt?: number }>>();
const progressRead = new Map<string, { at: number; progress: HighlightProgress }>();
const warmedPosters = new Set<string>();
const prefetching = new Map<string, Promise<PrefetchedReel | null>>();

function keyOf(p: Pick<HighlightPlayback, "version" | "storagePath">): string {
  return `${p.version}:${p.storagePath}`;
}

/** A fresh cached signature for this render, or null. */
export function peekSignedPlayback(p: Pick<HighlightPlayback, "version" | "storagePath">): Entry | null {
  const hit = signed.get(keyOf(p));
  return hit && Date.now() - hit.signedAt < hit.reuseMs ? hit : null;
}

/**
 * Signs the render, reusing a fresh cached signature unless `force` (a
 * re-sign after a player error or an old URL). Concurrent calls join.
 * `signedAt` is set on every success. `ttlS` is the signature's life: the
 * own default (3600 s, reused for `REEL_SIGN_REUSE_MS`) or the public 900 s
 * (reused for `PUBLIC_SIGN_REUSE_MS`).
 */
export function signPlaybackCached(
  playback: HighlightPlayback,
  { force = false, ttlS = 3600 }: { force?: boolean; ttlS?: number } = {},
): Promise<Result<HighlightPlaybackUrls> & { signedAt?: number }> {
  const key = keyOf(playback);
  if (!force) {
    const hit = peekSignedPlayback(playback);
    if (hit) return Promise.resolve({ ok: true, data: hit.urls, signedAt: hit.signedAt });
    const running = signing.get(key);
    if (running) return running;
  }
  const reuseMs = signReuseMs(ttlS);
  const run = signHighlightPlayback(supabase, playback, ttlS).then((res) => {
    if (!res.ok) return res;
    const signedAt = Date.now();
    signed.set(key, { urls: res.data, signedAt, reuseMs });
    return { ...res, signedAt };
  });
  const tracked = run.finally(() => {
    if (signing.get(key) === tracked) signing.delete(key);
  });
  signing.set(key, tracked);
  return tracked;
}

/** Records a progress read (the prefetch's, or the current page's own), so a neighbour page can draw from it. */
export function rememberHighlightProgress(progress: HighlightProgress): void {
  progressRead.set(progress.matchVideoId, { at: Date.now(), progress });
}

/** The last progress read of a match video, whatever its age (a neighbour page's seed; the current page re-reads). */
export function peekHighlightProgress(matchVideoId: string | null): HighlightProgress | null {
  return matchVideoId ? (progressRead.get(matchVideoId)?.progress ?? null) : null;
}

async function livePlayback(matchVideoId: string): Promise<HighlightPlayback | null> {
  const hit = progressRead.get(matchVideoId);
  if (hit && Date.now() - hit.at < REEL_PROGRESS_TTL_MS) return hit.progress.playback;
  const res = await getHighlightProgress(supabase, matchVideoId);
  if (!res.ok) return null; // not cached: the next landing may try again
  rememberHighlightProgress(res.data);
  return res.data.playback;
}

/** The densest a poster is decoded at: it only shows for moments, under or before the video. */
export const POSTER_MAX_SCALE = 2;

/**
 * A poster is decoded at no more than the screen's points times
 * POSTER_MAX_SCALE (jits-19w7.3 C3): a 1080x1920 poster would otherwise
 * decode at full size on a 3x phone (about 8 MB each), memory the brief
 * poster never needs. `maxWidth` / `maxHeight` only ever scale down.
 */
export function posterLoadOptions(): ImageLoadOptions {
  const { width, height } = Dimensions.get("window");
  const scale = Math.min(PixelRatio.get(), POSTER_MAX_SCALE);
  return { maxWidth: Math.round(width * scale), maxHeight: Math.round(height * scale) };
}

/**
 * Warms a lane reel's poster into the image cache entry the viewer page
 * draws (`highlightPosterCacheKey`), so a landing paints it from the cache
 * (spec 8.5). `Image.loadAsync` takes the cache key in its source
 * (expo-image 3; `Image.prefetch` cannot, so its entry would never be hit).
 * The decode is capped at the screen's pixels and the returned `ImageRef`
 * is released at once (jits-19w7.3 C3): the warm only fills the cache; the
 * face that draws the poster holds its own ref. Once per poster; a failure
 * is ignored (the page loads it itself).
 */
export function warmReelPoster(item: Pick<ReelItem, "posterUrl" | "posterPath">): void {
  const cacheKey = highlightPosterCacheKey(item.posterPath);
  if (!item.posterUrl || !cacheKey || warmedPosters.has(cacheKey)) return;
  warmedPosters.add(cacheKey);
  try {
    Image.loadAsync({ uri: item.posterUrl, cacheKey }, posterLoadOptions())
      .then((ref) => ref?.release?.())
      .catch(() => {
        warmedPosters.delete(cacheKey);
      });
  } catch {
    warmedPosters.delete(cacheKey);
  }
}

/** A lane item's live render as the shared playback shape (no segments: the viewer never reads them). */
export function toHighlightPlayback(p: ReelPlayback): HighlightPlayback {
  return { storagePath: p.storagePath, posterPath: p.posterPath, durationS: p.durationS, version: p.version, readyAt: p.readyAt, segments: [] };
}

/**
 * Warms a page that is not on screen yet: its signed playback URL (one
 * progress read, one sign, both cached). Its poster is warmed separately
 * (`warmReelPoster`). Resolves the
 * source the page's player can preload, with its signing time (null when the
 * reel has no live render or a call failed; the page then signs when it
 * mounts, as it would without prefetch).
 */
export function prefetchReel(item: ReelItem): Promise<PrefetchedReel | null> {
  // A non-own page signs its lane item's render directly (900 s), never a
  // progress read (own-only); without a render there is nothing to warm.
  const own = item.source === "own";
  if (!own && !item.playback) return Promise.resolve(null);
  const key = own ? item.matchVideoId : `${item.source}:${item.highlightId}`;
  const running = prefetching.get(key);
  if (running) return running;
  const live = own ? livePlayback(item.matchVideoId) : Promise.resolve(toHighlightPlayback(item.playback as ReelPlayback));
  const ttlS = own ? 3600 : PUBLIC_SIGN_TTL_S;
  const run = live
    .then(async (playback): Promise<PrefetchedReel | null> => {
      if (!playback) return null;
      const res = await signPlaybackCached(playback, { ttlS });
      if (!res.ok) return null;
      return {
        source: { ...res.data, posterPath: playback.posterPath, generation: 0 },
        signedAt: res.signedAt ?? Date.now(),
        maxAgeMs: signReuseMs(ttlS),
      };
    })
    .catch(() => null)
    .finally(() => {
      prefetching.delete(key);
    });
  prefetching.set(key, run);
  return run;
}

/** Sign-out and tests: signatures and reads belong to the old session. */
export function resetReelPrefetch(): void {
  signed.clear();
  signing.clear();
  progressRead.clear();
  prefetching.clear();
  warmedPosters.clear();
}

onHighlightStoreReset(resetReelPrefetch);
