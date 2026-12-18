import { Pressable, Text, View } from "react-native";
import { Avatar } from "@/components/ui/avatar";
import { Plate } from "@/components/ui/elo-system";
import type { RankedAthlete } from "@/lib/leaderboard/use-leaderboard-data";
import { RankingsListShell, rankLabel, rankSubtitle, type RankingsLayoutProps } from "./rankings-list-shell";

/** The spoken W-L record: "1 win, 6 losses", "2 wins, 1 loss". */
export function recordLabel(wins: number, losses: number): string {
  return `${wins} ${wins === 1 ? "win" : "wins"}, ${losses} ${losses === 1 ? "loss" : "losses"}`;
}

function Card({ athlete, rank, name, you, onPress }: { athlete: RankedAthlete; rank: number; name: string; you?: boolean; onPress: () => void }) {
  const record = `${athlete.wins}-${athlete.losses}`;
  const body = (
    <View className="flex-row items-center" style={{ gap: 10 }}>
      <Avatar size={48} name={athlete.displayName} photoUrl={athlete.profilePhotoUrl} decorative />
      <View className="flex-1" style={{ minWidth: 0, gap: 4 }}>
        <View className="flex-row items-baseline justify-between" style={{ gap: 8 }}>
          <Text className="font-heading text-subhead text-ink flex-1" numberOfLines={1}>
            {name}
          </Text>
          <Text className="font-mono-bold tabular-nums text-title-xl text-ink">{athlete.currentElo}</Text>
        </View>
        <View className="flex-row items-baseline justify-between" style={{ gap: 8 }}>
          <View className="flex-row items-baseline flex-1" style={{ gap: 6, minWidth: 0 }}>
            <Text className="font-mono-bold tabular-nums text-small text-ink-2">{rankLabel(rank)}</Text>
            <Text className="font-body text-small text-ink-3 flex-1" numberOfLines={1}>
              {rankSubtitle(athlete)}
            </Text>
          </View>
          <View className="flex-row items-baseline" style={{ gap: 4 }}>
            <Text className="font-mono-medium tabular-nums text-micro text-ink-3 tracking-caps">W-L</Text>
            <Text className="font-mono-bold tabular-nums text-small text-ink-2">{record}</Text>
          </View>
        </View>
      </View>
    </View>
  );
  return (
    <Pressable
      testID={you ? "rankings-b-you" : `rankings-b-card-${athlete.id}`}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${rankLabel(rank)}, ${name}, ${athlete.currentElo}, ${recordLabel(athlete.wins, athlete.losses)}`}
      className="active:opacity-80"
    >
      {you ? (
        <View className="bg-surface-2 border-t border-hairline-strong" style={{ paddingVertical: 12, paddingLeft: 13, paddingRight: 24 }}>
          {body}
        </View>
      ) : (
        // The leader's card takes the Plate accent rail (the leader rule).
        <Plate variant={rank === 1 ? "accent" : "default"} style={{ paddingVertical: 10, paddingLeft: 10, paddingRight: 12 }}>
          {body}
        </Plate>
      )}
    </Pressable>
  );
}

/**
 * Rankings layout B, cards (PFA M-2, AV-5-2): one avatar-led card per
 * athlete with a 48px face, the rating, the gym and the W-L record.
 */
export function LayoutB(props: RankingsLayoutProps) {
  return (
    <RankingsListShell
      {...props}
      testID="rankings-layout-b"
      gap={4}
      paddingHorizontal={12}
      renderRow={(a, open) => <Card athlete={a} rank={a.rank} name={a.displayName} onPress={open} />}
      renderYou={(a, rank, open) => <Card athlete={a} rank={rank} name={`${a.displayName} · You`} you onPress={open} />}
    />
  );
}
