/**
 * DobSheet: what you see is what you save (jits-643p.19 redesign). The date
 * the wheels last reported is the large label above them; Done commits
 * exactly that date and closes at once, with no timer and no wait, even
 * while a wheel still coasts. Before any report, a first open (or a clamped
 * under-18 date) shows "Select date" and Done passes `touched` false, so the
 * chip saves nothing. The picker is fed only the opening date (never its own
 * changes back), and each open starts afresh from `initial` (review fix,
 * jits-643p.5).
 *
 * Source: apps/mobile/components/onboarding/dob-sheet.tsx,
 * apps/mobile/lib/onboarding/use-dob-draft.ts
 */
import * as React from "react";
import { AccessibilityInfo } from "react-native";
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
const mockWindow = { current: { width: 375, fontScale: 1 } };
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ ...mockWindow.current, height: 800, scale: 3 }),
}));

import { DobSheet, DOB_DONE_MAX_FONT_SCALE, DOB_LABEL_MAX_FONT_SCALE, dobLabelFontScaleCap, dobLabelMinHeight } from "@/components/onboarding/dob-sheet";
import { dobBounds, formatDobLong } from "@/lib/onboarding/dob";

const bounds = dobBounds(new Date(2026, 11, 18, 12));
const opening = new Date(2008, 11, 18, 12);
const moved = new Date(1996, 2, 14, 12);
const later = new Date(1994, 2, 14, 12);

const report = (date: Date | undefined) => act(() => mockPickerOnChange?.({ type: "set" }, date));
const label = () => screen.getByTestId("dob-sheet-label");
const labelText = () => label().props.children as string;

let announce: jest.SpyInstance;
beforeEach(() => {
  mockPickerValues.length = 0;
  mockPickerOnChange = null;
  announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions").mockImplementation(() => {});
});
afterEach(() => announce.mockRestore());

function renderSheet(over: Partial<React.ComponentProps<typeof DobSheet>> = {}) {
  const onDone = jest.fn();
  const onClose = jest.fn();
  const props = { visible: true, initial: opening, bounds, hasDate: false, onDone, onClose, ...over };
  const utils = render(<DobSheet {...props} />);
  return { ...utils, props, onDone, onClose };
}

describe("the label above the wheels", () => {
  it("follows every reported change, spelled out in the athlete's locale", () => {
    renderSheet({ hasDate: true });
    expect(labelText()).toBe(formatDobLong(opening));
    report(moved);
    expect(labelText()).toBe(formatDobLong(moved));
    report(later);
    expect(labelText()).toBe(formatDobLong(later));
    expect(label().props.accessibilityLabel).toBe(`Date of birth, ${formatDobLong(later)}`);
    expect(label().props.maxFontSizeMultiplier).toBe(DOB_LABEL_MAX_FONT_SCALE);
  });

  it("never shrinks: no font-fit props, it wraps at large text instead (iOS can collapse a fitted line to 4pt)", () => {
    renderSheet({ hasDate: true });
    expect(DOB_LABEL_MAX_FONT_SCALE).toBe(1.6);
    expect(label().props.adjustsFontSizeToFit).toBeUndefined();
    expect(label().props.minimumFontScale).toBeUndefined();
    expect(label().props.numberOfLines).toBeUndefined();
  });

  it("Done caps its text at 1.6x, so at AX5 it never squeezes the label until a month breaks mid-word (review fix)", () => {
    renderSheet({ hasDate: true });
    expect(DOB_DONE_MAX_FONT_SCALE).toBe(1.6);
    expect(screen.getByText("Done").props.maxFontSizeMultiplier).toBe(DOB_DONE_MAX_FONT_SCALE);
  });

  describe("a width-aware cap, so 'September' never breaks mid-word (jits-643p.23)", () => {
    /** Done at 1x, erring wide, as the sheet bounds it: four callout capitals of 0.8em plus caps-l tracking. */
    const DONE_W = 4 * (0.8 * 14 + 1.68);
    /** 'September', 9 mono headline cells of 14.4pt at 1x. */
    const SEPTEMBER = 9 * 24 * 0.6;
    afterEach(() => {
      mockWindow.current = { width: 375, fontScale: 1 };
    });

    it("is the largest hundredth where the longest word and Done fit the row: 1.6 from 375pt, 1.5 at 320pt", () => {
      expect(dobLabelFontScaleCap(375)).toBe(DOB_LABEL_MAX_FONT_SCALE);
      expect(dobLabelFontScaleCap(430)).toBe(DOB_LABEL_MAX_FONT_SCALE);
      expect(dobLabelFontScaleCap(338)).toBe(DOB_LABEL_MAX_FONT_SCALE);
      expect(dobLabelFontScaleCap(337)).toBe(1.59);
      expect(dobLabelFontScaleCap(320)).toBe(1.5);
      // Never below 1: maxFontSizeMultiplier ignores values under 1.
      expect(dobLabelFontScaleCap(200)).toBe(1);
    });

    it.each([298, 300, 320, 330, 337, 338, 360, 375, 390, 430])("at %ipt the capped word fits beside the capped Done, and a hundredth more would not (below the 1.6 cap)", (w) => {
      const s = dobLabelFontScaleCap(w);
      expect(SEPTEMBER * s).toBeLessThanOrEqual(w - 48 - DONE_W * Math.min(s, 1.6) + 1e-9);
      if (s < DOB_LABEL_MAX_FONT_SCALE && s > 1) {
        const next = s + 0.01;
        expect(SEPTEMBER * next).toBeGreaterThan(w - 48 - DONE_W * Math.min(next, 1.6));
      }
    });

    it("320pt at AX5: the label and Done both cap at 1.5, 'September' (194.4pt) fits its column, and two lines are held", () => {
      mockWindow.current = { width: 320, fontScale: 3.1 };
      renderSheet({ hasDate: true });
      report(new Date(1999, 8, 30, 12)); // "September 30, 1999"
      expect(label().props.maxFontSizeMultiplier).toBe(1.5);
      expect(screen.getByText("Done").props.maxFontSizeMultiplier).toBe(1.5);
      expect(SEPTEMBER * 1.5).toBeLessThanOrEqual(320 - 48 - DONE_W * 1.5);
      const style = Object.assign({}, ...[label().props.style].flat(3).filter(Boolean)) as { minHeight?: number };
      expect(style.minHeight).toBe(Math.ceil(2 * 29 * 1.5));
      expect(dobLabelMinHeight(320, 3.1)).toBe(Math.ceil(2 * 29 * 1.5));
      expect(label().props.adjustsFontSizeToFit).toBeUndefined();
    });

    it("375pt at AX5 keeps the 1.6 caps (unchanged)", () => {
      mockWindow.current = { width: 375, fontScale: 3.1 };
      renderSheet({ hasDate: true });
      expect(label().props.maxFontSizeMultiplier).toBe(1.6);
      expect(screen.getByText("Done").props.maxFontSizeMultiplier).toBe(1.6);
    });
  });

  describe("keeps one height while the wheels spin (review nit)", () => {
    const style = () => Object.assign({}, ...[label().props.style].flat(3).filter(Boolean)) as { minHeight?: number };
    const at = (width: number, fontScale: number) => {
      mockWindow.current = { width, fontScale };
    };
    afterEach(() => {
      mockWindow.current = { width: 375, fontScale: 1 };
    });

    it("375pt at 1x: every date fits one line, so no reserved line", () => {
      at(375, 1);
      renderSheet({ hasDate: true });
      expect(dobLabelMinHeight(375, 1)).toBeUndefined();
      expect(style().minHeight).toBeUndefined();
    });

    it("375pt at 1.3x: two headline lines are held for a short date and a long one alike", () => {
      at(375, 1.3);
      renderSheet({ hasDate: true });
      const twoLines = Math.ceil(2 * 29 * 1.3);
      expect(style().minHeight).toBe(twoLines);
      report(new Date(1996, 4, 1, 12)); // "May 1, 1996", one line
      expect(style().minHeight).toBe(twoLines);
      report(new Date(1999, 8, 30, 12)); // "September 30, 1999", wraps
      expect(style().minHeight).toBe(twoLines);
    });

    it("AX5 holds two lines at the 1.6x cap; a 320pt phone holds them even at 1x", () => {
      expect(dobLabelMinHeight(375, 3.1)).toBe(Math.ceil(2 * 29 * DOB_LABEL_MAX_FONT_SCALE));
      expect(dobLabelMinHeight(320, 1)).toBe(2 * 29);
      expect(dobLabelMinHeight(430, 1)).toBeUndefined();
    });
  });

  it("a first open with nothing reported reads Select date (Done would save nothing)", () => {
    renderSheet({ hasDate: false });
    expect(labelText()).toBe("Select date");
    expect(label().props.accessibilityLabel).toBe("Date of birth, not set");
    report(moved);
    expect(labelText()).toBe(formatDobLong(moved));
  });

  it("a report with no date changes nothing", () => {
    renderSheet({ hasDate: true });
    report(undefined);
    expect(labelText()).toBe(formatDobLong(opening));
  });

  it("VoiceOver hears each new date once, queued, never a repeat of the same date", () => {
    renderSheet();
    report(moved);
    report(new Date(moved));
    report(later);
    expect(announce.mock.calls).toEqual([
      [formatDobLong(moved), { queue: true }],
      [formatDobLong(later), { queue: true }],
    ]);
  });
});

describe("Done", () => {
  it("commits the label's date at once, with no timer, and is never greyed or busy", () => {
    jest.useFakeTimers();
    try {
      const { onDone } = renderSheet();
      report(moved);
      report(later);
      const done = screen.getByTestId("dob-sheet-done");
      expect(done.props.accessibilityState?.busy).toBeFalsy();
      expect(done.props.accessibilityState?.disabled).toBeFalsy();
      const timersBefore = jest.getTimerCount();
      fireEvent.press(done);
      // Synchronous: no timer advanced, and Done scheduled none.
      expect(onDone).toHaveBeenCalledTimes(1);
      expect(onDone).toHaveBeenCalledWith(later, true);
      expect(jest.getTimerCount()).toBe(timersBefore);
    } finally {
      jest.useRealTimers();
    }
  });

  it("mid-spin saves what the label shows: the newest report, never the opening date (jits-643p.12)", () => {
    const { onDone } = renderSheet();
    report(moved); // a wheel came to rest
    // Another fling is still coasting and has reported nothing: the label still shows `moved`.
    expect(labelText()).toBe(formatDobLong(moved));
    fireEvent.press(screen.getByTestId("dob-sheet-done"));
    expect(onDone).toHaveBeenCalledWith(moved, true);
  });

  it("first open with nothing reported passes untouched (the chip saves nothing)", () => {
    const { onDone } = renderSheet({ hasDate: false });
    fireEvent.press(screen.getByTestId("dob-sheet-done"));
    expect(onDone).toHaveBeenCalledWith(opening, false);
  });

  it("a report after Done does not commit again", () => {
    const { onDone } = renderSheet();
    report(moved);
    fireEvent.press(screen.getByTestId("dob-sheet-done"));
    report(later);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("the backdrop and Android back close without a commit", () => {
    const { onDone, onClose } = renderSheet();
    report(moved);
    fireEvent.press(screen.getByTestId("dob-sheet-backdrop"));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onDone).not.toHaveBeenCalled();
  });
});

describe("the picker and each open", () => {
  it("the picker keeps the opening date while changes arrive (never fed its own change back)", () => {
    renderSheet();
    report(moved);
    report(later);
    for (const v of mockPickerValues) expect(v).toEqual(opening);
  });

  it("reopening shows the opening date on its first frame and forgets the last open's report", () => {
    const { rerender, props, onDone } = renderSheet({ hasDate: false });
    report(moved);
    // Closed without Done, then opened again.
    rerender(<DobSheet {...props} visible={false} initial={new Date(opening)} />);
    mockPickerValues.length = 0;
    rerender(<DobSheet {...props} visible initial={new Date(opening)} />);
    expect(mockPickerValues.length).toBeGreaterThan(0);
    for (const v of mockPickerValues) expect(v).toEqual(opening);
    expect(labelText()).toBe("Select date");
    fireEvent.press(screen.getByTestId("dob-sheet-done"));
    expect(onDone).toHaveBeenCalledWith(opening, false);
  });

  it("reopening after a commit shows the committed date on the label and the wheels", () => {
    const { rerender, props, onDone } = renderSheet({ hasDate: false });
    report(moved);
    fireEvent.press(screen.getByTestId("dob-sheet-done"));
    // The chip now holds `moved`, so the next open starts there.
    rerender(<DobSheet {...props} visible={false} initial={moved} hasDate />);
    mockPickerValues.length = 0;
    rerender(<DobSheet {...props} visible initial={new Date(moved)} hasDate />);
    for (const v of mockPickerValues) expect(v).toEqual(moved);
    expect(labelText()).toBe(formatDobLong(moved));
    fireEvent.press(screen.getByTestId("dob-sheet-done"));
    expect(onDone).toHaveBeenLastCalledWith(moved, false);
  });
});
