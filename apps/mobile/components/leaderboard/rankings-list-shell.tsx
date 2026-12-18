import * as React from "react";
import { RefreshControl, Text, View } from "react-native";
import Animated, { LinearTransition } from "react-native-reanimated";
import { useRouter } from "expo-router";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { easing, type EnteringAnimation } from "@/lib/motion";
import type { RankedAthlete } from "@/lib/leaderboard/use-leaderboard-data";
import { orderBeforeClimb, RANK_SWAP_MS, type RankClimb } from "@/lib/leaderboard/use-rank-climb";
import { RankFlare } from "./rank-flare";

const SWAP_TRANSITION = LinearTransition.duration(RANK_SWAP_MS).easing(easing.brandOut);

/** What every Rankings layout takes: the classic `FightersList` props. */
export interface RankingsLayoutProps {
  athletes: RankedAthlete[];
  isRefreshing: boolean;
  onRefresh: () => void;
  /** The current user, drawn as the sticky you-row footer. */
  currentUser: RankedAthlete | null;
  entering?: (index: number) => EnteringAnimation | undefined;
  climb?: RankClimb | null;
}

export function rankSubtitle(athlete: RankedAthlete): string {
  return athlete.gymName ?? "Free agent";
}

/** Two-digit rank, as the designs set it (`01`, `12`, `104`). */
export function rankLabel(rank: number): string {
  return String(rank).padStart(2, "0");
}

interface ShellProps extends RankingsLayoutProps {
  /** A list row; `open` pushes the athlete's profile. */
  renderRow: (athlete: RankedAthlete, open: () => void) => React.ReactNode;
  /** The sticky you-row footer, at the rank the climb currently shows. */
  renderYou: (athlete: RankedAthlete, rank: number, open: () => void) => React.ReactNode;
  /** With 3 or more athletes the first 3 leave the list for this header. */
  podium?: (top: RankedAthlete[], open: (id: string) => void) => React.ReactNode;
  gap: number;
  paddingHorizontal: number;
  testID: string;
}

/**
 * The list behaviour every new Rankings layout (A, B, C; PFA M-2) shares with
 * the classic `FightersList`: the climb's old order then swap with the flare
 * on the athlete's rows, the first-load stagger, pull to refresh, the empty
 * and footer copy and the sticky you-row. Classic keeps its own file.
 */
export function RankingsListShell(props: ShellProps) {
  const { athletes, isRefreshing, onRefresh, currentUser, entering, climb = null } = props;
  const tokens = useThemedTokens();
  const router = useRouter();
  const open = React.useCallback((id: string) => router.push(`/(app)/athlete/${id}`), [router]);
  const data = React.useMemo(
    () => (climb?.stage === "old" ? orderBeforeClimb(athletes, climb) : athletes),
    [athletes, climb],
  );
  const flaring = climb?.stage === "swapped";
  const top = props.podium && data.length >= 3 ? data.slice(0, 3) : [];
  const rows = top.length > 0 ? data.slice(3) : data;
  const youRank = currentUser ? (climb?.stage === "old" ? climb.from : currentUser.rank) : 0;

  return (
    <View className="flex-1" testID={props.testID}>
      <Animated.FlatList
        data={rows}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingHorizontal: props.paddingHorizontal, paddingTop: 4, paddingBottom: 16, gap: props.gap }}
        itemLayoutAnimation={climb ? SWAP_TRANSITION : undefined}
        ListHeaderComponent={top.length > 0 && props.podium ? <>{props.podium(top, open)}</> : null}
        renderItem={({ item, index }) => {
          const row = props.renderRow(item, () => open(item.id));
          return (
            <Animated.View entering={entering?.(index)}>
              {item.isCurrentUser ? <RankFlare active={flaring}>{row}</RankFlare> : row}
            </Animated.View>
          );
        }}
        ListEmptyComponent={
          data.length === 0 ? (
            <View className="rounded-md border border-dashed border-hairline p-8 items-center mx-1">
              <Text className="font-body text-body text-ink-3">No athletes found</Text>
            </View>
          ) : null
        }
        ListFooterComponent={
          <Text className="text-center font-mono tabular-nums text-micro text-ink-3 uppercase tracking-caps-l pt-3">
            Rankings based on current ELO
          </Text>
        }
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} tintColor={tokens.textTertiary} />}
      />
      {currentUser ? (
        <RankFlare active={flaring}>{props.renderYou(currentUser, youRank, () => open(currentUser.id))}</RankFlare>
      ) : null}
    </View>
  );
}

/** The flat delta mark (no per-row delta source yet, jits-4zp): a 6x2 ink-3 bar. */
export function FlatDeltaMark() {
  return (
    <View
      testID="rank-flat-delta"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="bg-ink-3"
      style={{ width: 6, height: 2 }}
    />
  );
}
