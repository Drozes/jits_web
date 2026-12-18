import * as React from "react";

/**
 * Done on the iOS date-of-birth sheet commits the date the wheels show or are
 * settling on (jits-643p.12). iOS's spinner reports a value only once a wheel
 * comes to rest, so a Done tapped while the year wheel still spins would
 * otherwise commit the date from before the spin (or, on a first open with no
 * change reported yet, nothing).
 *
 * What the native picker gives us (@react-native-community/datetimepicker
 * 8.4.x on iOS): the three wheels are ONE UIDatePicker. The wrapper View gets
 * one touch per gesture (not one per wheel), and `onChange` fires on
 * UIControlEventValueChanged, which iOS may send once for several wheels, or
 * more than once for one (a day the month change clamps, Jan 31 to February).
 * So touches and changes never pair up reliably: the count below is a hint,
 * never proof that the wheels stopped.
 *
 * How it decides:
 *  - Any touch on the wheels marks the value as the athlete's own pick at once
 *    (`touched`), so once the wheels have moved Done never commits an empty
 *    value, even if the settle never arrives.
 *  - `unsettled` counts touches not yet matched by a reported change (the
 *    hint). Two wheels flung one after the other are two touches, so the
 *    month settling alone does not read as settled while the year still
 *    spins (review fix, jits-643p.9).
 *  - Done with every touch matched commits at once, provided the last finger
 *    lift is at least `DOB_SETTLE_MIN_SPIN_MS` old (or the wheels were never
 *    touched). Within that window it waits as below, with the quiet window
 *    armed to open once the lift is old enough (jits-643p.9 QA): a change
 *    reported right after the lift is no proof the spin ended.
 *  - Done otherwise waits: the sheet stays open with Done busy and the wheels
 *    take no new touch (the sheet sets `pointerEvents="none"` while
 *    `settling`), so a new drag cannot race the commit. A short quiet window
 *    (`DOB_SETTLE_QUIET_MS`, restarted by each further change, so a wheel that
 *    settles a moment later still lands) commits the newest date early, but
 *    it is armed only when the hint reads settled AND the last finger lift is
 *    at least `DOB_SETTLE_MIN_SPIN_MS` old. A change that close to the lift is
 *    more likely one wheel (or a clamped day) landing while another still
 *    spins than the end of the spin, and trusting the count there is what
 *    would commit a half-spun year.
 *  - Otherwise the cap decides: `DOB_SETTLE_MAX_MS`, counted from the last
 *    finger lift (or from Done while a finger is still down), commits the
 *    newest date reported so far, so Done never hangs the sheet.
 *
 * The picker's `value` is the date the sheet opened with (`value` below), and
 * never each reported change: the Fabric view sets `picker.date` whenever the
 * `date` prop changes, so echoing a change back as the prop could snap a
 * wheel the athlete has flung again back to the reported date. The newest
 * report lives in `latest` only, which is what Done commits; the chip shows
 * the committed date, and the next open starts from it.
 *
 * Limits, accepted: a fling still turning past the cap commits the date
 * reported before it; a tap that moved nothing, a second touch on a wheel
 * still spinning (two touches, one change), or a settle reported within
 * `DOB_SETTLE_MIN_SPIN_MS` of the lift makes Done wait until the cap.
 */
export const DOB_SETTLE_QUIET_MS = 250;
export const DOB_SETTLE_MAX_MS = 2000;
/** A change reported sooner than this after the last finger lift never opens the quiet window. */
export const DOB_SETTLE_MIN_SPIN_MS = 700;

export function useDobSettle({
  visible,
  initial,
  onDone,
}: {
  visible: boolean;
  initial: Date;
  onDone: (date: Date, touched: boolean) => void;
}) {
  // The date the wheels open on, fixed for the open (see "The picker's value").
  const [value, setValue] = React.useState(initial);
  const [settling, setSettling] = React.useState(false);
  const latest = React.useRef(initial);
  const touched = React.useRef(false);
  const unsettled = React.useRef(0);
  const fingerDown = React.useRef(false);
  const liftedAt = React.useRef(0);
  const waiting = React.useRef(false);
  const quiet = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const cap = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const onDoneRef = React.useRef(onDone);
  onDoneRef.current = onDone;

  const clearTimers = React.useCallback(() => {
    if (quiet.current) clearTimeout(quiet.current);
    if (cap.current) clearTimeout(cap.current);
    quiet.current = null;
    cap.current = null;
  }, []);

  // Reset on each open, during render, so the first frame of an open never
  // shows the previous open's wheels (`initial` is a fresh Date per render).
  const [wasVisible, setWasVisible] = React.useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setValue(initial);
    setSettling(false);
  }
  React.useEffect(() => {
    clearTimers();
    waiting.current = false;
    if (!visible) return;
    latest.current = initial;
    touched.current = false;
    unsettled.current = 0;
    fingerDown.current = false;
    liftedAt.current = 0;
    // Only an open resets; `initial` changing while open must not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, clearTimers]);
  React.useEffect(() => clearTimers, [clearTimers]);

  const commit = React.useCallback(() => {
    clearTimers();
    waiting.current = false;
    setSettling(false);
    onDoneRef.current(latest.current, touched.current);
  }, [clearTimers]);

  const onChange = React.useCallback(
    (date: Date | undefined) => {
      touched.current = true;
      unsettled.current = Math.max(0, unsettled.current - 1);
      // Kept in the ref only: never fed back to the picker as `value`.
      if (date) latest.current = date;
      if (!waiting.current) return;
      if (quiet.current) clearTimeout(quiet.current);
      quiet.current = null;
      // The hint says a touched wheel is still spinning, or the change came
      // too soon after the lift to trust it: only the cap may commit.
      if (unsettled.current > 0) return;
      if (fingerDown.current || Date.now() - liftedAt.current < DOB_SETTLE_MIN_SPIN_MS) return;
      quiet.current = setTimeout(commit, DOB_SETTLE_QUIET_MS);
    },
    [commit],
  );

  const touchHandlers = React.useMemo(
    () => ({
      onTouchStart: () => {
        touched.current = true;
        fingerDown.current = true;
        unsettled.current += 1;
        if (quiet.current) clearTimeout(quiet.current);
        quiet.current = null;
      },
      onTouchEnd: () => {
        fingerDown.current = false;
        liftedAt.current = Date.now();
      },
      onTouchCancel: () => {
        fingerDown.current = false;
        liftedAt.current = Date.now();
      },
    }),
    [],
  );

  const done = React.useCallback(() => {
    if (waiting.current) return;
    const now = Date.now();
    const sinceLift = now - liftedAt.current;
    const hintSettled = unsettled.current === 0 && !fingerDown.current;
    // Settled per the hint and either never lifted (untouched) or lifted long
    // enough ago that the settle can be trusted: commit at once.
    if (hintSettled && (liftedAt.current === 0 || sinceLift >= DOB_SETTLE_MIN_SPIN_MS)) {
      commit();
      return;
    }
    const from = fingerDown.current ? now : liftedAt.current;
    const wait = from + DOB_SETTLE_MAX_MS - now;
    if (wait <= 0) {
      commit();
      return;
    }
    waiting.current = true;
    setSettling(true);
    cap.current = setTimeout(commit, wait);
    // Settled per the hint but within the minimum spin of the lift: the quiet
    // window opens once the lift is DOB_SETTLE_MIN_SPIN_MS old, so a wheel
    // still turning gets that long to report (any change in between cancels
    // it, leaving the cap, as in onChange).
    if (hintSettled) quiet.current = setTimeout(commit, DOB_SETTLE_MIN_SPIN_MS - sinceLift + DOB_SETTLE_QUIET_MS);
  }, [commit]);

  /**
   * The sheet closed without Done (backdrop, Android back, accessibility
   * escape): drop a pending commit at once, so a quiet window or the cap that
   * fires before the `visible` effect runs can never commit after a close
   * (jits-643p.9 review N2).
   */
  const cancel = React.useCallback(() => {
    clearTimers();
    waiting.current = false;
    setSettling(false);
  }, [clearTimers]);

  return { value, settling, onChange, touchHandlers, done, cancel };
}
