import * as React from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { ChevronLeft } from "lucide-react-native";
import { StatePressable } from "@/components/ui/state-pressable";
import { usePalette } from "@/lib/theme/palette";
import { TRACKING, typeStep } from "@/lib/typography";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { FaceoffTopBar, TOP_BAR_FONT_CAP } from "../faceoff/faceoff-top-bar";

export interface CrewTopBarProps {
  /** The step's one `useCrewLeave` (Leave here, "Leave match" on frame 6 and Android back share it). */
  cancelling: boolean;
  onLeave: () => void;
  /** The face-off's Leave words (`SHIPPED_COPY.leave`, deck A2), chosen by the crew step. */
  leave: { text: string; a11y: string };
}

/**
 * The finder's top bar (P-TKS-01 frame 2): the face-off's own bar
 * (`FaceoffTopBar`, which measures Leave so "FIND A TIMEKEEPER" (TKS-025)
 * stays centred between two equal side slots) with the face-off's Leave on
 * the left (`useCrewLeave`: the shipped alert, cancel for both, Android back
 * the same). Leave draws the crew step's words (`SHIPPED_COPY.leave`), so it
 * is the face-off's `LeaveButton` look with those words, not that component,
 * whose text is its own literal.
 */
export function CrewTopBar({ cancelling, onLeave: leave, leave: words }: CrewTopBarProps) {
  const p = usePalette();
  return (
    <FaceoffTopBar
      label={C["TKS-025"]}
      labelTestID="crew-top-label"
      leave={
        <StatePressable
          testID="crew-leave"
          accessibilityRole="button"
          // The face-off's Leave (deck A2): it cancels the match for both athletes.
          accessibilityLabel={words.a11y}
          accessibilityState={{ disabled: cancelling, busy: cancelling }}
          disabled={cancelling}
          onPress={leave}
          hitSlop={8}
          style={({ pressed }) => ({ height: 44, flexDirection: "row", alignItems: "center", gap: 6, opacity: pressed || cancelling ? 0.6 : 1 })}
        >
          <View style={{ width: 18, height: 18, alignItems: "center", justifyContent: "center" }}>
            {cancelling ? <ActivityIndicator size="small" color={p.text} /> : <ChevronLeft size={18} color={p.text} />}
          </View>
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={TOP_BAR_FONT_CAP}
            className="font-heading uppercase"
            style={[typeStep("body"), { letterSpacing: TRACKING.caps, color: p.text }]}
          >
            {words.text}
          </Text>
        </StatePressable>
      }
    />
  );
}
