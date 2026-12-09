import * as tracking from "@/lib/error-tracking/sentry";
import type { ReelUnplayableReason } from "../reel-binding";

/**
 * Sentry funnel event of the stories viewer core (specs/matches-tab 8.10),
 * the same pattern as `lib/matches/telemetry.ts`: one `captureMessage`
 * with tags only (no free text, no user data). Never throws. The viewer's
 * `reels.viewer_closed` is the shell's (jits-19w7.2), from the close
 * reason this viewer reports.
 */
export const VIEWER_ERROR_SKIP_EVENT = "reels.viewer_error_skip";

export function logViewerErrorSkip(tags: { lane: "home" | "matches" | "single"; kind: "own" | "public"; reason: ReelUnplayableReason }): void {
  try {
    tracking.captureMessage(VIEWER_ERROR_SKIP_EVENT, { level: "info", tags: { ...tags } });
  } catch {
    /* telemetry never fails playback */
  }
}
