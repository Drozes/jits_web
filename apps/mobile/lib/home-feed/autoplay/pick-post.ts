/**
 * Which feed post plays (specs/home-feed 5.4): the one nearest the middle of
 * the viewport among those with at least 60 percent of their media visible.
 * Pure: rects and viewport are window coordinates in points.
 */

export const MIN_VISIBLE_FRACTION = 0.6;
/** A challenger must be this much nearer the middle to take over from the playing post. */
export const SWITCH_MARGIN_PT = 48;

export interface MediaRect {
  id: string;
  top: number;
  height: number;
  /** Position in the feed; the earlier post wins a tie. */
  index: number;
}

export interface Viewport {
  top: number;
  bottom: number;
}

export function visibleFraction(rect: Pick<MediaRect, "top" | "height">, viewport: Viewport): number {
  if (!(rect.height > 0) || !Number.isFinite(rect.top)) return 0;
  const seen = Math.min(rect.top + rect.height, viewport.bottom) - Math.max(rect.top, viewport.top);
  return seen > 0 ? seen / rect.height : 0;
}

/** Float slack, so exactly 60 percent counts. */
export function isPlayable(rect: Pick<MediaRect, "top" | "height">, viewport: Viewport): boolean {
  return visibleFraction(rect, viewport) >= MIN_VISIBLE_FRACTION - 1e-6;
}

export function pickPost({
  rects,
  viewport,
  currentId,
}: {
  rects: readonly MediaRect[];
  viewport: Viewport;
  currentId: string | null;
}): string | null {
  const middle = (viewport.top + viewport.bottom) / 2;
  const distance = (r: MediaRect) => Math.abs(r.top + r.height / 2 - middle);
  let best: MediaRect | null = null;
  let current: MediaRect | null = null;
  for (const rect of rects) {
    if (!isPlayable(rect, viewport)) continue;
    if (rect.id === currentId) current = rect;
    if (!best) {
      best = rect;
      continue;
    }
    const delta = distance(rect) - distance(best);
    if (delta < -0.5 || (delta <= 0.5 && rect.index < best.index)) best = rect;
  }
  if (!best) return null;
  if (current && distance(current) - distance(best) <= SWITCH_MARGIN_PT) return current.id;
  return best.id;
}
