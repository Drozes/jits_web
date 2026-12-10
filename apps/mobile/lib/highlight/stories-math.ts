/**
 * Pure math and rules of the Flat Stories viewer (specs/matches-tab 8.3,
 * 8.9 and 8.11; jits-19w7.1). No React and no native modules, so every
 * rule here is unit tested. The functions the gestures and the cube call
 * on the UI thread are worklets (the directive is a plain string under
 * Jest, so the same code runs in the tests).
 */

/** A tap is released within this long (and moves under the axis lock). */
export const STORIES_TAP_MAX_MS = 220;
/** A touch held still this long pauses and fades the chrome. */
export const STORIES_HOLD_MS = 220;
/** Movement that turns a touch into a drag on one axis, pt. */
export const STORIES_AXIS_LOCK_PT = 8;
/** The left share of the width that goes to the previous reel. */
export const STORIES_PREV_ZONE = 1 / 3;
/** A cube drag commits past this share of the width. */
export const CUBE_COMMIT_FRACTION = 0.25;
/** ... or on a release faster than this in the drag direction, pt/s. */
export const CUBE_FLICK_PT_S = 450;
export const CUBE_PERSPECTIVE = 1100;
/** The dimming layer on a face turned fully away. */
export const CUBE_DIM_MAX = 0.6;
/** At an edge with no neighbour the face follows this share of the finger... */
export const CUBE_EDGE_RESIST = 0.25;
/** ... capped at this share of the width. */
export const CUBE_EDGE_MAX = 0.18;
/** At most this many progress segments are drawn. */
export const STORIES_SEGMENT_WINDOW = 10;
/** The current segment sits this many places from the left (fifth). */
export const STORIES_SEGMENT_LEAD = 4;
/**
 * A reel counts as watched after this much playback while current (PM19).
 * TODO(jits-19w7.3): at merge, switch to `REEL_WATCHED_MS` / `countsAsWatched`
 * from `lib/highlight/reel-seen.ts` (slice 2 owns it; not on this branch).
 */
export const STORIES_WATCHED_MS = 1000;
/** How long C-V10 shows on a reel that cannot play before it is skipped. */
export const ERROR_SKIP_MS = 1500;
/** A failed lane page read is retried after these delays (then the next request closes). */
export const LOAD_RETRY_MS: readonly number[] = [2000, 5000];
/** A time update jump larger than this is a seek, not playback, s. */
export const PLAYED_TICK_MAX_S = 1;

export type TapZone = "previous" | "next";
export type DragAxis = "x" | "down" | "up";
/** How a landing happened (telemetry `method`); `open` is the first reel. */
export type StoriesMethod = "open" | "tap" | "swipe" | "auto";
export type StoriesDirection = -1 | 1;

function clamp(v: number, lo: number, hi: number): number {
  "worklet";
  return Math.min(hi, Math.max(lo, v));
}

/** Which tap zone an x position (in the viewer) falls in: the left third is previous. */
export function tapZone(x: number, width: number): TapZone {
  "worklet";
  return width > 0 && x < width * STORIES_PREV_ZONE ? "previous" : "next";
}

/** The axis a touch locks to once it moved the lock distance, or null while it has not. */
export function lockAxis(dx: number, dy: number, lockPt: number = STORIES_AXIS_LOCK_PT): DragAxis | null {
  "worklet";
  if (Math.abs(dx) < lockPt && Math.abs(dy) < lockPt) return null;
  if (Math.abs(dx) >= Math.abs(dy)) return "x";
  return dy > 0 ? "down" : "up";
}

/**
 * The cube's turn `q` for a horizontal drag of `dx` (q > 0 turns toward the
 * next reel). Only toward previous on the first reel does the turn
 * rubber-band (`CUBE_EDGE_RESIST` of the finger, capped at
 * `CUBE_EDGE_MAX`, spec 8.3). Toward next the turn follows the finger even
 * with no next reel loaded: its release follows the end-of-list rule.
 */
export function cubeDragProgress(dx: number, width: number, hasPrev: boolean): number {
  "worklet";
  if (!(width > 0)) return 0;
  const q = -dx / width;
  if (q < 0 && !hasPrev) return clamp(q * CUBE_EDGE_RESIST, -CUBE_EDGE_MAX, 0);
  return clamp(q, -1, 1);
}

/**
 * Whether a released cube drag commits, and which way: 1 next, -1 previous,
 * 0 spring back. It commits past `CUBE_COMMIT_FRACTION` of the width, or on a
 * release faster than `CUBE_FLICK_PT_S` in the drag's direction. Whether the
 * neighbour exists is the caller's question (an edge always springs back).
 */
export function cubeRelease(q: number, velocityX: number): -1 | 0 | 1 {
  "worklet";
  const dir = q > 0 ? 1 : q < 0 ? -1 : 0;
  if (dir === 0) return 0;
  const flick = Math.abs(velocityX) > CUBE_FLICK_PT_S && Math.sign(-velocityX) === dir;
  return Math.abs(q) > CUBE_COMMIT_FRACTION || flick ? dir : 0;
}

export interface CubeFace {
  /** 0 hides the face (not part of the turn). */
  opacity: number;
  /** Horizontal shift of the face, pt. */
  translateX: number;
  /** Rotation about the vertical axis, degrees. */
  rotateY: number;
  /** The edge the rotation turns about, relative to the face's centre, pt (0 under Reduce Motion). */
  pivotX: number;
  /** The `void` dimming layer over the face. */
  dim: number;
}


/**
 * One face of the cube for the turn `q` (specs 8.3, prototype Option B). `rel`
 * is the face's index minus the current reel's. The current face (rel 0)
 * turns about its trailing edge; the neighbour in the drag's direction
 * (rel = sign(q)) turns in about its leading edge; every other face is
 * hidden and parked two widths to its side. Each face is dimmed by `CUBE_DIM_MAX` times the share of the turn
 * away from it. Under Reduce Motion the two faces cross-fade by |q| instead.
 */
export function cubeFace(rel: number, q: number, width: number, reduceMotion: boolean): CubeFace {
  "worklet";
  const a = clamp(Math.abs(q), 0, 1);
  const dir = q > 0 ? 1 : q < 0 ? -1 : 0;
  const half = width / 2;
  if (rel === 0) {
    if (reduceMotion) return { opacity: 1 - a, translateX: 0, rotateY: 0, pivotX: 0, dim: 0 };
    // Toward next it turns about its right edge, toward previous about its left.
    return { opacity: 1, translateX: -dir * a * width, rotateY: -dir * a * 90, pivotX: dir * half, dim: a * CUBE_DIM_MAX };
  }
  // Not part of the turn: transparent and parked off to its side (never under a finger).
  if (dir === 0 || rel !== dir) return { opacity: 0, translateX: (rel < 0 ? -2 : 2) * width, rotateY: 0, pivotX: 0, dim: 0 };
  if (reduceMotion) return { opacity: a, translateX: 0, rotateY: 0, pivotX: 0, dim: 0 };
  return { opacity: 1, translateX: dir * (1 - a) * width, rotateY: dir * (1 - a) * 90, pivotX: -dir * half, dim: (1 - a) * CUBE_DIM_MAX };
}

/** The drawn segments: at most `STORIES_SEGMENT_WINDOW`, the current fifth from the left until the end. */
export function segmentWindow(active: number, count: number): { start: number; end: number } {
  if (count <= STORIES_SEGMENT_WINDOW) return { start: 0, end: Math.max(0, count) };
  const start = clamp(active - STORIES_SEGMENT_LEAD, 0, count - STORIES_SEGMENT_WINDOW);
  return { start, end: start + STORIES_SEGMENT_WINDOW };
}

/** A segment before the current one is full, after it empty; the current one follows playback. */
export function segmentFill(segment: number, active: number, progress: number): number {
  if (segment < active) return 1;
  if (segment > active) return 0;
  return clamp(progress, 0, 1);
}

/** Request the next lane page once this few (or fewer) loaded reels remain after the current one. */
export function remainingAfter(active: number, count: number): number {
  return Math.max(0, count - 1 - active);
}

/** What a request for the next reel does (spec 8.3 end of list). */
export type NextDecision = "advance" | "wait" | "close" | "stay";

export interface NextInput {
  /** A reel after the current one is loaded. */
  hasNext: boolean;
  single: boolean;
  method: Exclude<StoriesMethod, "open">;
  /** `loadMore` resolved `[]`, or the lane has none. */
  exhausted: boolean;
  /** The page read and both retries failed. */
  failedFinal: boolean;
}

/**
 * - a next reel is loaded: advance;
 * - single-reel mode: a tap (or swipe) closes, the end of the reel stays on its last frame;
 * - the lane is truly out: close;
 * - every read failed: a tap or swipe closes, the end of a reel holds;
 * - otherwise the next page is on its way (or about to be retried): hold
 *   on the last frame, no spinner, and move on when it lands.
 */
export function nextDecision(i: NextInput): NextDecision {
  if (i.hasNext) return "advance";
  if (i.single) return i.method === "auto" ? "stay" : "close";
  if (i.exhausted) return "close";
  if (i.failedFinal) return i.method === "auto" ? "wait" : "close";
  return "wait";
}

/** The delay before retry `failures` (1-based) of a failed page read, or null after the last one. */
export function loadRetryDelay(failures: number): number | null {
  return failures >= 1 && failures <= LOAD_RETRY_MS.length ? LOAD_RETRY_MS[failures - 1] : null;
}

/** Adds one time update's playback to a running total (seeks and restarts add nothing), s. */
export function addPlayed(total: number, prevTime: number | null, nextTime: number): number {
  if (prevTime == null) return total;
  const delta = nextTime - prevTime;
  return delta > 0 && delta <= PLAYED_TICK_MAX_S ? total + delta : total;
}

/** A reel counts as watched after `STORIES_WATCHED_MS` of playback while current, or at its end. */
export function isWatched(playedS: number, ended: boolean): boolean {
  return ended || playedS * 1000 >= STORIES_WATCHED_MS;
}
