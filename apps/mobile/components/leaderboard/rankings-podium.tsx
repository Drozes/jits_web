import { Pressable, Text, View } from "react-native";
import { Avatar, type AvatarSize } from "@/components/ui/avatar";
import { cn } from "@/lib/cn";
import type { RankedAthlete } from "@/lib/leaderboard/use-leaderboard-data";
import { rankLabel } from "./rankings-list-shell";

export type PodiumVariant = "compact" | "tall";

/**
 * Per variant: A's compact podium (AV-5-1: faces 56/48, rank and rating on
 * one plinth line, the leader raised 16) and C's tall podium (AV-5-3: faces
 * 80/56, the rating under the name, stepped plinths with the rank). The kit
 * has no 64 face, so A's leader is 56; C's 2nd and 3rd are 56 as drawn.
 */
const SPEC: Record<PodiumVariant, { lead: AvatarSize; rest: AvatarSize; plinth: [number, number, number] }> = {
  compact: { lead: 56, rest: 48, plinth: [0, 0, 0] },
  tall: { lead: 80, rest: 56, plinth: [64, 44, 30] },
};

function PodiumSpot({ athlete, place, variant, onPress }: { athlete: RankedAthlete; place: 0 | 1 | 2; variant: PodiumVariant; onPress: () => void }) {
  const spec = SPEC[variant];
  // `place` sets only the order and the height (the middle spot is raised);
  // the leader treatment (lead face, red rule, ink rank) is for rank 1, so a
  // tie at the top gives every rank-1 athlete it (as classic does) and a
  // filtered list that starts below rank 1 shows no leader at all.
  const raised = place === 0;
  const leader = athlete.rank === 1;
  const rank = rankLabel(athlete.rank);
  return (
    <Pressable
      testID={`rankings-podium-${place + 1}`}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${rank} ${athlete.displayName}, ${athlete.currentElo}`}
      className="flex-1 items-center active:opacity-80"
      style={{ minWidth: 0, gap: 6, paddingTop: variant === "compact" && !raised ? 16 : 0 }}
    >
      <Avatar size={leader ? spec.lead : spec.rest} name={athlete.displayName} photoUrl={athlete.profilePhotoUrl} decorative />
      <View className="items-center" style={{ maxWidth: "100%", gap: 1 }}>
        <Text className="font-heading text-body text-ink" numberOfLines={1}>
          {athlete.displayName}
        </Text>
        {variant === "tall" ? <Text className="font-mono-bold tabular-nums text-title text-ink">{athlete.currentElo}</Text> : null}
      </View>
      <View
        // The leader's plinth carries the leader rule (Signal Red as a rule, never a fill).
        className={cn("self-stretch bg-surface-3 border-t-[3px] flex-row items-baseline justify-center", leader ? "border-t-cta" : "border-t-hairline-strong")}
        style={{ gap: 6, paddingTop: 6, paddingBottom: variant === "compact" ? (raised ? 16 : 6) : 0, height: variant === "tall" ? spec.plinth[place] : undefined }}
      >
        <Text className={cn("font-mono-bold tabular-nums", variant === "tall" ? "text-callout" : "text-caption", leader ? "text-ink" : "text-ink-2")}>{rank}</Text>
        {variant === "compact" ? <Text className="font-mono-bold tabular-nums text-title text-ink">{athlete.currentElo}</Text> : null}
      </View>
    </Pressable>
  );
}

/** Spoken podium labels: "Top three" only when the list starts at rank 1. */
export const PODIUM_LABEL = { top: "Top three", list: "Top of this list" } as const;

/** The first three of the list, drawn 2nd, 1st, 3rd (PFA M-2 layouts A and C). */
export function RankingsPodium({ top, variant, onOpen }: { top: RankedAthlete[]; variant: PodiumVariant; onOpen: (id: string) => void }) {
  const [first, second, third] = top;
  return (
    <View
      testID="rankings-podium"
      accessibilityRole="list"
      accessibilityLabel={first.rank === 1 ? PODIUM_LABEL.top : PODIUM_LABEL.list}
      className={cn("flex-row", variant === "tall" ? "items-end bg-surface-2 border-b border-hairline mb-2" : "items-start")}
      style={{ gap: variant === "tall" ? 10 : 8, paddingTop: variant === "tall" ? 14 : 2, paddingBottom: variant === "tall" ? 0 : 6, paddingHorizontal: variant === "tall" ? 16 : 0 }}
    >
      <PodiumSpot athlete={second} place={1} variant={variant} onPress={() => onOpen(second.id)} />
      <PodiumSpot athlete={first} place={0} variant={variant} onPress={() => onOpen(first.id)} />
      <PodiumSpot athlete={third} place={2} variant={variant} onPress={() => onOpen(third.id)} />
    </View>
  );
}
