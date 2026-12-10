import { Easing } from "react-native-reanimated";

/**
 * Motion of the Flat Stories viewer core (specs/matches-tab 8.3, 8.7 and
 * 8.11; jits-19w7.1). Both motions are Reactive (they follow a touch) and
 * run on the UI thread; DESIGN.md's Motion registry lists them (slice 2
 * owns that registry, jits-19w7.2). No haptics: neither is a confirmation.
 *
 * - The cube: an interactive horizontal turn between reels. Under Reduce
 *   Motion a cross-fade with the same commit rules, finished over
 *   `REDUCED_MOTION_FADE_MS`.
 * - The chrome fade on hold: everything over the video fades to 0 and
 *   back. Instant under Reduce Motion.
 */

/**
 * A committed cube finishes with this spring (stiffness 200, damping ratio
 * 0.95, about 350 ms), carrying the release velocity. Reanimated takes a
 * damping ratio only with a duration, so the ratio is written as damping for
 * mass 1 (Reanimated's default mass is 4). Clamped: the turn never passes a
 * whole face.
 */
export const CUBE_COMMIT_SPRING = { mass: 1, stiffness: 200, damping: 2 * Math.sqrt(200) * 0.95, overshootClamping: true } as const;
/** An uncommitted cube springs back with this (mass 1, as the prototype). */
export const CUBE_SPRING_BACK = { mass: 1, stiffness: 320, damping: 32 } as const;
/** The chrome fades out on a hold and back in on release over this long. */
export const CHROME_FADE_MS = 150;
/** Every Reduce Motion stand-in finishes over this long. */
export const REDUCED_MOTION_FADE_MS = 200;
/** The progress fill glides between the players' ~4 Hz time updates over this long (linear). */
export const PROGRESS_STEP_MS = 250;
export const PROGRESS_EASING = Easing.linear;
