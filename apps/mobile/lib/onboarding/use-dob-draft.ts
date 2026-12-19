import * as React from "react";
import { AccessibilityInfo } from "react-native";
import { formatDobLong } from "@/lib/onboarding/dob";

/**
 * The iOS date-of-birth sheet's draft: what you see is what you save
 * (jits-643p.19 redesign; it replaces the settle timers of jits-643p.12,
 * .16 and .19, which made Done wait up to 5 s and still could not see the
 * wheels).
 *
 * The spinner (@react-native-community/datetimepicker 8.4.x, one native
 * UIDatePicker) reports only `sender.date` on ValueChanged, once a wheel
 * comes to rest; JS cannot read a wheel that is still turning. So the sheet
 * does not guess. It shows the newest reported date as large text above the
 * wheels (`label`), and Done commits exactly that date, at once, with no
 * wait. Done tapped while a wheel still coasts saves what the label shows,
 * which is what the athlete saw.
 *
 * - `value`, the date the picker is fed, is the date the sheet opened with
 *   and never a reported change: the Fabric view sets `picker.date` whenever
 *   the prop changes, so echoing a change back could snap a wheel that is
 *   turning again.
 * - Until the wheels report a change this open, the label shows the held
 *   date when the chip has one (`hasDate`), and otherwise nothing (`null`,
 *   the sheet's "Select date"). Done then passes `touched` false, so the
 *   chip saves nothing on a first open (and nothing for an under-18 date
 *   clamped to the cutoff): an untouched default is never saved.
 * - Each open starts afresh from `initial` (the committed date on reopen).
 * - VoiceOver hears each new date once, queued behind the wheel's own
 *   announcement (no repeat for a report of the same date).
 */
export function useDobDraft({ visible, initial, hasDate }: { visible: boolean; initial: Date; hasDate: boolean }) {
  const [value, setValue] = React.useState(initial);
  const [picked, setPicked] = React.useState<Date | null>(null);
  // Mirrors `picked` for Done, so a tap can never read a render older than the newest report.
  const pickedRef = React.useRef<Date | null>(null);
  const announced = React.useRef<string | null>(null);

  // Reset on each open, during render, so the first frame of an open never
  // shows the previous open's date (`initial` is a fresh Date per render).
  const [wasVisible, setWasVisible] = React.useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setValue(initial);
      setPicked(null);
    }
  }
  React.useEffect(() => {
    if (!visible) return;
    pickedRef.current = null;
    announced.current = null;
  }, [visible]);

  const onChange = React.useCallback((date: Date | undefined) => {
    if (!date) return;
    pickedRef.current = date;
    setPicked(date);
    const text = formatDobLong(date);
    if (text === announced.current) return;
    announced.current = text;
    AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
  }, []);

  /** The date Done commits and whether the wheels reported it this open. */
  const draft = React.useCallback((): { date: Date; touched: boolean } => {
    const current = pickedRef.current;
    return current ? { date: current, touched: true } : { date: value, touched: false };
  }, [value]);

  const shown = picked ?? (hasDate ? value : null);
  return { value, label: shown ? formatDobLong(shown) : null, onChange, draft };
}
