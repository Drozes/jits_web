import * as React from "react";
import { Platform, Text, View, useWindowDimensions } from "react-native";
import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { StatePressable } from "@/components/ui/state-pressable";
import { DobSheet } from "@/components/onboarding/dob-sheet";
import { dobBounds, dobOpening, formatDobShort, presentAfterKeyboard, toYmd } from "@/lib/onboarding/dob";
import { typeStep } from "@/lib/typography";

export interface DobChipProps {
  /** YYYY-MM-DD, or "" when not set. */
  value: string;
  onChange: (dateOfBirth: string) => void;
  testID?: string;
}

/**
 * Dynamic Type cap on the chip's date (jits-643p.15, lowered from 2 by the
 * tiny-placeholder fix): the value column is what is left beside the 112pt
 * label (201pt on a 375pt phone), and at 1.6x the widest chip text plus its
 * padding is 185pt, so it fits one line without shrinking. The chip grows
 * taller with the text (its heights are minimums).
 */
export const DOB_CHIP_MAX_FONT_SCALE = 1.6;

/** The widest chip text in mono cells: a short date is at most 12 ("Mar 14, 1996"), "Select date" is 11. */
const DOB_CHIP_CELLS = 12;
/** JetBrains Mono advances every glyph 0.6em. */
const MONO_ADVANCE_EM = 0.6;

/**
 * The chip text's minimum width at a system text scale: the widest chip text
 * at callout size, capped like the text, so the chip keeps one width whether
 * it reads "Select date" or a date. No `adjustsFontSizeToFit` here: iOS
 * re-fits a shrinking Text against its final rounded frame at draw time, and
 * with callout's fixed 18pt line height a smaller font never gets shorter,
 * so a sub-point shortfall makes every size fail and the text collapses to
 * the 4pt floor, drawn low and left in the box measured at 14pt.
 */
export function dobChipTextWidth(fontScale: number): number {
  const cell = typeStep("callout").fontSize * MONO_ADVANCE_EM;
  return Math.ceil(DOB_CHIP_CELLS * cell * Math.min(fontScale, DOB_CHIP_MAX_FONT_SCALE));
}

/**
 * Date-of-birth chip for an `InsetFormRow` (About you, GK-04/05): a 36pt
 * plate-bright chip inside a 44pt tap target, mono "Mar 14, 1996". Opens the
 * iOS sheet or the Android system dialog with the old picker's rules (no date
 * past the 18th-birthday cutoff; Done without moving the wheels never commits
 * a default the athlete did not choose).
 */
export function DobChip({ value, onChange, testID }: DobChipProps) {
  const bounds = React.useMemo(() => dobBounds(), []);
  const [iosOpen, setIosOpen] = React.useState(false);
  const waiting = React.useRef(false);
  const opening = dobOpening(value, bounds);
  const formatted = formatDobShort(value);
  const { fontScale } = useWindowDimensions();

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
            maxFontSizeMultiplier={DOB_CHIP_MAX_FONT_SCALE}
            style={{ minWidth: dobChipTextWidth(fontScale) }}
            className={`text-center font-mono text-callout tabular-nums ${formatted ? "text-ink" : "text-ink-3"}`}>
            {formatted ?? "Select date"}
          </Text>
        </View>
      </StatePressable>
      {/* A stored date past the 18-year cutoff opens clamped to the cutoff and
        is never kept by Done untouched, so the sheet treats it as a first
        open: its label reads "Select date" until the wheels report a date. */}
      {Platform.OS === "ios" ? (
        <DobSheet visible={iosOpen} initial={opening.date} bounds={bounds} hasDate={value !== "" && !opening.clamped} onDone={done} onClose={() => setIosOpen(false)} />
      ) : null}
    </>
  );
}
