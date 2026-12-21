/**
 * Your game, 3 of 4 (specs/signup-gk section 5 row 3; board GK-06; owner
 * decisions 2026-12-18 for the lbs / kg toggle and the tappable Continue):
 * gender, a 50 to 400 lbs weight and a valid Instagram handle gate the save.
 * Continue is never disabled: while anything is invalid it is dimmed and a
 * tap saves nothing, shows every applicable error ("Pick one to continue"
 * under Gender, the range error under Weight) and moves focus to the first
 * invalid control in screen order (gender by screen reader focus with the
 * error in its hint, weight or Instagram by keyboard focus). kg is converted
 * for display and saved as pounds, nothing autofocuses, and the save moves on
 * to Where you train.
 *
 * Source: apps/mobile/app/onboarding/game.tsx, components/onboarding/weight-field.tsx
 */
import * as React from "react";
import * as RN from "react-native";
import { Keyboard, TextInput } from "react-native";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

let mockAuth: Record<string, unknown> = {};
jest.mock("@/lib/auth/hooks", () => ({ useAuth: () => mockAuth }));
let mockHasInvite = false;
jest.mock("@/lib/onboarding/use-onboarding-guard", () => ({
  useOnboardingGuard: () => ({ status: "ready", resolved: "game", hasInvite: mockHasInvite }),
}));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
jest.mock("@/lib/layout/window-insets", () => ({ useWindowInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }) }));
const mockPush = jest.fn();
const mockDismissTo = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush, dismissTo: mockDismissTo, replace: jest.fn() }) }));
const mockTrack = jest.fn();
jest.mock("@/lib/analytics", () => ({ track: (...a: unknown[]) => mockTrack(...a) }));
const mockUpdate = jest.fn();
jest.mock("@jits/shared/api/athlete-profile", () => ({ updateMyAthleteProfile: (...a: unknown[]) => mockUpdate(...a) }));

import OnboardingGameScreen, { GAME_COPY } from "@/app/onboarding/game";

const refreshAthlete = jest.fn();
function signIn(athlete: Record<string, unknown> = {}) {
  mockAuth = { user: { id: "u1" }, athlete: { id: "a1", status: "pending", ...athlete }, refreshAthlete };
}

const isDisabled = () => screen.getByTestId("onboarding-game-continue").props.accessibilityState?.disabled === true;
const weight = () => screen.getByTestId("game-weight");

beforeEach(() => {
  jest.clearAllMocks();
  mockHasInvite = false;
  refreshAthlete.mockResolvedValue(true);
  mockUpdate.mockImplementation(async (_c, id, fields) => ({ ok: true, data: { id, ...fields } }));
  signIn();
});

it("renders the step with helper copy and no autofocus", () => {
  render(<OnboardingGameScreen />);
  expect(screen.getByTestId("onboarding-game")).toBeTruthy();
  expect(screen.getByText("3 of 4")).toBeTruthy();
  expect(screen.getByText("Used for competition brackets.")).toBeTruthy();
  expect(screen.getByText("Used for weight class matching.")).toBeTruthy();
  expect(weight().props.autoFocus).toBeFalsy();
  expect(weight().props.keyboardType).toBe("decimal-pad");
  expect(screen.getByTestId("game-instagram").props.autoFocus).toBeFalsy();
});

const isDimmed = () => {
  const style = [screen.getByTestId("onboarding-game-continue").props.style].flat(Infinity);
  return style.some((st: { opacity?: number } | undefined) => st?.opacity != null && st.opacity < 1);
};
const RANGE_LBS = "Enter a weight between 50 and 400 lbs.";

it("Continue stays tappable but dimmed while the weight is missing; a tap shows the range error and focuses the field", () => {
  const focus = jest.spyOn(TextInput.prototype, "focus");
  render(<OnboardingGameScreen />);
  fireEvent.press(screen.getByTestId("game-gender-F"));
  expect(isDisabled()).toBe(false);
  expect(isDimmed()).toBe(true);
  expect(screen.queryByText(RANGE_LBS)).toBeNull();
  fireEvent.press(screen.getByTestId("onboarding-game-continue"));
  expect(screen.getByText(RANGE_LBS)).toBeTruthy();
  expect(focus).toHaveBeenCalledTimes(1);
  fireEvent.press(screen.getByTestId("onboarding-game-continue"));
  expect(focus).toHaveBeenCalledTimes(2);
  expect(mockUpdate).not.toHaveBeenCalled();
  focus.mockRestore();
});

it("out of range (unrounded lbs) shows the error on blur, and a tap keeps it without saving", () => {
  render(<OnboardingGameScreen />);
  fireEvent.press(screen.getByTestId("game-gender-F"));
  fireEvent.changeText(weight(), "49.96");
  expect(screen.queryByText(RANGE_LBS)).toBeNull();
  expect(isDisabled()).toBe(false);
  fireEvent(weight(), "blur");
  expect(screen.getByText(RANGE_LBS)).toBeTruthy();
  fireEvent.press(screen.getByTestId("onboarding-game-continue"));
  expect(mockUpdate).not.toHaveBeenCalled();
  fireEvent.changeText(weight(), "145");
  expect(isDimmed()).toBe(false);
  expect(screen.queryByText(RANGE_LBS)).toBeNull();
});

/** Runs `requestAnimationFrame` callbacks at once, so screen reader focus lands inside the press's act. */
const syncFrames = () =>
  jest.spyOn(global, "requestAnimationFrame").mockImplementation((cb: FrameRequestCallback) => {
    cb(0);
    return 0;
  });
const focusedTestIds = (spy: jest.SpyInstance) =>
  spy.mock.calls.map((c) => (c[0] as unknown as { props: { testID: string } }).props.testID);

describe("missing gender (owner decision 2026-12-18)", () => {
  afterEach(() => jest.restoreAllMocks());

  it("alone: Continue is dimmed but tappable; a tap shows Pick one to continue, focuses the first segment and saves nothing", () => {
    syncFrames();
    const a11yFocus = jest.spyOn(RN.AccessibilityInfo, "sendAccessibilityEvent").mockImplementation(() => {});
    const textFocus = jest.spyOn(TextInput.prototype, "focus");
    const dismiss = jest.spyOn(Keyboard, "dismiss");
    render(<OnboardingGameScreen />);
    fireEvent.changeText(weight(), "145");
    expect(isDisabled()).toBe(false);
    expect(isDimmed()).toBe(true);
    expect(screen.queryByText(GAME_COPY.genderError)).toBeNull();
    expect(screen.getByTestId("game-gender-M").props.accessibilityHint).toBeUndefined();
    expect(screen.getByTestId("game-gender-M").props.accessibilityLabel).toBe("Male");

    fireEvent.press(screen.getByTestId("onboarding-game-continue"));
    expect(screen.getByText(GAME_COPY.genderError)).toBeTruthy();
    expect(screen.queryByText(RANGE_LBS)).toBeNull();
    expect(focusedTestIds(a11yFocus)).toEqual(["game-gender-M"]);
    expect(a11yFocus.mock.calls[0][1]).toBe("focus");
    expect(textFocus).not.toHaveBeenCalled();
    expect(dismiss).toHaveBeenCalledTimes(1);
    // Every segment's label carries the error (heard with VoiceOver hints off
    // too), its hint adds only "Required", and it draws the negative edge.
    expect(screen.getByTestId("game-gender-M").props.accessibilityLabel).toBe("Male, Pick one to continue");
    expect(screen.getByTestId("game-gender-F").props.accessibilityLabel).toBe("Female, Pick one to continue");
    for (const id of ["game-gender-M", "game-gender-F"]) {
      expect(screen.getByTestId(id).props.accessibilityHint).toBe("Required");
      expect(screen.getByTestId(id).props.className).toContain("border-negative");
    }
    // Every tap moves focus again.
    fireEvent.press(screen.getByTestId("onboarding-game-continue"));
    expect(a11yFocus).toHaveBeenCalledTimes(2);
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("with the weight missing too: both errors show at once, focus goes to gender (first in screen order), not the weight", () => {
    syncFrames();
    const a11yFocus = jest.spyOn(RN.AccessibilityInfo, "sendAccessibilityEvent").mockImplementation(() => {});
    const textFocus = jest.spyOn(TextInput.prototype, "focus");
    render(<OnboardingGameScreen />);
    expect(isDisabled()).toBe(false);
    fireEvent.press(screen.getByTestId("onboarding-game-continue"));
    expect(screen.getByText(GAME_COPY.genderError)).toBeTruthy();
    expect(screen.getByText(RANGE_LBS)).toBeTruthy();
    expect(focusedTestIds(a11yFocus)).toEqual(["game-gender-M"]);
    expect(textFocus).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();

    // Picking a gender clears its error; the next tap focuses the weight.
    fireEvent.press(screen.getByTestId("game-gender-F"));
    expect(screen.queryByText(GAME_COPY.genderError)).toBeNull();
    expect(screen.getByText(RANGE_LBS)).toBeTruthy();
    fireEvent.press(screen.getByTestId("onboarding-game-continue"));
    expect(textFocus).toHaveBeenCalledTimes(1);
    expect((textFocus.mock.instances[0] as unknown as { props?: { testID?: string } }).props?.testID).toBe("game-weight");
    expect(a11yFocus).toHaveBeenCalledTimes(1);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("the error clears once a gender is picked: hint and negative edge go, the line stays mounted, and Continue saves", async () => {
    syncFrames();
    jest.spyOn(RN.AccessibilityInfo, "sendAccessibilityEvent").mockImplementation(() => {});
    render(<OnboardingGameScreen />);
    fireEvent.changeText(weight(), "145");
    fireEvent.press(screen.getByTestId("onboarding-game-continue"));
    expect(screen.getByText(GAME_COPY.genderError)).toBeTruthy();
    fireEvent.press(screen.getByTestId("game-gender-M"));
    expect(screen.queryByText(GAME_COPY.genderError)).toBeNull();
    expect(screen.getByTestId("game-gender-error")).toBeTruthy();
    for (const id of ["game-gender-M", "game-gender-F"]) {
      expect(screen.getByTestId(id).props.accessibilityHint).toBeUndefined();
      expect(screen.getByTestId(id).props.className).not.toContain("border-negative");
    }
    expect(screen.getByTestId("game-gender-M").props.accessibilityLabel).toBe("Male");
    expect(screen.getByTestId("game-gender-F").props.accessibilityLabel).toBe("Female");
    expect(isDimmed()).toBe(false);
    fireEvent.press(screen.getByTestId("onboarding-game-continue"));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/onboarding/train"));
    expect(mockUpdate).toHaveBeenCalledWith({}, "a1", { gender: "M", current_weight: 145, instagram_handle: null });
  });

  it("iOS: the error is spoken once per tap, by the focus move onto the segment whose label carries it (no announcement on top)", () => {
    syncFrames();
    const a11yFocus = jest.spyOn(RN.AccessibilityInfo, "sendAccessibilityEvent").mockImplementation(() => {});
    const announce = jest.spyOn(RN.AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
    render(<OnboardingGameScreen />);
    fireEvent.changeText(weight(), "145");
    fireEvent.press(screen.getByTestId("onboarding-game-continue"));
    expect(screen.getByTestId("game-gender-error").props.accessibilityRole).toBe("alert");
    expect(a11yFocus).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("game-gender-M").props.accessibilityLabel).toBe("Male, Pick one to continue");
    // A second tap: one more focus move, still no announcement.
    fireEvent.press(screen.getByTestId("onboarding-game-continue"));
    expect(a11yFocus).toHaveBeenCalledTimes(2);
    expect(announce).not.toHaveBeenCalled();
  });

  it("Android: focus goes through setAccessibilityFocus(findNodeHandle(first segment)); the line is no live region", () => {
    syncFrames();
    const original = RN.Platform.OS;
    Object.defineProperty(RN.Platform, "OS", { value: "android", configurable: true });
    const setFocus = jest.spyOn(RN.AccessibilityInfo, "setAccessibilityFocus").mockImplementation(() => {});
    const send = jest.spyOn(RN.AccessibilityInfo, "sendAccessibilityEvent").mockImplementation(() => {});
    // The real module object (the `import * as RN` namespace is a copy).
    const rn = require("react-native") as typeof RN;
    const handle = jest.fn((_: unknown) => 42);
    const realHandle = Object.getOwnPropertyDescriptor(rn, "findNodeHandle")!;
    Object.defineProperty(rn, "findNodeHandle", { value: handle, configurable: true });
    try {
      render(<OnboardingGameScreen />);
      fireEvent.changeText(weight(), "145");
      fireEvent.press(screen.getByTestId("onboarding-game-continue"));
      // Other views on the screen call findNodeHandle too; the focus target is the first segment.
      const targets = handle.mock.calls.map((c) => (c[0] as { props?: { testID?: string } } | null)?.props?.testID);
      expect(targets.filter((id) => id?.startsWith("game-gender"))).toEqual(["game-gender-M"]);
      expect(setFocus).toHaveBeenCalledTimes(1);
      expect(setFocus).toHaveBeenCalledWith(42);
      expect(send).not.toHaveBeenCalled();
      expect(screen.getByTestId("game-gender-error").props.accessibilityLiveRegion).toBe("none");
      expect(screen.getByTestId("game-gender-M").props.accessibilityLabel).toBe("Male, Pick one to continue");
      expect(screen.getByTestId("game-gender-M").props.accessibilityHint).toBe("Required");
    } finally {
      Object.defineProperty(rn, "findNodeHandle", realHandle);
      Object.defineProperty(RN.Platform, "OS", { value: original, configurable: true });
    }
  });
});

it("switching to kg shows the converted weight, labels the field in kilograms, and saves pounds", async () => {
  render(<OnboardingGameScreen />);
  fireEvent.press(screen.getByTestId("game-gender-M"));
  fireEvent.changeText(weight(), "165");
  fireEvent.press(screen.getByTestId("game-weight-unit-kg"));
  expect(weight().props.value).toBe("74.8");
  expect(weight().props.accessibilityLabel).toBe("Weight in kilograms");
  fireEvent.press(screen.getByTestId("game-weight-unit-lbs"));
  expect(weight().props.value).toBe("165");
  fireEvent.press(screen.getByTestId("game-weight-unit-kg"));
  fireEvent.press(screen.getByTestId("onboarding-game-continue"));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/onboarding/train"));
  expect(mockUpdate).toHaveBeenCalledWith({}, "a1", { gender: "M", current_weight: 165, instagram_handle: null });
});

it("a kg weight typed in kg saves its pounds rounded to 0.1; out of range shows the kg bounds", async () => {
  render(<OnboardingGameScreen />);
  fireEvent.press(screen.getByTestId("game-gender-F"));
  fireEvent.press(screen.getByTestId("game-weight-unit-kg"));
  fireEvent.changeText(weight(), "190");
  fireEvent(weight(), "blur");
  expect(screen.getByText("Enter a weight between 22.7 and 181.4 kg.")).toBeTruthy();
  fireEvent.press(screen.getByTestId("onboarding-game-continue"));
  expect(mockUpdate).not.toHaveBeenCalled();
  fireEvent.changeText(weight(), "61.5");
  fireEvent.press(screen.getByTestId("onboarding-game-continue"));
  await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
  expect(mockUpdate.mock.calls[0][2]).toMatchObject({ gender: "F", current_weight: 135.6 });
});

it("an invalid Instagram handle dims Continue; a tap focuses the handle and saves nothing; a valid one is saved normalized", async () => {
  const focus = jest.spyOn(TextInput.prototype, "focus");
  render(<OnboardingGameScreen />);
  fireEvent.press(screen.getByTestId("game-gender-M"));
  fireEvent.changeText(weight(), "170");
  fireEvent.changeText(screen.getByTestId("game-instagram"), "bad handle!");
  expect(isDisabled()).toBe(false);
  expect(isDimmed()).toBe(true);
  fireEvent.press(screen.getByTestId("onboarding-game-continue"));
  expect(focus).toHaveBeenCalledTimes(1);
  expect((focus.mock.instances[0] as unknown as { props?: { testID?: string } }).props?.testID).toBe("game-instagram");
  expect(mockUpdate).not.toHaveBeenCalled();
  expect(screen.queryByText(GAME_COPY.genderError)).toBeNull();
  expect(screen.queryByText(RANGE_LBS)).toBeNull();
  focus.mockRestore();
  fireEvent.changeText(screen.getByTestId("game-instagram"), "@Ana.Silva");
  expect(isDimmed()).toBe(false);
  fireEvent.press(screen.getByTestId("onboarding-game-continue"));
  await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
  expect(mockUpdate.mock.calls[0][2]).toMatchObject({ instagram_handle: "ana.silva" });
  expect(mockUpdate.mock.calls[0][2]).not.toHaveProperty("status");
});

it("resuming prefills gender, weight in lbs and the handle", () => {
  signIn({ gender: "F", current_weight: 135.6, instagram_handle: "ana" });
  render(<OnboardingGameScreen />);
  expect(screen.getByTestId("game-gender-F").props.accessibilityState).toMatchObject({ checked: true });
  expect(weight().props.value).toBe("135.6");
  expect(screen.getByTestId("game-instagram").props.value).toBe("@ana");
  expect(isDisabled()).toBe(false);
});

it("a failed save shows the inline error and stays", async () => {
  mockUpdate.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } });
  signIn({ gender: "M", current_weight: 170 });
  render(<OnboardingGameScreen />);
  fireEvent.press(screen.getByTestId("onboarding-game-continue"));
  expect(await screen.findByText("Couldn't save. Check your connection and try again.")).toBeTruthy();
  expect(mockPush).not.toHaveBeenCalled();
  expect(refreshAthlete).not.toHaveBeenCalled();
});

describe("step events (jits-643p.24)", () => {
  it("a refused tap tracks a validation error per tap; a successful save tracks completion", async () => {
    render(<OnboardingGameScreen />);
    fireEvent.press(screen.getByTestId("onboarding-game-continue"));
    expect(mockTrack.mock.calls).toEqual([["onboarding_step_error", { step: "game", kind: "validation" }]]);
    mockTrack.mockClear();
    fireEvent.press(screen.getByTestId("game-gender-F"));
    fireEvent.changeText(weight(), "165");
    fireEvent.press(screen.getByTestId("onboarding-game-continue"));
    await waitFor(() => expect(mockPush).toHaveBeenCalled());
    expect(mockTrack.mock.calls).toEqual([["onboarding_step_completed", { step: "game", step_index: 3 }]]);
  });
});

it("Back returns to About you", () => {
  render(<OnboardingGameScreen />);
  fireEvent.press(screen.getByTestId("onboarding-game-step-bar-back"));
  expect(mockDismissTo).toHaveBeenCalledWith("/onboarding/about");
});

describe("invite banner (jits-643p.8 S9, spec 5.2)", () => {
  it("with a pending invite, shows the challenge banner", () => {
    mockHasInvite = true;
    render(<OnboardingGameScreen />);
    expect(screen.getByTestId("invite-banner").props.accessibilityLabel).toBe("Your training partner challenged you. Create your account to accept.");
    expect(screen.getByText("Your training partner challenged you.")).toBeTruthy();
  });

  it("without one, no banner", () => {
    render(<OnboardingGameScreen />);
    expect(screen.queryByTestId("invite-banner")).toBeNull();
  });
});
