/**
 * The feed list's scrolling (specs/home-feed 5.3): where the reader is, the
 * jump to the newest, and bringing a post into view for the viewer's zoom.
 *
 * The list sets no maintainVisibleContentPosition: on iOS it anchors to a row
 * that may be recycled in the same commit, and at the top it animated the
 * header under a finger. Instead nothing above a scrolled reader changes
 * height: the feed store holds new posts and keeps gone posts' places, and
 * the cards on top keep their slot while the reader is past them.
 *
 * The "new highlights" button waits for a stuck day heading: the reader is at
 * or past the end of the list header (cards, strip, switch). Once showing, it
 * takes a few points back above that edge to go, so it cannot flicker there.
 *
 * The cards' hold starts once the reader is fully past the block. Scrolling
 * back over its edge does not end it (a held change would make the list
 * jump). It ends at the top, on a touch inside the block, or when a card
 * changes while part of the block is on screen.
 */
import * as React from "react";
import {
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type SectionList,
} from "react-native";
import type { HomePost } from "@jits/shared/api/home-feed";
import { useReduceMotion } from "@/lib/motion";
import type { SessionSection } from "./feed-model";
import { AT_TOP_OFFSET, type HomeFeed } from "./use-home-feed";

/** Our animated scroll to the top that never reports arriving is finished after this. */
export const TOP_LATCH_MS = 1500;
/**
 * From further than this many screens, the way to the top is a jump: an
 * animated scroll outruns the rows being drawn and shows a blank list.
 */
const FAR_SCREENS = 2;
/** A stuck day heading stays stuck until this far back above the header's end. */
export const HEADING_SLACK = 4;
/** Unmeasured posts are approached by estimate, this many tries at most. */
const SCROLL_TRIES = 8;

type ScrollEvent = NativeSyntheticEvent<NativeScrollEvent>;

/** The hold on the cards above the strip (components/home/feed/home-cards-slot). */
export interface CardsHold {
  held: boolean;
  /** The block's height on screen (0 with no card). Not reported while held. */
  onHeight: (height: number) => void;
  onStripHeight: (height: number) => void;
  /** A finger went down inside the block. */
  onTouch: () => void;
  /** A card came, went or changed. */
  onChange: () => void;
}

interface FailedScroll {
  index: number;
  averageItemLength: number;
}

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

export function useFeedScroll(feed: HomeFeed) {
  const listRef = React.useRef<SectionList<HomePost, SessionSection>>(null);
  const reduceMotion = useReduceMotion();
  const { height: screenHeight } = useWindowDimensions();
  const latest = React.useRef(feed);
  latest.current = feed;
  /** Set while our own scroll to the top runs. */
  const latch = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastY = React.useRef(0);
  const failed = React.useRef<FailedScroll | null>(null);
  const [held, setHeld] = React.useState(false);
  const [headingStuck, setHeadingStuck] = React.useState(false);
  const headerHeight = React.useRef(0);
  const cardsHeight = React.useRef(0);
  const stripHeight = React.useRef(0);
  /**
   * Scrolled less than this, the block is on screen. With no card the strip
   * stands for it, so a card arriving near the top is not held back.
   */
  const cardsEdge = React.useCallback(() => cardsHeight.current || stripHeight.current, []);

  const judgeHeading = React.useCallback(() => {
    const y = lastY.current;
    const edge = headerHeight.current;
    setHeadingStuck((stuck) => y >= (stuck ? edge - HEADING_SLACK : edge));
  }, []);
  const onHeaderHeight = React.useCallback(
    (height: number) => {
      headerHeight.current = height;
      judgeHeading();
    },
    [judgeHeading],
  );

  const judgeCards = React.useCallback(() => {
    if (lastY.current <= AT_TOP_OFFSET) setHeld(false);
    else if (lastY.current >= cardsEdge()) setHeld(true);
  }, [cardsEdge]);

  const onHeight = React.useCallback(
    (height: number) => {
      cardsHeight.current = height;
      judgeCards();
    },
    [judgeCards],
  );
  const onStripHeight = React.useCallback((height: number) => {
    stripHeight.current = height;
  }, []);
  const onTouch = React.useCallback(() => setHeld(false), []);
  const onChange = React.useCallback(() => {
    if (lastY.current < cardsEdge()) setHeld(false);
  }, [cardsEdge]);
  const cardsHold = React.useMemo<CardsHold>(
    () => ({ held, onHeight, onStripHeight, onTouch, onChange }),
    [held, onHeight, onStripHeight, onTouch, onChange],
  );

  const release = React.useCallback(() => {
    if (latch.current) clearTimeout(latch.current);
    latch.current = null;
  }, []);
  React.useEffect(() => release, [release]);

  // The reader is at the top: what was held may appear.
  const arrive = React.useCallback(() => {
    release();
    lastY.current = 0;
    judgeHeading();
    judgeCards();
    latest.current.setAtTop(true);
    latest.current.showNew();
  }, [release, judgeHeading, judgeCards]);

  const onScroll = React.useCallback(
    (e: ScrollEvent) => {
      lastY.current = e.nativeEvent.contentOffset.y;
      const atTop = lastY.current <= AT_TOP_OFFSET;
      if (atTop && latch.current) {
        arrive();
        return;
      }
      judgeHeading();
      judgeCards();
      latest.current.setAtTop(atTop);
    },
    [arrive, judgeHeading, judgeCards],
  );

  // Scrolled back to the top by hand.
  const onSettle = React.useCallback(
    (e: ScrollEvent) => {
      if (e.nativeEvent.contentOffset.y <= AT_TOP_OFFSET) arrive();
    },
    [arrive],
  );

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

  // The held posts go in once the top is reached, never above a moving reader.
  // An unanimated jump is there at once and is not waited for: Android emits no
  // momentum end after one, so a finger landing before its scroll event would
  // leave the posts held at the top. Arriving again later changes nothing (the
  // latch is gone and nothing is left held).
  const showNewest = React.useCallback(() => {
    release();
    if (lastY.current <= AT_TOP_OFFSET) {
      arrive();
      return;
    }
    if (reduceMotion || lastY.current > screenHeight * FAR_SCREENS) {
      scrollToTop(false);
      arrive();
      return;
    }
    latch.current = setTimeout(() => {
      if (lastY.current > AT_TOP_OFFSET) scrollToTop(false);
      arrive();
    }, TOP_LATCH_MS);
    scrollToTop(true);
  }, [release, arrive, scrollToTop, screenHeight, reduceMotion]);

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
    onHeaderHeight,
    headingStuck,
    /** A finger on the list, dragging or resting, ends our own scroll. */
    onDragStart: release,
    /** The iOS status bar tap has scrolled to the top. */
    onStatusBarTop: arrive,
    onScrollToIndexFailed,
    scrollToTop,
    showNewest,
    scrollToPost,
    cardsHold,
  };
}
