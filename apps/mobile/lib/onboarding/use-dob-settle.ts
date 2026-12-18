import * as React from "react";

/**
 * Done on the iOS date-of-birth sheet commits the date the wheels show or are
 * settling on (jits-643p.12). iOS's spinner reports a value only once a wheel
 * comes to rest, so a Done tapped while the year wheel still spins would
 * otherwise commit the date from before the spin (or, on a first open with no
 * change reported yet, nothing).
 *
 * How it decides:
 *  - Any touch on the wheels marks the draft as the athlete's own pick at once
 *    (`touched`), so once the wheels have moved Done never commits an empty
 *    value, even if the settle never arrives.
 *  - Done with no touch after the last reported change commits at once.
 *  - Done while a touch has not been followed by a reported change waits: the
 *    sheet stays open with Done busy, each change restarts a short quiet
 *    window (`DOB_SETTLE_QUIET_MS`, so wheels settling a moment apart all
 *    land), and the quiet window ending commits the newest date.
 *  - A cap (`DOB_SETTLE_MAX_MS`, counted from the last finger lift, or from
 *    Done while a finger is still down) commits the newest date reported so
 *    far, so a tap that never moved a wheel never hangs the sheet.
 *
 * Limits, accepted: a fling still turning past the cap commits the date
 * reported before it; a tap on the wheels that moved nothing makes Done wait
 * until the cap.
 */
export const DOB_SETTLE_QUIET_MS = 250;
export const DOB_SETTLE_MAX_MS = 2000;

export function useDobSettle({
  visible,
  initial,
  onDone,
}: {
  visible: boolean;
  initial: Date;
  onDone: (date: Date, touched: boolean) => void;
}) {
  const [draft, setDraft] = React.useState(initial);
  const [settling, setSettling] = React.useState(false);
  const latest = React.useRef(initial);
  const touched = React.useRef(false);
  const touchSeq = React.useRef(0);
  const changeSeq = React.useRef(0);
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
    if (visible) setDraft(initial);
    setSettling(false);
  }
  React.useEffect(() => {
    clearTimers();
    waiting.current = false;
    if (!visible) return;
    latest.current = initial;
    touched.current = false;
    touchSeq.current = 0;
    changeSeq.current = 0;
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
      changeSeq.current = touchSeq.current;
      if (date) {
        latest.current = date;
        setDraft(date);
      }
      if (!waiting.current) return;
      if (quiet.current) clearTimeout(quiet.current);
      quiet.current = setTimeout(commit, DOB_SETTLE_QUIET_MS);
    },
    [commit],
  );

  const touchHandlers = React.useMemo(
    () => ({
      onTouchStart: () => {
        touched.current = true;
        fingerDown.current = true;
        touchSeq.current += 1;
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
    if (touchSeq.current <= changeSeq.current) {
      commit();
      return;
    }
    const from = fingerDown.current ? Date.now() : liftedAt.current;
    const wait = from + DOB_SETTLE_MAX_MS - Date.now();
    if (wait <= 0) {
      commit();
      return;
    }
    waiting.current = true;
    setSettling(true);
    cap.current = setTimeout(commit, wait);
  }, [commit]);

  return { draft, settling, onChange, touchHandlers, done };
}
