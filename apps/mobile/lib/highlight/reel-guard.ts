import * as tracking from "@/lib/error-tracking/sentry";

/** The Sentry tag key a caught stories viewer callback error carries (the `reels.` prefix groups the viewer's events). */
export const REELS_GUARD_TAG = "reels.guard";

/**
 * Runs a stories viewer callback that React's error boundary cannot catch
 * (a gesture's `runOnJS` call, an expo-video event listener, a timer), so
 * one throw is reported to Sentry and the viewer carries on instead of
 * reaching `RCTFatal` and killing the app (jits-19w7.3 C4). `where` names
 * the callback in the `reels.guard` tag. Reporting never throws either.
 */
export function guardReels<A extends unknown[]>(where: string, fn: (...args: A) => void): (...args: A) => void {
  return (...args: A) => {
    try {
      fn(...args);
    } catch (error) {
      try {
        tracking.captureException(error, undefined, { [REELS_GUARD_TAG]: where });
      } catch {
        /* reporting never fails the viewer */
      }
    }
  };
}
