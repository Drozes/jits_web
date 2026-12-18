import * as React from "react";
import { Text, View } from "react-native";
import { ChevronLeft } from "lucide-react-native";
import { StatePressable } from "@/components/ui/state-pressable";
import { WizardPips } from "@/components/profile-setup/wizard-progress";
import { useThemedTokens } from "@/lib/theme/use-theme";

/** Fixed 48pt chrome: its counter caps Dynamic Type like other fixed bars. */
export const STEP_BAR_MAX_FONT_SCALE = 1.3;

export interface StepBarProps {
  /** 1-based current step. */
  step: number;
  /** Number of steps; the signup flow has 4. */
  total?: number;
  /** Shows the 44pt back chevron ("Back"). Leave it out on step 1. */
  onBack?: () => void;
  /** Drawn in the back slot when there is no `onBack` (the step 1 "Sign out" link). */
  leading?: React.ReactNode;
  /** Accessibility label of the pip track. */
  progressLabel?: string;
  testID?: string;
}

/**
 * Signup step bar (G·K kit, mobile only): back chevron, the shared
 * `WizardPips` track (red for done and current, kit decision 12) and a mono
 * "N of 4" counter. 48pt tall, 5.25pt left / 16pt right padding. The
 * counter never wraps or shrinks: it is at least 52pt wide (1x) and grows to
 * fit "4 OF 4" at the 1.3x cap; the pips shrink to make room on a 320pt
 * phone.
 */
export function StepBar({ step, total = 4, onBack, leading, progressLabel = "Signup progress", testID }: StepBarProps) {
  const tokens = useThemedTokens();
  return (
    <View testID={testID} className="h-[48px] flex-row items-center gap-3 pl-1.5 pr-[16px]">
      {onBack ? (
        <StatePressable
          dim
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          testID={testID ? `${testID}-back` : undefined}
          className="h-[44px] w-[44px] items-center justify-center"
        >
          <ChevronLeft size={20} color={tokens.textSecondary} strokeWidth={2} />
        </StatePressable>
      ) : (
        leading ?? <View className="h-[44px] w-[44px]" />
      )}
      <WizardPips currentIdx={step - 1} total={total} accessibilityLabel={progressLabel} className="flex-1" />
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={STEP_BAR_MAX_FONT_SCALE}
        className="min-w-[52px] shrink-0 text-right font-mono tabular-nums text-micro uppercase tracking-caps-xl text-ink-3"
      >
        {step} of {total}
      </Text>
    </View>
  );
}
