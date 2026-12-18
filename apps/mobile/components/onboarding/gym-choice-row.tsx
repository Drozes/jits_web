import * as React from "react";
import { Text, View } from "react-native";
import { MetaTag } from "@/components/ui/elo-system/meta-tag";
import { SelectCheck, SELECTED_SURFACE } from "@/components/ui/elo-system/selection";
import { StatePressable } from "@/components/ui/state-pressable";
import { cn } from "@/lib/cn";

/** Static classes (NativeWind cannot read a built class name). */
const MIN_HEIGHT_CLASS = {
  52: "min-h-[52px]",
  56: "min-h-[56px]",
  62: "min-h-[62px]",
} as const;

export interface GymChoiceRowProps {
  label: string;
  /** A gym's city line; a gym row draws its name in DM Sans 700. */
  sub?: string | null;
  /** `NOT LISTED YET` on a draft or an unlisted gym. */
  tag?: string;
  /** Radio rows only; an action row ("Add a gym ...") leaves it undefined. */
  selected?: boolean;
  /** Leading glyph of an action row. */
  icon?: React.ReactNode;
  /** Trailing glyph of an action row (a chevron for one that opens a picker). */
  trailing?: React.ReactNode;
  /**
   * The row's minimum height in pt where a board draws it apart from the
   * default (62 with a city line, else 52): GK-L-09's invite Free agent is 56.
   */
  minHeight?: keyof typeof MIN_HEIGHT_CLASS;
  onPress: () => void;
  testID?: string;
}

/**
 * One row of GK-07's Home gym group: a radio (the picked gym, Free agent)
 * or an action (Add a gym that isn't listed). Selected is the kit selection
 * surface plus the ink check, never red. 52pt or taller.
 */
export function GymChoiceRow({ label, sub, tag, selected, icon, trailing, minHeight, onPress, testID }: GymChoiceRowProps) {
  const radio = selected !== undefined;
  const name = [label, sub, tag].filter(Boolean).join(", ");
  return (
    <StatePressable
      testID={testID}
      onPress={onPress}
      dim
      accessibilityRole={radio ? "radio" : "button"}
      accessibilityLabel={name}
      accessibilityState={radio ? { checked: selected, selected } : undefined}
      className={cn(
        "flex-row items-center gap-3 px-4 py-2",
        MIN_HEIGHT_CLASS[minHeight ?? (sub ? 62 : 52)],
        selected ? cn("border", SELECTED_SURFACE) : null,
      )}
    >
      {icon}
      <View className="flex-1 gap-0.5">
        <Text className={cn("text-callout text-ink", sub ? "font-heading" : icon ? "font-body-medium" : "font-body")}>
          {label}
        </Text>
        {sub ? <Text className="font-body text-small text-ink-3">{sub}</Text> : null}
        {tag ? <MetaTag className="mt-1">{tag}</MetaTag> : null}
      </View>
      {selected ? <SelectCheck /> : null}
      {trailing}
    </StatePressable>
  );
}
