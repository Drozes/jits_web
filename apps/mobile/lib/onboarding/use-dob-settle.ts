import * as React from "react";
import { AccessibilityInfo } from "react-native";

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
 *  - Only a reported change makes the value the athlete's own pick (`changed`,
 *    the `touched` Done passes on). A touch alone never does: a wheel still
 *    spinning has reported nothing, and the date it would commit is the one
 *    from before the spin (on a first open, the 18-year cutoff the sheet
 *    opens on; jits-643p.16).
 *  - `reportedSinceTouch` says whether a change has come in since the last
 *    touch began. While it is false, a touched wheel may still be spinning,
 *    so the date in hand was not seen to settle.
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
 *  - Otherwise the caps decide, both counted from the last finger lift (or
 *    from Done while a finger is still down). At `DOB_SETTLE_MAX_MS` Done
 *    commits the newest date reported, but only when the hint reads settled
 *    and a change came in since the last touch. If a touched wheel has
 *    reported nothing yet (or the count says one still spins), it keeps
 *    waiting for the settle, which commits through the quiet window as above
 *    (jits-643p.16: a hard fling spins for 2.5 to 4 s on iOS, and iOS reports
 *    nothing until the wheels stop).
 *  - At `DOB_SETTLE_HARD_MS` it stops waiting. With a change reported since
 *    the last touch it commits the newest one (the count is only a hint).
 *    With none, it never commits the stale date: the sheet gives up the wait
 *    (`abandon`). When the chip already holds a date (`hasDate`), the sheet
 *    closes and keeps it; on a first open (no date yet) the sheet stays open
 *    with Done enabled again and the chip unset, so the athlete can retry,
 *    and VoiceOver hears `DOB_NOT_SAVED_ANNOUNCEMENT` (the busy Done going
 *    idle is otherwise silent; jits-643p.16 review N4).
 *  - Whenever the hard cap decides (a commit or `abandon`), the touches so far
 *    count as resolved (`unsettled` back to 0), and a touch that starts more
 *    than `DOB_SETTLE_HARD_MS` after the last lift starts the count afresh: a
 *    tap that moved nothing, long ago, never makes a later spin wait for the
 *    hard cap (jits-643p.16 review S3).
 *  - Done tapped once the last lift is older than `DOB_SETTLE_HARD_MS` with
 *    nothing reported since the touch (a tap that moved nothing) commits the
 *    date the wheels show, with `touched` only if a change was reported this
 *    open, so the chip's own rule keeps an untouched default from being saved.
 *
 * After a commit, a later report still counts (jits-643p.19). iOS can report
 * a hard fling's rest in two steps: a row short of the final one first, then
 * the final row once the wheel has crept onto it. A Done that commits on the
 * first report would save the year before the one the wheel shows. So the
 * hook keeps listening once it has committed, for as long as the picker is
 * mounted (the sheet's slide-out included): a report that differs from the
 * committed date commits again, through the same `onDone`, so the chip
 * always ends on the date the wheels rest on. Only a close without Done
 * (`cancel`), a new touch on the wheels, or the next open stops it. A touch
 * after the commit is a new gesture, not the fling settling: the sheet makes
 * the closing wheels inert (`pointerEvents="none"` once not `visible`), and
 * should a touch still land, it ends the correction, so a report that
 * follows a new touch is never saved (jits-643p.19 review). The quiet window
 * is long enough (`DOB_SETTLE_QUIET_MS`) that the second report usually
 * lands before the first commit; the late commit covers the rest.
 *
 * The picker's `value` is the date the sheet opened with (`value` below), and
 * never each reported change: the Fabric view sets `picker.date` whenever the
 * `date` prop changes, so echoing a change back as the prop could snap a
 * wheel the athlete has flung again back to the reported date. The newest
 * report lives in `latest` only, which is what Done commits; the chip shows
 * the committed date, and the next open starts from it.
 *
 * Limits, accepted: a fling still turning past the hard cap is given up on
 * (the chip keeps what it had); a tap that moved nothing makes Done wait
 * until the hard cap when the next touch follows it within that cap; a second touch on a wheel still spinning (two touches,
 * one change) makes Done wait until the hard cap, then commit the newest
 * report; a settle reported within `DOB_SETTLE_MIN_SPIN_MS` of the lift makes
 * Done wait until the first cap; a final row reported only after the sheet
 * has finished closing (the picker gone) is lost, and a rest iOS never
 * reports at all cannot be seen from JS (jits-643p.19: the real-device AB-05
 * check decides whether either happens).
 */
/**
 * Quiet after the newest report before a waiting Done commits. 400 ms, not
 * 250: a hard fling can report a row short of its rest and the final row a
 * moment later (jits-643p.19); a report after the commit still corrects it.
 */
export const DOB_SETTLE_QUIET_MS = 400;
export const DOB_SETTLE_MAX_MS = 2000;
/** Past this, counted from the last lift, Done stops waiting for a wheel that has reported nothing. */
export const DOB_SETTLE_HARD_MS = 5000;
/** A change reported sooner than this after the last finger lift never opens the quiet window. */
export const DOB_SETTLE_MIN_SPIN_MS = 700;
/** Read by VoiceOver when a first open's wait is given up and the sheet stays open. */
export const DOB_NOT_SAVED_ANNOUNCEMENT = "Date not saved. Pick your date of birth, then tap Done.";

export function useDobSettle({
  visible,
  initial,
  hasDate,
  onDone,
  onClose,
}: {
  visible: boolean;
  initial: Date;
  /** The chip already holds a committed date (false on a first open). */
  hasDate: boolean;
  /** `touched`: the wheels reported a change during this open. */
  onDone: (date: Date, touched: boolean) => void;
  /** Closes the sheet without a commit (a wait given up while the chip holds a date). */
  onClose: () => void;
}) {
  // The date the wheels open on, fixed for the open (see "The picker's value").
  const [value, setValue] = React.useState(initial);
  const [settling, setSettling] = React.useState(false);
  const latest = React.useRef(initial);
  const changed = React.useRef(false);
  const reportedSinceTouch = React.useRef(true);
  const unsettled = React.useRef(0);
  const fingerDown = React.useRef(false);
  const liftedAt = React.useRef(0);
  const waiting = React.useRef(false);
  // The date this open committed, while later reports may still correct it.
  const committed = React.useRef<Date | null>(null);
  const quiet = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const cap = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const onDoneRef = React.useRef(onDone);
  onDoneRef.current = onDone;
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;
  const hasDateRef = React.useRef(hasDate);
  hasDateRef.current = hasDate;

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
    committed.current = null;
    latest.current = initial;
    changed.current = false;
    reportedSinceTouch.current = true;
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
    committed.current = latest.current;
    onDoneRef.current(latest.current, changed.current);
  }, [clearTimers]);

  // The hard cap with nothing reported since the last touch: never commit
  // the stale date. A held date stays and the sheet closes; on a first open
  // the sheet stays up with Done enabled again (jits-643p.16) and says so.
  // Either way the touches so far count as resolved (review S3), so a retry
  // is never held to the hard cap by a touch that will never report.
  const abandon = React.useCallback(() => {
    clearTimers();
    waiting.current = false;
    unsettled.current = 0;
    setSettling(false);
    if (hasDateRef.current) onCloseRef.current();
    else AccessibilityInfo.announceForAccessibility(DOB_NOT_SAVED_ANNOUNCEMENT);
  }, [clearTimers]);

  // The hard cap: commit only a date reported since the last touch. A commit
  // here also treats the touches so far as resolved (review S3).
  const hardCap = React.useCallback(() => {
    if (!reportedSinceTouch.current) {
      abandon();
      return;
    }
    unsettled.current = 0;
    commit();
  }, [commit, abandon]);

  const onChange = React.useCallback(
    (date: Date | undefined) => {
      changed.current = true;
      reportedSinceTouch.current = true;
      unsettled.current = Math.max(0, unsettled.current - 1);
      // Kept in the ref only: never fed back to the picker as `value`.
      if (date) latest.current = date;
      // Done already committed: the wheels moved on after it (a fling's
      // final row reported after the commit, jits-643p.19), so the date
      // they now rest on is the one to keep.
      if (committed.current && !waiting.current) {
        if (date && date.getTime() !== committed.current.getTime()) {
          committed.current = date;
          onDoneRef.current(date, true);
        }
        return;
      }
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
        // A new gesture after Done committed: later reports belong to it, not
        // to the fling's rest, so the late commit stops (jits-643p.19 review).
        committed.current = null;
        // A touch more than the hard cap after the last lift: whatever the
        // earlier touches were (a tap that moved nothing), they are over.
        if (liftedAt.current !== 0 && Date.now() - liftedAt.current > DOB_SETTLE_HARD_MS) unsettled.current = 0;
        reportedSinceTouch.current = false;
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
    const hardWait = from + DOB_SETTLE_HARD_MS - now;
    // A wheel may still be spinning: a touched wheel has reported nothing
    // since its touch, or the count says one has not settled.
    const stale = () => !reportedSinceTouch.current || unsettled.current > 0;
    if (hardWait <= 0) {
      // Quiet for longer than any spin: what the wheels show is settled
      // (a tap that moved nothing commits the date with `touched` false
      // unless an earlier change was reported). The hard cap decides, so the
      // touches so far count as resolved (review S3).
      unsettled.current = 0;
      commit();
      return;
    }
    if (wait <= 0 && !stale()) {
      commit();
      return;
    }
    waiting.current = true;
    setSettling(true);
    // The first cap commits only a date seen to settle; else wait for the
    // settle (onChange's quiet window) up to the hard cap.
    const softCap = () => {
      if (!stale()) commit();
      else cap.current = setTimeout(hardCap, Math.max(0, from + DOB_SETTLE_HARD_MS - Date.now()));
    };
    if (wait <= 0) cap.current = setTimeout(hardCap, hardWait);
    else cap.current = setTimeout(softCap, wait);
    // Settled per the hint but within the minimum spin of the lift: the quiet
    // window opens once the lift is DOB_SETTLE_MIN_SPIN_MS old, so a wheel
    // still turning gets that long to report (any change in between cancels
    // it, leaving the cap, as in onChange).
    if (hintSettled) quiet.current = setTimeout(commit, DOB_SETTLE_MIN_SPIN_MS - sinceLift + DOB_SETTLE_QUIET_MS);
  }, [commit, hardCap]);

  /**
   * The sheet closed without Done (backdrop, Android back, accessibility
   * escape): drop a pending commit at once, so a quiet window or the cap that
   * fires before the `visible` effect runs can never commit after a close
   * (jits-643p.9 review N2).
   */
  const cancel = React.useCallback(() => {
    clearTimers();
    waiting.current = false;
    committed.current = null;
    setSettling(false);
  }, [clearTimers]);

  return { value, settling, onChange, touchHandlers, done, cancel };
}
