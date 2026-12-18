import * as React from "react";
import {
  ActivityIndicator,
  ScrollView,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { useLocalSearchParams } from "expo-router";
import { CompareStatsModal } from "@/components/compare-stats-modal";
import { CompetitorHeader } from "@/components/athlete/competitor-header";
import { HeadToHeadTab } from "@/components/athlete/head-to-head-tab";
import { ProfileTabs, type AthleteProfileTab } from "@/components/athlete/profile-tabs";
import { ReelWall } from "@/components/athlete/reel-wall";
import { RelationshipButton } from "@/components/athlete/relationship-button";
import { AppHeader } from "@/components/layout/app-header";
import { useRequireAthlete } from "@/lib/auth/hooks";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { useAthleteProfile } from "@/lib/athlete/use-athlete-profile";
import { useAthleteReels } from "@/lib/athlete/use-athlete-reels";
import { useRelationship } from "@/lib/athlete/use-relationship";
import { ShareAthleteButton } from "@/components/athlete/share-athlete-button";
import { supabase } from "@/lib/supabase/client";
import { getMatchHistory } from "@jits/shared/api/queries";
import type { MatchHistoryRow } from "@jits/shared/types/composites";
import { useBlockState } from "@/lib/moderation/block-store";
import { AthleteModerationSheet, type AthleteSheetMode } from "@/components/moderation/athlete-moderation-sheet";
import { BlockedAthleteState, MoreActionsButton } from "@/components/moderation/blocked-athlete-state";

/** How close to the end of the wall the next page loads. */
const END_REACHED_PX = 600;

export default function AthleteProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const tokens = useThemedTokens();
  const { athlete, isLoading: authLoading } = useRequireAthlete();
  const { data, isLoading, notFound } = useAthleteProfile(id, athlete?.id);
  const [compareOpen, setCompareOpen] = React.useState(false);
  // Report and block (App Review 1.2): never on your own profile.
  const [sheetMode, setSheetMode] = React.useState<AthleteSheetMode | null>(null);
  const blocks = useBlockState();
  const isSelf = !!athlete && athlete.id === id;
  const blockedByMe = !!id && blocks.mine.has(id);
  // Either direction (a deep link to someone who blocked me lands here too).
  const blocked = !!id && !isSelf && blocks.ids.has(id);
  // PFA M-1: the reel wall and the friend button, never on your own profile
  // or a blocked one (either direction).
  const other = !!athlete && !!id && !isSelf && !blocked && blocks.settled;
  const wall = useAthleteReels(id, athlete?.id, other);
  const friend = useRelationship(other ? id : null);
  // Null: the default tab (Highlights whenever the wall shows).
  const [pickedTab, setPickedTab] = React.useState<AthleteProfileTab | null>(null);
  const showTabs = wall.phase === "ready";
  const tab: AthleteProfileTab = showTabs ? (pickedTab ?? "highlights") : "h2h";
  const onScroll = React.useCallback(
    ({ nativeEvent: e }: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (tab === "highlights" && wall.hasMore && e.contentOffset.y + e.layoutMeasurement.height > e.contentSize.height - END_REACHED_PX) wall.loadMore();
    },
    [tab, wall],
  );

  const [recent, setRecent] = React.useState<MatchHistoryRow[]>([]);
  React.useEffect(() => {
    if (!athlete?.id || !id) return;
    let cancelled = false;
    (async () => {
      try {
        const history = await getMatchHistory(supabase, athlete.id);
        if (!cancelled) {
          const h2h = history.filter((m) => m.opponent_id === id).slice(0, 6);
          setRecent(h2h);
        }
      } catch (err) {
        console.warn("[athlete] recent fetch failed", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [athlete?.id, id]);

  // Until the block sets are read once, a deep link to a blocked profile
  // must not flash its stats (a failed read settles too, so this never sticks).
  const blocksPending = !isSelf && !blocks.settled;
  if (authLoading || isLoading || blocksPending) {
    return (
      <View className="flex-1 bg-surface">
        <AppHeader title="Athlete" back />
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={tokens.textTertiary} />
        </View>
      </View>
    );
  }

  if (notFound || !data || !athlete) {
    return (
      <View className="flex-1 bg-surface">
        <AppHeader title="Athlete" back />
        <View className="flex-1 items-center justify-center px-6">
          <Text className="font-heading text-callout text-ink uppercase tracking-caps">
            Athlete Not Found
          </Text>
        </View>
      </View>
    );
  }

  const competitorName = data.competitor.display_name || "this athlete";

  return (
    <View className="flex-1 bg-surface">
      <AppHeader
        title={data.competitor.display_name ?? "Athlete"}
        back
        rightAction={
          <View className="flex-row items-center gap-2">
            {blocked ? null : <ShareAthleteButton athleteId={data.competitor.id} displayName={data.competitor.display_name} />}
            {isSelf ? null : <MoreActionsButton onPress={() => setSheetMode("menu")} />}
          </View>
        }
      />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 24 }}
        onScroll={onScroll}
        scrollEventThrottle={100}
      >
        {/* A block either way hides the profile itself, not just the actions. */}
        {blocked ? (
          <BlockedAthleteState athlete={{ id: data.competitor.id, name: competitorName }} blockedByMe={blockedByMe} />
        ) : (
          <>
            <CompetitorHeader
              athlete={data.competitor}
              gymName={data.competitorGymName}
              stats={data.compStats}
            />

            <RelationshipButton relationship={friend.relationship} busy={friend.busy} onAction={friend.act} />

            {wall.phase === "loading" ? (
              <ActivityIndicator testID="athlete-tabs-loading" color={tokens.textTertiary} />
            ) : null}
            {showTabs ? <ProfileTabs tab={tab} onChange={setPickedTab} count={wall.total} /> : null}
            {tab === "highlights" && showTabs ? <ReelWall wall={wall} /> : null}
            {tab === "h2h" && wall.phase !== "loading" ? (
              <HeadToHeadTab
                competitorName={data.competitor.display_name}
                headToHead={data.headToHead}
                recent={recent}
                onCompare={() => setCompareOpen(true)}
              />
            ) : null}
          </>
        )}
      </ScrollView>

      {isSelf ? null : (
        <AthleteModerationSheet
          mode={sheetMode}
          onModeChange={setSheetMode}
          athlete={{ id: data.competitor.id, name: competitorName }}
          blockedByMe={blockedByMe}
          photoReportable={!!data.competitor.profile_photo_url}
        />
      )}

      <CompareStatsModal
        open={compareOpen}
        onOpenChange={setCompareOpen}
        currentAthlete={{
          displayName: athlete.display_name,
          elo: athlete.current_elo,
          ...data.myStats,
          weight: athlete.current_weight,
        }}
        competitor={{
          displayName: data.competitor.display_name,
          elo: data.competitor.current_elo,
          ...data.compStats,
          weight: data.competitor.current_weight,
        }}
      />
    </View>
  );
}
