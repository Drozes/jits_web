import * as React from "react";
import { Platform, Text, View } from "react-native";
import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { StatePressable } from "@/components/ui/state-pressable";
import { DobSheet } from "@/components/onboarding/dob-sheet";
import { dobBounds, dobOpening, formatDobShort, presentAfterKeyboard, toYmd } from "@/lib/onboarding/dob";

export interface DobChipProps {
  /** YYYY-MM-DD, or "" when not set. */
  value: string;
  onChange: (dateOfBirth: string) => void;
  testID?: string;
}

/**
 * Date-of-birth chip for an `InsetFormRow` (About you, GK-04/05): a 36pt
 * plate-bright chip inside a 44pt tap target, mono "Mar 14, 1996". Opens the
 * iOS sheet or the Android system dialog with the old picker's rules (no date
 * past the 18th-birthday cutoff; Done without moving the wheels never commits
 * a default the athlete did not choose).
 */
/**
 * Dynamic Type cap on the chip's date (jits-643p.15): the value column is
 * what is left beside the 112pt label, so the date stops growing at 2x, the
 * chip grows taller with it (its heights are minimums), and on a narrow phone
 * the one line shrinks to fit rather than clip.
 */
export const DOB_CHIP_MAX_FONT_SCALE = 2;

export function DobChip({ value, onChange, testID }: DobChipProps) {
  const bounds = React.useMemo(() => dobBounds(), []);
  const [iosOpen, setIosOpen] = React.useState(false);
  const waiting = React.useRef(false);
  const opening = dobOpening(value, bounds);
  const formatted = formatDobShort(value);

  const present = () => {
    if (Platform.OS !== "android") {
      setIosOpen(true);
      return;
    }
    DateTimePickerAndroid.open({
      value: opening.date,
      mode: "date",
      display: "default",
      maximumDate: bounds.maximumDate,
      minimumDate: bounds.minimumDate,
      onChange: (event, date) => {
        if (event.type !== "set" || !date) return;
        if (opening.clamped && toYmd(date) === bounds.cutoffYmd) return;
        onChange(toYmd(date));
      },
    });
  };

  const done = (date: Date, touched: boolean) => {
    if (touched || (value && !opening.clamped)) onChange(toYmd(date));
    setIosOpen(false);
  };

  return (
    <>
      <StatePressable
        dim
        testID={testID}
        onPress={() => presentAfterKeyboard(present, waiting)}
        accessibilityRole="button"
        accessibilityLabel={`Date of birth, ${formatted ?? "not set"}`}
        className="min-h-[44px] items-end justify-center"
      >
        <View className="min-h-[36px] justify-center rounded-xs border border-hairline-strong bg-surface-4 px-3">
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={DOB_CHIP_MAX_FONT_SCALE}
            className={`font-mono text-callout tabular-nums ${formatted ? "text-ink" : "text-ink-3"}`}>
            {formatted ?? "Select date"}
          </Text>
        </View>
      </StatePressable>
      {/* A stored date past the 18-year cutoff opens clamped to the cutoff and
        is never kept by Done untouched, so the sheet treats it as a first
        open: an abandoned settle keeps the sheet up (jits-643p.16 review S2). */}
      {Platform.OS === "ios" ? (
        <DobSheet visible={iosOpen} initial={opening.date} bounds={bounds} hasDate={value !== "" && !opening.clamped} onDone={done} onClose={() => setIosOpen(false)} />
      ) : null}
    </>
  );
}
