import * as React from "react";
import { Text, View } from "react-native";
import { Star, TrendingUp, Video } from "lucide-react-native";
import { ThemeSwitch } from "@/components/ui/elo-system/theme-switch";
import { Wordmark } from "@/components/ui/elo-system/wordmark";
import { InviteBannerPlate } from "./invite-banner-plate";
import { OnboardingTitle } from "./onboarding-title";

/**
 * Welcome copy (COPY-DECK G-01, verbatim). Layout W10 "One line" (owner pick,
 * 2026-12-21) drops the three feature sub-lines; the titles stay word for
 * word and move into the pinned bar (`welcome-features.tsx`).
 */
export const WELCOME_COPY = {
  title: "What’s your number?",
  lead: "Every ranked match moves your rating. Sign up and get yours.",
  features: [
    { Icon: TrendingUp, title: "A rating that’s earned" },
    { Icon: Video, title: "Every match on video" },
    { Icon: Star, title: "Highlight reels" },
  ],
} as const;

/**
 * Dynamic Type cap on the hero wordmark. It is the brand mark at Bebas 72pt,
 * far past any legibility need, and at 1.5x "ELO RATED" would already be
 * about as wide as a 375pt phone's 343pt column, so it never grows (the tab
 * header's wordmark is capped at 1 too).
 */
export const WELCOME_WORDMARK_MAX_FONT_SCALE = 1;

export interface WelcomeHeroProps {
  invite?: boolean;
  /** Drawn after the lead, above the bottom air (the feature row at the largest text sizes). */
  children?: React.ReactNode;
}

/**
 * Welcome's scrolling body, layout W10 "One line" (boards P-SU-GKWS-W10-L
 * and -D): the appearance switch alone at the right of the 44pt top row,
 * then the Wordmark hero (Bebas 72), the title 7pt under it and the lead,
 * centred in the free room by a flex-1 spacer above and below (14pt
 * minimum each; the screen's content container grows to fill, so the
 * spacers share what is left and the body scrolls once nothing is). With a
 * pending invite (GK-L-09 state 1) the challenge banner sits under the
 * wordmark and the title 17.5pt under the banner; the screen then leaves the
 * feature row out of the bar.
 *
 * The invite path draws the smaller wordmark (`lg`, Bebas 48, same 1x cap)
 * so it fits a 667pt iPhone SE at the default text size without scrolling.
 * SE room: 667 - 20 (top inset) - 282.5 (bar: 1 hairline + 14 + Apple,
 * Google, email 3 x 56 + Sign in 44 + 3 x 10.5 gaps + 24 floor) = 364.5.
 * Body: top row 10 + 44, air 14, wordmark 48, banner 7 + 93 (three lines),
 * title 17.5 + 36, lead 10.5 + 42 (two lines), air 14, padding 24 = 360.
 * With the hero (72) and the 28pt gap it was 394.5 and scrolled.
 */
export function WelcomeHero({ invite = false, children }: WelcomeHeroProps) {
  return (
    <View testID="welcome-body" className="flex-1">
      <View className="mt-[10px] h-[44px] flex-row items-center justify-end">
        <ThemeSwitch surface="welcome" testID="welcome-theme-switch" />
      </View>
      <View testID="welcome-air-top" className="min-h-[14px] flex-1" />
      <Wordmark
        testID="welcome-wordmark"
        size={invite ? "lg" : "hero"}
        maxFontSizeMultiplier={WELCOME_WORDMARK_MAX_FONT_SCALE}
      />
      {invite ? <InviteBannerPlate className="mt-[7px]" /> : null}
      <OnboardingTitle className={invite ? "mt-[17.5px]" : "mt-[7px]"}>{WELCOME_COPY.title}</OnboardingTitle>
      <Text className="mt-[10.5px] font-body text-subhead text-ink-2">{WELCOME_COPY.lead}</Text>
      {children}
      <View testID="welcome-air-bottom" className="min-h-[14px] flex-1" />
    </View>
  );
}
