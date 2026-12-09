import * as tracking from "@/lib/error-tracking/sentry";

/**
 * `reels.viewer_closed` (specs/matches-tab 8.10, S24): one Sentry funnel
 * event per stories viewer session, the pattern of
 * `lib/match-flow/timekeeper-telemetry.ts` (tags plus a numeric `extra`,
 * never throws). Tag keys start with `reels.` so the funnel scrubbing in
 * `lib/error-tracking/sentry.ts` can recognise them (see the integration
 * note on jits-19w7.3: `reels.` joins `TELEMETRY_TAG_PREFIXES`).
 */
export const VIEWER_CLOSED_EVENT = "reels.viewer_closed";

export type ViewerCloseReason = "swipe_down" | "button" | "end_of_list" | "system_back" | "accessibility";
export type ViewerCloseTransition = "zoom" | "fade";
export type ViewerLaneTag = "home" | "matches" | "single";

/** What one viewer session saw, kept by the shell as the viewer reports it. */
export interface ViewerSessionStats {
  /** Distinct reels landed on. */
  viewed: Set<string>;
  /** Distinct reels that counted as watched (S32). */
  watched: Set<string>;
  /** Distinct reels of other athletes landed on. */
  publicViewed: Set<string>;
  /** Reels skipped after a playback error (reported by the viewer; 0 until it reports them). */
  errorSkips: number;
  /** Highest lane index landed on. */
  maxIndex: number;
}

export function newViewerSessionStats(): ViewerSessionStats {
  return { viewed: new Set(), watched: new Set(), publicViewed: new Set(), errorSkips: 0, maxIndex: 0 };
}

export function logViewerClosed(p: { lane: ViewerLaneTag; reason: ViewerCloseReason; transition: ViewerCloseTransition; stats: ViewerSessionStats }): void {
  try {
    tracking.captureMessage(VIEWER_CLOSED_EVENT, {
      level: "info",
      tags: { "reels.lane": p.lane, "reels.reason": p.reason, "reels.transition": p.transition },
      extra: {
        reels_viewed: p.stats.viewed.size,
        reels_completed: p.stats.watched.size,
        public_viewed: p.stats.publicViewed.size,
        error_skips: p.stats.errorSkips,
        max_index: p.stats.maxIndex,
      },
    });
  } catch {
    /* telemetry never fails a close */
  }
}
