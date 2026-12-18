import * as React from "react";
import { ActivityIndicator, View } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { Chip, MetaTag } from "@/components/ui/elo-system";
import { SkeletonProvider, SkeletonRankRow } from "@/components/ui/skeleton";
import { useRequireAthlete } from "@/lib/auth/hooks";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { BrandHeader } from "@/components/layout/brand-header";
import { useLeaderboardData } from "@/lib/leaderboard/use-leaderboard-data";
import {
  GenderFilterRow,
  type GenderFilter,
} from "@/components/leaderboard/gender-filter-row";
import { LayoutClassic } from "@/components/leaderboard/layout-classic";
import { LayoutA } from "@/components/leaderboard/layout-a";
import { LayoutB } from "@/components/leaderboard/layout-b";
import { LayoutC } from "@/components/leaderboard/layout-c";
import { AdminLayoutSwitcher } from "@/components/leaderboard/admin-layout-switcher";
import { useRankingsLayout } from "@/lib/leaderboard/use-rankings-layout";
import type { RankingsLayout } from "@jits/shared/api/rankings-settings";
import { GymsList } from "@/components/leaderboard/gyms-list";
import { useFirstLoadEntering } from "@/lib/motion";
import { useRankClimb } from "@/lib/leaderboard/use-rank-climb";
import { useBlockState, withoutBlocked } from "@/lib/moderation/block-store";

type TabValue = "fighters" | "gyms";

/** The fighters list per Rankings layout (PFA M-2); `classic` is today's list. */
const FIGHTER_LAYOUTS: Record<RankingsLayout, typeof LayoutClassic> = {
  classic: LayoutClassic,
  a: LayoutA,
  b: LayoutB,
  c: LayoutC,
};

/**
 * List-body placeholder shown until BOTH the athletes SELECT and the stats RPC
 * land. Always 8 full rows, never a half-empty list (the brief's hard rule).
 * The bars carry the shared skeleton shimmer (Motion Rule, Ambient tier).
 */
function RankingsSkeleton() {
  return (
    <SkeletonProvider>
      <View className="px-3 pt-1" style={{ gap: 1 }}>
        {Array.from({ length: 8 }).map((_, i) => (
          <SkeletonRankRow key={i} />
        ))}
      </View>
    </SkeletonProvider>
  );
}

export default function LeaderboardScreen() {
  const { athlete, isLoading: authLoading } = useRequireAthlete();
  const tokens = useThemedTokens();
  const { athletes, gyms, isLoading, isRefreshing, refresh } = useLeaderboardData(
    athlete?.id,
  );
  const [tab, setTab] = React.useState<TabValue>("fighters");
  const [genderFilter, setGenderFilter] = React.useState<GenderFilter>(() => {
    if (athlete?.gender === "M") return "male";
    if (athlete?.gender === "F") return "female";
    return "all";
  });

  // Nobody in a block with me shows on my ladder (App Review 1.2); their
  // rank numbers stay the server's, so the list may skip one.
  const blockIds = useBlockState().ids;
  const filteredAthletes = React.useMemo(() => {
    if (!athletes) return [];
    const visible = withoutBlocked(athletes, (a) => a.id, blockIds);
    if (genderFilter === "all") return visible;
    return visible.filter((a) =>
      genderFilter === "male" ? a.gender === "M" : a.gender === "F",
    );
  }, [athletes, genderFilter, blockIds]);

  const currentUserAthlete = React.useMemo(() => {
    if (!athletes) return null;
    return athletes.find((a) => a.isCurrentUser) ?? null;
  }, [athletes]);

  // Motion Rule moments, both on real transitions only: the list enter
  // stagger plays when the rows first appear (never on refetch, refresh or a
  // filter change), and the rank-up swap flare plays once per climb.
  const entering = useFirstLoadEntering();
  // A climb is detected and used up only while the fighters list is on
  // screen, so it is never spent while nobody can see it.
  const isFocused = useIsFocused();
  // Admin override, else the server's layout, else classic (PFA M-2).
  const rankingsLayout = useRankingsLayout(athlete?.id);
  const rankClimb = useRankClimb(
    athlete?.id,
    currentUserAthlete?.rank ?? null,
    tab === "fighters" && isFocused,
  );

  // Spinner covers AUTH ONLY. Once the athlete exists the chrome paints
  // immediately and the list body carries the skeleton.
  if (authLoading || !athlete) {
    return (
      <View className="flex-1 bg-surface items-center justify-center">
        <ActivityIndicator color={tokens.textTertiary} />
      </View>
    );
  }

  // Hold the list on the skeleton until the last-seen rank is read (capped at
  // RANK_READ_TIMEOUT_MS, 300ms), so a climb starts from the old order
  // instead of jumping new, old, new; and until the LOCAL layout reads land
  // (capped at 300ms too), so a stored layout paints directly with no classic
  // flash. Nothing waits on the network: a new server layout is asked for on
  // focus and foreground (throttled) and applied to the list when it lands.
  const listLoading = isLoading || !rankClimb.ready || !rankingsLayout.resolved;
  const Fighters = FIGHTER_LAYOUTS[rankingsLayout.layout];

  const countLabel = listLoading
    ? "Loading · Live"
    : tab === "fighters"
      ? `${filteredAthletes.length} Athletes · Live`
      : `${(gyms ?? []).length} Gyms · Live`;

  return (
    <View className="flex-1 bg-surface">
      <BrandHeader title="Rankings" />

      <View className="px-4 py-3 border-b border-hairline-faint" style={{ gap: 8 }}>
        <View className="flex-row flex-wrap" style={{ gap: 8 }}>
          <Chip active={tab === "fighters"} onPress={() => setTab("fighters")}>
            Fighters
          </Chip>
          <Chip active={tab === "gyms"} onPress={() => setTab("gyms")}>
            Gyms
          </Chip>
        </View>
        {tab === "fighters" ? (
          <GenderFilterRow current={genderFilter} onSelect={setGenderFilter} />
        ) : null}
        {tab === "fighters" && rankingsLayout.isAdmin ? (
          <AdminLayoutSwitcher choice={rankingsLayout.choice} onChange={rankingsLayout.setChoice} />
        ) : null}
      </View>

      <View className="px-4 pt-3 pb-2">
        <MetaTag>{countLabel}</MetaTag>
      </View>

      {listLoading ? (
        <RankingsSkeleton />
      ) : tab === "fighters" ? (
        <Fighters
          athletes={filteredAthletes}
          isRefreshing={isRefreshing}
          onRefresh={refresh}
          currentUser={currentUserAthlete}
          entering={entering}
          climb={rankClimb.climb}
        />
      ) : (
        <GymsList
          gyms={gyms ?? []}
          isRefreshing={isRefreshing}
          onRefresh={refresh}
        />
      )}
    </View>
  );
}
