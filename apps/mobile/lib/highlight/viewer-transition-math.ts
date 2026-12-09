/**
 * Pure geometry of the stories viewer's open, close and swipe-down dismiss
 * (specs/matches-tab 8.4, 8.7, 8.11; jits-19w7.2). Every function here is a
 * Reanimated worklet as well as plain JS, so the gesture and the transitions
 * compute on the UI thread and Jest tests the same code.
 *
 * The card is the full-screen viewer page. Its on-screen box is a `Frame`
 * (window coordinates): the full window when open, the tile's poster rect
 * when lifted out of or flown back into the row. The page inside always
 * COVERS the frame (uniform scale, centred, clipped by the frame), so the
 * 9:16 poster fills a 9:16 tile and a taller window never looks squashed.
 */

/** A rect in window coordinates (`measureInWindow`). */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Swipe-down dismiss: commits past this many points of downward travel. */
export const DISMISS_COMMIT_PT = 130;
/** ...or on a downward flick faster than this (pt/s)... */
export const DISMISS_FLICK_PT_S = 500;
/** ...that has travelled at least this far. */
export const DISMISS_FLICK_MIN_PT = 20;
/** The card shrinks by up to this share of its size as the drag runs... */
export const DISMISS_SCALE_RANGE = 0.34;
/** ...over this much downward travel (d = clamp(dy / 700, 0, 1)). */
export const DISMISS_DISTANCE_PT = 700;
/** Upward travel during a dismiss drag moves the card this much of the finger's distance. */
export const DISMISS_UP_RESIST = 0.15;
/** Corner radius the dragged card reaches at d = 1 (the brand maximum for sheets and modals). */
export const DISMISS_MAX_RADIUS = 8;
/** The backdrop fades to 1 - 0.9 * d. */
export const DISMISS_BACKDROP_FADE = 0.9;
/** The poster corner radius inside a tile (`TileFrame`). */
export const TILE_RADIUS = 4;
/** Scale the card shrinks to while it fades out with no tile to fly into. */
export const FALLBACK_CLOSE_SCALE = 0.92;
/** A touch that moves this far locks to an axis (spec 8.3, `STORIES_AXIS_LOCK_PT`). */
export const DISMISS_AXIS_LOCK_PT = 8;

export function clamp(value: number, min: number, max: number): number {
  "worklet";
  return Math.min(max, Math.max(min, value));
}

export function lerp(a: number, b: number, t: number): number {
  "worklet";
  return a + (b - a) * t;
}

/** The full window as a frame. */
export function fullFrame(width: number, height: number): Rect {
  "worklet";
  return { x: 0, y: 0, width, height };
}

/** How far the dismiss has run, 0 to 1, from the downward travel. */
export function dismissProgress(dy: number): number {
  "worklet";
  return clamp(dy / DISMISS_DISTANCE_PT, 0, 1);
}

/** Upward travel is resisted at 15%; downward follows the finger. */
export function resistedDy(dy: number): number {
  "worklet";
  return dy < 0 ? dy * DISMISS_UP_RESIST : dy;
}

export interface DismissPose {
  frame: Rect;
  radius: number;
  backdrop: number;
}

/**
 * The card during a swipe-down drag (S27): it follows the finger in x and y,
 * scales to `1 - 0.34 * d` about its centre, rounds up to 8 pt and the
 * backdrop fades to `1 - 0.9 * d`. Under Reduce Motion it moves vertically
 * only, with no scale and no corner change (8.7); the backdrop still fades.
 */
export function dismissPose(dx: number, dy: number, width: number, height: number, reduceMotion: boolean): DismissPose {
  "worklet";
  const d = dismissProgress(dy);
  const scale = reduceMotion ? 1 : 1 - DISMISS_SCALE_RANGE * d;
  const w = width * scale;
  const h = height * scale;
  return {
    frame: { x: (width - w) / 2 + (reduceMotion ? 0 : dx), y: (height - h) / 2 + resistedDy(dy), width: w, height: h },
    radius: reduceMotion ? 0 : DISMISS_MAX_RADIUS * d,
    backdrop: 1 - DISMISS_BACKDROP_FADE * d,
  };
}

/** S28: commit past 130 pt, or a downward flick over 500 pt/s that has moved at least 20 pt. */
export function shouldCommitDismiss(dy: number, velocityY: number): boolean {
  "worklet";
  return dy > DISMISS_COMMIT_PT || (velocityY > DISMISS_FLICK_PT_S && dy > DISMISS_FLICK_MIN_PT);
}

/**
 * Axis lock for the dismiss pan (spec 8.3 gesture arbitration): undecided
 * until the touch has moved 8 pt, then `down` only when the move is
 * vertical (`|dy| > |dx|`) and downward. Horizontal belongs to the cube and
 * an upward drag does nothing, so both fail the dismiss.
 */
export function dismissAxis(dx: number, dy: number): "pending" | "down" | "fail" {
  "worklet";
  if (Math.hypot(dx, dy) < DISMISS_AXIS_LOCK_PT) return "pending";
  return dy > 0 && Math.abs(dy) > Math.abs(dx) ? "down" : "fail";
}

/** The frame scaled about its own centre (the no-tile fade out shrinks to 0.92). */
export function scaleFrame(frame: Rect, scale: number): Rect {
  "worklet";
  const w = frame.width * scale;
  const h = frame.height * scale;
  return { x: frame.x + (frame.width - w) / 2, y: frame.y + (frame.height - h) / 2, width: w, height: h };
}

export interface CardTransform {
  /** Outer (clipping) box: translate and non-uniform scale of a full-window view into the frame. */
  translateX: number;
  translateY: number;
  scaleX: number;
  scaleY: number;
  /** Inner (page) counter-scale, so the page is scaled uniformly to cover the frame. */
  innerScaleX: number;
  innerScaleY: number;
  /** The outer box's corner radius in its own (unscaled) units, so the drawn corner is `radius` pt. */
  borderRadius: number;
}

/**
 * Transforms that draw a full-window card inside `frame`: the outer view
 * (full window size, `overflow: hidden`) maps onto the frame, and the inner
 * page is counter-scaled so it covers the frame at one uniform scale. All
 * transforms are about the views' centres (React Native's default origin).
 */
export function cardTransform(frame: Rect, width: number, height: number, radius: number): CardTransform {
  "worklet";
  const sx = width > 0 ? Math.max(frame.width / width, 0.0001) : 1;
  const sy = height > 0 ? Math.max(frame.height / height, 0.0001) : 1;
  const cover = Math.max(sx, sy);
  return {
    translateX: frame.x + frame.width / 2 - width / 2,
    translateY: frame.y + frame.height / 2 - height / 2,
    scaleX: sx,
    scaleY: sy,
    innerScaleX: cover / sx,
    innerScaleY: cover / sy,
    // A non-uniform scale bends the corner slightly; the mean keeps it close to `radius` on both axes.
    borderRadius: radius / ((sx + sy) / 2),
  };
}

/**
 * A rect worth zooming from or into: a real size and at least partly inside
 * the window. A tile scrolled off screen or measured as zero (unmounted)
 * falls back to the fade (S30).
 */
export function isUsableRect(rect: Rect | null | undefined, width: number, height: number): rect is Rect {
  if (!rect) return false;
  const finite = [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite);
  if (!finite || rect.width < 1 || rect.height < 1) return false;
  return rect.x < width && rect.y < height && rect.x + rect.width > 0 && rect.y + rect.height > 0;
}

/** The poster's rect inside a measured tile cell: the cell's top-left plus the ring frame inset. */
export function posterRectInCell(cell: Pick<Rect, "x" | "y">, inset: number, poster: { width: number; height: number }): Rect {
  return { x: cell.x + inset, y: cell.y + inset, width: poster.width, height: poster.height };
}

export interface RowGeometry {
  /** Tile index in the row (its column). */
  index: number;
  /** Column width (the snap interval). */
  column: number;
  /** Leading content inset before the first column. */
  gutter: number;
  /** Number of columns in the row. */
  count: number;
  /** The row's visible width. */
  viewport: number;
  /** The row's current scroll offset. */
  offset: number;
}

/**
 * Where the row scrolls so tile `index` is fully visible (S29): unchanged
 * when it already is, otherwise centred, clamped to the row's ends.
 */
export function rowFollowOffset({ index, column, gutter, count, viewport, offset }: RowGeometry): number {
  const left = gutter + column * index;
  const right = left + column;
  if (left >= offset && right <= offset + viewport) return offset;
  const maxOffset = Math.max(0, gutter * 2 + column * count - viewport);
  return clamp(left + column / 2 - viewport / 2, 0, maxOffset);
}
