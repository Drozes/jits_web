import * as React from "react";
import { Text, View } from "react-native";
import { cn } from "@/lib/cn";
import { isControlElement } from "@/lib/a11y/is-control-element";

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
  /** The visible label, in a fixed 112pt column. */
  label: string;
  /** The value: an input, a chip button, or plain text. */
  children: React.ReactNode;
  /**
   * How the label reaches VoiceOver / TalkBack. Callers should pass it.
   * "control": the one child element is the focusable control and gets
   * `accessibilityLabel = label` unless it sets its own. "value": the row is
   * one element read as "label, value" (plain text, a read-only value).
   * Unset: "control" only when a child is clearly a control (a TextInput, or
   * it has onPress, onChangeText or an interactive role), otherwise "value".
   * Never inferred from `type === Text`: on a device NativeWind wraps Text.
   */
  a11y?: "control" | "value";
  testID?: string;
}

/** One row of an `InsetFormGroup`: min 52pt tall, 14pt side padding, label then value. */
export function InsetFormRow({ label, children, a11y, testID }: InsetFormRowProps) {
  const mode = a11y ?? (React.Children.toArray(children).some(isControlElement) ? "control" : "value");
  const [first, ...rest] = React.Children.toArray(children);
  const single = mode === "control" && rest.length === 0 && React.isValidElement<{ accessibilityLabel?: string }>(first);
  const control = single ? (first as React.ReactElement<{ accessibilityLabel?: string }>) : null;
  // A control row hides the label (the control says it); if there is no single
  // control to carry it, the label stays readable on its own.
  const hideLabel = control != null;
  return (
    <View
      testID={testID}
      accessible={mode === "value" ? true : undefined}
      className="min-h-[52px] flex-row items-center px-4"
    >
      <Text
        className="w-32 font-body text-callout text-ink"
        importantForAccessibility={hideLabel ? "no" : undefined}
        accessibilityElementsHidden={hideLabel || undefined}
      >
        {label}
      </Text>
      <View className="flex-1">
        {control ? React.cloneElement(control, { accessibilityLabel: control.props.accessibilityLabel ?? label }) : children}
      </View>
    </View>
  );
}
