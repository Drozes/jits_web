import * as React from "react";
import { Platform, Text, View, useWindowDimensions } from "react-native";
import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { StatePressable } from "@/components/ui/state-pressable";
import { DobSheet } from "@/components/onboarding/dob-sheet";
import { dobBounds, dobOpening, formatDobShort, presentAfterKeyboard, toYmd } from "@/lib/onboarding/dob";
import { STEP_SIDE_PADDING } from "@/components/onboarding/step-screen";
import { INSET_GROUP_EDGE, INSET_ROW_LABEL_WIDTH, INSET_ROW_SIDE_PADDING } from "@/components/ui/elo-system/inset-form-group";
import { typeStep } from "@/lib/typography";

export interface DobChipProps {
  /** YYYY-MM-DD, or "" when not set. */
  value: string;
  onChange: (dateOfBirth: string) => void;
  testID?: string;
}

/**
 * Dynamic Type cap on the chip's date (jits-643p.15, lowered from 2 by the
 * tiny-placeholder fix). The value column is what is left beside the 112pt
 * label (201pt on a 375pt phone), and at 1.6x the widest chip text plus its
 * padding is 185pt, so it fits one line without shrinking. Narrower windows
 * cap lower (see `dobChipFontScaleCap`). The chip grows taller with the text
 * (its heights are minimums).
 */
export const DOB_CHIP_MAX_FONT_SCALE = 1.6;

/** The widest chip text in mono cells: a short date is at most 12 ("Mar 14, 1996"), "Select date" is 11. */
const DOB_CHIP_CELLS = 12;
/** JetBrains Mono advances every glyph 0.6em. */
const MONO_ADVANCE_EM = 0.6;
/** The chip's side padding, 10.5pt. */
const DOB_CHIP_PADDING = 10.5;
/** The chip's edge, 1pt (the `border` class). */
const DOB_CHIP_EDGE = 1;
/** Everything around the chip's text: its padding and edges, both sides (23pt). */
const DOB_CHIP_CHROME = 2 * (DOB_CHIP_PADDING + DOB_CHIP_EDGE);

/**
 * The window width the About you row spends beside the chip (174pt): the step
 * body's padding, the group's edges and the row's padding (both sides), and
 * the 112pt label column.
 */
export const DOB_ROW_CHROME =
  2 * STEP_SIDE_PADDING + 2 * INSET_GROUP_EDGE + 2 * INSET_ROW_SIDE_PADDING + INSET_ROW_LABEL_WIDTH;

/** The widest chip text at 1x: 12 cells of callout (100.8pt). */
const DOB_CHIP_TEXT_AT_1X = DOB_CHIP_CELLS * typeStep("callout").fontSize * MONO_ADVANCE_EM;

/**
 * The chip's Dynamic Type cap for a window width (review fix, jits-643p.19).
 * `DOB_CHIP_MAX_FONT_SCALE` holds where the value column has room (375pt and
 * up); a narrower window (320pt, a mini with Display Zoom, an Android phone at
 * a larger Display size) caps lower, so the chip's minimum width never spills
 * left over the label. Rounded down to hundredths so the rounded-up width
 * still fits the whole points left. Never below 1: `maxFontSizeMultiplier`
 * ignores values under 1, and every supported window fits the chip at 1x
 * (it needs 298pt).
 */
export function dobChipFontScaleCap(windowWidth: number): number {
  const column = Math.floor(windowWidth - DOB_ROW_CHROME - DOB_CHIP_CHROME);
  const fit = Math.floor((column / DOB_CHIP_TEXT_AT_1X) * 100) / 100;
  return Math.max(1, Math.min(DOB_CHIP_MAX_FONT_SCALE, fit));
}

/**
 * The chip text's minimum width at a system text scale and window width: the
 * widest chip text at callout size, capped like the text, so the chip keeps
 * one width whether it reads "Select date" or a date. No
 * `adjustsFontSizeToFit` here: iOS re-fits a shrinking Text against its final
 * rounded frame at draw time, and with callout's fixed 18pt line height a
 * smaller font never gets shorter, so a sub-point shortfall makes every size
 * fail and the text collapses to the 4pt floor, drawn low and left in the box
 * measured at 14pt.
 */
export function dobChipTextWidth(fontScale: number, windowWidth: number): number {
  const scale = Math.min(fontScale, dobChipFontScaleCap(windowWidth));
  // The epsilon keeps a float product like 126.00000000000001 from rounding up a point.
  return Math.ceil(DOB_CHIP_TEXT_AT_1X * scale - 1e-6);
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
  const { fontScale, width } = useWindowDimensions();
  const cap = dobChipFontScaleCap(width);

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
        <View
          className="min-h-[36px] justify-center rounded-xs border border-hairline-strong bg-surface-4"
          style={{ paddingHorizontal: DOB_CHIP_PADDING }}
        >
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={cap}
            style={{ minWidth: dobChipTextWidth(fontScale, width) }}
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
