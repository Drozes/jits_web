import * as React from "react";
import { Modal, Pressable, Text, View } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { PressableScale } from "@/components/ui/pressable-scale";
import { SHEET_RADIUS } from "@/components/ui/sheet";
import { useWindowInsets } from "@/lib/layout/window-insets";
import { useModalAnimation } from "@/lib/motion";
import { ON_MEDIA } from "@/lib/theme/palette";
import { useThemedTokens } from "@/lib/theme/use-theme";
import type { DobBounds } from "@/lib/onboarding/dob";
import { useDobSettle } from "@/lib/onboarding/use-dob-settle";

export interface DobSheetProps {
  visible: boolean;
  /** The date the wheels open on. */
  initial: Date;
  bounds: DobBounds;
  /** The chip already holds a date (false on a first open; see `useDobSettle`). */
  hasDate: boolean;
  /** Done: the date shown and whether the wheels reported a change this open. */
  onDone: (date: Date, touched: boolean) => void;
  onClose: () => void;
}

/**
 * iOS date-of-birth sheet for the About you chip: the same bottom sheet as
 * the old wizard's picker (scrim, Done, spinner wheels), drawn here because
 * that picker is a full-width field and stays untouched. Android uses the
 * system dialog instead (see `DobChip`). Done commits the date the wheels
 * show or are settling on (`useDobSettle`): while a wheel still spins it
 * waits, busy, for the settle, and never commits a date the athlete did not
 * see settle (jits-643p.16; a report that arrives after the commit, while
 * the sheet slides out, commits again, jits-643p.19). The wheels take no new
 * touch while Done waits or while the sheet slides out (`pointerEvents="none"`
 * while `settling` or not `visible`), so a new drag can neither race the
 * commit nor be saved by the late commit after it (jits-643p.19 review). The
 * picker is fed the date the sheet opened with, never each change it reports
 * (see `useDobSettle`).
 */
export function DobSheet({ visible, initial, bounds, hasDate, onDone, onClose }: DobSheetProps) {
  const tokens = useThemedTokens();
  const insets = useWindowInsets();
  const animationType = useModalAnimation("slide");
  const { value, settling, onChange, touchHandlers, done, cancel } = useDobSettle({ visible, initial, hasDate, onDone, onClose });
  // A close drops a pending Done synchronously, before the parent hides us.
  const close = React.useCallback(() => {
    cancel();
    onClose();
  }, [cancel, onClose]);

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
          <View style={{ flexDirection: "row", justifyContent: "flex-end", paddingHorizontal: 16, paddingVertical: 8 }}>
            <PressableScale
              testID="dob-sheet-done"
              onPress={done}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityState={{ busy: settling }}
            >
              <Text className={`font-heading text-callout uppercase tracking-caps-l ${settling ? "text-ink-3" : "text-ink"}`}>Done</Text>
            </PressableScale>
          </View>
          <View testID="dob-sheet-wheels" pointerEvents={settling || !visible ? "none" : "auto"} {...touchHandlers}>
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
      </View>
    </Modal>
  );
}
