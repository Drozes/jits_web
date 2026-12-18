import * as React from "react";
import { Text, View } from "react-native";
import { Bell } from "lucide-react-native";
import { useThemedTokens } from "@/lib/theme/use-theme";

export const PUSH_PRIMING_COPY = {
  title: "Get told when someone challenges you",
  body: "Turn on notifications and we'll tell you the moment a challenge comes in.",
  cta: "Turn on notifications",
  later: "Not now",
} as const;

export interface PushPrimingCardProps {
  title?: string;
  body?: string;
  testID?: string;
}

/**
 * Push priming card (G·K kit, mobile only), shown before the OS prompt: a
 * `plate` card (1pt `hairline`, 4pt radius, 14pt padding) with a 44pt bell
 * box and the why. Presentational: "Turn on notifications" and "Not now"
 * live in the screen's `PinnedCtaBar`.
 */
export function PushPrimingCard({ title = PUSH_PRIMING_COPY.title, body = PUSH_PRIMING_COPY.body, testID }: PushPrimingCardProps) {
  const tokens = useThemedTokens();
  return (
    <View testID={testID} className="flex-row gap-4 rounded-md border border-hairline bg-surface-3 p-4">
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className="h-[44px] w-[44px] items-center justify-center rounded-xs border border-hairline-strong bg-surface-4"
      >
        <Bell size={22} color={tokens.textPrimary} strokeWidth={2} />
      </View>
      <View className="flex-1">
        <Text accessibilityRole="header" className="font-heading text-title text-ink">
          {title}
        </Text>
        <Text className="mt-1.5 font-body text-callout text-ink-2">{body}</Text>
      </View>
    </View>
  );
}
