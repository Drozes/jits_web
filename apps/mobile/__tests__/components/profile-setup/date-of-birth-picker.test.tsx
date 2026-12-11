/**
 * The date of birth picker's under-18 cutoff (maximumDate) follows the UTC
 * calendar date, like the claim RPC's age check, so the picker never allows
 * a date the server calls underage, and never blocks one it allows.
 *
 * Source: apps/mobile/components/profile-setup/date-of-birth-picker.tsx
 */
import * as React from "react";
import { Modal, Platform } from "react-native";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";

const mockPickerProps: Array<Record<string, unknown>> = [];
const mockAndroidOpen = jest.fn();
jest.mock("@react-native-community/datetimepicker", () => {
  const { View } = jest.requireActual("react-native");
  const Picker = (props: Record<string, unknown>) => {
    mockPickerProps.push(props);
    return <View testID="native-dob-picker" />;
  };
  return { __esModule: true, default: Picker, DateTimePickerAndroid: { open: (...a: unknown[]) => mockAndroidOpen(...a) } };
});
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@/lib/theme/use-theme", () => ({ useThemedTokens: () => ({ card: "#111", cardForeground: "#eee" }) }));

import { DateOfBirthPicker } from "@/components/profile-setup/date-of-birth-picker";

const ymdLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

describe("DateOfBirthPicker maximumDate (18 years before the UTC date)", () => {
  const originalTz = process.env.TZ;
  const originalOs = Platform.OS;
  // A zone behind UTC: at 01:00 UTC on Oct 2 it is still Oct 1 locally, so a
  // cutoff built from the local date would be a day early.
  beforeAll(() => {
    process.env.TZ = "America/Toronto";
  });
  afterAll(() => {
    process.env.TZ = originalTz;
  });
  beforeEach(() => {
    mockPickerProps.length = 0;
    mockAndroidOpen.mockReset();
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-10-02T01:00:00Z"));
  });
  afterEach(() => {
    jest.useRealTimers();
    Object.defineProperty(Platform, "OS", { value: originalOs, configurable: true });
  });

  it("iOS: the spinner's maximumDate is the 18th birthday on today's UTC date", () => {
    expect(new Date().getDate()).toBe(1); // the pin is in effect: local date is behind
    render(<DateOfBirthPicker value="" onChange={jest.fn()} />);
    fireEvent.press(screen.getByRole("button"));
    const props = mockPickerProps[mockPickerProps.length - 1];
    expect(ymdLocal(props.maximumDate as Date)).toBe("2008-10-02");
    // With no value, the spinner starts on the cutoff itself.
    expect(ymdLocal(props.value as Date)).toBe("2008-10-02");
  });

  it("Android: the dialog opens with the same UTC cutoff", () => {
    Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
    render(<DateOfBirthPicker value="" onChange={jest.fn()} />);
    fireEvent.press(screen.getByRole("button"));
    expect(mockAndroidOpen).toHaveBeenCalledTimes(1);
    expect(ymdLocal(mockAndroidOpen.mock.calls[0][0].maximumDate)).toBe("2008-10-02");
  });

  it("shows the under-18 error for a date after the UTC cutoff, not for the cutoff itself", () => {
    const { rerender } = render(<DateOfBirthPicker value="2008-10-02" onChange={jest.fn()} />);
    expect(screen.queryByText("You must be at least 18 to compete.")).toBeNull();
    rerender(<DateOfBirthPicker value="2008-10-03" onChange={jest.fn()} />);
    expect(screen.getByText("You must be at least 18 to compete.")).toBeTruthy();
  });
});

describe("DateOfBirthPicker maximumDate on 29 February", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it("is 28 February 18 years back (that year has no 29th), never 1 March", () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2028-02-29T12:00:00Z"));
    mockPickerProps.length = 0;
    render(<DateOfBirthPicker value="" onChange={jest.fn()} />);
    fireEvent.press(screen.getByRole("button"));
    const props = mockPickerProps[mockPickerProps.length - 1];
    expect(ymdLocal(props.maximumDate as Date)).toBe("2010-02-28");
  });
});

describe("DateOfBirthPicker iOS sheet (WP1 chrome)", () => {
  const originalOs = Platform.OS;
  beforeEach(() => {
    mockPickerProps.length = 0;
    Object.defineProperty(Platform, "OS", { value: "ios", configurable: true });
  });
  afterEach(() => {
    Object.defineProperty(Platform, "OS", { value: originalOs, configurable: true });
  });

  const modalVisible = () => screen.UNSAFE_getByType(Modal).props.visible as boolean;

  it("the backdrop is a labeled button that closes without committing", () => {
    const onChange = jest.fn();
    render(<DateOfBirthPicker value="" onChange={onChange} />);
    fireEvent.press(screen.getByRole("button"));
    expect(modalVisible()).toBe(true);
    const backdrop = screen.getByTestId("dob-picker-backdrop");
    expect(backdrop.props.accessibilityLabel).toBe("Close date picker");
    fireEvent.press(backdrop);
    expect(modalVisible()).toBe(false);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("the wheels and Done sit in the sheet, not inside the backdrop", () => {
    render(<DateOfBirthPicker value="" onChange={jest.fn()} />);
    fireEvent.press(screen.getByRole("button"));
    const backdrop = screen.getByTestId("dob-picker-backdrop");
    const sheet = screen.getByTestId("dob-picker-sheet");
    expect(backdrop.findAllByProps({ testID: "native-dob-picker" })).toHaveLength(0);
    expect(sheet.findAllByProps({ testID: "native-dob-picker" }).length).toBeGreaterThan(0);
    expect(within(sheet).getByText("Done")).toBeTruthy();
  });

  it("Done commits a picked date and closes", () => {
    const onChange = jest.fn();
    render(<DateOfBirthPicker value="" onChange={onChange} />);
    fireEvent.press(screen.getByRole("button"));
    const props = mockPickerProps[mockPickerProps.length - 1];
    act(() => {
      (props.onChange as (e: unknown, d: Date) => void)({}, new Date(2000, 4, 15, 12));
    });
    fireEvent.press(screen.getByText("Done"));
    expect(onChange).toHaveBeenCalledWith("2000-05-15");
    expect(modalVisible()).toBe(false);
  });
});

describe("one tap opens it while a text field has the keyboard up (jits-6mk1.4 review d)", () => {
  const { Keyboard } = require("react-native");
  const originalOs = Platform.OS;
  let listeners: Record<string, () => void>;
  beforeEach(() => {
    Object.defineProperty(Platform, "OS", { value: "ios", configurable: true });
    listeners = {};
    jest.spyOn(Keyboard, "dismiss").mockImplementation(() => {});
    jest.spyOn(Keyboard, "addListener").mockImplementation(((evt: string, fn: () => void) => {
      listeners[evt] = fn;
      return { remove: jest.fn() };
    }) as never);
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
    Object.defineProperty(Platform, "OS", { value: originalOs, configurable: true });
  });

  const sheetOpen = () => screen.UNSAFE_getAllByType(Modal).some((m) => m.props.visible);

  it("keyboard down: opens at once (and still dismisses)", () => {
    jest.spyOn(Keyboard, "isVisible").mockReturnValue(false);
    render(<DateOfBirthPicker value="" onChange={jest.fn()} />);
    fireEvent.press(screen.getByRole("button"));
    expect(Keyboard.dismiss).toHaveBeenCalled();
    expect(sheetOpen()).toBe(true);
  });

  it("keyboard up: dismisses it and opens once it has hidden", () => {
    jest.spyOn(Keyboard, "isVisible").mockReturnValue(true);
    render(<DateOfBirthPicker value="" onChange={jest.fn()} />);
    fireEvent.press(screen.getByRole("button"));
    expect(Keyboard.dismiss).toHaveBeenCalledTimes(1);
    expect(sheetOpen()).toBe(false);
    act(() => listeners.keyboardDidHide());
    expect(sheetOpen()).toBe(true);
  });

  it("keyboard up but no keyboardDidHide: opens after the fallback", () => {
    const { KEYBOARD_HIDE_FALLBACK_MS } = require("@/components/profile-setup/date-of-birth-picker");
    jest.useFakeTimers();
    jest.spyOn(Keyboard, "isVisible").mockReturnValue(true);
    render(<DateOfBirthPicker value="" onChange={jest.fn()} />);
    fireEvent.press(screen.getByRole("button"));
    act(() => {
      jest.advanceTimersByTime(KEYBOARD_HIDE_FALLBACK_MS);
    });
    expect(sheetOpen()).toBe(true);
  });
});

describe("a second tap while the keyboard hides (jits-6mk1.4 review R1)", () => {
  const { Keyboard } = require("react-native");
  const originalOs = Platform.OS;
  let listeners: Array<() => void>;
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
    Object.defineProperty(Platform, "OS", { value: originalOs, configurable: true });
  });
  const setup = (os: "ios" | "android") => {
    Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    listeners = [];
    jest.spyOn(Keyboard, "dismiss").mockImplementation(() => {});
    jest.spyOn(Keyboard, "isVisible").mockReturnValue(true);
    jest.spyOn(Keyboard, "addListener").mockImplementation(((_e: string, fn: () => void) => {
      listeners.push(fn);
      return { remove: jest.fn() };
    }) as never);
  };

  it.each(["ios", "android"] as const)("%s: adds one listener and timer, opens once, and a later tap opens again", (os) => {
    jest.useFakeTimers();
    setup(os);
    const timers = jest.spyOn(global, "setTimeout");
    render(<DateOfBirthPicker value="" onChange={jest.fn()} />);
    const before = timers.mock.calls.length;
    fireEvent.press(screen.getByRole("button"));
    fireEvent.press(screen.getByRole("button"));
    expect(listeners).toHaveLength(1);
    expect(timers.mock.calls.length - before).toBe(1);
    act(() => listeners[0]());
    act(() => {
      jest.runOnlyPendingTimers();
    });
    if (os === "android") expect(mockAndroidOpen).toHaveBeenCalledTimes(1);
    else expect(screen.UNSAFE_getAllByType(Modal).some((m) => m.props.visible)).toBe(true);
    // The ref is cleared once it has presented: the next tap works.
    fireEvent.press(screen.getAllByRole("button")[0]);
    expect(listeners).toHaveLength(2);
  });
});

describe("Edit Profile: a grandfathered stored date of birth under 18", () => {
  const ERROR = "You must be at least 18 to compete.";
  const STORED = "2010-05-05"; // 16 on 2026-10-02: joined under the old minimum
  const originalOs = Platform.OS;
  beforeEach(() => {
    mockPickerProps.length = 0;
    mockAndroidOpen.mockReset();
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-10-02T12:00:00Z"));
  });
  afterEach(() => {
    jest.useRealTimers();
    Object.defineProperty(Platform, "OS", { value: originalOs, configurable: true });
  });

  it("shows no under-age error while unchanged", () => {
    render(<DateOfBirthPicker value={STORED} onChange={jest.fn()} storedDob={STORED} />);
    expect(screen.queryByText(ERROR)).toBeNull();
    expect(screen.getByText("May 5, 2010")).toBeTruthy();
  });

  it("shows the error for a different under-18 date, and none for an 18+ one", () => {
    const { rerender } = render(<DateOfBirthPicker value="2010-05-06" onChange={jest.fn()} storedDob={STORED} />);
    expect(screen.getByText(ERROR)).toBeTruthy();
    rerender(<DateOfBirthPicker value="2000-01-01" onChange={jest.fn()} storedDob={STORED} />);
    expect(screen.queryByText(ERROR)).toBeNull();
  });

  it("new user (no stored date): the same under-18 date still shows the error", () => {
    render(<DateOfBirthPicker value={STORED} onChange={jest.fn()} />);
    expect(screen.getByText(ERROR)).toBeTruthy();
  });

  it("Android: opens clamped to the cutoff (maximumDate unchanged); OK on it keeps the stored date", () => {
    Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
    const onChange = jest.fn();
    render(<DateOfBirthPicker value={STORED} onChange={onChange} storedDob={STORED} />);
    fireEvent.press(screen.getByRole("button"));
    const opts = mockAndroidOpen.mock.calls[0][0];
    expect(ymdLocal(opts.maximumDate)).toBe("2008-10-02");
    expect(ymdLocal(opts.value)).toBe("2008-10-02");
    expect((opts.value as Date).getTime()).toBeLessThanOrEqual(new Date(2008, 9, 2, 23, 59).getTime());
    act(() => opts.onChange({ type: "set" }, new Date(2008, 9, 2, 12)));
    expect(onChange).not.toHaveBeenCalled();
    act(() => opts.onChange({ type: "set" }, new Date(1999, 6, 1, 12)));
    expect(onChange).toHaveBeenCalledWith("1999-07-01");
  });

  it("iOS: the spinner opens on the cutoff; Done without moving keeps the stored date", () => {
    Object.defineProperty(Platform, "OS", { value: "ios", configurable: true });
    const onChange = jest.fn();
    render(<DateOfBirthPicker value={STORED} onChange={onChange} storedDob={STORED} />);
    fireEvent.press(screen.getByRole("button"));
    const props = mockPickerProps[mockPickerProps.length - 1];
    expect(ymdLocal(props.maximumDate as Date)).toBe("2008-10-02");
    expect(ymdLocal(props.value as Date)).toBe("2008-10-02");
    fireEvent.press(screen.getByText("Done"));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("iOS: a real pick from the clamped spinner is committed", () => {
    Object.defineProperty(Platform, "OS", { value: "ios", configurable: true });
    const onChange = jest.fn();
    render(<DateOfBirthPicker value={STORED} onChange={onChange} storedDob={STORED} />);
    fireEvent.press(screen.getByRole("button"));
    const props = mockPickerProps[mockPickerProps.length - 1];
    act(() => {
      (props.onChange as (e: unknown, d: Date) => void)({}, new Date(1999, 6, 1, 12));
    });
    fireEvent.press(screen.getByText("Done"));
    expect(onChange).toHaveBeenCalledWith("1999-07-01");
  });

  it("an 18+ stored date is not clamped: Done without moving commits it unchanged", () => {
    Object.defineProperty(Platform, "OS", { value: "ios", configurable: true });
    const onChange = jest.fn();
    render(<DateOfBirthPicker value="1995-01-01" onChange={onChange} storedDob="1995-01-01" />);
    fireEvent.press(screen.getByRole("button"));
    const props = mockPickerProps[mockPickerProps.length - 1];
    expect(ymdLocal(props.value as Date)).toBe("1995-01-01");
    fireEvent.press(screen.getByText("Done"));
    expect(onChange).toHaveBeenCalledWith("1995-01-01");
  });
});
