/**
 * The appearance controls (specs/signup-gk 8.2 to 8.4, board GKT-04): the
 * Welcome ThemeSwitch and the Profile > Account theme row write the one
 * stored preference, use radio semantics, show Auto when nothing is stored,
 * and change the theme through the root dip (an instant cut under Reduce
 * Motion).
 */
import * as React from "react";
import { Appearance, StyleSheet } from "react-native";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { colorScheme } from "nativewind";

// Every backgroundColor the dip veil rendered with, in order (so a frame
// that is replaced in the same act is still seen).
const mockVeilColors: unknown[] = [];
jest.mock("react-native-reanimated", () => {
  const mock = require("react-native-reanimated/mock");
  const R = require("react");
  const { StyleSheet: SS } = require("react-native");
  const Base = mock.default.View;
  const View = R.forwardRef((props: { testID?: string; style?: unknown }, ref: unknown) => {
    if (props.testID === "theme-dip-veil") mockVeilColors.push(SS.flatten(props.style)?.backgroundColor);
    return R.createElement(Base, { ...props, ref });
  });
  return {
    ...mock,
    __esModule: true,
    default: { ...mock.default, View },
    useSharedValue: (init: unknown) => R.useRef(mock.useSharedValue(init)).current,
    cancelAnimation: jest.fn(),
    withTiming: jest.fn(mock.withTiming),
  };
});
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock("@/lib/auth/hooks", () => ({ useAuth: () => ({ athlete: null, signOut: jest.fn() }) }));
jest.mock("@/lib/invites/pending-invite", () => ({ clearPendingInvite: jest.fn() }));
jest.mock("@/lib/video/sign-out-guard", () => ({ confirmSignOutWithPendingUploads: jest.fn() }));
const mockTrack = jest.fn();
jest.mock("@/lib/analytics", () => ({ track: (...a: unknown[]) => mockTrack(...a), trackOnce: jest.fn() }));

import { withTiming } from "react-native-reanimated";
import { ThemeProvider } from "@/lib/theme";
import {
  THEME_STORAGE_KEY,
  __resetThemePreferenceForTests,
  canPredictScheme,
  notePhoneScheme,
  predictScheme,
  restoreThemePreference,
} from "@/lib/theme/theme-preference";
import { __setReduceMotionForTests, duration, haptics } from "@/lib/motion";
import { darkTokens, lightTokens } from "@/lib/tokens";
import { SEGMENT, ThemeSwitch } from "@/components/ui/elo-system/theme-switch";
import { THEME_DIP_SWAP_TIMEOUT_MS } from "@/lib/theme/theme-dip";
import { AccountSection } from "@/components/profile/account-section";

const mockWithTiming = withTiming as jest.Mock;
const realSetScheme = colorScheme.set;
const setScheme = jest.spyOn(colorScheme, "set");
const select = jest.spyOn(haptics, "select");

async function mount(ui: React.ReactElement, stored?: string) {
  if (stored) await AsyncStorage.setItem(THEME_STORAGE_KEY, stored);
  await act(async () => {
    await restoreThemePreference();
  });
  render(<ThemeProvider>{ui}</ThemeProvider>);
}

beforeEach(async () => {
  mockTrack.mockClear();
  await AsyncStorage.clear();
  __resetThemePreferenceForTests();
  act(() => colorScheme.set("system"));
  __setReduceMotionForTests(false);
  mockWithTiming.mockClear();
  setScheme.mockClear();
  select.mockClear();
});

describe("ThemeSwitch", () => {
  it("is a radiogroup named Appearance with Auto, Light, Dark in that order", async () => {
    await mount(<ThemeSwitch surface="welcome" />);
    const group = screen.getByTestId("theme-switch");
    expect(group.props.accessibilityRole).toBe("radiogroup");
    expect(group.props.accessibilityLabel).toBe("Appearance");
    const radios = within(group).getAllByRole("radio");
    expect(radios.map((r) => r.props.accessibilityLabel)).toEqual([
      "Auto appearance, matches your phone",
      "Light appearance",
      "Dark appearance",
    ]);
  });

  it("shows Auto when nothing is stored, with checked as the only state", async () => {
    await mount(<ThemeSwitch surface="welcome" />);
    const auto = screen.getByTestId("theme-switch-system");
    expect(auto.props.accessibilityState).toEqual({ checked: true });
    expect(screen.getByTestId("theme-switch-dark").props.accessibilityState).toEqual({ checked: false });
    expect(screen.getByTestId("theme-switch-system-edge")).toBeTruthy();
    expect(screen.queryByTestId("theme-switch-dark-edge")).toBeNull();
  });

  it("shows a stored choice", async () => {
    await mount(<ThemeSwitch surface="welcome" />, "dark");
    expect(screen.getByTestId("theme-switch-dark").props.accessibilityState).toEqual({ checked: true });
  });

  it("segments are 44 x 32 with hitSlop 6 top and bottom (a 44 x 44 target)", async () => {
    await mount(<ThemeSwitch surface="welcome" />);
    const seg = screen.getByTestId("theme-switch-light");
    expect(SEGMENT).toEqual({ width: 44, height: 32 });
    expect(seg.props.hitSlop).toEqual({ top: 6, bottom: 6 });
    expect(StyleSheet.flatten(screen.getByTestId("theme-switch").props.style).overflow).toBe("visible");
  });

  it("a tap saves the choice, plays the select haptic and moves the selection", async () => {
    await mount(<ThemeSwitch surface="welcome" />);
    await act(async () => {
      fireEvent.press(screen.getByTestId("theme-switch-light"));
    });
    expect(select).toHaveBeenCalledTimes(1);
    await expect(AsyncStorage.getItem(THEME_STORAGE_KEY)).resolves.toBe("light");
    expect(setScheme).toHaveBeenLastCalledWith("light");
    expect(screen.getByTestId("theme-switch-light").props.accessibilityState).toEqual({ checked: true });
    expect(screen.getByTestId("theme-switch-light-edge")).toBeTruthy();
    expect(screen.queryByTestId("theme-switch-system-edge")).toBeNull();
  });

  it("a tap on the current choice does nothing", async () => {
    await mount(<ThemeSwitch surface="welcome" />, "light");
    setScheme.mockClear();
    await act(async () => {
      fireEvent.press(screen.getByTestId("theme-switch-light"));
    });
    expect(select).not.toHaveBeenCalled();
    expect(setScheme).not.toHaveBeenCalled();
    expect(mockTrack).not.toHaveBeenCalled();
  });

  it("tracks theme_changed once per real change, with the surface it is given", async () => {
    await mount(<ThemeSwitch surface="welcome" />);
    await act(async () => {
      fireEvent.press(screen.getByTestId("theme-switch-dark"));
    });
    expect(mockTrack).toHaveBeenCalledTimes(1);
    expect(mockTrack).toHaveBeenCalledWith("theme_changed", { preference: "dark", surface: "welcome" });
    await act(async () => {
      fireEvent.press(screen.getByTestId("theme-switch-dark"));
    });
    expect(mockTrack).toHaveBeenCalledTimes(1);
    await act(async () => {
      fireEvent.press(screen.getByTestId("theme-switch-system"));
    });
    expect(mockTrack).toHaveBeenCalledTimes(2);
    expect(mockTrack).toHaveBeenLastCalledWith("theme_changed", { preference: "system", surface: "welcome" });
  });

  it("a quick repeat tap on the same choice before the redraw tracks once", async () => {
    await mount(<ThemeSwitch surface="welcome" />);
    await act(async () => {
      const dark = screen.getByTestId("theme-switch-dark");
      fireEvent.press(dark);
      fireEvent.press(dark);
    });
    expect(mockTrack).toHaveBeenCalledTimes(1);
    expect(mockTrack).toHaveBeenCalledWith("theme_changed", { preference: "dark", surface: "welcome" });
  });

  it("tracks theme_changed only once the choice is saved", async () => {
    await mount(<ThemeSwitch surface="welcome" />);
    let release: (() => void) | undefined;
    const write = jest.spyOn(AsyncStorage, "setItem").mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    // setItem is the storage mock's own jest.fn: a one-off implementation,
    // no restore (restoring would strip the mock's storage).
    await act(async () => {
      fireEvent.press(screen.getByTestId("theme-switch-light"));
    });
    expect(write).toHaveBeenCalledWith(THEME_STORAGE_KEY, "light");
    expect(mockTrack).not.toHaveBeenCalled();
    await act(async () => {
      release!();
    });
    expect(mockTrack).toHaveBeenCalledTimes(1);
    expect(mockTrack).toHaveBeenCalledWith("theme_changed", { preference: "light", surface: "welcome" });
  });

  it("tracks the surface it is given", async () => {
    await mount(<ThemeSwitch surface="profile" />);
    await act(async () => {
      fireEvent.press(screen.getByTestId("theme-switch-light"));
    });
    expect(mockTrack).toHaveBeenCalledWith("theme_changed", { preference: "light", surface: "profile" });
  });
});

describe("the dip", () => {
  it("fades to the old void, swaps, then fades out, each over duration.instant", async () => {
    await mount(<ThemeSwitch surface="welcome" />, "light");
    const veil = screen.getByTestId("theme-dip-veil", { includeHiddenElements: true });
    expect(StyleSheet.flatten(veil.props.style).backgroundColor).not.toBe(darkTokens.bgPrimary);
    mockWithTiming.mockClear();
    await act(async () => {
      fireEvent.press(screen.getByTestId("theme-switch-dark"));
    });
    const calls = mockWithTiming.mock.calls.map(([to, cfg]) => [to, cfg.duration]);
    expect(calls).toEqual([
      [1, duration.instant],
      [0, duration.instant],
    ]);
    expect(setScheme).toHaveBeenLastCalledWith("dark");
    // The veil lifts in the new theme's void.
    expect(StyleSheet.flatten(screen.getByTestId("theme-dip-veil", { includeHiddenElements: true }).props.style).backgroundColor).toBe(
      darkTokens.bgPrimary,
    );
  });

  it("is an instant cut under Reduce Motion, haptic kept", async () => {
    __setReduceMotionForTests(true);
    await mount(<ThemeSwitch surface="welcome" />, "light");
    mockWithTiming.mockClear();
    await act(async () => {
      fireEvent.press(screen.getByTestId("theme-switch-dark"));
    });
    expect(mockWithTiming).not.toHaveBeenCalled();
    expect(setScheme).toHaveBeenLastCalledWith("dark");
    expect(select).toHaveBeenCalledTimes(1);
  });

  it("a second tap during the fade in wins: Light then Dark applies Dark, and the dip ends", async () => {
    jest.useFakeTimers();
    try {
      await mount(<ThemeSwitch surface="welcome" />, "dark");
      // Hold the fade in open: the swap waits until it completes.
      let fadeInDone: ((finished: boolean) => void) | undefined;
      mockWithTiming.mockClear();
      mockWithTiming.mockImplementationOnce((to: number, _cfg: unknown, cb: (finished: boolean) => void) => {
        fadeInDone = cb;
        return to;
      });
      setScheme.mockClear();

      await act(async () => {
        fireEvent.press(screen.getByTestId("theme-switch-light"));
      });
      await act(async () => {
        fireEvent.press(screen.getByTestId("theme-switch-dark"));
      });
      // Still covering: nothing applied yet, one fade in only.
      expect(setScheme).not.toHaveBeenCalled();
      expect(mockWithTiming).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("theme-switch-dark").props.accessibilityState).toEqual({ checked: true });

      // The fade in completes: the latest choice (Dark) is applied, never Light.
      act(() => fadeInDone!(true));
      expect(setScheme).toHaveBeenCalledTimes(1);
      expect(setScheme).toHaveBeenLastCalledWith("dark");
      await expect(AsyncStorage.getItem(THEME_STORAGE_KEY)).resolves.toBe("dark");

      // Dark was already on screen, so nothing re-renders: the swap timeout
      // lifts the veil, not before.
      act(() => jest.advanceTimersByTime(THEME_DIP_SWAP_TIMEOUT_MS - 1));
      expect(mockWithTiming).toHaveBeenCalledTimes(1);
      act(() => jest.advanceTimersByTime(1));
      expect(mockWithTiming).toHaveBeenCalledTimes(2);
      expect(mockWithTiming.mock.calls[1][0]).toBe(0);

      // Back to idle: the next change dips again from the start.
      mockWithTiming.mockClear();
      await act(async () => {
        fireEvent.press(screen.getByTestId("theme-switch-light"));
      });
      expect(mockWithTiming.mock.calls.map(([to]) => to)).toEqual([1, 0]);
      expect(setScheme).toHaveBeenLastCalledWith("light");
    } finally {
      jest.useRealTimers();
    }
  });

  it("the swap waits 300 ms for the new theme to render before lifting the veil", () => {
    expect(THEME_DIP_SWAP_TIMEOUT_MS).toBe(300);
  });

  it("Light or Dark to Auto always dips (the phone cannot be read under an override)", async () => {
    // Light on a light phone, then Auto: the phone may have gone dark while
    // Light was on, and the OS reports only the override, so dip.
    jest.useFakeTimers();
    try {
      await mount(<ThemeSwitch surface="welcome" />, "light");
      mockWithTiming.mockClear();
      await act(async () => {
        fireEvent.press(screen.getByTestId("theme-switch-system"));
      });
      expect(mockWithTiming.mock.calls.map(([to]) => to)).toEqual([1]);
      expect(setScheme).toHaveBeenLastCalledWith("system");
      // Here the phone was light after all: nothing re-renders, and the swap
      // timeout lifts the veil.
      act(() => jest.advanceTimersByTime(THEME_DIP_SWAP_TIMEOUT_MS));
      expect(mockWithTiming.mock.calls.map(([to]) => to)).toEqual([1, 0]);
    } finally {
      jest.useRealTimers();
    }
  });

  it("Dark to Auto on a device: the OS is not read while the override lifts; the veil takes the rendered theme", async () => {
    // A device: Appearance.setColorScheme is async (iOS main queue, Android
    // runOnUiThread), so getColorScheme keeps reporting the old override, and
    // NativeWind keeps the old scheme, until the appearance event. The phone
    // went light while Dark was on; the last noted phone scheme is dark.
    jest.useFakeTimers();
    let appearance: jest.SpyInstance | undefined;
    try {
      await mount(<ThemeSwitch surface="welcome" />, "dark");
      notePhoneScheme("dark");
      const os = { phone: "light" as "light" | "dark", override: "dark" as "light" | "dark" | null };
      let pending: string | undefined;
      appearance = jest.spyOn(Appearance, "getColorScheme").mockImplementation(() => os.override ?? os.phone);
      setScheme.mockImplementation((value: string) => {
        pending = value;
      });
      const appearanceEvent = () => {
        os.override = pending === "system" ? null : (pending as "light" | "dark");
        pending = undefined;
        act(() => realSetScheme(os.override ?? os.phone));
      };

      let fadeInDone: ((finished: boolean) => void) | undefined;
      mockWithTiming.mockClear();
      mockWithTiming.mockImplementationOnce((to: number, _cfg: unknown, cb: (finished: boolean) => void) => {
        fadeInDone = cb;
        return to;
      });
      await act(async () => {
        fireEvent.press(screen.getByTestId("theme-switch-system"));
      });
      const veilColor = () =>
        StyleSheet.flatten(screen.getByTestId("theme-dip-veil", { includeHiddenElements: true }).props.style).backgroundColor;
      // Covering in the old theme's void.
      expect(veilColor()).toBe(darkTokens.bgPrimary);

      appearance.mockClear();
      mockVeilColors.length = 0;
      act(() => fadeInDone!(true));
      expect(setScheme).toHaveBeenLastCalledWith("system");
      expect(pending).toBe("system");
      // The swap neither read the OS (it still reports the override) nor
      // guessed: the veil keeps the old void while the screen is covered.
      expect(appearance).not.toHaveBeenCalled();
      expect(veilColor()).toBe(darkTokens.bgPrimary);
      expect(canPredictScheme("system")).toBe(false);
      expect(predictScheme("system")).toBe("dark");
      expect(appearance).not.toHaveBeenCalled();
      expect(mockWithTiming.mock.calls.map(([to]) => to)).toEqual([1]);
      expect(mockVeilColors).not.toContain(lightTokens.bgPrimary);

      // The appearance event: the phone's light renders, the veil follows it
      // and lifts, and the phone scheme is known again.
      appearanceEvent();
      expect(veilColor()).toBe(lightTokens.bgPrimary);
      expect(mockWithTiming.mock.calls.map(([to]) => to)).toEqual([1, 0]);
      expect(canPredictScheme("system")).toBe(true);
      expect(predictScheme("system")).toBe("light");
    } finally {
      setScheme.mockImplementation(realSetScheme);
      appearance?.mockRestore();
      jest.useRealTimers();
    }
  });

  it("Dark to Auto on a dark phone: no appearance event, the veil lifts in the dark void, a later phone change cuts", async () => {
    // A device whose phone is already dark: lifting the Dark override does not
    // change the window's appearance, so no appearance event fires and nothing
    // re-renders. The swap timeout lifts the veil (still the dark void), and
    // the lift stays pending until the phone next changes under Auto, which
    // then renders without a dip and makes the phone readable again.
    jest.useFakeTimers();
    let appearance: jest.SpyInstance | undefined;
    try {
      await mount(<ThemeSwitch surface="welcome" />, "dark");
      notePhoneScheme("dark");
      const os = { phone: "dark" as "light" | "dark", override: "dark" as "light" | "dark" | null };
      appearance = jest.spyOn(Appearance, "getColorScheme").mockImplementation(() => os.override ?? os.phone);
      // Native lift with no event: the override goes, NativeWind is not told.
      setScheme.mockImplementation((value: string) => {
        os.override = value === "system" ? null : (value as "light" | "dark");
      });

      mockWithTiming.mockClear();
      await act(async () => {
        fireEvent.press(screen.getByTestId("theme-switch-system"));
      });
      // Auto from an override always dips: the fade in ran and the swap applied Auto.
      expect(setScheme).toHaveBeenLastCalledWith("system");
      expect(mockWithTiming.mock.calls.map(([to]) => to)).toEqual([1]);
      const veilColor = () =>
        StyleSheet.flatten(screen.getByTestId("theme-dip-veil", { includeHiddenElements: true }).props.style).backgroundColor;
      expect(veilColor()).toBe(darkTokens.bgPrimary);

      mockVeilColors.length = 0;
      act(() => jest.advanceTimersByTime(THEME_DIP_SWAP_TIMEOUT_MS - 1));
      expect(mockWithTiming.mock.calls.map(([to]) => to)).toEqual([1]);
      act(() => jest.advanceTimersByTime(1));
      // The veil lifts via the swap timeout, in the dark void throughout.
      expect(mockWithTiming.mock.calls.map(([to]) => to)).toEqual([1, 0]);
      expect(veilColor()).toBe(darkTokens.bgPrimary);
      expect(mockVeilColors).not.toContain(lightTokens.bgPrimary);
      // Nothing rendered since the lift, so the phone is not read yet.
      expect(canPredictScheme("system")).toBe(false);

      // Later the phone goes light under Auto: its appearance event renders
      // light with no dip, and the phone is readable again.
      os.phone = "light";
      act(() => realSetScheme("light"));
      expect(veilColor()).toBe(lightTokens.bgPrimary);
      expect(mockWithTiming.mock.calls.map(([to]) => to)).toEqual([1, 0]);
      expect(canPredictScheme("system")).toBe(true);
      expect(predictScheme("system")).toBe("light");
    } finally {
      setScheme.mockImplementation(realSetScheme);
      appearance?.mockRestore();
      jest.useRealTimers();
    }
  });

  it("does not dip when the scheme on screen does not change", async () => {
    // Auto on a light phone, then Light: same scheme, plain swap.
    await mount(<ThemeSwitch surface="welcome" />);
    mockWithTiming.mockClear();
    await act(async () => {
      fireEvent.press(screen.getByTestId("theme-switch-light"));
    });
    expect(mockWithTiming).not.toHaveBeenCalled();
  });
});

describe("Profile > Account theme row", () => {
  it("lists Auto, Light, Dark as radios and shows Auto when nothing is stored", async () => {
    await mount(<AccountSection />);
    const group = screen.getByTestId("theme-row");
    expect(group.props.accessibilityRole).toBe("radiogroup");
    const radios = within(group).getAllByRole("radio");
    expect(radios.map((r) => r.props.accessibilityLabel)).toEqual(["Auto theme", "Light theme", "Dark theme"]);
    expect(within(group).getByText("Auto")).toBeTruthy();
    expect(screen.queryByText("System")).toBeNull();
    expect(screen.getByTestId("theme-option-system").props.accessibilityState).toEqual({ checked: true });
  });

  it("reflects the stored choice and writes the same key", async () => {
    await mount(<AccountSection />, "dark");
    expect(screen.getByTestId("theme-option-dark").props.accessibilityState).toEqual({ checked: true });
    await act(async () => {
      fireEvent.press(screen.getByTestId("theme-option-system"));
    });
    await expect(AsyncStorage.getItem(THEME_STORAGE_KEY)).resolves.toBe("system");
    expect(screen.getByTestId("theme-option-system").props.accessibilityState).toEqual({ checked: true });
  });

  it("tracks theme_changed from Profile only once the choice is saved", async () => {
    await mount(<AccountSection />, "dark");
    let release: (() => void) | undefined;
    const write = jest.spyOn(AsyncStorage, "setItem").mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    await act(async () => {
      fireEvent.press(screen.getByTestId("theme-option-light"));
    });
    expect(write).toHaveBeenCalledWith(THEME_STORAGE_KEY, "light");
    expect(mockTrack).not.toHaveBeenCalled();
    await act(async () => {
      release!();
    });
    expect(mockTrack).toHaveBeenCalledWith("theme_changed", { preference: "light", surface: "profile" });
  });

  it("tracks theme_changed from Profile on a real change only", async () => {
    await mount(<AccountSection />, "dark");
    await act(async () => {
      fireEvent.press(screen.getByTestId("theme-option-dark"));
    });
    expect(mockTrack).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.press(screen.getByTestId("theme-option-light"));
    });
    expect(mockTrack).toHaveBeenCalledTimes(1);
    expect(mockTrack).toHaveBeenCalledWith("theme_changed", { preference: "light", surface: "profile" });
  });
});
