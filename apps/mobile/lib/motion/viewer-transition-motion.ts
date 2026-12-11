/**
 * Motion tokens of the stories viewer's open, close and swipe-down dismiss
 * (specs/matches-tab 8.4, 8.7, 8.11; DESIGN.md Motion registry rows "Reel
 * zoom open / close" and "Reel swipe-down dismiss"). Device QA tunes these
 * here, never in a component. No haptics: none of these is a confirmation.
 */

/** Zoom open out of the tile: about 300 ms (S26). */
export const ZOOM_OPEN_SPRING = { stiffness: 250, damping: 28, mass: 1 } as const;

/** A cancelled swipe-down springs back to full screen (S28). */
export const DISMISS_CANCEL_SPRING = { stiffness: 420, damping: 36, mass: 1 } as const;

/** Zoom close into the row's tile: critically damped, about 300 ms (S29). */
export const ZOOM_CLOSE_SPRING = { stiffness: 320, damping: 2 * Math.sqrt(320), mass: 1 } as const;

/** No tile to fly into: the card fades out while scaling to 0.92 over this long (S30). */
export const FALLBACK_CLOSE_MS = 200;

/** Reduce Motion: the zoom open and close and a committed dismiss become fades of this length (8.7). */
export const REDUCED_MOTION_FADE_MS = 200;

/** An open with no tile rect (single-reel mode, a deep link) fades in over this long. */
export const FALLBACK_OPEN_MS = 200;
