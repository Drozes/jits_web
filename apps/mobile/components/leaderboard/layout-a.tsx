import { Pressable, Text, View } from "react-native";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/cn";
import type { RankedAthlete } from "@/lib/leaderboard/use-leaderboard-data";
import { FlatDeltaMark, RankingsListShell, rankLabel, rankSubtitle, type RankingsLayoutProps } from "./rankings-list-shell";
import { RankingsPodium } from "./rankings-podium";

function CompactRow({ athlete, rank, name, you, onPress }: { athlete: RankedAthlete; rank: number; name: string; you?: boolean; onPress: () => void }) {
  return (
    <Pressable
      testID={you ? "rankings-a-you" : `rankings-a-row-${athlete.id}`}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${rankLabel(rank)}, ${name}, ${athlete.currentElo}`}
      className={cn(
        "flex-row items-center active:bg-surface-4",
        you ? "bg-surface-2 border-t border-hairline-strong" : "bg-surface-3",
      )}
      style={{ gap: 8, paddingVertical: you ? 12 : 10.5, paddingLeft: you ? 20 : 8, paddingRight: you ? 24 : 12 }}
    >
      <Text className="font-mono-bold tabular-nums text-body text-ink-2" style={{ width: 20 }}>
        {rankLabel(rank)}
      </Text>
      <Avatar size={40} name={athlete.displayName} photoUrl={athlete.profilePhotoUrl} decorative />
      <View className="flex-1" style={{ minWidth: 0 }}>
        <Text className="font-heading text-subhead text-ink" numberOfLines={1}>
          {name}
        </Text>
        <Text className="font-body text-caption text-ink-3" numberOfLines={1}>
          {rankSubtitle(athlete)}
        </Text>
      </View>
      <View className="flex-row items-center" style={{ gap: 8 }}>
        <FlatDeltaMark />
        <Text className="font-mono-bold tabular-nums text-title-xl text-ink">{athlete.currentElo}</Text>
      </View>
    </Pressable>
  );
}

/**
 * Rankings layout A, compact (PFA M-2, SHIP AV-5-1): the compact podium for
 * the top three, then dense rows with a 40px face and the flat delta mark
 * (no per-row delta until jits-4zp).
 */
export function LayoutA(props: RankingsLayoutProps) {
  return (
    <RankingsListShell
      {...props}
      testID="rankings-layout-a"
      gap={1}
      paddingHorizontal={8}
      podium={(top, open) => <RankingsPodium top={top} variant="compact" onOpen={open} />}
      renderRow={(a, open) => <CompactRow athlete={a} rank={a.rank} name={a.displayName} onPress={open} />}
      renderYou={(a, rank, open) => <CompactRow athlete={a} rank={rank} name={`${a.displayName} · You`} you onPress={open} />}
    />
  );
}
