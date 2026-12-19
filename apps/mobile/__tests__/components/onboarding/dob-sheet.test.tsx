/**
 * DobSheet resets its draft on each open during render, so the first frame
 * of an open shows the opening date and never the wheels from the previous
 * open (review fix, jits-643p.5). Done tapped while a wheel still spins
 * waits for the settle and commits the settled date (jits-643p.12); with two
 * wheels flung together it waits for both (jits-643p.9). Review hardening:
 * the touch/settle count is only a hint (a change within
 * DOB_SETTLE_MIN_SPIN_MS of the lift never opens the quiet window), the
 * picker is fed only the opening date (never its own changes back), and the
 * wheels take no touch while Done waits. A wheel that has reported nothing
 * since its touch is never committed at the first cap: Done waits up to
 * DOB_SETTLE_HARD_MS, then gives up without saving (jits-643p.16).
 *
 * Source: apps/mobile/components/onboarding/dob-sheet.tsx,
 * apps/mobile/lib/onboarding/use-dob-settle.ts
 */
import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

const mockPickerValues: Date[] = [];
let mockPickerOnChange: ((e: unknown, d?: Date) => void) | null = null;
jest.mock("@react-native-community/datetimepicker", () => {
  const { View } = jest.requireActual("react-native");
  return {
    __esModule: true,
    default: (props: { value: Date; onChange: (e: unknown, d?: Date) => void }) => {
      mockPickerValues.push(props.value);
      mockPickerOnChange = props.onChange;
      return <View testID="dob-picker" />;
    },
  };
});
// As React Native's own Modal mock (nothing rendered while not visible),
// except that a test can keep the content mounted after `visible` goes false,
// as the native Modal does while the sheet slides out.
let mockModalSlidingOut = false;
jest.mock("react-native/Libraries/Modal/Modal", () => {
  const { View } = jest.requireActual("react-native");
  return {
    __esModule: true,
    default: (props: { visible?: boolean }) => (props.visible === false && !mockModalSlidingOut ? null : <View {...props} />),
  };
});
jest.mock("@/lib/layout/window-insets", () => ({ useWindowInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }) }));

import { DobSheet } from "@/components/onboarding/dob-sheet";
import { dobBounds } from "@/lib/onboarding/dob";
import {
  DOB_SETTLE_HARD_MS,
  DOB_SETTLE_MAX_MS,
  DOB_SETTLE_MIN_SPIN_MS,
  DOB_SETTLE_QUIET_MS,
} from "@/lib/onboarding/use-dob-settle";

const bounds = dobBounds(new Date(2026, 11, 18, 12));
const opening = new Date(2008, 11, 18, 12);
const moved = new Date(1996, 2, 14, 12);

beforeEach(() => {
  mockPickerValues.length = 0;
  mockPickerOnChange = null;
  mockModalSlidingOut = false;
});

it("reopening shows the opening date on its first frame and forgets the last open's touch", () => {
  const onDone = jest.fn();
  const props = { initial: opening, bounds, hasDate: false, onDone, onClose: jest.fn() };
  const { rerender } = render(<DobSheet visible {...props} />);
  act(() => mockPickerOnChange?.({ type: "set" }, moved));
  rerender(<DobSheet visible {...props} />);
  // The picker is never fed its own change back.
  expect(mockPickerValues[mockPickerValues.length - 1]).toEqual(opening);

  // Closed without Done, then opened again.
  rerender(<DobSheet visible={false} {...props} initial={new Date(opening)} />);
  mockPickerValues.length = 0;
  rerender(<DobSheet visible {...props} initial={new Date(opening)} />);
  expect(mockPickerValues.length).toBeGreaterThan(0);
  for (const v of mockPickerValues) expect(v).toEqual(opening);

  fireEvent.press(screen.getByTestId("dob-sheet-done"));
  expect(onDone).toHaveBeenCalledWith(opening, false);
});

it("the picker keeps the opening date while changes arrive; Done commits the newest change", () => {
  const onDone = jest.fn();
  const later = new Date(1990, 5, 2, 12);
  render(<DobSheet visible initial={opening} bounds={bounds} hasDate={false} onDone={onDone} onClose={jest.fn()} />);
  act(() => mockPickerOnChange?.({ type: "set" }, moved));
  act(() => mockPickerOnChange?.({ type: "set" }, later));
  expect(mockPickerValues.length).toBeGreaterThan(0);
  for (const v of mockPickerValues) expect(v).toBe(opening);
  fireEvent.press(screen.getByTestId("dob-sheet-done"));
  expect(onDone).toHaveBeenCalledWith(later, true);
});

it("reopening after a commit shows the committed date", () => {
  const onDone = jest.fn();
  const props = { bounds, hasDate: false, onDone, onClose: jest.fn() };
  const { rerender } = render(<DobSheet visible initial={opening} {...props} />);
  act(() => mockPickerOnChange?.({ type: "set" }, moved));
  fireEvent.press(screen.getByTestId("dob-sheet-done"));
  expect(onDone).toHaveBeenCalledWith(moved, true);
  const committed = onDone.mock.calls[0][0] as Date;

  rerender(<DobSheet visible={false} initial={new Date(committed)} {...props} />);
  mockPickerValues.length = 0;
  rerender(<DobSheet visible initial={new Date(committed)} {...props} />);
  expect(mockPickerValues.length).toBeGreaterThan(0);
  for (const v of mockPickerValues) expect(v).toEqual(moved);
});

it("Done after moving the wheels reports the moved date as touched", () => {
  const onDone = jest.fn();
  render(<DobSheet visible initial={opening} bounds={bounds} hasDate={false} onDone={onDone} onClose={jest.fn()} />);
  act(() => mockPickerOnChange?.({ type: "set" }, moved));
  fireEvent.press(screen.getByTestId("dob-sheet-done"));
  expect(onDone).toHaveBeenCalledWith(moved, true);
});

describe("Done while a wheel is still settling (jits-643p.12)", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const later = new Date(1990, 5, 2, 12);
  const open = (onDone: jest.Mock) =>
    render(<DobSheet visible initial={opening} bounds={bounds} hasDate={false} onDone={onDone} onClose={jest.fn()} />);
  const wheels = () => screen.getByTestId("dob-sheet-wheels");

  it("waits for the spin to settle and commits the settled date", () => {
    const onDone = jest.fn();
    open(onDone);
    fireEvent(wheels(), "touchStart");
    fireEvent(wheels(), "touchEnd");
    fireEvent.press(screen.getByTestId("dob-sheet-done"));
    expect(onDone).not.toHaveBeenCalled();
    expect(screen.getByTestId("dob-sheet-done").props.accessibilityState).toEqual({ busy: true });

    act(() => jest.advanceTimersByTime(DOB_SETTLE_MIN_SPIN_MS));
    act(() => mockPickerOnChange?.({ type: "set" }, moved));
    act(() => jest.advanceTimersByTime(DOB_SETTLE_QUIET_MS - 1));
    expect(onDone).not.toHaveBeenCalled();
    // A second wheel settling a moment later still lands.
    act(() => mockPickerOnChange?.({ type: "set" }, later));
    act(() => jest.advanceTimersByTime(DOB_SETTLE_QUIET_MS));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith(later, true);
  });

  it("first open: a touch with no settle reported never commits the opening date at the first cap", () => {
    const onDone = jest.fn();
    open(onDone);
    fireEvent(wheels(), "touchStart");
    fireEvent(wheels(), "touchCancel");
    fireEvent.press(screen.getByTestId("dob-sheet-done"));
    fireEvent.press(screen.getByTestId("dob-sheet-done"));
    act(() => jest.advanceTimersByTime(DOB_SETTLE_MAX_MS));
    expect(onDone).not.toHaveBeenCalled();
    expect(screen.getByTestId("dob-sheet-done").props.accessibilityState).toEqual({ busy: true });
  });

  it("commits at once when the last touch has settled and the lift is past the minimum spin", () => {
    const onDone = jest.fn();
    open(onDone);
    fireEvent(wheels(), "touchStart");
    fireEvent(wheels(), "touchEnd");
    act(() => mockPickerOnChange?.({ type: "set" }, moved));
    act(() => jest.advanceTimersByTime(DOB_SETTLE_MIN_SPIN_MS));
    fireEvent.press(screen.getByTestId("dob-sheet-done"));
    expect(onDone).toHaveBeenCalledWith(moved, true);
  });

  describe("Done right after the lift with the count settled (jits-643p.9 QA)", () => {
    it("waits for the minimum spin plus the quiet window, then commits the newest date", () => {
      const onDone = jest.fn();
      open(onDone);
      fireEvent(wheels(), "touchStart");
      fireEvent(wheels(), "touchEnd");
      act(() => mockPickerOnChange?.({ type: "set" }, moved)); // one change for the one touch
      act(() => jest.advanceTimersByTime(100));
      fireEvent.press(screen.getByTestId("dob-sheet-done"));
      expect(onDone).not.toHaveBeenCalled();
      expect(screen.getByTestId("dob-sheet-done").props.accessibilityState).toEqual({ busy: true });
      act(() => jest.advanceTimersByTime(DOB_SETTLE_MIN_SPIN_MS - 100 + DOB_SETTLE_QUIET_MS - 1));
      expect(onDone).not.toHaveBeenCalled();
      act(() => jest.advanceTimersByTime(1));
      expect(onDone).toHaveBeenCalledTimes(1);
      expect(onDone).toHaveBeenCalledWith(moved, true);
    });

    it("a further change inside the minimum spin cancels the early commit; the cap commits the newest date", () => {
      const onDone = jest.fn();
      open(onDone);
      fireEvent(wheels(), "touchStart");
      fireEvent(wheels(), "touchEnd");
      act(() => mockPickerOnChange?.({ type: "set" }, moved));
      fireEvent.press(screen.getByTestId("dob-sheet-done"));
      act(() => jest.advanceTimersByTime(200));
      act(() => mockPickerOnChange?.({ type: "set" }, later)); // another wheel lands
      act(() => jest.advanceTimersByTime(DOB_SETTLE_MAX_MS - 200 - 1));
      expect(onDone).not.toHaveBeenCalled();
      act(() => jest.advanceTimersByTime(1));
      expect(onDone).toHaveBeenCalledTimes(1);
      expect(onDone).toHaveBeenCalledWith(later, true);
    });

    it("a change past the minimum spin while waiting restarts the quiet window from that change", () => {
      const onDone = jest.fn();
      open(onDone);
      fireEvent(wheels(), "touchStart");
      fireEvent(wheels(), "touchEnd");
      act(() => mockPickerOnChange?.({ type: "set" }, moved));
      fireEvent.press(screen.getByTestId("dob-sheet-done"));
      act(() => jest.advanceTimersByTime(DOB_SETTLE_MIN_SPIN_MS + 100));
      act(() => mockPickerOnChange?.({ type: "set" }, later));
      act(() => jest.advanceTimersByTime(DOB_SETTLE_QUIET_MS - 1));
      expect(onDone).not.toHaveBeenCalled();
      act(() => jest.advanceTimersByTime(1));
      expect(onDone).toHaveBeenCalledWith(later, true);
    });
  });

  it("commits at once when the last lift is older than the cap and the touch has reported", () => {
    const onDone = jest.fn();
    open(onDone);
    fireEvent(wheels(), "touchStart");
    fireEvent(wheels(), "touchEnd");
    act(() => mockPickerOnChange?.({ type: "set" }, moved));
    act(() => jest.advanceTimersByTime(DOB_SETTLE_MAX_MS));
    fireEvent.press(screen.getByTestId("dob-sheet-done"));
    expect(onDone).toHaveBeenCalledWith(moved, true);
  });

  it("a lift older than the hard cap with nothing reported (a tap that moved nothing) commits untouched", () => {
    const onDone = jest.fn();
    open(onDone);
    fireEvent(wheels(), "touchStart");
    fireEvent(wheels(), "touchEnd");
    act(() => jest.advanceTimersByTime(DOB_SETTLE_HARD_MS));
    fireEvent.press(screen.getByTestId("dob-sheet-done"));
    // `touched` false: the chip's rule never saves an untouched default.
    expect(onDone).toHaveBeenCalledWith(opening, false);
  });

  it("a slow drag held past the cap, then a quick Done, still waits for the settle (cap counts from the lift)", () => {
    const onDone = jest.fn();
    open(onDone);
    fireEvent(wheels(), "touchStart");
    act(() => jest.advanceTimersByTime(DOB_SETTLE_MAX_MS + 500));
    fireEvent(wheels(), "touchEnd");
    fireEvent.press(screen.getByTestId("dob-sheet-done"));
    expect(onDone).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(DOB_SETTLE_MIN_SPIN_MS));
    act(() => mockPickerOnChange?.({ type: "set" }, moved));
    act(() => jest.advanceTimersByTime(DOB_SETTLE_QUIET_MS));
    expect(onDone).toHaveBeenCalledWith(moved, true);
  });

  describe("the count is only a hint (review hardening)", () => {
    it("a change soon after the lift does not open the quiet window; the cap commits the newest date", () => {
      const onDone = jest.fn();
      open(onDone);
      fireEvent(wheels(), "touchStart");
      fireEvent(wheels(), "touchEnd");
      fireEvent.press(screen.getByTestId("dob-sheet-done"));
      act(() => jest.advanceTimersByTime(100));
      // One change for the one touch: the count reads settled, but it came
      // too soon after the lift to trust (another wheel may still spin).
      act(() => mockPickerOnChange?.({ type: "set" }, moved));
      act(() => jest.advanceTimersByTime(DOB_SETTLE_QUIET_MS * 2));
      expect(onDone).not.toHaveBeenCalled();
      act(() => jest.advanceTimersByTime(DOB_SETTLE_MAX_MS - 100 - DOB_SETTLE_QUIET_MS * 2 - 1));
      expect(onDone).not.toHaveBeenCalled();
      act(() => jest.advanceTimersByTime(1));
      expect(onDone).toHaveBeenCalledTimes(1);
      expect(onDone).toHaveBeenCalledWith(moved, true);
    });

    it("an early change, then a later one past the minimum spin, opens the quiet window", () => {
      const onDone = jest.fn();
      open(onDone);
      fireEvent(wheels(), "touchStart");
      fireEvent(wheels(), "touchEnd");
      fireEvent.press(screen.getByTestId("dob-sheet-done"));
      act(() => jest.advanceTimersByTime(300));
      act(() => mockPickerOnChange?.({ type: "set" }, moved)); // e.g. Jan 31 clamped as February lands
      act(() => jest.advanceTimersByTime(DOB_SETTLE_MIN_SPIN_MS - 300));
      act(() => mockPickerOnChange?.({ type: "set" }, later)); // the year lands
      act(() => jest.advanceTimersByTime(DOB_SETTLE_QUIET_MS - 1));
      expect(onDone).not.toHaveBeenCalled();
      act(() => jest.advanceTimersByTime(1));
      expect(onDone).toHaveBeenCalledTimes(1);
      expect(onDone).toHaveBeenCalledWith(later, true);
    });
  });

  it("the wheels take no touch while Done waits, and take touches again once it commits (N1)", () => {
    const onDone = jest.fn();
    open(onDone);
    expect(wheels().props.pointerEvents).toBe("auto");
    fireEvent(wheels(), "touchStart");
    fireEvent(wheels(), "touchEnd");
    fireEvent.press(screen.getByTestId("dob-sheet-done"));
    expect(wheels().props.pointerEvents).toBe("none");
    act(() => jest.advanceTimersByTime(DOB_SETTLE_MIN_SPIN_MS));
    act(() => mockPickerOnChange?.({ type: "set" }, moved));
    act(() => jest.advanceTimersByTime(DOB_SETTLE_QUIET_MS));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(wheels().props.pointerEvents).toBe("auto");
  });

  describe("two wheels flung together (jits-643p.9)", () => {
    const flick = () => {
      fireEvent(wheels(), "touchStart");
      fireEvent(wheels(), "touchEnd");
    };

    it("Done after only the month settled waits for the year and commits it", () => {
      const onDone = jest.fn();
      open(onDone);
      flick(); // month
      flick(); // year
      act(() => mockPickerOnChange?.({ type: "set" }, moved)); // month settles
      fireEvent.press(screen.getByTestId("dob-sheet-done"));
      expect(onDone).not.toHaveBeenCalled();
      expect(screen.getByTestId("dob-sheet-done").props.accessibilityState).toEqual({ busy: true });

      act(() => jest.advanceTimersByTime(DOB_SETTLE_MAX_MS - 100));
      expect(onDone).not.toHaveBeenCalled();
      act(() => mockPickerOnChange?.({ type: "set" }, later)); // year settles
      act(() => jest.advanceTimersByTime(DOB_SETTLE_QUIET_MS));
      expect(onDone).toHaveBeenCalledTimes(1);
      expect(onDone).toHaveBeenCalledWith(later, true);
    });

    it("while waiting, one settle does not open the quiet window; the second does", () => {
      const onDone = jest.fn();
      open(onDone);
      flick();
      flick();
      fireEvent.press(screen.getByTestId("dob-sheet-done"));
      act(() => mockPickerOnChange?.({ type: "set" }, moved));
      act(() => jest.advanceTimersByTime(DOB_SETTLE_QUIET_MS * 3));
      expect(onDone).not.toHaveBeenCalled();
      act(() => mockPickerOnChange?.({ type: "set" }, later));
      act(() => jest.advanceTimersByTime(DOB_SETTLE_QUIET_MS));
      expect(onDone).toHaveBeenCalledWith(later, true);
    });

    it("the first cap keeps waiting while the count says the second wheel spins; the year landing later commits it", () => {
      const onDone = jest.fn();
      open(onDone);
      flick();
      flick();
      act(() => mockPickerOnChange?.({ type: "set" }, moved));
      fireEvent.press(screen.getByTestId("dob-sheet-done"));
      act(() => jest.advanceTimersByTime(DOB_SETTLE_MAX_MS));
      expect(onDone).not.toHaveBeenCalled();
      act(() => jest.advanceTimersByTime(1500)); // a hard fling lands at 3.5 s
      act(() => mockPickerOnChange?.({ type: "set" }, later));
      act(() => jest.advanceTimersByTime(DOB_SETTLE_QUIET_MS));
      expect(onDone).toHaveBeenCalledTimes(1);
      expect(onDone).toHaveBeenCalledWith(later, true);
    });

    it("the hard cap commits the newest reported date when the second wheel never reports (the count is a hint)", () => {
      const onDone = jest.fn();
      open(onDone);
      flick();
      flick();
      act(() => mockPickerOnChange?.({ type: "set" }, moved));
      fireEvent.press(screen.getByTestId("dob-sheet-done"));
      act(() => jest.advanceTimersByTime(DOB_SETTLE_HARD_MS - 1));
      expect(onDone).not.toHaveBeenCalled();
      act(() => jest.advanceTimersByTime(1));
      expect(onDone).toHaveBeenCalledTimes(1);
      expect(onDone).toHaveBeenCalledWith(moved, true);
    });

    it("commits at once when both flung wheels have settled and the lift is past the minimum spin", () => {
      const onDone = jest.fn();
      open(onDone);
      flick();
      flick();
      act(() => mockPickerOnChange?.({ type: "set" }, moved));
      act(() => mockPickerOnChange?.({ type: "set" }, later));
      act(() => jest.advanceTimersByTime(DOB_SETTLE_MIN_SPIN_MS));
      fireEvent.press(screen.getByTestId("dob-sheet-done"));
      expect(onDone).toHaveBeenCalledWith(later, true);
    });
  });

  it("closing while settling drops the pending commit", () => {
    const onDone = jest.fn();
    const props = { initial: opening, bounds, hasDate: false, onDone, onClose: jest.fn() };
    const { rerender } = render(<DobSheet visible {...props} />);
    fireEvent(wheels(), "touchStart");
    fireEvent.press(screen.getByTestId("dob-sheet-done"));
    rerender(<DobSheet visible={false} {...props} />);
    act(() => jest.advanceTimersByTime(DOB_SETTLE_HARD_MS * 2));
    expect(onDone).not.toHaveBeenCalled();
  });
});

// Review N2 (jits-643p.9): closing the sheet while Done waits drops the
// pending commit at once, before the parent hides the sheet, so a quiet window
// or the cap can never commit a date after the athlete closed without Done.
describe("closing while Done waits", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const wheels = () => screen.getByTestId("dob-sheet-wheels");

  function waitingSheet() {
    const onDone = jest.fn();
    const onClose = jest.fn();
    render(<DobSheet visible initial={opening} bounds={bounds} hasDate={false} onDone={onDone} onClose={onClose} />);
    fireEvent(wheels(), "touchStart");
    fireEvent(wheels(), "touchEnd");
    fireEvent.press(screen.getByTestId("dob-sheet-done"));
    expect(screen.getByTestId("dob-sheet-done").props.accessibilityState).toEqual({ busy: true });
    return { onDone, onClose };
  }

  it("the backdrop cancels the cap and the quiet window synchronously (the sheet still shown)", () => {
    const { onDone, onClose } = waitingSheet();
    fireEvent.press(screen.getByTestId("dob-sheet-backdrop"));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("dob-sheet-done").props.accessibilityState).toEqual({ busy: false });
    // A settle arriving after the close opens no window either.
    act(() => jest.advanceTimersByTime(DOB_SETTLE_MIN_SPIN_MS));
    act(() => mockPickerOnChange?.({ type: "set" }, moved));
    act(() => jest.advanceTimersByTime(DOB_SETTLE_MAX_MS + DOB_SETTLE_QUIET_MS));
    expect(onDone).not.toHaveBeenCalled();
  });

  it("Android back (onRequestClose) cancels it too", () => {
    const { onDone, onClose } = waitingSheet();
    const modal = screen.UNSAFE_root.findAll((n: { props: { onRequestClose?: unknown } }) => typeof n.props.onRequestClose === "function")[0];
    act(() => modal.props.onRequestClose());
    expect(onClose).toHaveBeenCalledTimes(1);
    act(() => jest.advanceTimersByTime(DOB_SETTLE_HARD_MS));
    expect(onDone).not.toHaveBeenCalled();
  });

  it("Done still works after a cancelled wait", () => {
    const { onDone } = waitingSheet();
    fireEvent.press(screen.getByTestId("dob-sheet-backdrop"));
    act(() => jest.advanceTimersByTime(DOB_SETTLE_HARD_MS));
    fireEvent.press(screen.getByTestId("dob-sheet-done"));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});

// jits-643p.16 (QA, iOS 26.3 sim): a hard fling spins 2.5 to 4 s and iOS
// reports nothing until the wheels stop, so the first cap used to commit the
// date from before the spin (on a first open, the 18-year cutoff as a pick).
describe("a wheel still spinning at the first cap (jits-643p.16)", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const settled = new Date(1971, 4, 9, 12);
  const wheels = () => screen.getByTestId("dob-sheet-wheels");
  const doneBtn = () => screen.getByTestId("dob-sheet-done");

  function flungSheet(hasDate: boolean) {
    const onDone = jest.fn();
    const onClose = jest.fn();
    render(<DobSheet visible initial={opening} bounds={bounds} hasDate={hasDate} onDone={onDone} onClose={onClose} />);
    fireEvent(wheels(), "touchStart");
    fireEvent(wheels(), "touchEnd");
    fireEvent.press(doneBtn()); // Done at once, the year still spinning
    return { onDone, onClose };
  }

  it("keeps waiting past the first cap and commits the date the wheels settle on", () => {
    const { onDone, onClose } = flungSheet(false);
    act(() => jest.advanceTimersByTime(DOB_SETTLE_MAX_MS));
    expect(onDone).not.toHaveBeenCalled();
    expect(doneBtn().props.accessibilityState).toEqual({ busy: true });
    act(() => jest.advanceTimersByTime(1500));
    act(() => mockPickerOnChange?.({ type: "set" }, settled));
    act(() => jest.advanceTimersByTime(DOB_SETTLE_QUIET_MS));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith(settled, true);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("a settle right at the hard cap's edge still lands (it is reported, never the stale date)", () => {
    const { onDone } = flungSheet(false);
    act(() => jest.advanceTimersByTime(DOB_SETTLE_HARD_MS - 1));
    act(() => mockPickerOnChange?.({ type: "set" }, settled));
    act(() => jest.advanceTimersByTime(1));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith(settled, true);
  });

  it("first open: nothing reported by the hard cap saves nothing, keeps the sheet open and enables Done again", () => {
    const { onDone, onClose } = flungSheet(false);
    act(() => jest.advanceTimersByTime(DOB_SETTLE_HARD_MS - 1));
    expect(doneBtn().props.accessibilityState).toEqual({ busy: true });
    act(() => jest.advanceTimersByTime(1));
    expect(onDone).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(doneBtn().props.accessibilityState).toEqual({ busy: false });
    expect(wheels().props.pointerEvents).toBe("auto");
    // Nothing fires later either.
    act(() => jest.advanceTimersByTime(DOB_SETTLE_HARD_MS * 2));
    expect(onDone).not.toHaveBeenCalled();
  });

  it("first open, retry: the late settle then Done commits the settled date", () => {
    const { onDone } = flungSheet(false);
    act(() => jest.advanceTimersByTime(DOB_SETTLE_HARD_MS));
    act(() => mockPickerOnChange?.({ type: "set" }, settled)); // the wheel stops at 6 s
    fireEvent.press(doneBtn());
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith(settled, true);
  });

  it("first open, retry with still nothing reported: Done passes untouched, so the chip saves no default", () => {
    const { onDone } = flungSheet(false);
    act(() => jest.advanceTimersByTime(DOB_SETTLE_HARD_MS));
    fireEvent.press(doneBtn());
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith(opening, false);
  });

  it("a later open: nothing reported by the hard cap keeps the held date and closes", () => {
    const { onDone, onClose } = flungSheet(true);
    act(() => jest.advanceTimersByTime(DOB_SETTLE_HARD_MS));
    expect(onDone).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("an earlier settled change, then a second fling still spinning: the first cap never commits the earlier date", () => {
    const onDone = jest.fn();
    const onClose = jest.fn();
    render(<DobSheet visible initial={opening} bounds={bounds} hasDate onDone={onDone} onClose={onClose} />);
    fireEvent(wheels(), "touchStart"); // the month, flicked to January
    fireEvent(wheels(), "touchEnd");
    act(() => mockPickerOnChange?.({ type: "set" }, moved));
    act(() => jest.advanceTimersByTime(DOB_SETTLE_MIN_SPIN_MS));
    fireEvent(wheels(), "touchStart"); // then the year, flung
    fireEvent(wheels(), "touchEnd");
    fireEvent.press(doneBtn());
    act(() => jest.advanceTimersByTime(DOB_SETTLE_MAX_MS));
    expect(onDone).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(1000));
    act(() => mockPickerOnChange?.({ type: "set" }, settled));
    act(() => jest.advanceTimersByTime(DOB_SETTLE_QUIET_MS));
    expect(onDone).toHaveBeenCalledWith(settled, true);
    expect(onClose).not.toHaveBeenCalled();
  });
});

// jits-643p.19 (QA, iOS 26.3 sim, 1 in 10 hard flings): the year wheel crept
// from 2006 onto 2007 at the end of a fling and rested on 2007, but the
// sheet committed 2006. The commit came one quiet window after the wheel's
// last movement, so the report that armed it said 2006: iOS reported the row
// short of the rest, and the final row either came after the commit (the
// hook used to drop every report once it had committed) or too late for the
// quiet window. Now the quiet window is longer, and a report after the commit
// (while the picker is still mounted, the slide-out included) commits again.
describe("a fling's final row reported after a row short of it (jits-643p.19)", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const held = new Date(1956, 11, 19, 12);
  const rowShort = new Date(2006, 11, 19, 12);
  const rest = new Date(2007, 11, 19, 12);
  const wheels = () => screen.getByTestId("dob-sheet-wheels");
  const doneBtn = () => screen.getByTestId("dob-sheet-done");

  /** A later open on `held`; the parent closes the sheet on Done, as DobChip does. */
  function flungSheet() {
    const onClose = jest.fn();
    const props = { initial: held, bounds, hasDate: true, onClose };
    let rerender: (el: React.ReactElement) => void = () => {};
    const onDone = jest.fn(() => rerender(<DobSheet visible={false} {...props} onDone={onDone} />));
    ({ rerender } = render(<DobSheet visible {...props} onDone={onDone} />));
    fireEvent(wheels(), "touchStart");
    fireEvent(wheels(), "touchEnd");
    act(() => jest.advanceTimersByTime(300));
    fireEvent.press(doneBtn()); // Done 0.3 s after the lift, the year still spinning
    expect(doneBtn().props.accessibilityState).toEqual({ busy: true });
    return { onDone, onClose, props, rerender: (el: React.ReactElement) => rerender(el) };
  }
  /** The picker's onChange as the sheet last rendered it (still mounted while the sheet slides out). */
  const report = (d: Date) => act(() => mockPickerOnChange?.({ type: "set" }, d));

  it("the final row a moment after the row short of it (past the old 250 ms window) commits only the final row", () => {
    const { onDone } = flungSheet();
    act(() => jest.advanceTimersByTime(2500)); // the spin
    report(rowShort);
    act(() => jest.advanceTimersByTime(300)); // the creep onto the next row
    expect(onDone).not.toHaveBeenCalled();
    report(rest);
    act(() => jest.advanceTimersByTime(DOB_SETTLE_QUIET_MS));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith(rest, true);
  });

  it("the final row reported after the commit, while the sheet slides out, commits again", () => {
    const { onDone } = flungSheet();
    act(() => jest.advanceTimersByTime(2500));
    report(rowShort);
    act(() => jest.advanceTimersByTime(DOB_SETTLE_QUIET_MS));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenLastCalledWith(rowShort, true);
    // The sheet is closing (visible false), the picker still mounted.
    act(() => jest.advanceTimersByTime(150));
    report(rest);
    expect(onDone).toHaveBeenCalledTimes(2);
    expect(onDone).toHaveBeenLastCalledWith(rest, true);
  });

  // Review of jits-643p.19: the late commit must not save a new gesture. The
  // closing sheet's wheels take no touch, and a touch that still lands ends
  // the correction, so the report that follows it is never saved.
  it("the closing sheet's wheels take no touch", () => {
    mockModalSlidingOut = true;
    const { onDone } = flungSheet();
    act(() => jest.advanceTimersByTime(2500));
    report(rowShort);
    act(() => jest.advanceTimersByTime(DOB_SETTLE_QUIET_MS));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(wheels().props.pointerEvents).toBe("none");
  });

  it("a touch after Done is not committed", () => {
    mockModalSlidingOut = true;
    const { onDone } = flungSheet();
    act(() => jest.advanceTimersByTime(2500));
    report(rest);
    act(() => jest.advanceTimersByTime(DOB_SETTLE_QUIET_MS));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenLastCalledWith(rest, true);
    // A stray drag lands while the sheet slides out and moves the year.
    fireEvent(wheels(), "touchStart");
    fireEvent(wheels(), "touchEnd");
    act(() => jest.advanceTimersByTime(DOB_SETTLE_MIN_SPIN_MS));
    report(rowShort);
    act(() => jest.advanceTimersByTime(DOB_SETTLE_HARD_MS));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("a late report of the date already committed commits nothing more", () => {
    const { onDone } = flungSheet();
    act(() => jest.advanceTimersByTime(2500));
    report(rest);
    act(() => jest.advanceTimersByTime(DOB_SETTLE_QUIET_MS));
    expect(onDone).toHaveBeenCalledTimes(1);
    report(new Date(rest));
    act(() => jest.advanceTimersByTime(DOB_SETTLE_HARD_MS));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("an at-once Done is corrected the same way by a later report", () => {
    const onDone = jest.fn();
    render(<DobSheet visible initial={held} bounds={bounds} hasDate onDone={onDone} onClose={jest.fn()} />);
    fireEvent(wheels(), "touchStart");
    fireEvent(wheels(), "touchEnd");
    act(() => jest.advanceTimersByTime(DOB_SETTLE_MIN_SPIN_MS));
    report(rowShort);
    fireEvent.press(doneBtn()); // settled per the count, past the minimum spin: commits at once
    expect(onDone).toHaveBeenCalledWith(rowShort, true);
    report(rest);
    expect(onDone).toHaveBeenCalledTimes(2);
    expect(onDone).toHaveBeenLastCalledWith(rest, true);
  });

  it("a close without Done never commits a late report", () => {
    const onDone = jest.fn();
    const onClose = jest.fn();
    render(<DobSheet visible initial={held} bounds={bounds} hasDate onDone={onDone} onClose={onClose} />);
    fireEvent(wheels(), "touchStart");
    fireEvent(wheels(), "touchEnd");
    fireEvent.press(screen.getByTestId("dob-sheet-backdrop"));
    expect(onClose).toHaveBeenCalledTimes(1);
    report(rest);
    act(() => jest.advanceTimersByTime(DOB_SETTLE_HARD_MS));
    expect(onDone).not.toHaveBeenCalled();
  });

  it("a wait given up at the hard cap (held date kept) never commits a later report", () => {
    const { onDone, onClose } = flungSheet();
    act(() => jest.advanceTimersByTime(DOB_SETTLE_HARD_MS));
    expect(onClose).toHaveBeenCalledTimes(1);
    report(rest);
    act(() => jest.advanceTimersByTime(DOB_SETTLE_QUIET_MS));
    expect(onDone).not.toHaveBeenCalled();
  });

  it("the next open forgets the last commit: a report there waits for Done", () => {
    const { onDone, props, rerender } = flungSheet();
    act(() => jest.advanceTimersByTime(2500));
    report(rest);
    act(() => jest.advanceTimersByTime(DOB_SETTLE_QUIET_MS));
    expect(onDone).toHaveBeenCalledTimes(1);
    rerender(<DobSheet visible {...props} initial={new Date(rest)} onDone={onDone} />);
    report(rowShort);
    act(() => jest.advanceTimersByTime(DOB_SETTLE_HARD_MS));
    expect(onDone).toHaveBeenCalledTimes(1);
    fireEvent.press(doneBtn());
    expect(onDone).toHaveBeenCalledTimes(2);
    expect(onDone).toHaveBeenLastCalledWith(rowShort, true);
  });
});
