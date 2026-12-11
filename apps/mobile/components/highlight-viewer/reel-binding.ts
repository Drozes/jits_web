import type { ReelPoolController } from "@/lib/highlight/reel-player-pool";
import type { HighlightSource } from "@/lib/highlight/use-my-highlight";
import type { ReelItem } from "@/lib/highlight/reel-types";
import type { StoriesMethod } from "@/lib/highlight/stories-math";

/** Why a page cannot play (the `reels.viewer_error_skip` reason, spec 8.10). */
export type ReelUnplayableReason = "player_error" | "failed" | "replaced" | "not_found";

/** What a page wants its face's stage to show (`PageFrame`, jits-19w7.3 C2). */
export interface FrameReport {
  /** The page's signed live render, null while it has none. */
  source: HighlightSource | null;
  playbackFailed: boolean;
  /** "Try again" on the cannot-play note (re-read + re-sign). */
  onRetry: () => void;
  /** A message covers the stage (no live version, an error, not found, paused): draw nothing. */
  blank?: boolean;
}

/**
 * What a viewer page needs from the stories viewer (spec 8): the lane's
 * reel (lane mode) or the one linked reel (single-reel mode).
 */
export interface ReelBinding {
  pool: ReelPoolController;
  /** The page's index in the lane (0 in single-reel mode). */
  index: number;
  /** The current page: only it plays, reads and subscribes to progress, and logs `viewer_opened`. */
  active: boolean;
  /**
   * `canManageReel(item)`: false hides Share to Instagram, Save to Photos and
   * Improve this reel (owner decision 2026-10-06, not-yours rule).
   */
  canManage: boolean;
  /** Single-reel mode only: the link carried `arrival=share` (the timekeeper-mode winner push, PM-TKS-82). */
  arrivalShare?: boolean;
  /** The page is not the first one of the viewer session (`viewer_opened` detail `swiped: true`). */
  swiped: boolean;
  /** How the page was landed on (`viewer_opened` detail `method`, spec 8.10). */
  method?: StoriesMethod;
  /** Lane mode: reuse the prefetched signature and progress read. */
  prefetched: boolean;
  /** Lane mode: true the first time a reel is opened in this viewer session. */
  firstOpen?: (highlightId: string) => boolean;
  /** A sheet opened or closed on this page (the viewer's gestures are off while one is open). */
  onModalChange?: (open: boolean) => void;
  /** The page's live render version is known (single-reel mode's watched version); a public page passes its item. */
  onVersion?: (index: number, version: number, item?: ReelItem | null, durationS?: number | null) => void;
  /** The page cannot play (a skip in lane mode, spec 8.3); null when it can again. */
  onUnplayable?: (index: number, reason: ReelUnplayableReason | null) => void;
  /** Lane mode only: the lane item (ownership, VoiceOver subject, the subject's Instagram handle). */
  item?: ReelItem | null;
  /** The lane's signed cover, shown while the page loads (lane mode only). */
  poster?: { url: string | null; path: string | null } | null;
  /** Hands the page's stage to its face, which draws it at one stable position (`PageFrame`). */
  frame: (report: FrameReport) => void;
}
