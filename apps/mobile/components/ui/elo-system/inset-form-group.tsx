import * as React from "react";
import { Text, View } from "react-native";
import { cn } from "@/lib/cn";

export interface InsetFormGroupProps {
  children: React.ReactNode;
  /** Draws the group's edge in `negative` (a group-level error). */
  invalid?: boolean;
  className?: string;
  testID?: string;
}

/**
 * Inset form group (G·K kit, mobile only): one `plate` card, 1pt `hairline`
 * edge, 4pt radius, holding `InsetFormRow`s split by `hairline-faint`
 * dividers inset 14pt. iOS Settings-style grouping for short forms.
 */
export function InsetFormGroup({ children, invalid, className, testID }: InsetFormGroupProps) {
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View
      testID={testID}
      className={cn("overflow-hidden rounded-md border bg-surface-3", invalid ? "border-negative" : "border-hairline", className)}
    >
      {rows.map((row, i) => (
        <React.Fragment key={i}>
          {i > 0 ? <View testID="inset-form-divider" className="ml-4 h-px bg-hairline-faint" /> : null}
          {row}
        </React.Fragment>
      ))}
    </View>
  );
}

export interface InsetFormRowProps {
  /** The visible label, in a fixed 112pt column. Inputs inside use it as their accessibilityLabel. */
  label: string;
  /** The value: an input, a chip button, or plain text. */
  children: React.ReactNode;
  testID?: string;
}

/** One row of an `InsetFormGroup`: min 52pt tall, 14pt side padding, label then value. */
export function InsetFormRow({ label, children, testID }: InsetFormRowProps) {
  return (
    <View testID={testID} className="min-h-[52px] flex-row items-center px-4">
      <Text className="w-32 font-body text-callout text-ink" importantForAccessibility="no" accessibilityElementsHidden>
        {label}
      </Text>
      <View className="flex-1">{children}</View>
    </View>
  );
}
