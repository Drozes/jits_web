import * as tracking from "@/lib/error-tracking/sentry";
import type { ReelLaneKey } from "@/lib/highlight/reel-types";

/**
 * `reels.viewer_closed` (specs/matches-tab 8.10, S24): one Sentry funnel
 * event per stories viewer session, the pattern of
 * `lib/match-flow/timekeeper-telemetry.ts` (tags plus a numeric `extra`,
 * never throws). Tag keys start with `reels.`, one of the
 * `TELEMETRY_TAG_PREFIXES` in `lib/error-tracking/sentry.ts`, so the event
 * carries only the athlete id (no email, username, name or IP). Playback
 * error skips are not counted here: the viewer logs each one as
 * `reels.viewer_error_skip` (S22).
 */
export const VIEWER_CLOSED_EVENT = "reels.viewer_closed";

export type ViewerCloseReason = "swipe_down" | "button" | "end_of_list" | "system_back" | "accessibility";
export type ViewerCloseTransition = "zoom" | "fade";
export type ViewerLaneTag = ReelLaneKey | "single";

/** What one viewer session saw, kept by the shell as the viewer reports it. */
export interface ViewerSessionStats {
  /** Distinct reels landed on. */
  viewed: Set<string>;
  /** Distinct reels that counted as watched (S32). */
  watched: Set<string>;
  /** Distinct reels of other athletes landed on. */
  publicViewed: Set<string>;
  /** Highest lane index landed on. */
  maxIndex: number;
}

export function newViewerSessionStats(): ViewerSessionStats {
  return { viewed: new Set(), watched: new Set(), publicViewed: new Set(), maxIndex: 0 };
}

export function logViewerClosed(p: { lane: ViewerLaneTag; reason: ViewerCloseReason; transition: ViewerCloseTransition; stats: ViewerSessionStats }): void {
  try {
    tracking.captureMessage(VIEWER_CLOSED_EVENT, {
      level: "info",
      tags: { "reels.lane": p.lane, "reels.reason": p.reason, "reels.transition": p.transition },
      extra: {
        reels_viewed: p.stats.viewed.size,
        reels_watched: p.stats.watched.size,
        public_viewed: p.stats.publicViewed.size,
        max_index: p.stats.maxIndex,
      },
    });
  } catch {
    /* telemetry never fails a close */
  }
}
