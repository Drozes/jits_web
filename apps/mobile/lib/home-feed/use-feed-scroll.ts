/**
 * The feed list's scrolling (specs/home-feed 5.3): where the reader is, the
 * jump to the newest, and bringing a post into view for the viewer's zoom.
 */
import * as React from "react";
import type { NativeScrollEvent, NativeSyntheticEvent, SectionList } from "react-native";
import type { HomePost } from "@jits/shared/api/home-feed";
import { useReduceMotion } from "@/lib/motion";
import type { SessionSection } from "./feed-model";
import { AT_TOP_OFFSET, type HomeFeed } from "./use-home-feed";

/** Room the stuck day heading takes above a post scrolled into view. */
const STUCK_HEADING = 76;

type ScrollEvent = NativeSyntheticEvent<NativeScrollEvent>;

export function useFeedScroll(feed: HomeFeed) {
  const listRef = React.useRef<SectionList<HomePost, SessionSection>>(null);
  const reduceMotion = useReduceMotion();
  const latest = React.useRef(feed);
  latest.current = feed;

  const onScroll = React.useCallback((e: ScrollEvent) => {
    latest.current.setAtTop(e.nativeEvent.contentOffset.y <= AT_TOP_OFFSET);
  }, []);

  // Scrolled back to the top by hand: held posts may appear now.
  const onSettle = React.useCallback((e: ScrollEvent) => {
    if (e.nativeEvent.contentOffset.y <= AT_TOP_OFFSET) latest.current.showNew();
  }, []);

  const scrollToTop = React.useCallback(
    (animated: boolean) => {
      const responder = listRef.current?.getScrollResponder() as
        | { scrollTo?: (to: { x: number; y: number; animated: boolean }) => void }
        | undefined;
      responder?.scrollTo?.({ x: 0, y: 0, animated: animated && !reduceMotion });
    },
    [reduceMotion],
  );

  const showNewest = React.useCallback(() => {
    // At the top first, so the list stops holding its position for the insert.
    latest.current.setAtTop(true);
    requestAnimationFrame(() => {
      latest.current.showNew();
      scrollToTop(true);
    });
  }, [scrollToTop]);

  const scrollToPost = React.useCallback((postId: string) => {
    const sections = latest.current.sections;
    for (let s = 0; s < sections.length; s++) {
      const i = sections[s].data.findIndex((p) => p.id === postId);
      if (i < 0) continue;
      listRef.current?.scrollToLocation({
        sectionIndex: s,
        itemIndex: i + 1, // 0 is the section's own heading.
        viewOffset: STUCK_HEADING,
        animated: false,
      });
      return true;
    }
    return false;
  }, []);

  return { listRef, onScroll, onSettle, scrollToTop, showNewest, scrollToPost };
}
