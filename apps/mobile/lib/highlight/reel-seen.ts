import { supabase } from "@/lib/supabase/client";
import { markHighlightSeen, markPublicHighlightSeen } from "@jits/shared/api/highlight-share";
import { notifyHighlightsChanged } from "./highlight-store";
import { markOwnSeenLocally } from "./use-reel-lane";
import { markPublicSeenLocally } from "./use-public-reel-lane";

/**
 * THE one "watched" path for every reel in the stories viewer
 * (specs/matches-tab 8.9, S32 to S34; jits-19w7.2). The viewer decides WHEN
 * a reel counts as watched and emits `onReelWatched` once per reel; the
 * viewer's shell hands each one to a per-session tracker from
 * `createWatchedTracker`, which marks it here:
 *
 * - own reel: `mark_highlight_seen` plus the own lanes' local seen set, then
 *   `notifyHighlightsChanged()` once the server took it (the bell, Home and
 *   the Film tab re-read; the bell's dot stays own-only);
 * - another athlete's reel: `mark_public_highlight_seen` (jr_be-iirf) plus
 *   the public lanes' local seen set. A backend without that function is
 *   fail-safe: the call resolves "not recorded" and only the local ring
 *   clears for the session (no re-read is asked for).
 *
 * Never throws and never blocks the viewer: every failure only leaves the
 * ring on.
 */

/** A reel counts as watched after this much cumulative playback while current (PM19, `STORIES_WATCHED_MS`). */
export const REEL_WATCHED_MS = 1000;

/**
 * S32: the tapped reel counts at open; any other reel after 1 s of
 * cumulative playback while current, or at its end; a reel that failed to
 * play never counts. (The viewer, slice 1, applies this rule.)
 */
export function countsAsWatched(p: { tapped: boolean; playedMs: number; reachedEnd: boolean; failed: boolean }): boolean {
  if (p.failed) return false;
  return p.tapped || p.reachedEnd || p.playedMs >= REEL_WATCHED_MS;
}

export interface WatchedReel {
  highlightId: string;
  /** The render version watched; null when unknown (nothing is sent to the server then). */
  version: number | null;
  /** True for the athlete's own reel, false for another athlete's; null when unknown (single-reel mode: the own path, as today). */
  isOwn: boolean | null;
}

/** Marks one watched reel seen, locally at once and on the server. Resolves when the server call settles; never rejects. */
export async function markReelWatched({ highlightId, version, isOwn }: WatchedReel): Promise<void> {
  const sendable = version != null && version >= 1;
  try {
    if (isOwn === false) {
      markPublicSeenLocally(highlightId, version);
      if (!sendable) return;
      const res = await markPublicHighlightSeen(supabase, highlightId, version);
      // `data: false`: the backend has no jr_be-iirf yet; the local set already cleared the ring.
      if (res.ok && res.data) notifyHighlightsChanged();
      return;
    }
    markOwnSeenLocally(highlightId);
    if (!sendable) return;
    const res = await markHighlightSeen(supabase, highlightId, version);
    if (res.ok) notifyHighlightsChanged();
  } catch {
    // Seen state is best effort: a failure only leaves the ring on.
  }
}

/**
 * One viewer session's marker: each reel is marked at most once (S32). A
 * reel first reported without a version (single-reel mode before its detail
 * loads) may be reported once more when its version is known.
 */
export function createWatchedTracker(mark: (reel: WatchedReel) => Promise<void> = markReelWatched): (reel: WatchedReel) => boolean {
  const marked = new Map<string, number | null>();
  return (reel) => {
    if (marked.has(reel.highlightId) && (marked.get(reel.highlightId) != null || reel.version == null)) return false;
    marked.set(reel.highlightId, reel.version);
    void mark(reel);
    return true;
  };
}
