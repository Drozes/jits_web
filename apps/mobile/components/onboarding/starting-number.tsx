import * as React from "react";
import { Text, View, useWindowDimensions } from "react-native";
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
 * phone. Like the header rating, it stops at 1.3x and stays on one line.
 * Narrower windows cap lower (see `startingNumberFontScaleCap`).
 */
export const STARTING_NUMBER_MAX_FONT_SCALE = 1.3;

/** The You're in body's side padding (`px-4` on `/onboarding/done`, 14pt). */
const DONE_SIDE_PADDING = 14;
/** JetBrains Mono advances every glyph 0.6em. */
const MONO_ADVANCE_EM = 0.6;

/**
 * The numeral's width at 1x: four mono cells of display-96 with the numeral
 * tracking between them (218.88pt). iOS scales the tracking with the font.
 * Counting three gaps, not four, errs wide.
 */
const STARTING_NUMBER_WIDTH_AT_1X =
  String(STARTING_NUMBER).length * TYPE_SCALE["display-96"].fontSize * MONO_ADVANCE_EM +
  (String(STARTING_NUMBER).length - 1) * NUMBER_STYLE.letterSpacing;

/**
 * The numeral's Dynamic Type cap for a window width (jits-643p.22). It never
 * shrinks: `adjustsFontSizeToFit` with display-96's fixed line height can
 * collapse to the 4pt floor on iOS (see `dobChipTextWidth`), so the cap keeps
 * it inside the body column instead. `STARTING_NUMBER_MAX_FONT_SCALE` holds
 * from 320pt up (it needs 313pt); a narrower window (an Android phone at a
 * larger Display size) caps lower. Rounded down to hundredths; never below 1
 * (`maxFontSizeMultiplier` ignores values under 1).
 */
export function startingNumberFontScaleCap(windowWidth: number): number {
  const column = windowWidth - 2 * DONE_SIDE_PADDING;
  const fit = Math.floor((column / STARTING_NUMBER_WIDTH_AT_1X) * 100) / 100;
  return Math.max(1, Math.min(STARTING_NUMBER_MAX_FONT_SCALE, fit));
}

/**
 * The top of You're in (GK-08): the mono caps caption, the starting number
 * in mono 700 at display-96, the heading with the athlete's first name and
 * the body line, then the hairline the push priming card sits under.
 */
export function StartingNumber({ firstName }: { firstName: string | null | undefined }) {
  const { width } = useWindowDimensions();
  return (
    <View>
      <View accessible accessibilityLabel={`${YOURE_IN_COPY.caption}, ${STARTING_NUMBER}`}>
        <Label weight="bold">{YOURE_IN_COPY.caption}</Label>
        <Text
          testID="done-starting-number"
          numberOfLines={1}
          maxFontSizeMultiplier={startingNumberFontScaleCap(width)}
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
