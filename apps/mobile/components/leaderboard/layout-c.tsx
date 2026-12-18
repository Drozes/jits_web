import { Pressable, Text, View } from "react-native";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/cn";
import type { RankedAthlete } from "@/lib/leaderboard/use-leaderboard-data";
import { FlatDeltaMark, RankingsListShell, rankLabel, rankSubtitle, type RankingsLayoutProps } from "./rankings-list-shell";
import { RankingsPodium } from "./rankings-podium";

function DenseRow({ athlete, rank, name, you, onPress }: { athlete: RankedAthlete; rank: number; name: string; you?: boolean; onPress: () => void }) {
  return (
    <Pressable
      testID={you ? "rankings-c-you" : `rankings-c-row-${athlete.id}`}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${rankLabel(rank)}, ${name}, ${athlete.currentElo}`}
      className={cn(
        "flex-row items-center active:bg-surface-4",
        you ? "bg-surface-2 border-t border-hairline-strong" : "border-b border-hairline-faint",
      )}
      style={{ minHeight: 44, gap: 10, paddingVertical: you ? 10 : 6, paddingLeft: 12, paddingRight: you ? 24 : 16 }}
    >
      <Avatar size={28} name={athlete.displayName} photoUrl={athlete.profilePhotoUrl} decorative />
      <View className="flex-1 flex-row items-center" style={{ gap: 8, minWidth: 0 }}>
        <View
          className={cn("bg-surface-4 rounded-xs border justify-center", you ? "border-hairline-strong" : "border-hairline-faint")}
          style={{ height: 18, paddingHorizontal: 4 }}
        >
          <Text className={cn("font-mono-bold tabular-nums text-caption", you ? "text-ink" : "text-ink-2")}>{rankLabel(rank)}</Text>
        </View>
        <View className="flex-1" style={{ minWidth: 0 }}>
          <Text className="font-heading text-callout text-ink" numberOfLines={1}>
            {name}
          </Text>
          <Text className="font-body text-caption text-ink-3" numberOfLines={1}>
            {rankSubtitle(athlete)}
          </Text>
        </View>
      </View>
      <View className="flex-row items-center" style={{ gap: 8 }}>
        <FlatDeltaMark />
        <Text className="font-mono-bold tabular-nums text-subhead text-ink">{athlete.currentElo}</Text>
      </View>
    </Pressable>
  );
}

/**
 * Rankings layout C, podium plus dense rows (PFA M-2, AV-5-3): the tall
 * stepped podium, then 44pt rows with a small face, a rank chip and the flat
 * delta mark (the drawn per-row arrows need jits-4zp, out of scope).
 */
export function LayoutC(props: RankingsLayoutProps) {
  return (
    <RankingsListShell
      {...props}
      testID="rankings-layout-c"
      gap={0}
      paddingHorizontal={0}
      podium={(top, open) => <RankingsPodium top={top} variant="tall" onOpen={open} />}
      renderRow={(a, open) => <DenseRow athlete={a} rank={a.rank} name={a.displayName} onPress={open} />}
      renderYou={(a, rank, open) => <DenseRow athlete={a} rank={rank} name={`${a.displayName} · You`} you onPress={open} />}
    />
  );
}
