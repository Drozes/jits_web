import * as React from "react";
import { Text, View } from "react-native";
import { Check } from "lucide-react-native";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import type { TimekeeperFaceoffRow } from "@/lib/match-flow/timekeeper-faceoff-view";
import { usePalette } from "@/lib/theme/palette";
import { TRACKING, typeStep } from "@/lib/typography";
import { InitialsBlock, Mono } from "../fight/fight-ui";

/**
 * One athlete on the timekeeper's face-off (board P-TKS-05 frames 1 to 3 and
 * 6): the initials, the name and READY (an ink check) or NOT READY (an amber
 * dot). No weight and no rating on this phone (W1, MI-3, B-19, X-02), and no
 * weight verdict: the timekeeper's weight check is retired (B-27). No Signal
 * Red here: the screen's one primary is Start.
 */
export function FaceoffAthleteRow({ row }: { row: TimekeeperFaceoffRow }) {
  const p = usePalette();
  const id = row.athleteId;
  const word = row.ready ? TIMEKEEPER_COPY["TK-K4"] : TIMEKEEPER_COPY["TK-K3"];
  return (
    <View
      testID={`faceoff-athlete-row-${id}`}
      accessible
      accessibilityLabel={`${row.shortName}, ${word}`}
      style={{ minHeight: 52, paddingVertical: 8, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, borderBottomColor: p.hairline }}
    >
      <InitialsBlock name={row.shortName} size={32} fontSize="caption" maxFontSizeMultiplier={1} />
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Text numberOfLines={1} className="font-heading uppercase" style={[typeStep("subhead"), { letterSpacing: TRACKING.loose, color: p.text }]}>
          {row.shortName}
        </Text>
        <View testID={`faceoff-athlete-ready-${id}`} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          {row.ready ? (
            <Check size={12} color={p.text} strokeWidth={2.5} />
          ) : (
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: p.amber }} />
          )}
          <Mono bold size="micro" spacing="caps" color={row.ready ? p.text : p.amber}>
            {word}
          </Mono>
        </View>
      </View>
    </View>
  );
}
