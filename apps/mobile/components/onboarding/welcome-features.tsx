import * as React from "react";
import { Text, View } from "react-native";
import { cn } from "@/lib/cn";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { WELCOME_COPY } from "./welcome-hero";

/**
 * Dynamic Type cap on the feature titles: the header chip's 1.3x. The row is
 * a quiet note in the pinned bar, three columns about 105pt wide on a 375pt
 * phone, so past 1.3x its words would start breaking and the bar would
 * grow into the body.
 */
export const WELCOME_FEATURE_MAX_FONT_SCALE = 1.3;

/**
 * Up to this system text scale the feature row sits in the pinned bar. Past
 * it (iOS accessibility sizes, from 1.79x; Android 1.5x and up) the bar's
 * buttons and the wrapped Sign in line already fill much of a 667pt iPhone
 * SE, so the row moves to the end of the scrolling body instead and the bar
 * stays the height it had before W10. iOS's largest standard size (1.35x)
 * keeps it in the bar.
 */
export const WELCOME_FEATURES_IN_BAR_MAX_SCALE = 1.4;

export type WelcomeFeaturesPlacement = "bar" | "body" | "none";

/** Where Welcome draws the feature row: nowhere on the invite path (parity with GK-L-09). */
export function welcomeFeaturesPlacement(invite: boolean, fontScale: number): WelcomeFeaturesPlacement {
  if (invite) return "none";
  return Number.isFinite(fontScale) && fontScale > WELCOME_FEATURES_IN_BAR_MAX_SCALE ? "body" : "bar";
}

/**
 * The three feature titles as a quiet row of three (W10, boards
 * P-SU-GKWS-W10-L and -D): an 18pt lucide icon over each title, Inter small,
 * `ink-2`, centred in equal columns 14pt apart. In the bar it sits before
 * the Apple button, 14pt above it (3.5pt here plus the bar's 10.5pt gap).
 * Informational, not buttons: each column reads as one static note.
 */
export function WelcomeFeatures({ className }: { className?: string }) {
  const tokens = useThemedTokens();
  return (
    <View testID="welcome-features" className={cn("mb-[3.5px] flex-row gap-[14px]", className)}>
      {WELCOME_COPY.features.map(({ Icon, title }) => (
        <View key={title} accessible className="min-w-0 flex-1 items-center gap-[4px]">
          <Icon size={18} color={tokens.textSecondary} strokeWidth={2} />
          <Text
            maxFontSizeMultiplier={WELCOME_FEATURE_MAX_FONT_SCALE}
            className="text-center font-body text-small text-ink-2"
          >
            {title}
          </Text>
        </View>
      ))}
    </View>
  );
}
