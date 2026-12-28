import type { NativeScrollEvent, NativeSyntheticEvent, View } from "react-native";
import type { ReelItem } from "@/lib/highlight/reel-types";

/** One feed post that can play silently: the id the card registers under, and its reel. */
export interface AutoplayPost {
  id: string;
  reel: ReelItem;
}

export type FeedScrollEvent = NativeSyntheticEvent<NativeScrollEvent>;

/**
 * What the Home feed wires up: plain RN scroll handlers (set
 * `scrollEventThrottle={16}` on the list), one ref per post media box, and
 * `remeasure` on the list's `onLayout` and `onContentSizeChange`.
 * The media View needs `collapsable={false}` so Android can measure it.
 */
export interface FeedAutoplay {
  onScroll: (event: FeedScrollEvent) => void;
  onScrollBeginDrag: (event: FeedScrollEvent) => void;
  onScrollEndDrag: (event: FeedScrollEvent) => void;
  onMomentumScrollEnd: (event: FeedScrollEvent) => void;
  /** A stable callback ref per post id. */
  registerMedia: (postId: string) => (node: View | null) => void;
  /** Stable. Look again after a layout change that no scroll reports. */
  remeasure: () => void;
}
