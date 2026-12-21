/**
 * DobSheet during the iOS slide-out (jits-643p.19, review S1). The real iOS
 * Modal keeps its children mounted while it animates out, so a wheel that
 * comes to rest after Done still reports a date. That report must change
 * nothing: no new label, no VoiceOver announcement, and the saved value stays
 * what Done committed. The stock RN jest Modal unmounts its children when
 * `visible` is false, which would hide this, so this file mocks a Modal that
 * keeps them mounted, like iOS does.
 *
 * Source: apps/mobile/components/onboarding/dob-sheet.tsx,
 * apps/mobile/lib/onboarding/use-dob-draft.ts
 */
import * as React from "react";
import { AccessibilityInfo, Pressable } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

jest.mock("react-native/Libraries/Modal/Modal", () => {
  const { View } = jest.requireActual("react-native");
  // Children stay mounted whatever `visible` says (the slide-out).
  const SlidingModal = ({ children }: { children?: React.ReactNode }) => <View testID="sliding-modal">{children}</View>;
  return { __esModule: true, default: SlidingModal };
});

let mockPickerOnChange: ((e: unknown, d?: Date) => void) | null = null;
jest.mock("@react-native-community/datetimepicker", () => {
  const { View } = jest.requireActual("react-native");
  return {
    __esModule: true,
    default: (props: { onChange: (e: unknown, d?: Date) => void }) => {
      mockPickerOnChange = props.onChange;
      return <View testID="dob-picker" />;
    },
  };
});
jest.mock("@/lib/layout/window-insets", () => ({ useWindowInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }) }));

import { DobSheet } from "@/components/onboarding/dob-sheet";
import { dobBounds, formatDobLong } from "@/lib/onboarding/dob";

const bounds = dobBounds(new Date(2026, 11, 18, 12));
const opening = new Date(2008, 11, 18, 12);
const moved = new Date(1996, 2, 14, 12);
const late = new Date(1994, 2, 14, 12);

const report = (date: Date | undefined) => act(() => mockPickerOnChange?.({ type: "set" }, date));
const labelText = () => screen.getByTestId("dob-sheet-label").props.children as string;

let announce: jest.SpyInstance;
beforeEach(() => {
  mockPickerOnChange = null;
  announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions").mockImplementation(() => {});
});
afterEach(() => announce.mockRestore());

/** A chip-like parent: Done saves and closes, close just closes. */
function Harness({ onSave }: { onSave: (date: Date, touched: boolean) => void }) {
  const [visible, setVisible] = React.useState(true);
  const [saved, setSaved] = React.useState<Date | null>(null);
  return (
    <>
      <DobSheet
        visible={visible}
        initial={saved ?? opening}
        bounds={bounds}
        hasDate={saved !== null}
        onDone={(date, touched) => {
          onSave(date, touched);
          if (touched) setSaved(date);
          setVisible(false);
        }}
        onClose={() => setVisible(false)}
      />
      <Pressable testID="reopen" onPress={() => setVisible(true)} />
    </>
  );
}

it("the Modal mock keeps the wheels mounted after the sheet closes", () => {
  render(<Harness onSave={jest.fn()} />);
  fireEvent.press(screen.getByTestId("dob-sheet-done"));
  expect(screen.getByTestId("dob-picker")).toBeTruthy();
});

it("a wheel coming to rest after Done changes no label, announces nothing and leaves the save alone", () => {
  const onSave = jest.fn();
  render(<Harness onSave={onSave} />);
  report(moved);
  expect(labelText()).toBe(formatDobLong(moved));
  announce.mockClear();

  fireEvent.press(screen.getByTestId("dob-sheet-done"));
  // The sheet slides out with the wheels still mounted, and one comes to rest.
  report(late);

  expect(labelText()).toBe(formatDobLong(moved));
  expect(announce).not.toHaveBeenCalled();
  expect(onSave).toHaveBeenCalledTimes(1);
  expect(onSave).toHaveBeenCalledWith(moved, true);

  // The next open starts from the saved date, not the stray report.
  fireEvent.press(screen.getByTestId("reopen"));
  expect(labelText()).toBe(formatDobLong(moved));
  fireEvent.press(screen.getByTestId("dob-sheet-done"));
  expect(onSave).toHaveBeenLastCalledWith(moved, false);
});

it("a report after the backdrop closes the sheet is ignored too", () => {
  render(<Harness onSave={jest.fn()} />);
  fireEvent.press(screen.getByTestId("dob-sheet-backdrop"));
  report(late);
  expect(labelText()).toBe("Select date");
  expect(announce).not.toHaveBeenCalled();
});

it("reports count again on the next open", () => {
  const onSave = jest.fn();
  render(<Harness onSave={onSave} />);
  fireEvent.press(screen.getByTestId("dob-sheet-backdrop"));
  report(late);
  fireEvent.press(screen.getByTestId("reopen"));
  report(moved);
  expect(labelText()).toBe(formatDobLong(moved));
  expect(announce).toHaveBeenCalledWith(formatDobLong(moved), { queue: true });
  fireEvent.press(screen.getByTestId("dob-sheet-done"));
  expect(onSave).toHaveBeenCalledWith(moved, true);
});
