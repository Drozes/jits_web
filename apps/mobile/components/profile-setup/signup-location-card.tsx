import * as React from "react";
import { Text, View } from "react-native";
import { Navigation } from "lucide-react-native";
import { Button } from "@/components/ui/elo-system/button";
import { useThemedTokens } from "@/lib/theme/use-theme";

export const SIGNUP_LOCATION_COPY = {
  title: "Find your city and gyms near you",
  body: "We use your location once to fill in your city. You can change it.",
  use: "Use my location",
  type: "Type my city",
} as const;

interface SignupLocationCardProps {
  busy: boolean;
  onUseLocation: () => void;
  onTypeCity: () => void;
}

/**
 * The signup location card above City (jits-6mk1.10, board P-GS-L1 phone 1).
 * `Use my location` is the step's one red button while it shows; the card
 * never links to Settings.
 */
export function SignupLocationCard({ busy, onUseLocation, onTypeCity }: SignupLocationCardProps) {
  const tokens = useThemedTokens();
  return (
    <View
      testID="signup-location-card"
      className="bg-surface-3 border border-hairline-strong rounded-md p-4 gap-4"
    >
      <View className="flex-row items-start gap-3">
        <View
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          className="h-9 w-9 items-center justify-center rounded-xs border border-hairline-strong bg-surface-4"
        >
          <Navigation size={16} color={tokens.textPrimary} />
        </View>
        <View className="flex-1 gap-1">
          <Text accessibilityRole="header" className="font-heading text-callout text-ink">
            {SIGNUP_LOCATION_COPY.title}
          </Text>
          <Text className="font-body text-small text-ink-2">{SIGNUP_LOCATION_COPY.body}</Text>
        </View>
      </View>
      <View className="gap-2">
        <Button
          testID="signup-location-use"
          label={SIGNUP_LOCATION_COPY.use}
          accessibilityHint="Asks for your location once to fill in your city"
          onPress={onUseLocation}
          busy={busy}
          height={48}
        />
        <Button
          testID="signup-location-type"
          variant="secondary"
          label={SIGNUP_LOCATION_COPY.type}
          accessibilityHint="Opens the city search"
          onPress={onTypeCity}
          disabled={busy}
          height={44}
        />
      </View>
    </View>
  );
}
