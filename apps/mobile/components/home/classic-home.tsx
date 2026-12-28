/**
 * Today's Home below the header, shown while `get_home_flags().feed` is off
 * (specs/home-feed 5): cards, the Highlights carousel and Recent Activity.
 */
import * as React from "react";
import { RefreshControl, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import type { AthleteGuardRow } from "@jits/shared/api/queries";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { HomeAlerts, HomeOffers } from "@/components/dashboard/home-cards";
import { RecentActivitySection } from "@/components/dashboard/recent-activity-section";
import { MilestoneMoment } from "@/components/milestones/milestone-moment";
import { HomeHighlightsCarousel } from "@/components/reels/lane-carousels";
import { SkeletonParticipantRow, SkeletonPlate, SkeletonProvider } from "@/components/ui/skeleton";
import { usePullToRefresh } from "@/lib/cache/use-refocus-refetch";
import { useHomeCards } from "@/lib/dashboard/use-home-cards";
import { requestBellRefresh } from "@/lib/highlight/highlight-store";
import { useHomeHighlights } from "@/lib/highlight/use-home-highlights";
import { matchDetailHref } from "@/lib/match-detail/href";
import { logEmptyCta } from "@/lib/matches/telemetry";
import { useMilestoneCelebration } from "@/lib/milestones/use-milestone-celebration";

/** Cold-start placeholder mirroring RecentActivity. */
function DashboardSkeleton() {
  return (
    <SkeletonProvider>
      <SkeletonPlate style={{ gap: 8 }}>
        <SkeletonParticipantRow />
        <SkeletonParticipantRow />
        <SkeletonParticipantRow />
      </SkeletonPlate>
    </SkeletonProvider>
  );
}

export function ClassicHome({ athlete }: { athlete: AthleteGuardRow }) {
  const insets = useSafeAreaInsets();
  const tokens = useThemedTokens();
  const router = useRouter();
  const cards = useHomeCards(athlete);
  const { data, isLoading, isValidating, refresh, refreshActiveMatch } = cards;
  // The Highlights carousel's empty-state copy needs the completed match
  // count: a number once the summary lands (no stats = 0), null if it failed,
  // undefined while it loads.
  const matchCount = data ? cards.nudgeMatches : isLoading ? undefined : null;
  const highlights = useHomeHighlights(athlete.id, matchCount);
  const refetchHighlights = highlights.refetch;
  const onHighlightsCta = React.useCallback(
    (tile: { variant: "first_highlight" | "find_match" }) =>
      logEmptyCta({ surface: "home", state: tile.variant === "first_highlight" ? "zero" : "no_reels", cta: "arena" }),
    [],
  );
  // The first highlight celebrates on the carousel (spec 10.6), unless the
  // Matches carousel celebrated it first. Home never celebrates matches, nor
  // another athlete's public reel: only the athlete's OWN reels count.
  const firstReel = highlights.ownItems[0] ?? null;
  const { celebration, dismiss: dismissMilestone } = useMilestoneCelebration("home", athlete.id, {
    highlights: {
      count: highlights.ownItems.length,
      hasMore: highlights.ownHasMore,
      first: firstReel ? { highlightId: firstReel.highlightId, unseen: firstReel.unseen, readyAt: firstReel.readyAt } : null,
    },
  });
  const refreshAll = React.useCallback(() => {
    refresh();
    refreshActiveMatch();
    refetchHighlights(true);
    // The bell sits in this screen's header: a pull refreshes it too.
    requestBellRefresh();
  }, [refresh, refreshActiveMatch, refetchHighlights]);
  // SWR keeps stale data on screen while revalidating; the spinner shows only
  // for a pull, never for the silent refetch when the tab regains focus.
  const { refreshing, onRefresh } = usePullToRefresh(refreshAll, isValidating);
  // Own reels on the Home carousel carry the athlete's own face (PFA M-2);
  // memoised by value so the memoised tiles do not redraw on every render.
  const ownName = athlete.display_name ?? null;
  const ownFirst = athlete.first_name ?? null;
  const ownLast = athlete.last_name ?? null;
  const ownPhoto = athlete.profile_photo_url ?? null;
  const ownFace = React.useMemo(
    () => ({ name: ownName, firstName: ownFirst, lastName: ownLast, photoUrl: ownPhoto }),
    [ownName, ownFirst, ownLast, ownPhoto],
  );

  const recentMatches = (data?.summary.recent_matches ?? []).map((m) => ({
    id: m.match_id,
    opponentName: m.opponent_name,
    result: m.outcome,
    eloDelta: m.elo_delta,
    date: m.completed_at,
  }));

  const recentActivity = (data?.summary.recent_activity ?? []).map((a) => ({
    id: a.match_id,
    winnerName: a.winner_name,
    loserName: a.loser_name,
    result: a.result,
    date: a.completed_at,
    winnerId: a.winner_id ?? null,
    loserId: a.loser_id ?? null,
    winnerPhotoUrl: a.winner_photo_url ?? null,
    loserPhotoUrl: a.loser_photo_url ?? null,
  }));

  return (
    <ScrollView
      className="flex-1"
      contentContainerStyle={{
        paddingHorizontal: 16,
        paddingTop: 24,
        paddingBottom: 32 + insets.bottom,
        gap: 20,
      }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={tokens.textTertiary} />
      }
    >
      <HomeAlerts cards={cards} />

      {/* The ONE Highlights carousel (spec matches-tab 7, C-HM3): own reels
          plus the public feed (friends' and others' winner reels, reels of
          matches you timed; home feed contract D6) in the same row.
          No red: Home's one red CTA stays Resume or the practice offer.
          Hidden with clips off or a failed read (Home stays quiet). */}
      {/* Only with tiles: an empty wrapper would add a gap to the scroll. */}
      {highlights.tiles.length > 0 ? (
        <MilestoneMoment celebration={celebration} onDismiss={dismissMilestone}>
          <HomeHighlightsCarousel
            tiles={highlights.tiles}
            pageSource={highlights.pageSource}
            onCtaPress={onHighlightsCta}
            ownFace={ownFace}
          />
        </MilestoneMoment>
      ) : null}

      <HomeOffers cards={cards} />

      {isLoading ? (
        <DashboardSkeleton />
      ) : (
        <RecentActivitySection
          myMatches={recentMatches}
          allActivity={recentActivity}
          onPressMatch={(id) => router.push(matchDetailHref(id))}
        />
      )}
    </ScrollView>
  );
}
