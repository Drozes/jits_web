import type { PanGesture } from "react-native-gesture-handler";
import type { HighlightShareSourceTag } from "@jits/shared/api/highlight-share";
import type { ReelItem } from "@/lib/highlight/reel-types";
import type { ReelViewerSession } from "@/lib/highlight/reel-viewer-session";

/** Why the viewer asked to close (also the reels.viewer_closed reason). The shell adds "swipe_down" and "system_back" itself. */
export type StoriesCloseReason = "button" | "end_of_list" | "accessibility";

export type StoriesViewerMode =
  | { kind: "lane"; session: ReelViewerSession }
  | { kind: "single"; highlightId: string; source: HighlightShareSourceTag; arrivalShare?: boolean };

/** Emitted once per reel per viewer session when the reel counts as watched (spec 8.9). */
export interface StoriesWatched {
  highlightId: string;
  /** The render version watched; null when unknown (single-reel mode before the detail loads). */
  version: number | null;
  /** The lane item when there is one (lane mode); null in single-reel mode. */
  item: ReelItem | null;
}

export interface StoriesViewerProps {
  mode: StoriesViewerMode;
  /** Every landing, the first one included: the reel now current and its index in the lane (0 in single-reel mode). */
  onActiveChange: (highlightId: string, index: number) => void;
  /** The viewer wants to close; the shell runs the close transition and pops the route. */
  onRequestClose: (reason: StoriesCloseReason) => void;
  onReelWatched: (watched: StoriesWatched) => void;
  /** True while a sheet or alert is open: the shell must disable its dismiss pan. */
  onGesturesBlockedChange: (blocked: boolean) => void;
  /** The shell's swipe-down pan. The viewer composes it so it races the cube pan and wins over tap and hold. */
  dismissGesture?: PanGesture;
  /** True while the shell is opening, closing or dragging the dismiss: the viewer pauses playback and the timer and ignores its own gestures. */
  suspended: boolean;
  /** True during the zoom open and from the dismiss commit or close start: the viewer fades its chrome out (or keeps it hidden), and fades it back in when this turns false; CHROME_FADE_MS, 0 under Reduce Motion (8.4). */
  chromeHidden: boolean;
}
