/**
 * Your game, 3 of 4 (specs/signup-gk section 5 row 3; board GK-06; owner
 * decisions 2026-12-18 for the lbs / kg toggle and the tappable Continue):
 * gender and a 50 to 400 lbs weight gate the save (a tap with the weight
 * missing or out of range shows the error and focuses the field), kg is converted for display and saved as pounds, an
 * invalid Instagram handle blocks Continue, nothing autofocuses, and the save
 * moves on to Where you train.
 *
 * Source: apps/mobile/app/onboarding/game.tsx, components/onboarding/weight-field.tsx
 */
import * as React from "react";
import { TextInput } from "react-native";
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
const mockUpdate = jest.fn();
jest.mock("@jits/shared/api/athlete-profile", () => ({ updateMyAthleteProfile: (...a: unknown[]) => mockUpdate(...a) }));

import OnboardingGameScreen from "@/app/onboarding/game";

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

it("a missing gender still disables Continue once the weight is in range", () => {
  render(<OnboardingGameScreen />);
  fireEvent.changeText(weight(), "145");
  expect(isDisabled()).toBe(true);
  fireEvent.press(screen.getByTestId("game-gender-M"));
  expect(isDisabled()).toBe(false);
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

it("an invalid Instagram handle blocks Continue; a valid one is saved normalized", async () => {
  render(<OnboardingGameScreen />);
  fireEvent.press(screen.getByTestId("game-gender-M"));
  fireEvent.changeText(weight(), "170");
  fireEvent.changeText(screen.getByTestId("game-instagram"), "bad handle!");
  expect(isDisabled()).toBe(true);
  fireEvent.changeText(screen.getByTestId("game-instagram"), "@Ana.Silva");
  expect(isDisabled()).toBe(false);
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
