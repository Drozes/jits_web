import * as React from "react";
import { Modal, Pressable, Text, View, useWindowDimensions } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { PressableScale } from "@/components/ui/pressable-scale";
import { SHEET_RADIUS } from "@/components/ui/sheet";
import { Mono } from "@/components/ui/elo-system/mono";
import { useWindowInsets } from "@/lib/layout/window-insets";
import { useModalAnimation } from "@/lib/motion";
import { ON_MEDIA } from "@/lib/theme/palette";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { formatDobLong, type DobBounds } from "@/lib/onboarding/dob";
import { TRACKING, typeStep } from "@/lib/typography";
import { useDobDraft } from "@/lib/onboarding/use-dob-draft";

export interface DobSheetProps {
  /** The parent must set this false after onDone or onClose: the sheet stops listening to the wheels until it opens again. */
  visible: boolean;
  /** The date the wheels open on. */
  initial: Date;
  bounds: DobBounds;
  /** The chip already holds a date Done may keep untouched (false on a first open or a clamped date). */
  hasDate: boolean;
  /** Done: the date the label shows and whether the wheels reported it this open. */
  onDone: (date: Date, touched: boolean) => void;
  onClose: () => void;
}

/**
 * Dynamic Type cap on the sheet's date label. It never shrinks:
 * `adjustsFontSizeToFit` with the headline's fixed line height can collapse
 * to 4pt on iOS (see `dobChipTextWidth`). The longest English date
 * ("September 30, 1999", 18 mono cells) fits one line at 1x on a 375pt phone;
 * larger text (or a narrower phone) wraps it at a space. At the 1.6x cap, with
 * Done capped too (`DOB_DONE_MAX_FONT_SCALE`), the longest month ("September",
 * 207pt) still fits its line on a 375pt phone; it would not fit if Done grew
 * with the system text, which squeezed the label until "September" broke
 * mid-word at AX5 (review fix, jits-643p.19).
 */
export const DOB_LABEL_MAX_FONT_SCALE = 1.6;

/** Dynamic Type cap on Done, so at the largest sizes it never squeezes the label (see above). */
export const DOB_DONE_MAX_FONT_SCALE = 1.6;

/** The label row's side padding and the gap between the label and Done. */
const ROW_PADDING = 16;
const ROW_GAP = 16;
/** JetBrains Mono advances every glyph 0.6em. */
const MONO_ADVANCE_EM = 0.6;
/**
 * An upper bound on Done's width at 1x: four DM Sans Bold capitals (each under
 * 0.8em of callout) plus `tracking-caps-l` after each. iOS scales the tracking
 * with the font. Erring wide only ever reserves a second line that is not needed.
 */
const DONE_WIDTH_AT_1X = 4 * (0.8 * typeStep("callout").fontSize + TRACKING["caps-l"]);

let longestLabelCells: number | null = null;
/** The longest long-form date in the athlete's locale, in characters (18 in English: "September 28, 1999"). */
function longestDobLabelCells(): number {
  if (longestLabelCells == null) {
    longestLabelCells = Math.max(...Array.from({ length: 12 }, (_, m) => formatDobLong(new Date(1999, m, 28, 12)).length));
  }
  return longestLabelCells;
}

/**
 * The label's minimum height (review nit, jits-643p.19): two headline lines
 * when the longest date in the athlete's locale could wrap beside Done at this
 * text scale and window width, so the header keeps one height while the
 * wheels spin through dates that wrap and dates that do not. Undefined when
 * every date fits one line. Line height scales with the text, as the font does.
 */
export function dobLabelMinHeight(windowWidth: number, fontScale: number): number | undefined {
  const label = Math.min(fontScale, DOB_LABEL_MAX_FONT_SCALE);
  const done = Math.min(fontScale, DOB_DONE_MAX_FONT_SCALE);
  const headline = typeStep("headline");
  const longest = longestDobLabelCells() * headline.fontSize * MONO_ADVANCE_EM * label;
  const column = windowWidth - 2 * ROW_PADDING - ROW_GAP - DONE_WIDTH_AT_1X * done;
  return longest > column ? Math.ceil(2 * headline.lineHeight * label) : undefined;
}

/**
 * iOS date-of-birth sheet for the About you chip: the same bottom sheet as
 * the old wizard's picker (scrim, Done, spinner wheels), drawn here because
 * that picker is a full-width field and stays untouched. Android uses the
 * system dialog instead (see `DobChip`). What you see is what you save
 * (jits-643p.19 redesign): the date the wheels last reported sits above them
 * as large text, and Done commits exactly that date and closes at once, even
 * while a wheel still coasts (see `useDobDraft`).
 * Done and every close path stop listening to the wheels at once, because the
 * Modal keeps them mounted through its slide-out.
 */
export function DobSheet({ visible, initial, bounds, hasDate, onDone, onClose }: DobSheetProps) {
  const tokens = useThemedTokens();
  const insets = useWindowInsets();
  const animationType = useModalAnimation("slide");
  const { width, fontScale } = useWindowDimensions();
  const labelMinHeight = dobLabelMinHeight(width, fontScale);
  const { value, label, onChange, draft, markClosing } = useDobDraft({ visible, initial, hasDate });
  const done = () => {
    markClosing();
    const { date, touched } = draft();
    onDone(date, touched);
  };
  const close = () => {
    markClosing();
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType={animationType} onRequestClose={close} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: ON_MEDIA.scrim }} onAccessibilityEscape={close}>
        <Pressable testID="dob-sheet-backdrop" accessibilityRole="button" accessibilityLabel="Close date picker" onPress={close} style={{ flex: 1 }} />
        <View
          testID="dob-sheet"
          style={{
            backgroundColor: tokens.bgSecondary,
            borderTopLeftRadius: SHEET_RADIUS,
            borderTopRightRadius: SHEET_RADIUS,
            borderTopWidth: 1,
            borderTopColor: tokens.borderHairline,
            paddingTop: 8,
            paddingBottom: insets.bottom || 16,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: ROW_GAP, paddingHorizontal: ROW_PADDING, paddingVertical: 8 }}>
            <Mono
              testID="dob-sheet-label"
              size="headline"
              weight="bold"
              maxFontSizeMultiplier={DOB_LABEL_MAX_FONT_SCALE}
              style={labelMinHeight ? { minHeight: labelMinHeight } : undefined}
              accessibilityLabel={`Date of birth, ${label ?? "not set"}`}
              className={label ? "flex-1 text-ink" : "flex-1 text-ink-3"}
            >
              {label ?? "Select date"}
            </Mono>
            <PressableScale testID="dob-sheet-done" onPress={done} hitSlop={8} accessibilityRole="button">
              <Text maxFontSizeMultiplier={DOB_DONE_MAX_FONT_SCALE} className="font-heading text-callout uppercase tracking-caps-l text-ink">
                Done
              </Text>
            </PressableScale>
          </View>
          <DateTimePicker
            value={value}
            mode="date"
            display="spinner"
            maximumDate={bounds.maximumDate}
            minimumDate={bounds.minimumDate}
            textColor={tokens.textPrimary}
            onChange={(_e, date) => onChange(date)}
          />
        </View>
      </View>
    </Modal>
  );
}
