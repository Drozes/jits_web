import * as React from "react";
import { Keyboard, Modal, Platform, Pressable, Text, View } from "react-native";
import { StatePressable } from "@/components/ui/state-pressable";
import { PressableScale } from "@/components/ui/pressable-scale";
import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { useWindowInsets } from "@/lib/layout/window-insets";
import { MIN_AGE, minAgeCutoffYmd } from "@jits/shared/utils";
import { isDateOfBirthAccepted } from "@/lib/profile-setup/validation";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { ON_MEDIA } from "@/lib/theme/palette";
import { useModalAnimation } from "@/lib/motion";
import { SHEET_RADIUS } from "@/components/ui/sheet";
import { EloField } from "./elo-form-field";

/** The picker's helper and its under-age error. */
export const MIN_AGE_PICKER_COPY = `You must be at least ${MIN_AGE} to compete.`;

/** Present anyway if `keyboardDidHide` never arrives (hardware keyboard, Android). */
export const KEYBOARD_HIDE_FALLBACK_MS = 400;

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** Local date -> YYYY-MM-DD (avoids the UTC shift of toISOString). */
function toYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** YYYY-MM-DD -> local noon Date (noon dodges DST edge cases). */
function fromYmd(value: string): Date | null {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const d = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    12,
  );
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatDob(value: string): string | null {
  const d = fromYmd(value);
  if (!d) return null;
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

interface DateOfBirthPickerProps {
  value: string;
  onChange: (dateOfBirth: string) => void;
  /**
   * Edit Profile only: the athlete's saved date of birth. While `value` is
   * still this date it shows no under-age error, even under 18 (athletes who
   * joined under the old 16 minimum are grandfathered); a different date is
   * checked against `MIN_AGE`. The picker's maximum date stays the 18 cutoff
   * either way, so no other under-18 date can be picked.
   */
  storedDob?: string | null;
}

export function DateOfBirthPicker({ value, onChange, storedDob = null }: DateOfBirthPickerProps) {
  const tokens = useThemedTokens();
  const insets = useWindowInsets();
  const animationType = useModalAnimation("slide");
  const [iosOpen, setIosOpen] = React.useState(false);
  // Track whether the user actually moved the iOS spinner; without this, tapping
  // "Done" without scrolling would silently commit the default (the MIN_AGE cutoff).
  const [touched, setTouched] = React.useState(false);

  const now = new Date();
  // Under MIN_AGE (18) cannot be selected; default the picker to the 18th
  // birthday cutoff. The cutoff follows the UTC date, like the server's age
  // check, so a date the picker allows is never one the server calls
  // underage; on 29 February it is the 28th (`minAgeCutoffYmd`).
  const cutoffYmd = React.useMemo(
    () => minAgeCutoffYmd(now),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const maximumDate = React.useMemo(() => {
    const [y, m, d] = cutoffYmd.split("-").map(Number);
    return new Date(y, m - 1, d);
  }, [cutoffYmd]);
  const minimumDate = React.useMemo(
    () => new Date(now.getFullYear() - 100, now.getMonth(), now.getDate()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // A value later than the cutoff (a grandfathered under-18 date of birth in
  // Edit Profile) opens the picker on the cutoff instead: the native pickers
  // are never handed a value past their maximumDate, and maximumDate stays
  // the cutoff, so a different under-18 date cannot be picked. That clamped
  // opening date is never committed unless the athlete moves off it (iOS:
  // `touched`; Android: a "set" that returns the cutoff is ignored), so
  // opening the picker and confirming keeps the stored date rather than
  // replacing it with a false one. YYYY-MM-DD compares as a string.
  const parsed = fromYmd(value);
  const clamped = parsed !== null && value > cutoffYmd;
  const selectedDate = parsed === null || clamped ? maximumDate : parsed;
  // iOS draft: the spinner emits continuously, commit on "Done".
  const [draft, setDraft] = React.useState<Date>(selectedDate);

  const commit = (date: Date) => onChange(toYmd(date));

  const openAndroid = () => {
    DateTimePickerAndroid.open({
      value: selectedDate,
      mode: "date",
      display: "default",
      maximumDate,
      minimumDate,
      onChange: (event: DateTimePickerEvent, date?: Date) => {
        if (event.type !== "set" || !date) return;
        // OK on the clamped opening date (the cutoff) is not a pick: keep
        // the stored date. Android cannot report whether the athlete moved.
        if (clamped && toYmd(date) === cutoffYmd) return;
        commit(date);
      },
    });
  };

  const present = () => {
    if (Platform.OS === "android") {
      openAndroid();
      return;
    }
    setDraft(selectedDate);
    setTouched(false);
    setIosOpen(true);
  };

  // One tap opens the picker even while a text field above has the keyboard
  // up (jits-6mk1.4 review d): dismiss it first, and present once it is gone
  // (iOS would otherwise drop the sheet presented mid keyboard animation).
  // Set while a tap waits for the keyboard to hide: a second tap in that
  // window adds no second listener or timer, so the picker opens once.
  const presentingRef = React.useRef(false);
  const open = () => {
    if (presentingRef.current) return;
    if (!Keyboard.isVisible()) {
      Keyboard.dismiss();
      present();
      return;
    }
    presentingRef.current = true;
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      presentingRef.current = false;
      sub.remove();
      clearTimeout(fallback);
      present();
    };
    const sub = Keyboard.addListener("keyboardDidHide", go);
    const fallback = setTimeout(go, KEYBOARD_HIDE_FALLBACK_MS);
    Keyboard.dismiss();
  };

  const confirmIos = () => {
    // Only commit if the user interacted (or is editing an existing value), so a
    // new user cannot tap "Done" through to an unintended default date. A
    // clamped value is not shown as itself, so it needs a real pick too.
    if (touched || (value && !clamped)) commit(draft);
    setIosOpen(false);
  };

  const formatted = formatDob(value);
  const hasUnderageError = Boolean(value && !isDateOfBirthAccepted(value, storedDob));
  const errorMsg = hasUnderageError ? MIN_AGE_PICKER_COPY : null;
  const helper = !value ? MIN_AGE_PICKER_COPY : undefined;

  return (
    <EloField label="Date of Birth" helper={helper} error={errorMsg}>
      <StatePressable dim onPress={open} accessibilityRole="button">
        <View className="bg-surface-3 border border-hairline-strong rounded-xs h-12 px-4 flex-row items-center">
          <Text
            className={`text-callout font-body flex-1 ${formatted ? "text-ink" : "text-ink-3"}`}
            numberOfLines={1}
          >
            {formatted ?? "Select your date of birth"}
          </Text>
        </View>
      </StatePressable>

      {Platform.OS === "ios" && (
        <Modal
          visible={iosOpen}
          transparent
          animationType={animationType}
          onRequestClose={() => setIosOpen(false)}
          statusBarTranslucent
        >
          <View
            style={{ flex: 1, justifyContent: "flex-end", backgroundColor: ON_MEDIA.scrim }}
            onAccessibilityEscape={() => setIosOpen(false)}
          >
            {/* The scrim above the sheet closes it; a sibling of the sheet so
                VoiceOver still reaches Done and the date wheels. */}
            <Pressable
              testID="dob-picker-backdrop"
              accessibilityRole="button"
              accessibilityLabel="Close date picker"
              onPress={() => setIosOpen(false)}
              style={{ flex: 1 }}
            />
            <View
              testID="dob-picker-sheet"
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
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "flex-end",
                  paddingHorizontal: 16,
                  paddingVertical: 8,
                }}
              >
                <PressableScale onPress={confirmIos} hitSlop={8} accessibilityRole="button">
                  <Text className="font-heading text-callout text-cta uppercase tracking-caps-l">
                    Done
                  </Text>
                </PressableScale>
              </View>
              <DateTimePicker
                value={draft}
                mode="date"
                display="spinner"
                maximumDate={maximumDate}
                minimumDate={minimumDate}
                textColor={tokens.textPrimary}
                onChange={(_event, date) => {
                  setTouched(true);
                  if (date) setDraft(date);
                }}
              />
            </View>
          </View>
        </Modal>
      )}
    </EloField>
  );
}
