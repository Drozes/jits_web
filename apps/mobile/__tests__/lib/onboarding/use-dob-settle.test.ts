/**
 * useDobSettle's touch count after the hard cap (jits-643p.16 review S3) and
 * the first-open "not saved" announcement (review N4), driven on the hook
 * directly with fake timers.
 *
 * S3: a touch that never reports a change (a tap that moved nothing) used to
 * stay in `unsettled` for the rest of the open, so every later Done waited
 * for the hard cap. Now the count resets when the hard cap decides (commit
 * or abandon), and a touch that starts more than DOB_SETTLE_HARD_MS after
 * the last lift starts it afresh.
 *
 * Source: apps/mobile/lib/onboarding/use-dob-settle.ts
 */
import { AccessibilityInfo } from "react-native";
import { act, renderHook } from "@testing-library/react-native";
import {
  DOB_NOT_SAVED_ANNOUNCEMENT,
  DOB_SETTLE_HARD_MS,
  DOB_SETTLE_MAX_MS,
  useDobSettle,
} from "@/lib/onboarding/use-dob-settle";

const opening = new Date(2008, 11, 18, 12);
const settled = new Date(1990, 5, 2, 12);
const later = new Date(1985, 0, 9, 12);

let announce: jest.SpyInstance;

beforeEach(() => {
  jest.useFakeTimers();
  announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
});
afterEach(() => {
  announce.mockRestore();
  jest.useRealTimers();
});

function setup(hasDate = false) {
  const onDone = jest.fn();
  const onClose = jest.fn();
  const view = renderHook(() => useDobSettle({ visible: true, initial: opening, hasDate, onDone, onClose }));
  const h = () => view.result.current;
  const tap = () =>
    act(() => {
      h().touchHandlers.onTouchStart();
      h().touchHandlers.onTouchEnd();
    });
  const report = (d: Date) => act(() => h().onChange(d));
  const done = () => act(() => h().done());
  const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));
  return { onDone, onClose, h, tap, report, done, wait };
}

describe("the touch count after the hard cap (review S3)", () => {
  it("a tap with no change, a pause, then a fling and Done: commits by the soft cap", () => {
    const { onDone, tap, report, done, wait } = setup();
    tap(); // moved nothing: no change is ever reported for it
    wait(DOB_SETTLE_HARD_MS + 1000);
    tap(); // the real fling
    done(); // at once, the wheel still spinning
    wait(300);
    report(settled); // the wheel stops 300 ms after the lift (too soon for the quiet window)
    wait(DOB_SETTLE_MAX_MS - 300 - 1);
    expect(onDone).not.toHaveBeenCalled();
    wait(1);
    // Before the fix the stale tap kept the count at 1 and Done waited to 5 s.
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith(settled, true);
  });

  it("an abandoned wait counts its touches as resolved: the retry commits by the soft cap", () => {
    const { onDone, h, tap, report, done, wait } = setup();
    tap();
    done();
    wait(DOB_SETTLE_HARD_MS); // nothing reported: abandoned, the sheet stays open
    expect(onDone).not.toHaveBeenCalled();
    expect(h().settling).toBe(false);
    // The retry starts exactly at the hard cap (not past it), so only the
    // abandon's reset can clear the first touch.
    tap();
    done();
    wait(300);
    report(settled);
    wait(DOB_SETTLE_MAX_MS - 300);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith(settled, true);
  });

  it("a hard-cap commit counts its touches as resolved: a later spin commits by the soft cap", () => {
    const { onDone, tap, report, done, wait } = setup();
    tap(); // two touches, one change: the count still reads one spinning
    tap();
    report(settled);
    done();
    wait(DOB_SETTLE_HARD_MS); // the hard cap commits the reported date
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenLastCalledWith(settled, true);
    // The parent kept the sheet open: one more spin.
    tap();
    done();
    wait(300);
    report(later);
    wait(DOB_SETTLE_MAX_MS - 300);
    expect(onDone).toHaveBeenCalledTimes(2);
    expect(onDone).toHaveBeenLastCalledWith(later, true);
  });

  it("a second touch within the hard cap of a silent tap still waits for the hard cap (accepted limit)", () => {
    const { onDone, tap, report, done, wait } = setup();
    tap();
    wait(1000);
    tap();
    done();
    wait(300);
    report(settled);
    wait(DOB_SETTLE_MAX_MS);
    expect(onDone).not.toHaveBeenCalled();
    wait(DOB_SETTLE_HARD_MS);
    expect(onDone).toHaveBeenCalledWith(settled, true);
  });
});

describe("a report after the commit (jits-643p.19)", () => {
  it("a hard-cap commit is corrected by the final row reported after it", () => {
    const { onDone, tap, report, done, wait } = setup();
    tap(); // two touches, one change: only the hard cap commits
    tap();
    report(settled);
    done();
    wait(DOB_SETTLE_HARD_MS);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenLastCalledWith(settled, true);
    report(later); // the wheels came to rest one row on, after the commit
    expect(onDone).toHaveBeenCalledTimes(2);
    expect(onDone).toHaveBeenLastCalledWith(later, true);
  });

  it("a touch after the commit stops the correction (review of jits-643p.19)", () => {
    const { onDone, h, report, done, wait } = setup();
    report(settled);
    done(); // commits at once (untouched wheels, a change reported)
    expect(onDone).toHaveBeenCalledTimes(1);
    act(() => h().touchHandlers.onTouchStart()); // a new drag after Done
    report(later);
    act(() => h().touchHandlers.onTouchEnd());
    report(later);
    wait(DOB_SETTLE_HARD_MS);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenLastCalledWith(settled, true);
  });

  it("a cancel (a close without Done) stops the correction", () => {
    const { onDone, h, report, done } = setup();
    report(settled);
    done(); // commits at once (untouched wheels, a change reported)
    expect(onDone).toHaveBeenCalledTimes(1);
    act(() => h().cancel());
    report(later);
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});

describe("the first-open abandon is announced (review N4)", () => {
  it("first open: VoiceOver hears that the date was not saved", () => {
    const { onDone, onClose, tap, done, wait } = setup(false);
    tap();
    done();
    wait(DOB_SETTLE_HARD_MS);
    expect(onDone).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith("Date not saved. Pick your date of birth, then tap Done.");
    expect(DOB_NOT_SAVED_ANNOUNCEMENT).toBe("Date not saved. Pick your date of birth, then tap Done.");
  });

  it("a held date: the sheet closes and nothing is announced", () => {
    const { onClose, tap, done, wait } = setup(true);
    tap();
    done();
    wait(DOB_SETTLE_HARD_MS);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(announce).not.toHaveBeenCalled();
  });

  it("a commit is never announced", () => {
    const { onDone, tap, report, done, wait } = setup(false);
    tap();
    done();
    wait(1000);
    report(settled);
    wait(DOB_SETTLE_MAX_MS);
    expect(onDone).toHaveBeenCalledWith(settled, true);
    expect(announce).not.toHaveBeenCalled();
  });
});
