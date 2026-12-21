import * as tracking from "@/lib/error-tracking/sentry";
import type { ReelLaneKey } from "@/lib/highlight/reel-types";
import type { ReelUnplayableReason } from "../reel-binding";

/**
 * Sentry funnel event of the stories viewer core (specs/matches-tab 8.10),
 * the same pattern as `lib/matches/telemetry.ts`: one `captureMessage`
 * with tags only (no free text, no user data). Never throws. The viewer's
 * `reels.viewer_closed` is the shell's (jits-19w7.2), from the close
 * reason this viewer reports.
 */
export const VIEWER_ERROR_SKIP_EVENT = "reels.viewer_error_skip";

/**
 * Tag keys carry the `reels.` prefix: the Sentry scrubber
 * (`scrubTelemetryUser`) recognises a telemetry event by its tag KEYS and
 * only then strips the athlete's email and username (the prefix is listed
 * in `TELEMETRY_TAG_PREFIXES` by jits-19w7.2).
 */
export function logViewerErrorSkip(tags: { lane: ReelLaneKey | "single"; kind: "own" | "public"; reason: ReelUnplayableReason }): void {
  try {
    tracking.captureMessage(VIEWER_ERROR_SKIP_EVENT, {
      level: "info",
      tags: { "reels.lane": tags.lane, "reels.kind": tags.kind, "reels.reason": tags.reason },
    });
  } catch {
    /* telemetry never fails playback */
  }
}
