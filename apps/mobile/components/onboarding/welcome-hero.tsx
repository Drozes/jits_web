import * as React from "react";
import { Text, View } from "react-native";
import { Star, TrendingUp, Video } from "lucide-react-native";
import { ThemeSwitch } from "@/components/ui/elo-system/theme-switch";
import { Wordmark } from "@/components/ui/elo-system/wordmark";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { InviteBannerPlate } from "./invite-banner-plate";

/** Welcome copy (COPY-DECK G-01, verbatim). */
export const WELCOME_COPY = {
  title: "What’s your number?",
  lead: "Every ranked match moves your rating. Sign up and get yours.",
  features: [
    { Icon: TrendingUp, title: "A rating that’s earned", body: "Every match is ranked. Win and climb." },
    { Icon: Video, title: "Every match on video", body: "Record it, then watch it back." },
    { Icon: Star, title: "Highlight reels", body: "Your wins, cut and ready to share." },
  ],
} as const;

/**
 * Welcome's scrolling body (boards GKT-01, GK-L-01): the wordmark with the
 * appearance switch at the right of the same 44pt row, the title, the lead
 * and the three feature rows. Content padding comes from the screen (16pt
 * sides); the row sits 10pt down, so the wordmark lands where the board's
 * 21pt top padding puts it and the title keeps its 28pt gap. With a pending
 * invite (GK-L-09 state 1) the challenge banner sits under the wordmark (21pt
 * below its glyphs), the title 28pt under it, and the feature rows go.
 */
export function WelcomeHero({ invite = false }: { invite?: boolean }) {
  return (
    <View>
      <View className="mt-[10px] h-[44px] flex-row items-center justify-between">
        <Wordmark size="md" maxFontSizeMultiplier={1} />
        <ThemeSwitch surface="welcome" testID="welcome-theme-switch" />
      </View>
      {invite ? <InviteBannerPlate className="mt-[10px]" /> : null}
      <Text
        accessibilityRole="header"
        className={`${invite ? "mt-[28px]" : "mt-[17px]"} font-heading text-headline-2xl text-ink`}
      >
        {WELCOME_COPY.title}
      </Text>
      <Text className="mt-[10.5px] font-body text-subhead text-ink-2">{WELCOME_COPY.lead}</Text>
      {invite ? null : <FeatureRows />}
    </View>
  );
}

function FeatureRows() {
  const tokens = useThemedTokens();
  return (
    <View className="mt-[28px] gap-[17.5px]">
      {WELCOME_COPY.features.map(({ Icon, title, body }) => (
        <View key={title} accessible className="flex-row items-start gap-[14px]">
          <View className="w-[28px] items-center pt-[1px]">
            <Icon size={24} color={tokens.textPrimary} strokeWidth={2} />
          </View>
          <View className="flex-1">
            <Text className="font-heading text-subhead text-ink">{title}</Text>
            <Text className="mt-[2px] font-body text-callout text-ink-2">{body}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}
