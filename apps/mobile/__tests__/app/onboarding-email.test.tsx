/**
 * Email and password (specs/signup-gk 5 row E, PM14, jits-643p.4): Row C
 * copy, Show toggle, validation that never leaves Continue dead, `signUp`
 * reused, a returned session straight to the resolver (no "Account
 * created"), the confirm-email fallback without one, and "already
 * registered" offering Sign in instead with the email prefilled on Login.
 *
 * Source: app/onboarding/email.tsx, components/onboarding/email-*.tsx,
 * lib/onboarding/use-email-signup.ts
 */
import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
let mockHasInvite = false;
jest.mock("@/lib/onboarding/use-onboarding-guard", () => ({
  useOnboardingGuard: () => ({ status: "ready", resolved: "welcome", hasInvite: mockHasInvite }),
}));
const mockReplace = jest.fn();
const mockBack = jest.fn();
let mockCanGoBack = true;
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn(), back: mockBack, canGoBack: () => mockCanGoBack }),
}));
const mockSignUp = jest.fn();
jest.mock("@/lib/auth/hooks", () => ({ useAuth: () => ({ signUp: mockSignUp }) }));
const mockTrack = jest.fn();
jest.mock("@/lib/analytics", () => ({
  track: (...a: unknown[]) => mockTrack(...a),
  trackOnce: jest.fn(),
  setSignupFlowProperty: jest.fn(),
  getSignupFlowProperty: jest.fn(() => null),
}));
const mockStartAttempt = jest.fn((..._a: unknown[]) => Promise.resolve());
jest.mock("@/lib/onboarding/latch", () => ({ startSignupAttempt: (...a: unknown[]) => mockStartAttempt(...a) }));

import OnboardingEmailScreen from "@/app/onboarding/email";
import { EMAIL_SIGNUP_COPY, isAlreadyRegistered } from "@/lib/onboarding/use-email-signup";

const flush = () => act(async () => {});

function fill(email: string, password: string) {
  fireEvent.changeText(screen.getByTestId("email-input"), email);
  fireEvent.changeText(screen.getByTestId("password-input"), password);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockHasInvite = false;
  mockCanGoBack = true;
});

it("shows the Row C copy with labelled fields, keyboard appearance and the 8 character hint", () => {
  render(<OnboardingEmailScreen />);
  expect(screen.getByRole("header", { name: "Your email and a password" })).toBeTruthy();
  expect(screen.getByLabelText("Email")).toBeTruthy();
  expect(screen.getByLabelText("Password")).toBeTruthy();
  expect(screen.getByText(EMAIL_SIGNUP_COPY.passwordHint)).toBeTruthy();
  expect(screen.getByTestId("email-input").props.keyboardAppearance).toMatch(/light|dark/);
  expect(screen.getByTestId("email-continue")).toBeTruthy();
});

it("Show reveals the password and Hide masks it again", () => {
  render(<OnboardingEmailScreen />);
  expect(screen.getByTestId("password-input").props.secureTextEntry).toBe(true);
  fireEvent.press(screen.getByLabelText("Show password"));
  expect(screen.getByTestId("password-input").props.secureTextEntry).toBe(false);
  fireEvent.press(screen.getByLabelText("Hide password"));
  expect(screen.getByTestId("password-input").props.secureTextEntry).toBe(true);
});

it("Continue is dimmed but answers a tap: an invalid email shows its error and nothing is sent", async () => {
  render(<OnboardingEmailScreen />);
  const cta = screen.getByTestId("email-continue");
  expect(cta.props.accessibilityState?.disabled).not.toBe(true);
  fireEvent.press(cta);
  await flush();
  expect(screen.getByText(EMAIL_SIGNUP_COPY.emailInvalid)).toBeTruthy();
  expect(mockSignUp).not.toHaveBeenCalled();
});

it("a short password marks the hint and sends nothing", async () => {
  render(<OnboardingEmailScreen />);
  fill("ana@example.com", "short");
  fireEvent.press(screen.getByTestId("email-continue"));
  await flush();
  expect(screen.getByTestId("password-input-note").props.className).toContain("text-negative");
  expect(mockSignUp).not.toHaveBeenCalled();
});

it("a returned session goes straight to the resolver and tracks signup_submitted", async () => {
  mockSignUp.mockResolvedValue({ error: null, needsEmailConfirmation: false });
  mockHasInvite = true;
  render(<OnboardingEmailScreen />);
  fill(" ana@example.com ", "trainhard8");
  fireEvent.press(screen.getByTestId("email-continue"));
  await flush();
  expect(mockStartAttempt).toHaveBeenCalledWith("gk");
  expect(mockSignUp).toHaveBeenCalledWith("ana@example.com", "trainhard8");
  expect(mockTrack).toHaveBeenCalledWith("signup_submitted", {
    method: "email",
    needs_email_confirmation: false,
    has_invite: true,
    flow: "gk",
  });
  expect(mockReplace).toHaveBeenCalledWith("/onboarding");
  expect(screen.queryByText(/Account created/i)).toBeNull();
});

it("no session shows the confirm-email fallback, whose button goes to Login with the email", async () => {
  mockSignUp.mockResolvedValue({ error: null, needsEmailConfirmation: true });
  render(<OnboardingEmailScreen />);
  fill("ana@example.com", "trainhard8");
  fireEvent.press(screen.getByTestId("email-continue"));
  await flush();
  expect(screen.getByTestId("email-confirm")).toBeTruthy();
  expect(screen.getByText(/We sent a confirmation link to ana@example.com/)).toBeTruthy();
  expect(mockReplace).not.toHaveBeenCalled();
  fireEvent.press(screen.getByTestId("email-confirm-back"));
  expect(mockReplace).toHaveBeenCalledWith({ pathname: "/login", params: { email: "ana@example.com" } });
});

it("already registered: an inline alert and Sign in instead with the email prefilled", async () => {
  mockSignUp.mockResolvedValue({ error: { message: "User already registered" }, needsEmailConfirmation: false });
  render(<OnboardingEmailScreen />);
  fill("ana@example.com", "trainhard8");
  fireEvent.press(screen.getByTestId("email-continue"));
  await flush();
  const alert = screen.getByTestId("email-error");
  expect(alert.props.accessibilityRole).toBe("alert");
  expect(screen.getByText(EMAIL_SIGNUP_COPY.alreadyRegistered)).toBeTruthy();
  expect(mockTrack).not.toHaveBeenCalled();
  fireEvent.press(screen.getByTestId("email-sign-in-instead"));
  expect(mockReplace).toHaveBeenCalledWith({ pathname: "/login", params: { email: "ana@example.com" } });
});

it("another error shows its message inline, without Sign in instead, and clears on edit", async () => {
  mockSignUp.mockResolvedValue({ error: { message: "Password is too weak" }, needsEmailConfirmation: false });
  render(<OnboardingEmailScreen />);
  fill("ana@example.com", "trainhard8");
  fireEvent.press(screen.getByTestId("email-continue"));
  await flush();
  expect(screen.getByText("Password is too weak")).toBeTruthy();
  expect(screen.queryByTestId("email-sign-in-instead")).toBeNull();
  fireEvent.changeText(screen.getByTestId("email-input"), "ana2@example.com");
  expect(screen.queryByText("Password is too weak")).toBeNull();
});

it("an error also clears when the password is edited", async () => {
  mockSignUp.mockResolvedValue({ error: { message: "User already registered" }, needsEmailConfirmation: false });
  render(<OnboardingEmailScreen />);
  fill("ana@example.com", "trainhard8");
  fireEvent.press(screen.getByTestId("email-continue"));
  await flush();
  expect(screen.getByText(EMAIL_SIGNUP_COPY.alreadyRegistered)).toBeTruthy();
  fireEvent.changeText(screen.getByTestId("password-input"), "trainhard9");
  expect(screen.queryByText(EMAIL_SIGNUP_COPY.alreadyRegistered)).toBeNull();
});

it("a sign-up that throws shows friendly copy and Continue works again", async () => {
  mockSignUp.mockRejectedValueOnce(new Error("TypeError: Network request failed"));
  render(<OnboardingEmailScreen />);
  fill("ana@example.com", "trainhard8");
  fireEvent.press(screen.getByTestId("email-continue"));
  await flush();
  expect(screen.getByText(EMAIL_SIGNUP_COPY.unexpected)).toBeTruthy();
  expect(screen.queryByText(/Network request failed/)).toBeNull();
  mockSignUp.mockResolvedValueOnce({ error: null, needsEmailConfirmation: false });
  fireEvent.press(screen.getByTestId("email-continue"));
  await flush();
  expect(mockSignUp).toHaveBeenCalledTimes(2);
  expect(mockReplace).toHaveBeenCalledWith("/onboarding");
});

it("a second Continue while signing up is ignored", async () => {
  let resolve: (v: unknown) => void = () => {};
  mockSignUp.mockReturnValue(new Promise((r) => (resolve = r)));
  render(<OnboardingEmailScreen />);
  fill("ana@example.com", "trainhard8");
  fireEvent.press(screen.getByTestId("email-continue"));
  await flush();
  fireEvent.press(screen.getByTestId("email-continue"));
  await flush();
  expect(mockSignUp).toHaveBeenCalledTimes(1);
  resolve({ error: null, needsEmailConfirmation: false });
  await flush();
});

it("Back pops to Welcome, or replaces to it when there is nothing to pop", () => {
  render(<OnboardingEmailScreen />);
  fireEvent.press(screen.getByLabelText("Back"));
  expect(mockBack).toHaveBeenCalled();
  mockCanGoBack = false;
  fireEvent.press(screen.getByLabelText("Back"));
  expect(mockReplace).toHaveBeenCalledWith("/onboarding/welcome");
});

it("recognises Supabase's already-registered wordings", () => {
  expect(isAlreadyRegistered("User already registered")).toBe(true);
  expect(isAlreadyRegistered("A user with this email address has already been registered")).toBe(true);
  expect(isAlreadyRegistered("user_already_exists: User already exists")).toBe(true);
  expect(isAlreadyRegistered("Invalid email")).toBe(false);
});

describe("invite banner (jits-643p.8 S9, spec 5.2)", () => {
  it("with a pending invite, shows the challenge banner", () => {
    mockHasInvite = true;
    render(<OnboardingEmailScreen />);
    expect(screen.getByTestId("invite-banner").props.accessibilityLabel).toBe("Your training partner challenged you. Create your account to accept.");
    expect(screen.getByText("Your training partner challenged you.")).toBeTruthy();
  });

  it("without one, no banner", () => {
    render(<OnboardingEmailScreen />);
    expect(screen.queryByTestId("invite-banner")).toBeNull();
  });
});
