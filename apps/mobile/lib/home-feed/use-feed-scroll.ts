/**
 * The feed list's scrolling (specs/home-feed 5.3): where the reader is, the
 * jump to the newest, and bringing a post into view for the viewer's zoom.
 */
import * as React from "react";
import { PixelRatio, Platform, type NativeScrollEvent, type NativeSyntheticEvent, type SectionList } from "react-native";
import type { HomePost } from "@jits/shared/api/home-feed";
import { useReduceMotion } from "@/lib/motion";
import type { SessionSection } from "./feed-model";
import { AT_TOP_OFFSET, type HomeFeed } from "./use-home-feed";

/** A programmatic scroll to the top that never reports arrival gives up after this. */
export const TOP_LATCH_MS = 1500;
/** Unmeasured posts are approached by estimate, this many tries at most. */
const SCROLL_TRIES = 8;

/**
 * The list keeps the reading position when content above the reader changes
 * (a card or the strip resizing). Always set: iOS keeps the anchor it took
 * before the prop went away, so turning it back on jumps by everything that
 * changed meanwhile. At the top, the threshold scrolls a new post into view.
 * Android reads the threshold in pixels, iOS in points.
 */
export const KEEP_POSITION = {
  minIndexForVisible: 1,
  autoscrollToTopThreshold:
    Platform.OS === "android" ? Math.round(AT_TOP_OFFSET * PixelRatio.get()) : AT_TOP_OFFSET,
} as const;

type ScrollEvent = NativeSyntheticEvent<NativeScrollEvent>;

interface FailedScroll {
  index: number;
  averageItemLength: number;
}

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

export function useFeedScroll(feed: HomeFeed) {
  const listRef = React.useRef<SectionList<HomePost, SessionSection>>(null);
  const reduceMotion = useReduceMotion();
  const latest = React.useRef(feed);
  latest.current = feed;
  /** Set while we are scrolling to the top: the reader counts as there. */
  const latch = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastY = React.useRef(0);
  const failed = React.useRef<FailedScroll | null>(null);

  const release = React.useCallback(() => {
    if (latch.current) clearTimeout(latch.current);
    latch.current = null;
  }, []);
  React.useEffect(() => release, [release]);

  const onScroll = React.useCallback(
    (e: ScrollEvent) => {
      lastY.current = e.nativeEvent.contentOffset.y;
      const atTop = lastY.current <= AT_TOP_OFFSET;
      if (latch.current) {
        if (!atTop) return;
        release();
      }
      latest.current.setAtTop(atTop);
    },
    [release],
  );

  // Scrolled back to the top by hand: held posts may appear now.
  const onSettle = React.useCallback((e: ScrollEvent) => {
    if (e.nativeEvent.contentOffset.y <= AT_TOP_OFFSET) latest.current.showNew();
  }, []);

  const scrollToOffset = React.useCallback((y: number, animated: boolean) => {
    const responder = listRef.current?.getScrollResponder() as
      | { scrollTo?: (to: { x: number; y: number; animated: boolean }) => void }
      | undefined;
    responder?.scrollTo?.({ x: 0, y, animated });
  }, []);

  const scrollToTop = React.useCallback(
    (animated: boolean) => scrollToOffset(0, animated && !reduceMotion),
    [reduceMotion, scrollToOffset],
  );

  const showNewest = React.useCallback(() => {
    release();
    latch.current = setTimeout(() => {
      latch.current = null;
      latest.current.setAtTop(lastY.current <= AT_TOP_OFFSET);
    }, TOP_LATCH_MS);
    latest.current.setAtTop(true);
    latest.current.showNew();
    scrollToTop(true);
  }, [release, scrollToTop]);

  // The insert above moves the offset, which cancels an animation on its way:
  // ask for the top again once the new list is in.
  React.useEffect(() => {
    if (latch.current) scrollToTop(true);
  }, [feed.posts, scrollToTop]);

  // iOS status bar tap: at the top, so what was held may appear.
  const onStatusBarTop = React.useCallback(() => {
    release();
    lastY.current = 0;
    latest.current.setAtTop(true);
    latest.current.showNew();
  }, [release]);

  const onScrollToIndexFailed = React.useCallback((info: FailedScroll) => {
    failed.current = info;
  }, []);

  /** Brings a post under its day heading; false when it could not be reached. */
  const scrollToPost = React.useCallback(
    async (postId: string) => {
      for (let attempt = 0; attempt < SCROLL_TRIES; attempt++) {
        const sections = latest.current.sections;
        const s = sections.findIndex((section) => section.data.some((p) => p.id === postId));
        if (s < 0 || !listRef.current) return false;
        failed.current = null;
        listRef.current.scrollToLocation({
          sectionIndex: s,
          // 0 is the section's own heading; the list leaves room for it itself.
          itemIndex: sections[s].data.findIndex((p) => p.id === postId) + 1,
          viewOffset: 0,
          animated: false,
        });
        const miss = failed.current as FailedScroll | null;
        if (!miss) return true;
        // Not measured yet: go near it, let it render, ask again.
        scrollToOffset(miss.index * miss.averageItemLength, false);
        await nextFrame();
        await nextFrame();
      }
      return false;
    },
    [scrollToOffset],
  );

  return {
    listRef,
    onScroll,
    onSettle,
    /** A finger on the list ends our own scroll. */
    onDragStart: release,
    onStatusBarTop,
    onScrollToIndexFailed,
    scrollToTop,
    showNewest,
    scrollToPost,
  };
}
