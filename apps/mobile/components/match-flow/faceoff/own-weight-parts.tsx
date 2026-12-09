import * as React from "react";
import { Text, View } from "react-native";
import { usePalette } from "@/lib/theme/palette";
import { TRACKING, typeStep } from "@/lib/typography";
import { StatePressable } from "@/components/ui/state-pressable";
import { FIGHT_RADIUS } from "../fight/fight-tokens";
import { Mono } from "../fight/fight-ui";

/*
 * Small pieces the own-weight face-off (P-TKS-03, P-TKS-04) draws more than
 * once. Brand rules: amber is text, mark and rule only, never a fill, never
 * dashed on these boards (owner, Dec 1); no shadows; sharp corners.
 */

/** A quiet underlined text action with a 44 px hit area ("Not my weight? Edit", the flag link, the swap). */
export function TextLink({
  label,
  onPress,
  disabled = false,
  testID,
  accessibilityLabel,
  align = "center",
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  testID: string;
  accessibilityLabel?: string;
  align?: "center" | "flex-end" | "flex-start";
}) {
  const p = usePalette();
  return (
    <StatePressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{ minHeight: 44, justifyContent: "center", alignSelf: align }}
    >
      <Text className="font-body underline" style={[typeStep("body"), { color: disabled ? p.text3 : p.text2 }]}>
        {label}
      </Text>
    </StatePressable>
  );
}

/** A plate with a solid amber rule (the low-space alert, "No one is recording", the flagged panel). */
export function AmberRuleBox({
  children,
  testID,
  alert = false,
}: {
  children: React.ReactNode;
  testID?: string;
  alert?: boolean;
}) {
  const p = usePalette();
  return (
    <View
      testID={testID}
      accessibilityRole={alert ? "alert" : undefined}
      // A 3 pt amber left rule with a 1 pt amber edge, as the boards draw every amber panel (VISUAL-CONFORMANCE m-5).
      style={{ paddingHorizontal: 12, paddingVertical: 10, gap: 8, borderWidth: 1, borderLeftWidth: 3, borderColor: p.amber, borderRadius: FIGHT_RADIUS.button }}
    >
      {children}
    </View>
  );
}

/**
 * An amber kicker over an amber panel: small mono caps (the boards' "WEIGHT LOCKED FOR THIS MATCH", "BIG CHANGE",
 * "M. REYES QUESTIONED YOUR WEIGHT"), with the sentence under it in ink (VISUAL-CONFORMANCE m-3, PM-TKS-91).
 */
export function AmberKicker({ text, testID }: { text: string; testID?: string }) {
  const p = usePalette();
  return (
    <Mono testID={testID} bold color={p.amber}>
      {text.toUpperCase()}
    </Mono>
  );
}

/** Amber prose inside an amber box. */
export function AmberText({ children, testID }: { children: React.ReactNode; testID?: string }) {
  const p = usePalette();
  return (
    <Text testID={testID} className="font-body" style={[typeStep("body"), { color: p.amber }]}>
      {children}
    </Text>
  );
}

/** A small caps tag: amber for a change you should look at (UPDATED, RE-WEIGHED), neutral ink for information (the trace). */
export function Tag({ text, amber = false, testID }: { text: string; amber?: boolean; testID?: string }) {
  const p = usePalette();
  const color = amber ? p.amber : p.text2;
  return (
    <View
      testID={testID}
      style={{ alignSelf: "flex-start", paddingHorizontal: 6, paddingVertical: 2, borderWidth: 1, borderColor: amber ? p.amber : p.strong, borderRadius: FIGHT_RADIUS.tag }}
    >
      <Mono bold color={color} spacing="caps">
        {text}
      </Mono>
    </View>
  );
}

/** Body prose in a given ink step. */
export function Prose({ children, tone = "text2", testID }: { children: React.ReactNode; tone?: "text" | "text2" | "text3"; testID?: string }) {
  const p = usePalette();
  return (
    <Text testID={testID} className="font-body" style={[typeStep("body"), { color: p[tone] }]}>
      {children}
    </Text>
  );
}

/** A caps heading line (DM Sans), for card titles. */
export function CapsTitle({ children, testID }: { children: React.ReactNode; testID?: string }) {
  const p = usePalette();
  return (
    <Text testID={testID} className="font-heading uppercase" style={[typeStep("body"), { letterSpacing: TRACKING.caps, color: p.text }]}>
      {children}
    </Text>
  );
}

/** A card title in sentence case (DM Sans), for a deck entry that is not `upper` ("Film from your phone too"). */
export function CardHeading({ children, testID }: { children: React.ReactNode; testID?: string }) {
  const p = usePalette();
  return (
    <Text testID={testID} className="font-heading" style={[typeStep("callout"), { color: p.text }]}>
      {children}
    </Text>
  );
}

/** A plate card (surface-3, hairline, 4 px corners). */
export function Card({ children, testID, gap = 10 }: { children: React.ReactNode; testID?: string; gap?: number }) {
  const p = usePalette();
  return (
    <View testID={testID} style={{ padding: 12, gap, backgroundColor: p.plate, borderWidth: 1, borderColor: p.hairline, borderRadius: FIGHT_RADIUS.plate }}>
      {children}
    </View>
  );
}
