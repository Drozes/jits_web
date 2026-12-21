import * as React from "react";
import { Text } from "react-native";

/**
 * Dynamic Type cap on the signup titles (jits-643p.15). The DM Sans 30pt
 * title at the largest iOS size (about 3.1x, 93pt) makes one word wider than
 * the 370pt column, and iOS then breaks it mid-word ("numbe / r?",
 * "agree / ment"). At 2x the longest title words still fit a 320pt phone and
 * wrap at word boundaries; the title is already the largest text on screen.
 */
export const ONBOARDING_TITLE_MAX_FONT_SCALE = 2;

export interface OnboardingTitleProps {
  children: React.ReactNode;
  /** Spacing only (the top margin each board gives the title). */
  className?: string;
  testID?: string;
}

/**
 * The title of every signup screen (Welcome, Email, the four steps, You're in
 * and Reset password): DM Sans 700 at `headline-2xl`, `ink`, announced as a
 * header, its scale capped at `ONBOARDING_TITLE_MAX_FONT_SCALE`. At the
 * default text size it is the same Text the screens drew before.
 */
export function OnboardingTitle({ children, className, testID }: OnboardingTitleProps) {
  return (
    <Text
      testID={testID}
      accessibilityRole="header"
      maxFontSizeMultiplier={ONBOARDING_TITLE_MAX_FONT_SCALE}
      className={className ? `${className} font-heading text-headline-2xl text-ink` : "font-heading text-headline-2xl text-ink"}
    >
      {children}
    </Text>
  );
}
