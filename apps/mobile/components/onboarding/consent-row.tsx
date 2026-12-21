import * as React from "react";
import { View, type View as RNView } from "react-native";
import { StatePressable } from "@/components/ui/state-pressable";
import { SelectCheck } from "@/components/ui/elo-system/selection";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { cn } from "@/lib/cn";
import { CONSENT_COPY } from "@/components/onboarding/consent-copy";
import { REQUIRED_HINT, labelWithError } from "@/lib/a11y/error-label";

export interface ConsentAction {
  name: string;
  label: string;
  run: () => void;
}

export interface ConsentRowProps {
  checked: boolean;
  onToggle: () => void;
  /** The whole sentence, read as the checkbox's label. */
  accessibilityLabel: string;
  /**
   * Unticked after a tap on the CTA: negative box and row edge, the error in
   * the label ("I agree to ..., Tick both boxes to continue", heard with
   * hints off too) and a "Required" hint that does not repeat it.
   */
  missed: boolean;
  position: "top" | "bottom";
  /** Links inside the label, offered to VoiceOver / TalkBack as custom actions. */
  actions?: ConsentAction[];
  children: React.ReactNode;
  testID?: string;
}

/**
 * One consent checkbox row: a 17.5pt box (2pt radius, `plate`, ticked
 * `plate-bright` + ink check) and its label, a 64pt row. A required box's
 * edge is `ink-3` (kit decision 21: `hairline-strong` is 2.23:1, under the
 * 3:1 non-text minimum); a missed one is `negative`, row included.
 */
export const ConsentRow = React.forwardRef<RNView, ConsentRowProps>(function ConsentRow(
  { checked, onToggle, accessibilityLabel, missed, position, actions, children, testID },
  ref,
) {
  const tokens = useThemedTokens();
  return (
    <StatePressable
      ref={ref}
      testID={testID}
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityLabel={labelWithError(accessibilityLabel, missed ? CONSENT_COPY.error : null)}
      accessibilityState={{ checked }}
      accessibilityHint={missed ? REQUIRED_HINT : undefined}
      accessibilityActions={actions?.map(({ name, label }) => ({ name, label }))}
      onAccessibilityAction={(e) => actions?.find((a) => a.name === e.nativeEvent.actionName)?.run()}
      className={cn(
        "min-h-[64px] flex-row items-start gap-3 border p-4",
        position === "top" ? "rounded-t-md" : "rounded-b-md",
        missed ? "border-negative" : "border-transparent",
      )}
    >
      <View
        testID={testID ? `${testID}-box` : undefined}
        className={cn(
          "mt-0.5 h-5 w-5 items-center justify-center rounded-xs border",
          checked ? "bg-surface-4" : "bg-surface-3",
          missed ? "border-negative" : "border-ink-3",
        )}
      >
        {checked ? <SelectCheck size={13} color={tokens.textPrimary} /> : null}
      </View>
      <View className="flex-1">{children}</View>
    </StatePressable>
  );
});
