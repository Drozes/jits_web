import * as React from "react";
import { Modal, Pressable, Text, View } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { PressableScale } from "@/components/ui/pressable-scale";
import { SHEET_RADIUS } from "@/components/ui/sheet";
import { Mono } from "@/components/ui/elo-system/mono";
import { useWindowInsets } from "@/lib/layout/window-insets";
import { useModalAnimation } from "@/lib/motion";
import { ON_MEDIA } from "@/lib/theme/palette";
import { useThemedTokens } from "@/lib/theme/use-theme";
import type { DobBounds } from "@/lib/onboarding/dob";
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
 * Dynamic Type cap on the sheet's date label. The longest English date
 * ("September 30, 1999") fits one line at 1x; larger text wraps at the space
 * after the month, and at the 1.6x cap the longest month still fits its line.
 * It never shrinks: `adjustsFontSizeToFit` with the headline's fixed line
 * height can collapse to 4pt on iOS (see `dobChipTextWidth`).
 */
export const DOB_LABEL_MAX_FONT_SCALE = 1.6;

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
          <View style={{ flexDirection: "row", alignItems: "center", gap: 16, paddingHorizontal: 16, paddingVertical: 8 }}>
            <Mono
              testID="dob-sheet-label"
              size="headline"
              weight="bold"
              maxFontSizeMultiplier={DOB_LABEL_MAX_FONT_SCALE}
              accessibilityLabel={`Date of birth, ${label ?? "not set"}`}
              className={label ? "flex-1 text-ink" : "flex-1 text-ink-3"}
            >
              {label ?? "Select date"}
            </Mono>
            <PressableScale testID="dob-sheet-done" onPress={done} hitSlop={8} accessibilityRole="button">
              <Text className="font-heading text-callout uppercase tracking-caps-l text-ink">Done</Text>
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
