/**
 * The new Home below the header (specs/home-feed 5.1, 5.3): one list with the
 * cards and the strip on top, then the highlight posts grouped by session.
 */
import * as React from "react";
import { Platform, RefreshControl, SectionList, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import type { AthleteGuardRow } from "@jits/shared/api/queries";
import type { HomeFlags, HomePost } from "@jits/shared/api/home-feed";
import { DayHeading } from "@/components/home/feed/day-heading";
import { FeedPostCard, FeedPostGone } from "@/components/home/feed/feed-post-card";
import { FeedSkeleton } from "@/components/home/feed/feed-skeleton";
import { FeedEmpty, FeedFooter } from "@/components/home/feed/feed-states";
import { FeedStickyHeader } from "@/components/home/feed/feed-sticky-header";
import { HomeTop } from "@/components/home/feed/home-top";
import { NewHighlightsButton } from "@/components/home/feed/new-highlights-button";
import { useHomeCards } from "@/lib/dashboard/use-home-cards";
import { PULL_SPINNER_MAX_MS } from "@/lib/cache/use-refocus-refetch";
import { requestBellRefresh } from "@/lib/highlight/highlight-store";
import { useFeedAutoplay } from "@/lib/home-feed/autoplay/use-feed-autoplay";
import { toReelItem, type SessionSection } from "@/lib/home-feed/feed-model";
import { useFeedScroll } from "@/lib/home-feed/use-feed-scroll";
import { useImageMemoryBound } from "@/lib/home-feed/use-image-memory-bound";
import { useHomeFeed } from "@/lib/home-feed/use-home-feed";
import { useOpenFeedReel } from "@/lib/home-feed/use-open-feed-reel";
import { useOverlayOpen } from "@/lib/home-feed/use-overlay-open";
import { FEED_LIST_TUNING } from "@/lib/matches/feed-list-tuning";
import { useAppActive } from "@/lib/motion";
import { useScreenFocused } from "@/lib/navigation/use-screen-focused";
import { useThemedTokens } from "@/lib/theme/use-theme";

/** A card never measured: a 4:5 poster and its text block, near enough. */
const estimatedCardHeight = (width: number) => Math.round((width - 32) * 1.25) + 80;

export function HomeFeedScreen({ athlete, flags }: { athlete: AthleteGuardRow; flags: HomeFlags }) {
  const insets = useSafeAreaInsets();
  const tokens = useThemedTokens();
  const router = useRouter();
  const focused = useScreenFocused();
  const appActive = useAppActive();
  const overlayOpen = useOverlayOpen();
  const cards = useHomeCards(athlete);
  const feed = useHomeFeed(athlete.id, focused);
  const scroll = useFeedScroll(feed);
  const viewer = useOpenFeedReel(athlete.id, feed.scope, scroll.scrollToPost);
  const onPosterLoad = useImageMemoryBound();
  const { width } = useWindowDimensions();
  const heights = React.useRef(new Map<string, number>());
  const onHeight = React.useCallback((id: string, height: number) => {
    heights.current.set(id, height);
  }, []);

  const autoplayPosts = React.useMemo(
    () =>
      feed.posts
        .filter((post) => !feed.goneIds.has(post.id))
        .map((post) => ({
          id: post.id,
          reel: toReelItem(post, post.reel, post.reel.posterPath ? (feed.posters.get(post.reel.posterPath) ?? null) : null),
        })),
    [feed.posts, feed.goneIds, feed.posters],
  );
  const autoplay = useFeedAutoplay({
    // Android shows posters only until the black video box (jits-c336.2) has
    // been checked on a real phone.
    enabled: flags.autoplay && Platform.OS !== "android",
    active: focused && appActive && !overlayOpen,
    posts: autoplayPosts,
  });

  const [refreshing, setRefreshing] = React.useState(false);
  /** Only the latest pull's answer ends the spinner. */
  const latestPull = React.useRef(0);
  // A slow read stops spinning; its answer still lands by the list's rules.
  React.useEffect(() => {
    if (!refreshing) return;
    const timer = setTimeout(() => setRefreshing(false), PULL_SPINNER_MAX_MS);
    return () => clearTimeout(timer);
  }, [refreshing]);
  const { refresh, pull, loadMore } = feed;
  const { refresh: refreshSummary, refreshActiveMatch } = cards;
  const onRefresh = React.useCallback(() => {
    setRefreshing(true);
    refreshSummary();
    refreshActiveMatch();
    // The bell sits in this screen's header: a pull refreshes it too.
    requestBellRefresh();
    const mine = ++latestPull.current;
    void pull().finally(() => {
      if (mine === latestPull.current) setRefreshing(false);
    });
  }, [pull, refreshSummary, refreshActiveMatch]);

  const onOpenAthlete = React.useCallback((id: string) => router.push(`/athlete/${id}`), [router]);
  const { open, registerNode, hiddenPostId } = viewer;
  const { registerMedia } = autoplay;
  const renderItem = ({ item: post }: { item: HomePost }) =>
    feed.goneIds.has(post.id) ? (
      <FeedPostGone postId={post.id} height={heights.current.get(post.id) ?? estimatedCardHeight(width)} />
    ) : (
      <FeedPostCard
        post={post}
        posterUrl={post.reel.posterPath ? (feed.posters.get(post.reel.posterPath) ?? null) : null}
        unseen={feed.isUnseen(post.reel)}
        hidden={hiddenPostId === post.id}
        onOpen={open}
        onOpenAthlete={onOpenAthlete}
        registerNode={registerNode}
        registerMedia={registerMedia}
        onHeight={onHeight}
        onPosterError={feed.resignPoster}
        onPosterLoad={onPosterLoad}
      />
    );

  const hasPosts = feed.posts.length > 0;
  return (
    <View className="flex-1">
      <SectionList<HomePost, SessionSection>
        ref={scroll.listRef}
        testID="home-feed"
        sections={feed.sections}
        keyExtractor={(post) => post.id}
        renderItem={renderItem}
        renderSectionHeader={({ section }) => <DayHeading session={section.session} />}
        stickySectionHeadersEnabled
        // Without it the list files every heading at y = 0 and can drop posts.
        StickyHeaderComponent={FeedStickyHeader}
        ListHeaderComponent={
          <HomeTop
            athlete={athlete}
            cards={cards}
            focused={focused}
            nearbyAsk={flags.nearbyAsk}
            scope={feed.scope}
            onScope={feed.setScope}
            cardsHold={scroll.cardsHold}
            onHeight={scroll.onHeaderHeight}
          />
        }
        ListEmptyComponent={
          feed.status === "loading" ? (
            <FeedSkeleton />
          ) : feed.status === "ready" && feed.hasMore ? null : (
            <FeedEmpty
              failed={feed.status === "error"}
              scope={feed.scope}
              hasGym={feed.hasGym}
              onRetry={() => void refresh({ signal: true })}
              onShowForYou={() => feed.setScope("for_you")}
            />
          )
        }
        ListFooterComponent={
          <FeedFooter
            hasPosts={hasPosts}
            hasMore={feed.hasMore}
            loadingMore={feed.loadingMore}
            failed={feed.loadMoreFailed}
            onRetry={() => void loadMore()}
          />
        }
        contentContainerStyle={{ paddingBottom: 16 + insets.bottom }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={tokens.textTertiary} />
        }
        // Posts can move under the middle of the screen with no scroll.
        onLayout={autoplay.remeasure}
        onContentSizeChange={autoplay.remeasure}
        onScroll={(e) => {
          scroll.onScroll(e);
          autoplay.onScroll(e);
        }}
        scrollEventThrottle={16}
        // A resting finger stops the scroll to the top too: never jump under it.
        onTouchStart={scroll.onDragStart}
        onScrollBeginDrag={(e) => {
          scroll.onDragStart();
          autoplay.onScrollBeginDrag(e);
        }}
        onScrollToTop={scroll.onStatusBarTop}
        onScrollEndDrag={(e) => {
          scroll.onSettle(e);
          autoplay.onScrollEndDrag(e);
        }}
        onMomentumScrollEnd={(e) => {
          scroll.onSettle(e);
          autoplay.onMomentumScrollEnd(e);
        }}
        onEndReachedThreshold={0.8}
        onEndReached={() => {
          if (hasPosts && feed.hasMore && !feed.loadingMore && !feed.loadMoreFailed) void loadMore();
        }}
        onScrollToIndexFailed={scroll.onScrollToIndexFailed}
        {...FEED_LIST_TUNING}
        // Keep below the spread. With no posts there is no sticky heading, so
        // Android would clip; the first posts switch clipping off and the next
        // insert throws in view mounting: the whole app goes white (jits-c336.1).
        removeClippedSubviews={false}
      />
      <NewHighlightsButton count={scroll.headingStuck ? feed.newCount : 0} onPress={scroll.showNewest} />
    </View>
  );
}
