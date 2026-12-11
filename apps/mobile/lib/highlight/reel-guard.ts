import * as tracking from "@/lib/error-tracking/sentry";

/** The Sentry tag key a caught stories viewer callback error carries (the `reels.` prefix groups the viewer's events). */
export const REELS_GUARD_TAG = "reels.guard";

/** The callbacks already reported this viewer session (one event per `where`). */
const reported = new Set<string>();

/**
 * Starts a viewer session for the guard: each callback is reported to
 * Sentry at most once per session, so a throw in a hot path (a time update
 * fires about 4 times a second per player) sends one event, not a stream.
 * Called when the viewer opens.
 */
export function beginReelsGuardSession(): void {
  reported.clear();
}

/**
 * Runs a stories viewer callback that React's error boundary cannot catch
 * (a gesture's `runOnJS` call, an expo-video event listener, a timer, a
 * hardware back handler), so one throw is reported and the viewer carries on
 * instead of reaching `RCTFatal` and killing the app (jits-19w7.3 C4).
 * `where` names the callback in the `reels.guard` tag; the event carries
 * only the athlete id and no screenshot (`lib/error-tracking/sentry.ts`).
 * A throw returns `fallback`. In development the error is logged to the
 * console (Sentry is off there). Reporting never throws either.
 */
export function guardReels<A extends unknown[], R = void>(where: string, fn: (...args: A) => R, fallback?: R): (...args: A) => R {
  return (...args: A) => {
    try {
      return fn(...args);
    } catch (error) {
      try {
        if (__DEV__) console.error(`[reels] ${where} threw`, error);
        if (!reported.has(where)) {
          reported.add(where);
          tracking.captureException(error, undefined, { [REELS_GUARD_TAG]: where });
        }
      } catch {
        /* reporting never fails the viewer */
      }
      return fallback as R;
    }
  };
}
