import * as React from "react";
import { AccessibilityInfo, Platform, Text, View } from "react-native";
import { CircleAlert } from "lucide-react-native";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { cn } from "@/lib/cn";

export interface GroupErrorLineProps {
  /** The message; the line is empty (no height) while it is null or empty. */
  message: string | null | undefined;
  /**
   * iOS: announce the message when it appears or changes (default true).
   * Pass false when the screen moves VoiceOver focus to the failing control
   * and that control's label carries the error (`ConsentBlock`, Your game's
   * Gender): an announcement would be cut off by the focus move, or read
   * the error twice.
   */
  announce?: boolean;
  /**
   * Android: keep the assertive live region (default true). Pass false when
   * the screen moves TalkBack focus to a control whose label already says
   * the error (`ConsentBlock`, Your game's Gender), so it is not read twice. iOS has no live
   * regions, so this changes nothing there.
   */
  liveRegion?: boolean;
  className?: string;
  testID?: string;
}

/**
 * Group-level error line (G·K kit, mobile only): a 16pt circle-alert and an
 * Inter callout 500 message, both `negative`, under the group it is about.
 * Role alert. The view stays mounted and only its content changes, so
 * Android's assertive live region announces each new message; iOS has no
 * live regions and announces it instead (unless `announce` is false; the
 * live region is dropped with `liveRegion` false).
 */
export function GroupErrorLine({ message, announce = true, liveRegion = true, className, testID }: GroupErrorLineProps) {
  const tokens = useThemedTokens();
  React.useEffect(() => {
    if (message && announce && Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(message);
  }, [message, announce]);
  return (
    <View
      testID={testID}
      accessibilityRole="alert"
      accessibilityLiveRegion={liveRegion ? "assertive" : "none"}
      className={cn(message ? "mt-3 flex-row items-start gap-1.5" : null, message ? className : null)}
    >
      {message ? (
        <>
          <CircleAlert size={16} color={tokens.stateNegative} strokeWidth={2} />
          <Text className="flex-1 font-body-medium text-callout text-negative">{message}</Text>
        </>
      ) : null}
    </View>
  );
}
