/**
 * SEAM (specs/home-feed 5.4): silent playback in the feed. This stub does
 * nothing; the playback slice replaces this file and keeps these exports.
 */
import type { NativeScrollEvent, NativeSyntheticEvent, View } from "react-native";
import type { ReelItem } from "@/lib/highlight/reel-types";

export interface AutoplayPost {
  id: string;
  reel: ReelItem;
}

type ScrollHandler = (event: NativeSyntheticEvent<NativeScrollEvent>) => void;

export interface FeedAutoplay {
  onScroll: ScrollHandler;
  onScrollBeginDrag: ScrollHandler;
  onScrollEndDrag: ScrollHandler;
  onMomentumScrollEnd: ScrollHandler;
  registerMedia: (postId: string) => (node: View | null) => void;
}

export interface FeedAutoplayOptions {
  /** The autoplay flag. */
  enabled: boolean;
  /** False while Home is unfocused, backgrounded, or a sheet or the viewer is open. */
  active: boolean;
  posts: readonly AutoplayPost[];
}

const noop = () => {};
const noRef = () => noop;

const STUB: FeedAutoplay = {
  onScroll: noop,
  onScrollBeginDrag: noop,
  onScrollEndDrag: noop,
  onMomentumScrollEnd: noop,
  registerMedia: noRef,
};

export function useFeedAutoplay(_options: FeedAutoplayOptions): FeedAutoplay {
  return STUB;
}
