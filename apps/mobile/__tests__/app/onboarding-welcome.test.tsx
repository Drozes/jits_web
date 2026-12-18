/**
 * Welcome (specs/signup-gk 5 row W, jits-643p.4): copy from COPY-DECK G-01,
 * the appearance switch, Apple only on iOS with the flag, Google through the
 * auth context, email to the Email screen, Sign in to Login, no challenge
 * code link. Every way in starts a G·K signup attempt (latch), and an SSO
 * success tracks `signed_in` with surface `welcome` and goes to the resolver.
 *
 * Source: app/onboarding/welcome.tsx, components/onboarding/welcome-*.tsx,
 * lib/onboarding/use-welcome-sso.ts
 */
import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("@/lib/onboarding/use-onboarding-guard", () => ({
  useOnboardingGuard: () => ({ status: "ready", resolved: "welcome", hasInvite: false }),
}));
const mockReplace = jest.fn();
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: mockReplace, push: mockPush }) }));
const mockSignInWithGoogle = jest.fn();
jest.mock("@/lib/auth/hooks", () => ({ useAuth: () => ({ signInWithGoogle: mockSignInWithGoogle }) }));
const mockAppleSignIn = jest.fn();
let mockAppleAvailable = true;
jest.mock("@/lib/auth/apple", () => ({
  signInWithApple: () => mockAppleSignIn(),
  useAppleSignInAvailable: () => mockAppleAvailable,
}));
jest.mock("expo-apple-authentication", () => {
  const { Pressable } = jest.requireActual("react-native");
  return {
    AppleAuthenticationButton: ({ onPress }: { onPress: () => void }) => (
      <Pressable testID="apple-native-button" onPress={onPress} />
    ),
    AppleAuthenticationButtonType: { SIGN_IN: 0, CONTINUE: 1 },
    AppleAuthenticationButtonStyle: { WHITE: 0, BLACK: 1 },
  };
});
const mockEnv = { appleFlag: true };
jest.mock("@/lib/env", () => {
  const env = { ...jest.requireActual("@/lib/env") };
  Object.defineProperty(env, "APPLE_SIGN_IN_ENABLED", { get: () => mockEnv.appleFlag });
  return env;
});
const mockTrack = jest.fn();
jest.mock("@/lib/analytics", () => ({ track: (...a: unknown[]) => mockTrack(...a), trackOnce: jest.fn() }));
const mockToastError = jest.fn();
jest.mock("@/components/ui", () => ({ toast: { error: (...a: unknown[]) => mockToastError(...a) } }));
const mockStartAttempt = jest.fn((..._a: unknown[]) => Promise.resolve());
jest.mock("@/lib/onboarding/latch", () => ({ startSignupAttempt: (...a: unknown[]) => mockStartAttempt(...a) }));

import OnboardingWelcomeScreen from "@/app/onboarding/welcome";
import { WELCOME_COPY } from "@/components/onboarding/welcome-hero";

const flush = () => act(async () => {});
const DASHES = [String.fromCharCode(0x2014), String.fromCharCode(0x2013)];

beforeEach(() => {
  jest.clearAllMocks();
  mockAppleAvailable = true;
  mockEnv.appleFlag = true;
});

it("shows the G-01 copy, the appearance switch and the Sign in line, and no challenge code link", () => {
  render(<OnboardingWelcomeScreen />);
  expect(screen.getByText(WELCOME_COPY.title)).toBeTruthy();
  expect(screen.getByText(WELCOME_COPY.lead)).toBeTruthy();
  for (const f of WELCOME_COPY.features) {
    expect(screen.getByText(f.title)).toBeTruthy();
    expect(screen.getByText(f.body)).toBeTruthy();
  }
  expect(screen.getByTestId("welcome-theme-switch")).toBeTruthy();
  expect(screen.getByLabelText("Already have an account? Sign in")).toBeTruthy();
  expect(screen.queryByText(/challenge code/i)).toBeNull();
  const all = JSON.stringify(WELCOME_COPY);
  for (const d of DASHES) expect(all.includes(d)).toBe(false);
});

it("the title is a header and the CTA order is Apple, Google, email", () => {
  render(<OnboardingWelcomeScreen />);
  expect(screen.getByRole("header", { name: WELCOME_COPY.title })).toBeTruthy();
  const ids = ["apple-native-button", "welcome-google", "welcome-email", "welcome-sign-in"];
  const tree = JSON.stringify(screen.toJSON());
  const positions = ids.map((id) => tree.indexOf(`"testID":"${id}"`));
  expect(positions.every((p) => p >= 0)).toBe(true);
  expect([...positions].sort((a, b) => a - b)).toEqual(positions);
});

it("hides Apple off iOS-availability or with the flag off", () => {
  mockAppleAvailable = false;
  const { unmount } = render(<OnboardingWelcomeScreen />);
  expect(screen.queryByTestId("welcome-apple")).toBeNull();
  unmount();
  mockAppleAvailable = true;
  mockEnv.appleFlag = false;
  render(<OnboardingWelcomeScreen />);
  expect(screen.queryByTestId("welcome-apple")).toBeNull();
  expect(screen.getByTestId("welcome-google")).toBeTruthy();
});

it("Apple success starts a G·K attempt, tracks signed_in (welcome) and goes to the resolver", async () => {
  mockAppleSignIn.mockResolvedValue({ status: "signed_in" });
  render(<OnboardingWelcomeScreen />);
  fireEvent.press(screen.getByTestId("apple-native-button"));
  await flush();
  expect(mockStartAttempt).toHaveBeenCalledWith("gk");
  expect(mockTrack).toHaveBeenCalledWith("signed_in", { method: "apple", surface: "welcome" });
  expect(mockReplace).toHaveBeenCalledWith("/onboarding");
});

it("Google success tracks signed_in (welcome) and goes to the resolver", async () => {
  mockSignInWithGoogle.mockResolvedValue({ error: null });
  render(<OnboardingWelcomeScreen />);
  fireEvent.press(screen.getByTestId("welcome-google"));
  await flush();
  expect(mockStartAttempt).toHaveBeenCalledWith("gk");
  expect(mockSignInWithGoogle).toHaveBeenCalledTimes(1);
  expect(mockTrack).toHaveBeenCalledWith("signed_in", { method: "google", surface: "welcome" });
  expect(mockReplace).toHaveBeenCalledWith("/onboarding");
});

it("a cancel is silent and an error toasts; neither tracks or routes", async () => {
  mockSignInWithGoogle.mockResolvedValue({ error: null, cancelled: true });
  mockAppleSignIn.mockResolvedValue({ status: "error", message: "Apple sign-in failed. Try again or use email." });
  render(<OnboardingWelcomeScreen />);
  fireEvent.press(screen.getByTestId("welcome-google"));
  await flush();
  expect(mockToastError).not.toHaveBeenCalled();
  fireEvent.press(screen.getByTestId("apple-native-button"));
  await flush();
  expect(mockToastError).toHaveBeenCalledWith("Apple sign-in failed. Try again or use email.");
  expect(mockTrack).not.toHaveBeenCalled();
  expect(mockReplace).not.toHaveBeenCalled();
});

it("a second SSO tap while one runs is ignored", async () => {
  let resolve: (v: unknown) => void = () => {};
  mockSignInWithGoogle.mockReturnValue(new Promise((r) => (resolve = r)));
  render(<OnboardingWelcomeScreen />);
  fireEvent.press(screen.getByTestId("welcome-google"));
  fireEvent.press(screen.getByTestId("apple-native-button"));
  await flush();
  expect(mockAppleSignIn).not.toHaveBeenCalled();
  resolve({ error: null });
  await flush();
  expect(mockReplace).toHaveBeenCalledTimes(1);
});

it("Continue with email starts a G·K attempt and opens the Email screen", async () => {
  render(<OnboardingWelcomeScreen />);
  fireEvent.press(screen.getByTestId("welcome-email"));
  await flush();
  expect(mockStartAttempt).toHaveBeenCalledWith("gk");
  expect(mockPush).toHaveBeenCalledWith("/onboarding/email");
});

it("a double tap on Continue with email opens the Email screen once", async () => {
  let release: () => void = () => {};
  mockStartAttempt.mockReturnValueOnce(new Promise<void>((r) => (release = r)));
  render(<OnboardingWelcomeScreen />);
  fireEvent.press(screen.getByTestId("welcome-email"));
  fireEvent.press(screen.getByTestId("welcome-email"));
  release();
  await flush();
  expect(mockStartAttempt).toHaveBeenCalledTimes(1);
  expect(mockPush).toHaveBeenCalledTimes(1);
});

it("while an SSO runs, Continue with email is disabled and Apple shows busy", async () => {
  let resolve: (v: unknown) => void = () => {};
  mockAppleSignIn.mockReturnValue(new Promise((r) => (resolve = r)));
  render(<OnboardingWelcomeScreen />);
  fireEvent.press(screen.getByTestId("apple-native-button"));
  await flush();
  expect(screen.getByTestId("welcome-email").props.accessibilityState?.disabled).toBe(true);
  expect(screen.getByTestId("welcome-apple").props.accessibilityState?.busy).toBe(true);
  expect(screen.getByTestId("welcome-apple-spinner")).toBeTruthy();
  fireEvent.press(screen.getByTestId("welcome-email"));
  await flush();
  expect(mockPush).not.toHaveBeenCalled();
  resolve({ status: "cancelled" });
  await flush();
  expect(screen.getByTestId("welcome-email").props.accessibilityState?.disabled).toBe(false);
  expect(screen.queryByTestId("welcome-apple-spinner")).toBeNull();
});

it("Google busy disables Continue with email too", async () => {
  let resolve: (v: unknown) => void = () => {};
  mockSignInWithGoogle.mockReturnValue(new Promise((r) => (resolve = r)));
  render(<OnboardingWelcomeScreen />);
  fireEvent.press(screen.getByTestId("welcome-google"));
  await flush();
  expect(screen.getByTestId("welcome-google").props.accessibilityState?.busy).toBe(true);
  expect(screen.getByTestId("welcome-email").props.accessibilityState?.disabled).toBe(true);
  resolve({ error: null, cancelled: true });
  await flush();
});

it("Sign in opens Login", () => {
  render(<OnboardingWelcomeScreen />);
  fireEvent.press(screen.getByTestId("welcome-sign-in"));
  expect(mockPush).toHaveBeenCalledWith("/login");
  expect(mockStartAttempt).not.toHaveBeenCalled();
});
