import * as React from "react";
import { Text, View } from "react-native";
import { ON_MEDIA } from "@/lib/theme/palette";
import { TRACKING, typeStep } from "@/lib/typography";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { useRaceLost } from "@/lib/match-flow/own-weight-race";
import { formatLbs } from "./vs-plate";

/**
 * The race line on the live screen (P-TKS-03 frame 6; MI-7): Start won over
 * this phone's weight edit or flag tap, so the change did not save. Amber
 * text and an amber rule on the neutral on-media slab, never an amber fill
 * (C10). Slice B notes the race (`own-weight-race.ts`) and owns this strip;
 * the live screen (slice C) mounts it under its top band. Renders nothing
 * unless this match's race was lost on this phone.
 */
export function OwnWeightRaceStrip({ matchId, opponentShortName }: { matchId: string; opponentShortName: string }) {
  const race = useRaceLost(matchId);
  if (!race) return null;
  const w = race.myWeight != null ? formatLbs(race.myWeight) : "--";
  return (
    <View
      testID="own-weight-race-strip"
      accessibilityRole="alert"
      style={{ paddingHorizontal: 12, paddingVertical: 8, gap: 4, backgroundColor: ON_MEDIA.badge, borderLeftWidth: 2, borderLeftColor: ON_MEDIA.amber }}
    >
      <Text className="font-mono-bold tabular-nums uppercase" style={[typeStep("caption"), { letterSpacing: TRACKING["caps-l"], color: ON_MEDIA.amber }]}>
        {TIMEKEEPER_COPY["TKS-171"]}
      </Text>
      <Text className="font-body" style={[typeStep("body"), { color: ON_MEDIA.text }]}>
        {TIMEKEEPER_COPY["TKS-172"]({ weightA: w, athleteB: opponentShortName })}
      </Text>
    </View>
  );
}
