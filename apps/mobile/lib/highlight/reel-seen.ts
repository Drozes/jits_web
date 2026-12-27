import { supabase } from "@/lib/supabase/client";
import { markHighlightSeen, markPublicHighlightSeen } from "@jits/shared/api/highlight-share";
import { notifyHighlightsChanged } from "./highlight-store";
import { markOwnSeenLocally } from "./use-reel-lane";
import { noteOwnSeen } from "./own-seen";
import { markPublicSeenLocally } from "./use-public-reel-lane";

/**
 * THE one "watched" path for every reel in the stories viewer
 * (specs/matches-tab 8.9, S32 to S34; jits-19w7.2). The viewer decides WHEN
 * a reel counts as watched and emits `onReelWatched` once per reel; the
 * viewer's shell hands each one to a per-session tracker from
 * `createWatchedTracker`, which marks it here:
 *
 * - own reel: `mark_highlight_seen` plus the own lanes' local seen set. The
 *   re-read it needs (`notifyHighlightsChanged()`: the bell, Home and the
 *   Film tab) is coalesced by the tracker into ONE call when the viewer is
 *   gone, so watching ten reels never refetches every lane ten times while
 *   the viewer is open;
 * - another athlete's reel: `mark_public_highlight_seen` (jr_be-iirf) plus
 *   the public lanes' local seen set, and never a re-read: the bell is
 *   own-only and the local set already cleared the ring. A backend without
 *   that function, or a `highlight_not_found`, is swallowed (S34).
 *
 * Never throws and never blocks the viewer: every failure only leaves the
 * ring on.
 */

/** A reel counts as watched after this much cumulative playback while current (PM19). */
export const REEL_WATCHED_MS = 1000;

/**
 * S32 (amended 2026-12-09): the tapped reel counts once its first frame
 * shows (not at open, so a tapped reel that never plays keeps its ring);
 * every reel, the tapped one included, also counts after 1 s of cumulative
 * playback while current, or at its end; a reel that failed to play never
 * counts. The stories viewer applies this rule (`use-stories-viewer.ts`).
 */
export function countsAsWatched(p: { tapped: boolean; firstFrameShown: boolean; playedMs: number; reachedEnd: boolean; failed: boolean }): boolean {
  if (p.failed) return false;
  return (p.tapped && p.firstFrameShown) || p.reachedEnd || p.playedMs >= REEL_WATCHED_MS;
}

export interface WatchedReel {
  highlightId: string;
  /** The render version watched; null when unknown (nothing is sent to the server then). */
  version: number | null;
  /** True for the athlete's own reel, false for another athlete's; null when unknown (single-reel mode: the own path, as today). */
  isOwn: boolean | null;
}

/**
 * Marks one watched reel seen, locally at once and on the server. Resolves
 * true when the server recorded an OWN mark (a re-read is due); never
 * rejects. `notify` (default true, the match-detail card) re-reads at once
 * after an own mark; the viewer's tracker passes false and re-reads once at
 * close instead.
 */
export async function markReelWatched({ highlightId, version, isOwn }: WatchedReel, opts: { notify?: boolean } = {}): Promise<boolean> {
  const sendable = version != null && version >= 1;
  try {
    if (isOwn === false) {
      markPublicSeenLocally(highlightId, version);
      if (sendable) await markPublicHighlightSeen(supabase, highlightId, version);
      return false;
    }
    markOwnSeenLocally(highlightId);
    noteOwnSeen(highlightId, version);
    if (!sendable) return false;
    const res = await markHighlightSeen(supabase, highlightId, version);
    if (!res.ok) return false;
    if (opts.notify !== false) notifyHighlightsChanged();
    return true;
  } catch {
    // Seen state is best effort: a failure only leaves the ring on.
    return false;
  }
}

export interface WatchedTracker {
  /** Marks a reel watched unless that render already was this session; true when it marked. */
  track: (reel: WatchedReel) => boolean;
  /** Once the viewer is gone: one `notifyHighlightsChanged()` after every mark settles, if any own mark was recorded. Idempotent. */
  flush: () => void;
}

/**
 * One viewer session's marker: each reel is marked at most once per render
 * (S32, 8.9 amended 2026-12-09: a regeneration that lands while the viewer
 * is open is a new render and is marked again). A reel first reported
 * without a version (single-reel mode before its detail loads) may be
 * reported once more when its version is known; a versionless report after
 * any mark of that reel is ignored. Own marks do not re-read per reel;
 * `flush()` re-reads once (8.9). A mark that settles after the flush
 * re-reads on its own.
 */
export function createWatchedTracker(mark: (reel: WatchedReel, opts: { notify?: boolean }) => Promise<boolean> = markReelWatched): WatchedTracker {
  const marked = new Map<string, Set<number | null>>();
  const inflight: Promise<boolean>[] = [];
  let flushed = false;
  return {
    track(reel) {
      const renders = marked.get(reel.highlightId) ?? new Set<number | null>();
      if (renders.has(reel.version) || (reel.version == null && renders.size > 0)) return false;
      renders.add(reel.version);
      marked.set(reel.highlightId, renders);
      const p = mark(reel, { notify: false }).catch(() => false);
      if (flushed) {
        void p.then((recorded) => {
          if (recorded) notifyHighlightsChanged();
        });
      } else inflight.push(p);
      return true;
    },
    flush() {
      if (flushed) return;
      flushed = true;
      if (inflight.length === 0) return;
      void Promise.all(inflight).then((results) => {
        if (results.some(Boolean)) notifyHighlightsChanged();
      });
    },
  };
}
