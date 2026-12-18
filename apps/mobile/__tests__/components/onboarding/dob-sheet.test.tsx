/**
 * DobSheet resets its draft on each open during render, so the first frame
 * of an open shows the opening date and never the wheels from the previous
 * open (review fix, jits-643p.5). Done tapped while a wheel still spins
 * waits for the settle and commits the settled date (jits-643p.12); with two
 * wheels flung together it waits for both (jits-643p.9).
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
import { DOB_SETTLE_MAX_MS, DOB_SETTLE_QUIET_MS } from "@/lib/onboarding/use-dob-settle";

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
  expect(mockPickerValues[mockPickerValues.length - 1]).toEqual(moved);

  // Closed without Done, then opened again.
  rerender(<DobSheet visible={false} {...props} initial={new Date(opening)} />);
  mockPickerValues.length = 0;
  rerender(<DobSheet visible {...props} initial={new Date(opening)} />);
  expect(mockPickerValues.length).toBeGreaterThan(0);
  for (const v of mockPickerValues) expect(v).toEqual(opening);

  fireEvent.press(screen.getByTestId("dob-sheet-done"));
  expect(onDone).toHaveBeenCalledWith(opening, false);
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

  it("commits at once when the last touch has already settled", () => {
    const onDone = jest.fn();
    open(onDone);
    fireEvent(wheels(), "touchStart");
    fireEvent(wheels(), "touchEnd");
    act(() => mockPickerOnChange?.({ type: "set" }, moved));
    fireEvent.press(screen.getByTestId("dob-sheet-done"));
    expect(onDone).toHaveBeenCalledWith(moved, true);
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
    act(() => mockPickerOnChange?.({ type: "set" }, moved));
    act(() => jest.advanceTimersByTime(DOB_SETTLE_QUIET_MS));
    expect(onDone).toHaveBeenCalledWith(moved, true);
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

    it("commits at once when both flung wheels have settled", () => {
      const onDone = jest.fn();
      open(onDone);
      flick();
      flick();
      act(() => mockPickerOnChange?.({ type: "set" }, moved));
      act(() => mockPickerOnChange?.({ type: "set" }, later));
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
