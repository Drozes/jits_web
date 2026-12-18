/**
 * DobSheet resets its draft on each open during render, so the first frame
 * of an open shows the opening date and never the wheels from the previous
 * open (review fix, jits-643p.5). Done tapped while a wheel still spins
 * waits for the settle and commits the settled date (jits-643p.12); with two
 * wheels flung together it waits for both (jits-643p.9). Review hardening:
 * the touch/settle count is only a hint (a change within
 * DOB_SETTLE_MIN_SPIN_MS of the lift never opens the quiet window), the
 * picker is fed only the opening date (never its own changes back), and the
 * wheels take no touch while Done waits.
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
jest.mock("@/lib/layout/window-insets", () => ({ useWindowInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }) }));

import { DobSheet } from "@/components/onboarding/dob-sheet";
import { dobBounds } from "@/lib/onboarding/dob";
import { DOB_SETTLE_MAX_MS, DOB_SETTLE_MIN_SPIN_MS, DOB_SETTLE_QUIET_MS } from "@/lib/onboarding/use-dob-settle";

const bounds = dobBounds(new Date(2026, 11, 18, 12));
const opening = new Date(2008, 11, 18, 12);
const moved = new Date(1996, 2, 14, 12);

beforeEach(() => {
  mockPickerValues.length = 0;
  mockPickerOnChange = null;
});

it("reopening shows the opening date on its first frame and forgets the last open's touch", () => {
  const onDone = jest.fn();
  const props = { initial: opening, bounds, onDone, onClose: jest.fn() };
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
  render(<DobSheet visible initial={opening} bounds={bounds} onDone={onDone} onClose={jest.fn()} />);
  act(() => mockPickerOnChange?.({ type: "set" }, moved));
  act(() => mockPickerOnChange?.({ type: "set" }, later));
  expect(mockPickerValues.length).toBeGreaterThan(0);
  for (const v of mockPickerValues) expect(v).toBe(opening);
  fireEvent.press(screen.getByTestId("dob-sheet-done"));
  expect(onDone).toHaveBeenCalledWith(later, true);
});

it("reopening after a commit shows the committed date", () => {
  const onDone = jest.fn();
  const props = { bounds, onDone, onClose: jest.fn() };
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
  render(<DobSheet visible initial={opening} bounds={bounds} onDone={onDone} onClose={jest.fn()} />);
  act(() => mockPickerOnChange?.({ type: "set" }, moved));
  fireEvent.press(screen.getByTestId("dob-sheet-done"));
  expect(onDone).toHaveBeenCalledWith(moved, true);
});

describe("Done while a wheel is still settling (jits-643p.12)", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const later = new Date(1990, 5, 2, 12);
  const open = (onDone: jest.Mock) =>
    render(<DobSheet visible initial={opening} bounds={bounds} onDone={onDone} onClose={jest.fn()} />);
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

  it("first open: a touch with no settle reported still commits a date at the cap, never nothing", () => {
    const onDone = jest.fn();
    open(onDone);
    fireEvent(wheels(), "touchStart");
    fireEvent(wheels(), "touchCancel");
    fireEvent.press(screen.getByTestId("dob-sheet-done"));
    fireEvent.press(screen.getByTestId("dob-sheet-done"));
    act(() => jest.advanceTimersByTime(DOB_SETTLE_MAX_MS));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith(opening, true);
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

  it("commits at once when the last lift is older than the cap", () => {
    const onDone = jest.fn();
    open(onDone);
    fireEvent(wheels(), "touchStart");
    fireEvent(wheels(), "touchEnd");
    act(() => jest.advanceTimersByTime(DOB_SETTLE_MAX_MS));
    fireEvent.press(screen.getByTestId("dob-sheet-done"));
    expect(onDone).toHaveBeenCalledWith(opening, true);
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
    act(() => jest.advanceTimersByTime(DOB_SETTLE_MAX_MS));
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

    it("the cap still commits the newest reported date when the second wheel never reports", () => {
      const onDone = jest.fn();
      open(onDone);
      flick();
      flick();
      act(() => mockPickerOnChange?.({ type: "set" }, moved));
      fireEvent.press(screen.getByTestId("dob-sheet-done"));
      act(() => jest.advanceTimersByTime(DOB_SETTLE_MAX_MS));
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
    const props = { initial: opening, bounds, onDone, onClose: jest.fn() };
    const { rerender } = render(<DobSheet visible {...props} />);
    fireEvent(wheels(), "touchStart");
    fireEvent.press(screen.getByTestId("dob-sheet-done"));
    rerender(<DobSheet visible={false} {...props} />);
    act(() => jest.advanceTimersByTime(DOB_SETTLE_MAX_MS * 2));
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
    render(<DobSheet visible initial={opening} bounds={bounds} onDone={onDone} onClose={onClose} />);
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
    act(() => jest.advanceTimersByTime(DOB_SETTLE_MAX_MS));
    expect(onDone).not.toHaveBeenCalled();
  });

  it("Done still works after a cancelled wait", () => {
    const { onDone } = waitingSheet();
    fireEvent.press(screen.getByTestId("dob-sheet-backdrop"));
    act(() => jest.advanceTimersByTime(DOB_SETTLE_MAX_MS));
    fireEvent.press(screen.getByTestId("dob-sheet-done"));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
