import type { ReelItem } from "./reel-types";

/**
 * Pure lane math shared by the stories viewer's pool, prefetch and paging
 * (specs/matches-tab section 8; jits-a4fw.5, amended for Flat Stories by
 * jits-19w7.1). No React, no native modules: everything here is unit tested.
 * The stories-only rules (tap zones, the cube, segments, end of list) live
 * in `stories-math.ts`.
 */

/** Players kept alive by the viewer: previous, current and next. */
export const REEL_POOL_SIZE = 3;
/** How many pages ahead of the visible one get their signed URL prefetched. */
export const REEL_PREFETCH_AHEAD = 2;
/** Load the lane's next page once this many (or fewer) loaded reels remain after the current one (spec 8.3, was 3). */
export const REEL_LOAD_MORE_THRESHOLD = 5;
/**
 * A cached playback signature is reused while younger than this. Signed URLs
 * live 1 h and `useMyHighlight` re-signs on demand past 50 min; 45 leaves a
 * prefetched URL at least 15 min of life on screen before that renewal.
 */
export const REEL_SIGN_REUSE_MS = 45 * 60_000;
/** The ONE public signing TTL, reels and posters (jr_be spec 025 section 14: bounds the kill switch at 15 minutes). */
export const PUBLIC_SIGN_TTL_S = 900;
/** A reused signature keeps at least this much life on screen. */
export const SIGN_REUSE_MARGIN_MS = 3 * 60_000;

/** How long a signature of `ttlS` seconds may be reused: 45 min for the own hour, 12 min for the public 15. */
export function signReuseMs(ttlS: number): number {
  return Math.max(0, Math.min(REEL_SIGN_REUSE_MS, ttlS * 1000 - SIGN_REUSE_MARGIN_MS));
}

/** The public reuse window (12 minutes): prefetch reuse, pool offers and poster re-signs. */
export const PUBLIC_SIGN_REUSE_MS = signReuseMs(PUBLIC_SIGN_TTL_S);
/** Prefetched progress (to find a page's live render) is reused this long. */
export const REEL_PROGRESS_TTL_MS = 90_000;

/** Keeps an index inside `[0, count - 1]` (0 for an empty list). */
export function clampIndex(index: number, count: number): number {
  if (count <= 0 || !Number.isFinite(index)) return 0;
  return Math.max(0, Math.min(count - 1, Math.trunc(index)));
}

/**
 * Which page each pool slot serves when `active` is visible: slot `k` serves
 * the page in `{active - 1, active, active + 1}` whose index is `k` mod the
 * pool size, or nothing. Indexing by modulo means a one-page swipe reassigns
 * exactly ONE slot (the page that fell two behind becomes the new next page),
 * so the visible and the already-preloaded neighbour keep their players.
 */
export function poolAssignment(active: number, count: number, size = REEL_POOL_SIZE): (number | null)[] {
  const slots: (number | null)[] = Array.from({ length: size }, () => null);
  if (count <= 0) return slots;
  const half = Math.floor(size / 2);
  for (let i = active - half; i <= active + half; i++) {
    if (i < 0 || i >= count) continue;
    slots[i % size] = i;
  }
  return slots;
}

/** The slot serving `index` for the visible `active` page, or null when none does. */
export function slotForIndex(index: number, active: number, count: number, size = REEL_POOL_SIZE): number | null {
  const slot = poolAssignment(active, count, size).indexOf(index);
  return slot === -1 ? null : slot;
}

/**
 * Pages whose signed URL is prefetched: the next `ahead`. The previous page
 * was just watched, so its slot already holds it (review M4).
 */
export function prefetchTargets(active: number, count: number, ahead = REEL_PREFETCH_AHEAD): number[] {
  const out: number[] = [];
  for (let k = 1; k <= ahead; k++) if (active + k < count) out.push(active + k);
  return out;
}

/** True when `threshold` or fewer loaded reels remain after the current one (also at open). */
export function shouldLoadMore(active: number, count: number, threshold = REEL_LOAD_MORE_THRESHOLD): boolean {
  return count > 0 && count - 1 - active <= threshold;
}

export type SwipeDirection = "next" | "previous";

export function swipeDirection(from: number, to: number): SwipeDirection | null {
  if (to === from) return null;
  return to > from ? "next" : "previous";
}

/** Appends a loaded page to the lane, dropping reels already in it (AC 4.4: no duplicate). */
export function mergeReelItems(existing: readonly ReelItem[], more: readonly ReelItem[]): ReelItem[] {
  const seen = new Set(existing.map((r) => r.highlightId));
  const out = [...existing];
  for (const item of more) {
    if (seen.has(item.highlightId)) continue;
    seen.add(item.highlightId);
    out.push(item);
  }
  return out;
}
