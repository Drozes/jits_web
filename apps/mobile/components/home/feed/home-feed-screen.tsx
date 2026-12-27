/**
 * The new Home below the header (specs/home-feed 5.1, 5.3): one list with the
 * cards and the strip on top, then the highlight posts grouped by session.
 */
import * as React from "react";
import { RefreshControl, SectionList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import type { AthleteGuardRow } from "@jits/shared/api/queries";
import type { HomeFlags, HomePost } from "@jits/shared/api/home-feed";
import { DayHeading } from "@/components/home/feed/day-heading";
import { FeedPostCard } from "@/components/home/feed/feed-post-card";
import { FeedSkeleton } from "@/components/home/feed/feed-skeleton";
import { FeedEmpty, FeedFooter } from "@/components/home/feed/feed-states";
import { HomeTop } from "@/components/home/feed/home-top";
import { NewHighlightsButton } from "@/components/home/feed/new-highlights-button";
import { useHomeCards } from "@/lib/dashboard/use-home-cards";
import { requestBellRefresh } from "@/lib/highlight/highlight-store";
import { useFeedAutoplay } from "@/lib/home-feed/autoplay/use-feed-autoplay";
import { toReelItem, type SessionSection } from "@/lib/home-feed/feed-model";
import { useFeedScroll } from "@/lib/home-feed/use-feed-scroll";
import { useHomeFeed } from "@/lib/home-feed/use-home-feed";
import { useOpenFeedReel } from "@/lib/home-feed/use-open-feed-reel";
import { useOverlayOpen } from "@/lib/home-feed/use-overlay-open";
import { FEED_LIST_TUNING } from "@/lib/matches/feed-list-tuning";
import { useAppActive } from "@/lib/motion";
import { useScreenFocused } from "@/lib/navigation/use-screen-focused";
import { useThemedTokens } from "@/lib/theme/use-theme";

export function HomeFeedScreen({ athlete, flags }: { athlete: AthleteGuardRow; flags: HomeFlags }) {
  const insets = useSafeAreaInsets();
  const tokens = useThemedTokens();
  const router = useRouter();
  const focused = useScreenFocused();
  const appActive = useAppActive();
  const overlayOpen = useOverlayOpen();
  const cards = useHomeCards(athlete);
  const feed = useHomeFeed(athlete.id);
  const scroll = useFeedScroll(feed);
  const viewer = useOpenFeedReel(athlete.id, feed.scope, scroll.scrollToPost);

  const autoplayPosts = React.useMemo(
    () =>
      feed.posts.map((post) => ({
        id: post.id,
        reel: toReelItem(post, post.reel, post.reel.posterPath ? (feed.posters.get(post.reel.posterPath) ?? null) : null),
      })),
    [feed.posts, feed.posters],
  );
  const autoplay = useFeedAutoplay({
    enabled: flags.autoplay,
    active: focused && appActive && !overlayOpen,
    posts: autoplayPosts,
  });

  const [refreshing, setRefreshing] = React.useState(false);
  const { refresh, loadMore } = feed;
  const { refresh: refreshSummary, refreshActiveMatch } = cards;
  const onRefresh = React.useCallback(() => {
    setRefreshing(true);
    refreshSummary();
    refreshActiveMatch();
    // The bell sits in this screen's header: a pull refreshes it too.
    requestBellRefresh();
    void refresh({ force: true }).finally(() => setRefreshing(false));
  }, [refresh, refreshSummary, refreshActiveMatch]);

  const onOpenAthlete = React.useCallback((id: string) => router.push(`/athlete/${id}`), [router]);
  const { open, registerNode, hiddenPostId } = viewer;
  const { registerMedia } = autoplay;
  const renderItem = ({ item: post }: { item: HomePost }) => (
    <FeedPostCard
      post={post}
      posterUrl={post.reel.posterPath ? (feed.posters.get(post.reel.posterPath) ?? null) : null}
      unseen={feed.isUnseen(post.reel)}
      hidden={hiddenPostId === post.id}
      onOpen={open}
      onOpenAthlete={onOpenAthlete}
      registerNode={registerNode}
      registerMedia={registerMedia}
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
        ListHeaderComponent={
          <HomeTop
            athlete={athlete}
            cards={cards}
            focused={focused}
            nearbyAsk={flags.nearbyAsk}
            scope={feed.scope}
            onScope={feed.setScope}
          />
        }
        ListEmptyComponent={
          feed.status === "loading" ? (
            <FeedSkeleton />
          ) : (
            <FeedEmpty
              failed={feed.status === "error"}
              scope={feed.scope}
              hasGym={feed.hasGym}
              onRetry={() => void refresh({ force: true })}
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
        // Holds the reading position when content above changes (a card or the
        // strip resizing, a blocked athlete's posts leaving). Off at the top,
        // where new posts should appear.
        maintainVisibleContentPosition={feed.atTop ? undefined : { minIndexForVisible: 1 }}
        onScroll={(e) => {
          scroll.onScroll(e);
          autoplay.onScroll(e);
        }}
        scrollEventThrottle={16}
        onScrollBeginDrag={autoplay.onScrollBeginDrag}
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
        onScrollToIndexFailed={() => {}}
        {...FEED_LIST_TUNING}
      />
      <NewHighlightsButton count={feed.newCount} onPress={scroll.showNewest} />
    </View>
  );
}
