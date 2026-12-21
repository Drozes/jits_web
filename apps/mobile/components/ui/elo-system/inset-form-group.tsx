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

/** The group's edge: 1pt `hairline` (the `border` class). */
export const INSET_GROUP_EDGE = 1;
/** A row's side padding, 14pt. Exported with the edge and the label column so a value can size itself to what is left. */
export const INSET_ROW_SIDE_PADDING = 14;
/** The fixed label column, 112pt. */
export const INSET_ROW_LABEL_WIDTH = 112;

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
   * How the label reaches VoiceOver / TalkBack. Required: it is never
   * inferred, because element types cannot be trusted on a device
   * (NativeWind's JSX interop wraps Text, TextInput and every core component).
   * "control": the one child element is the focusable control and gets
   * `accessibilityLabel = label` unless it sets its own. "value": the row is
   * one element read as "label, value" (plain text, a read-only value).
   */
  a11y: "control" | "value";
  testID?: string;
}

/**
 * Dynamic Type cap on the row label (jits-643p.15). The label column is a
 * fixed 112pt: past about 2x one word ("name", "birth") no longer fits it and
 * iOS breaks it mid-word. At the cap the label wraps at word boundaries and
 * the row grows (it is a minimum height).
 */
export const INSET_ROW_LABEL_MAX_FONT_SCALE = 2;

/** One row of an `InsetFormGroup`: min 52pt tall, 14pt side padding, label then value. */
export function InsetFormRow({ label, children, a11y, testID }: InsetFormRowProps) {
  const [first, ...rest] = React.Children.toArray(children);
  const single = a11y === "control" && rest.length === 0 && React.isValidElement<{ accessibilityLabel?: string }>(first);
  const control = single ? (first as React.ReactElement<{ accessibilityLabel?: string }>) : null;
  // A control row hides the label (the control says it); if there is no single
  // control to carry it, the label stays readable on its own.
  const hideLabel = control != null;
  return (
    <View
      testID={testID}
      accessible={a11y === "value" ? true : undefined}
      className="min-h-[52px] flex-row items-center"
      style={{ paddingHorizontal: INSET_ROW_SIDE_PADDING }}
    >
      <Text
        maxFontSizeMultiplier={INSET_ROW_LABEL_MAX_FONT_SCALE}
        style={{ width: INSET_ROW_LABEL_WIDTH }}
        className="font-body text-callout text-ink"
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
