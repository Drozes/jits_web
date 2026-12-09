import * as React from "react";
import { ActivityIndicator, BackHandler, Text, View } from "react-native";
import { ChevronLeft } from "lucide-react-native";
import { usePalette } from "@/lib/theme/palette";
import { TRACKING, typeStep } from "@/lib/typography";
import { Mono } from "../fight/fight-ui";
import { StatePressable } from "@/components/ui/state-pressable";
import { SHIPPED_COPY } from "@/lib/match-flow/timekeeper-copy";

/*
 * The face-off's top bar, its Leave and Android back (CONTRACT.md part 2
 * section 6.1), moved unchanged out of `faceoff-top.tsx`, which re-exports
 * all four, so the own-weight face-off and the crew step can draw the bar
 * without the shipped face-off's context.
 */

/** Dynamic Type cap for the top bar texts, so Leave and the label stay on one line. */
export const TOP_BAR_FONT_CAP = 1.3;
/**
 * Leave's width before it is measured (chevron, gap and "LEAVE" at the font
 * cap), so the first frame already reserves room for it.
 */
const LEAVE_MIN_WIDTH = 88;

/**
 * Android back is the face-off's Leave, and never pops the match screen:
 * leaving without cancelling left the match pending with nobody in it
 * (jits-bh2v), and a timekeeper who left that way left both athletes waiting
 * on a Start nobody would tap until the face-off timed out.
 */
export function useLeaveOnBack(canLeave: boolean, leave: () => void) {
  React.useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (canLeave) leave();
      return true;
    });
    return () => sub.remove();
  }, [canLeave, leave]);
}

/**
 * The face-off's top bar: Leave on the left (when offered), the label in the
 * middle. Also the timekeeper's face-off header (`faceoff-timekeeper.tsx`,
 * TK-K0), whose Leave is its own policy's.
 */
export function FaceoffTopBar({
  label,
  leave,
  labelTestID = "faceoff-top-label",
}: {
  label: string;
  /** The `LeaveButton`, or null to hide Leave (once the match is starting, or no Leave is offered). */
  leave: React.ReactNode;
  /** The label's testID (the athletes' `faceoff-top-label` by default). */
  labelTestID?: string;
}) {
  const p = usePalette();
  // Leave's laid-out width: both side slots keep at least this much room.
  const [leaveWidth, setLeaveWidth] = React.useState(LEAVE_MIN_WIDTH);
  return (
    // The label sits between two equal side slots, so it is centred
    // whether or not Leave is showing. Each slot is at least as wide as
    // Leave (measured), so a narrow screen or a large Dynamic Type size
    // ellipsizes the label instead of drawing Leave over it.
    <View style={{ height: 44, flexDirection: "row", alignItems: "center" }}>
      <View
        testID="faceoff-top-left"
        style={{ flex: 1, minWidth: leaveWidth, flexDirection: "row", alignItems: "center", justifyContent: "flex-start" }}
      >
        {leave ? (
          <View testID="faceoff-leave-measure" onLayout={(e) => setLeaveWidth(Math.ceil(e.nativeEvent.layout.width))}>
            {leave}
          </View>
        ) : null}
      </View>
      <View style={{ flexShrink: 1, minWidth: 0, alignItems: "center" }}>
        <Mono testID={labelTestID} bold color={p.text3} numberOfLines={1} maxFontSizeMultiplier={TOP_BAR_FONT_CAP}>
          {label}
        </Mono>
      </View>
      {/* Right slot: empty (no match-kind tag), mirrors the left slot. */}
      <View
        testID="faceoff-top-right"
        style={{ flex: 1, minWidth: leaveWidth, flexDirection: "row", alignItems: "center", justifyContent: "flex-end" }}
      />
    </View>
  );
}

/**
 * The top bar's Leave: a chevron and `Leave`. What it does, and its identity
 * for the harness and screen readers (testID, role, label), are the
 * caller's: the athletes' cancel above, the timekeeper's seat in
 * `faceoff-timekeeper.tsx`. The text never changes width (cancelling swaps
 * the chevron for a same-size spinner) and caps its font scale.
 */
export function LeaveButton({
  testID,
  accessibilityRole,
  accessibilityLabel,
  cancelling,
  onPress,
}: {
  testID: string;
  accessibilityRole: "button";
  accessibilityLabel: string;
  cancelling: boolean;
  onPress: () => void;
}) {
  const p = usePalette();
  return (
    <StatePressable
      testID={testID}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: cancelling, busy: cancelling }}
      disabled={cancelling}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => ({ height: 44, flexDirection: "row", alignItems: "center", gap: 6, opacity: pressed || cancelling ? 0.6 : 1 })}
    >
      <View style={{ width: 18, height: 18, alignItems: "center", justifyContent: "center" }}>
        {cancelling ? (
          <ActivityIndicator testID="faceoff-leave-spinner" size="small" color={p.text} />
        ) : (
          <ChevronLeft size={18} color={p.text} />
        )}
      </View>
      <Text
        testID="faceoff-leave-text"
        numberOfLines={1}
        maxFontSizeMultiplier={TOP_BAR_FONT_CAP}
        className="font-heading uppercase"
        style={[typeStep("body"), { letterSpacing: TRACKING.caps, color: p.text }]}
      >
        {SHIPPED_COPY.leave.text}
      </Text>
    </StatePressable>
  );
}
