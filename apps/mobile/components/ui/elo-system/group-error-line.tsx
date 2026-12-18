import * as React from "react";
import { AccessibilityInfo, Platform, Text, View } from "react-native";
import { CircleAlert } from "lucide-react-native";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { cn } from "@/lib/cn";

export interface GroupErrorLineProps {
  /** The message; nothing renders while it is null or empty. */
  message: string | null | undefined;
  className?: string;
  testID?: string;
}

/**
 * Group-level error line (G·K kit, mobile only): a 16pt circle-alert and an
 * Inter callout 500 message, both `negative`, under the group it is about.
 * Role alert; iOS also announces it when it appears (Android reads the live
 * region).
 */
export function GroupErrorLine({ message, className, testID }: GroupErrorLineProps) {
  const tokens = useThemedTokens();
  React.useEffect(() => {
    if (message && Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(message);
  }, [message]);
  if (!message) return null;
  return (
    <View
      testID={testID}
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      className={cn("mt-3 flex-row items-start gap-1.5", className)}
    >
      <CircleAlert size={16} color={tokens.stateNegative} strokeWidth={2} />
      <Text className="flex-1 font-body-medium text-callout text-negative">{message}</Text>
    </View>
  );
}
