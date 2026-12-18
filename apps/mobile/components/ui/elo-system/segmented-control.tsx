import * as React from "react";
import { Text, View } from "react-native";
import { StatePressable } from "@/components/ui/state-pressable";
import { SelectCheck, selectionSurface } from "@/components/ui/elo-system/selection";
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
  testID?: string;
}

/**
 * Full-width segmented control (G·K kit, mobile only): equal 44pt segments
 * 7pt apart, `plate` unselected / `plate-bright` selected, 1pt
 * `hairline-strong` edge, an ink check on the selected one (decision 9,
 * never red). VoiceOver: a radiogroup of radios with `checked`.
 */
export function SegmentedControl<T extends string>({ options, value, onChange, label, invalid, testID }: SegmentedControlProps<T>) {
  const tokens = useThemedTokens();
  return (
    <View testID={testID} accessibilityRole="radiogroup" accessibilityLabel={label} className="flex-row gap-2">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <StatePressable
            key={o.value}
            dim
            testID={testID ? `${testID}-${o.value}` : undefined}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ checked: on }}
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
