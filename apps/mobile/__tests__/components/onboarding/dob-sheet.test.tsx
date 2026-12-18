/**
 * DobSheet resets its draft on each open during render, so the first frame
 * of an open shows the opening date and never the wheels from the previous
 * open (review fix, jits-643p.5).
 *
 * Source: apps/mobile/components/onboarding/dob-sheet.tsx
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
