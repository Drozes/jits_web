import * as React from "react";
import { Text, View } from "react-native";
import { Label } from "@/components/ui/elo-system/label";
import { numeralTracking, TYPE_SCALE } from "@/lib/typography";
import { OnboardingTitle } from "./onboarding-title";

/** Every new athlete's rating (the backend `athletes.current_elo` default). */
export const STARTING_NUMBER = 1500;

export const YOURE_IN_COPY = {
  caption: "Your starting number",
  body: "Every new athlete starts at 1500. Win ranked matches and your number climbs.",
} as const;

/** "You’re in, Alex." (board GK-08); no name reads "You’re in." */
export function youreIn(firstName: string | null | undefined): string {
  const name = firstName?.trim();
  return name ? `You’re in, ${name}.` : "You’re in.";
}

const NUMBER_STYLE = { letterSpacing: numeralTracking(TYPE_SCALE["display-96"].fontSize) };

/**
 * Dynamic Type cap on the 96pt numeral (jits-643p.14): it already reads at
 * hero size, and four mono digits at 2x (about 450pt) are wider than any
 * phone. Like the header rating, it stops at 1.3x, stays on one line and, on
 * the narrowest phones, shrinks to fit rather than break.
 */
export const STARTING_NUMBER_MAX_FONT_SCALE = 1.3;

/**
 * The top of You're in (GK-08): the mono caps caption, the starting number
 * in mono 700 at display-96, the heading with the athlete's first name and
 * the body line, then the hairline the push priming card sits under.
 */
export function StartingNumber({ firstName }: { firstName: string | null | undefined }) {
  return (
    <View>
      <View accessible accessibilityLabel={`${YOURE_IN_COPY.caption}, ${STARTING_NUMBER}`}>
        <Label weight="bold">{YOURE_IN_COPY.caption}</Label>
        <Text
          testID="done-starting-number"
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={STARTING_NUMBER_MAX_FONT_SCALE}
          className="mt-1 font-mono-bold tabular-nums text-display-96 text-ink"
          style={NUMBER_STYLE}
        >
          {STARTING_NUMBER}
        </Text>
      </View>
      <OnboardingTitle testID="done-title" className="mt-6">
        {youreIn(firstName)}
      </OnboardingTitle>
      <Text className="mt-2 font-body text-subhead text-ink-2">{YOURE_IN_COPY.body}</Text>
      <View className="mb-6 mt-8 h-px bg-hairline" />
    </View>
  );
}
