import * as React from "react";
import { Text, View, type View as RNView } from "react-native";
import { StatePressable } from "@/components/ui/state-pressable";
import { SelectCheck, selectionSurface } from "@/components/ui/elo-system/selection";
import { REQUIRED_HINT, labelWithError } from "@/lib/a11y/error-label";
import { haptics } from "@/lib/motion";
import { cn } from "@/lib/cn";
import { useThemedTokens } from "@/lib/theme/use-theme";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedControlProps<T extends string> {
  /** Two or three options (decision 14: more belongs in a list). */
  options: readonly SegmentedOption<T>[];
  /** The selected value, or null when nothing is chosen yet. */
  value: T | null;
  onChange: (value: T) => void;
  /** The radiogroup's accessibility label (for example "Gender"). */
  label: string;
  /** Draws every segment's edge in `negative` (a missing required choice). */
  invalid?: boolean;
  /**
   * A missing required choice's error ("Pick one to continue"), for a screen
   * that moves screen reader focus to the group instead of announcing its
   * error line. It is folded into every segment's label ("Male, Pick one to
   * continue"), so it is heard with hints off too, and the hint reads only
   * "Required" (never the error a second time).
   */
  accessibilityError?: string | null;
  /** The first segment, for a screen that moves screen reader focus to the group. */
  firstOptionRef?: React.Ref<RNView>;
  testID?: string;
}

/**
 * Full-width segmented control (G·K kit, mobile only): equal 44pt segments
 * 7pt apart, `plate` unselected / `plate-bright` selected, 1pt
 * `hairline-strong` edge, an ink check on the selected one (decision 9,
 * never red). VoiceOver: a radiogroup of radios with `checked`.
 */
export function SegmentedControl<T extends string>(props: SegmentedControlProps<T>) {
  const { options, value, onChange, label, invalid, accessibilityError, firstOptionRef, testID } = props;
  const tokens = useThemedTokens();
  return (
    <View testID={testID} accessibilityRole="radiogroup" accessibilityLabel={label} className="flex-row gap-2">
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <StatePressable
            key={o.value}
            ref={i === 0 ? firstOptionRef : undefined}
            dim
            testID={testID ? `${testID}-${o.value}` : undefined}
            accessibilityRole="radio"
            accessibilityLabel={labelWithError(o.label, accessibilityError)}
            accessibilityState={{ checked: on }}
            accessibilityHint={accessibilityError ? REQUIRED_HINT : undefined}
            onPress={() => {
              if (on) return;
              haptics.select();
              onChange(o.value);
            }}
            className={cn(
              "h-[44px] flex-1 flex-row items-center justify-center gap-1.5 rounded-xs border",
              selectionSurface(on),
              invalid && !on && "border-negative",
            )}
          >
            {on ? <SelectCheck size={14} color={tokens.textPrimary} /> : null}
            <Text
              maxFontSizeMultiplier={1.3}
              className={cn("font-heading text-small uppercase tracking-caps", on ? "text-ink" : "text-ink-2")}
            >
              {o.label}
            </Text>
          </StatePressable>
        );
      })}
    </View>
  );
}
