import * as React from "react";
import { Text, View } from "react-native";
import { StatePressable } from "@/components/ui/state-pressable";
import { usePalette } from "@/lib/theme/palette";
import { typeStep } from "@/lib/typography";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { FIGHT_RADIUS } from "../fight/fight-tokens";
import { Mono } from "../fight/fight-ui";
import { formatLbs } from "../faceoff/vs-plate";

/**
 * My weight as the finder states it: one decimal (PM-TKS-38), "-- " with
 * none, and the shipped unit (the deck's `{weight_a} LBS`, UNCHANGED_SHIPPED,
 * drawn as Foundation's plate draws it).
 */
export function finderWeight(lbs: number | null): string {
  return lbs != null ? `${formatLbs(lbs)} LBS` : "-- LBS";
}

/**
 * The own-weight card on the finder (P-TKS-01 frame 2): YOUR WEIGHT, the
 * rated weight for this match in mono (C10: not Bebas, which is for 40 px
 * and up), "YOU CONFIRM IT WITH READY", and "Not my weight? Edit", which
 * opens the own-weight edit sheet (slice B's body, origin "finder").
 * Information only: no rating (X-02), nothing to confirm here.
 */
export function WeightCard({ lbs, onEdit }: { lbs: number | null; onEdit: () => void }) {
  const p = usePalette();
  return (
    <View testID="crew-weight" style={{ gap: 6, padding: 14, backgroundColor: p.plate, borderRadius: FIGHT_RADIUS.plate }}>
      <Mono size="micro" color={p.text3}>
        {C["TKS-030"]}
      </Mono>
      <View
        accessible
        accessibilityLabel={`${C["TKS-A008"]}, ${finderWeight(lbs)}`}
        style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}
      >
        <Mono testID="crew-weight-value" bold size="title-xl" spacing="normal" color={p.text}>
          {finderWeight(lbs)}
        </Mono>
        <View style={{ flexShrink: 1 }}>
          <Mono size="micro" color={p.text3}>
            {C["TKS-032"]}
          </Mono>
        </View>
      </View>
      <StatePressable
        testID="crew-weight-edit"
        accessibilityRole="button"
        accessibilityLabel={C["TKS-A009"]}
        hitSlop={10}
        onPress={onEdit}
        style={({ pressed }) => ({ alignSelf: "flex-start", minHeight: 32, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
      >
        <Text className="font-body underline" style={[typeStep("body"), { color: p.text2 }]}>
          {C["TKS-033"]}
        </Text>
      </StatePressable>
    </View>
  );
}
