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

export interface DobSheetProps {
  visible: boolean;
  /** The date the wheels open on. */
  initial: Date;
  bounds: DobBounds;
  /** Done: the date shown and whether the athlete moved the wheels. */
  onDone: (date: Date, touched: boolean) => void;
  onClose: () => void;
}

/**
 * iOS date-of-birth sheet for the About you chip: the same bottom sheet as
 * the old wizard's picker (scrim, Done, spinner wheels), drawn here because
 * that picker is a full-width field and stays untouched. Android uses the
 * system dialog instead (see `DobChip`).
 */
export function DobSheet({ visible, initial, bounds, onDone, onClose }: DobSheetProps) {
  const tokens = useThemedTokens();
  const insets = useWindowInsets();
  const animationType = useModalAnimation("slide");
  const [draft, setDraft] = React.useState(initial);
  const [touched, setTouched] = React.useState(false);
  // Reset on each open only (`initial` is a fresh Date per render), during
  // render rather than in an effect, so the first frame of an open never
  // shows the previous open's wheels.
  const [wasVisible, setWasVisible] = React.useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setDraft(initial);
      setTouched(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType={animationType} onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: ON_MEDIA.scrim }} onAccessibilityEscape={onClose}>
        <Pressable testID="dob-sheet-backdrop" accessibilityRole="button" accessibilityLabel="Close date picker" onPress={onClose} style={{ flex: 1 }} />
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
            <PressableScale testID="dob-sheet-done" onPress={() => onDone(draft, touched)} hitSlop={8} accessibilityRole="button">
              <Text className="font-heading text-callout uppercase tracking-caps-l text-ink">Done</Text>
            </PressableScale>
          </View>
          <DateTimePicker
            value={draft}
            mode="date"
            display="spinner"
            maximumDate={bounds.maximumDate}
            minimumDate={bounds.minimumDate}
            textColor={tokens.textPrimary}
            onChange={(_e, date) => {
              setTouched(true);
              if (date) setDraft(date);
            }}
          />
        </View>
      </View>
    </Modal>
  );
}
