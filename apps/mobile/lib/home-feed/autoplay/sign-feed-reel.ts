import { getHighlightProgress } from "@jits/shared/api/highlights";
import { supabase } from "@/lib/supabase/client";
import {
  PUBLIC_SIGN_TTL_S,
  prefetchReel,
  rememberHighlightProgress,
  signPlaybackCached,
  signReuseMs,
  toHighlightPlayback,
} from "@/lib/highlight/reel-prefetch";
import type { ReelItem } from "@/lib/highlight/reel-types";

export interface SignedSource {
  url: string;
  signedAt: number;
  /** How long this URL may still be loaded, from `signedAt`. */
  maxAgeMs: number;
}

/**
 * A feed reel's playback URL through the reel caches: an own reel signs like
 * the own lane (3600 s), any other signs its `playback` for 900 s. `force`
 * (after a failure) re-reads and re-signs. Null when it cannot be played.
 */
export async function signFeedReel(reel: ReelItem, { force }: { force: boolean }): Promise<SignedSource | null> {
  if (!force) {
    const hit = await prefetchReel(reel);
    return hit ? { url: hit.source.url, signedAt: hit.signedAt, maxAgeMs: hit.maxAgeMs } : null;
  }
  const own = reel.source === "own";
  let playback = null;
  if (own) {
    const read = await getHighlightProgress(supabase, reel.matchVideoId);
    if (read.ok) {
      rememberHighlightProgress(read.data);
      playback = read.data.playback;
    }
  } else if (reel.playback) {
    playback = toHighlightPlayback(reel.playback);
  }
  if (!playback) return null;
  const ttlS = own ? 3600 : PUBLIC_SIGN_TTL_S;
  const signed = await signPlaybackCached(playback, { force: true, ttlS });
  if (!signed.ok) return null;
  return { url: signed.data.url, signedAt: signed.signedAt ?? Date.now(), maxAgeMs: signReuseMs(ttlS) };
}
