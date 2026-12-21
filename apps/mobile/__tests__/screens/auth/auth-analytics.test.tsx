/**
 * PostHog activation events on the auth screens (spec posthog-analytics,
 * section 7 rows 1 to 3): signup_viewed, signup_submitted and signed_in fire
 * after success only, with exactly the listed properties.
 *
 * Source: app/(auth)/signup.tsx, app/(auth)/login.tsx,
 * components/auth/AppleSignInButton.tsx
 */
import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

const mockTrack = jest.fn();
let mockFlow: "gk" | "legacy" | null = "gk";
jest.mock("@/lib/analytics", () => ({
  track: (...a: unknown[]) => mockTrack(...a),
  trackOnce: jest.fn(),
  getSignupFlowProperty: () => mockFlow,
}));

const mockReplace = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({}),
}));

let mockAuth: Record<string, unknown> = {};
jest.mock("@/lib/auth/hooks", () => ({ useAuth: () => mockAuth }));

let mockPending: { pending: unknown; loaded: boolean } = { pending: null, loaded: true };
jest.mock("@/lib/invites/use-pending-invite", () => ({ usePendingInvite: () => mockPending }));
jest.mock("@/components/layout/app-header", () => ({ AppHeader: () => null }));
jest.mock("@/components/layout/app-version-label", () => ({ AppVersionLabel: () => null }));
jest.mock("@/components/invite/invite-banner", () => ({ InviteBanner: () => null }));
jest.mock("@/lib/theme/use-theme", () => ({
  useThemedTokens: () => ({ textTertiary: "#999", textSecondary: "#888" }),
  useResolvedColorScheme: () => "dark",
}));
jest.mock("@/components/ui", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));

const mockAppleSignIn = jest.fn();
jest.mock("@/lib/auth/apple", () => ({
  signInWithApple: () => mockAppleSignIn(),
  useAppleSignInAvailable: () => true,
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
jest.mock("@/lib/env", () => ({ ...jest.requireActual("@/lib/env"), APPLE_SIGN_IN_ENABLED: true }));

import LoginScreen from "@/app/(auth)/login";
import SignupScreen from "@/app/(auth)/signup";
import { AppleSignInButton } from "@/components/auth/AppleSignInButton";

const flush = () => act(async () => {});
const calls = (event: string) => mockTrack.mock.calls.filter((c) => c[0] === event);

beforeEach(() => {
  jest.clearAllMocks();
  mockPending = { pending: null, loaded: true };
  mockAuth = {
    user: null,
    isLoading: false,
    signIn: jest.fn(() => Promise.resolve({ error: null })),
    signUp: jest.fn(() => Promise.resolve({ error: null, needsEmailConfirmation: false })),
    signInWithGoogle: jest.fn(() => Promise.resolve({ error: null, cancelled: false })),
  };
});

function fillSignup(invite: boolean) {
  fireEvent.changeText(screen.getByPlaceholderText("you@example.com"), "a@b.co");
  fireEvent.changeText(screen.getByPlaceholderText("At least 8 characters"), "password1");
  if (!invite) fireEvent.changeText(screen.getByPlaceholderText("Re-enter password"), "password1");
}

describe("signup_viewed", () => {
  it("fires once for a signed-out view, with has_invite", async () => {
    const r = render(<SignupScreen />);
    await flush();
    r.rerender(<SignupScreen />);
    await flush();
    expect(calls("signup_viewed")).toEqual([["signup_viewed", { has_invite: false }]]);
  });

  it("reports a pending invite", async () => {
    mockPending = { pending: { code: "ABC" }, loaded: true };
    render(<SignupScreen />);
    await flush();
    expect(calls("signup_viewed")).toEqual([["signup_viewed", { has_invite: true }]]);
  });

  it("waits for the pending invite read before counting the view", async () => {
    mockPending = { pending: null, loaded: false };
    const r = render(<SignupScreen />);
    await flush();
    expect(calls("signup_viewed")).toHaveLength(0);
    mockPending = { pending: { token: "t" }, loaded: true };
    r.rerender(<SignupScreen />);
    await flush();
    expect(calls("signup_viewed")).toEqual([["signup_viewed", { has_invite: true }]]);
  });

  it("is not sent for a signed-in render that redirects, nor while auth loads", async () => {
    mockAuth = { ...mockAuth, user: { id: "u1" } };
    render(<SignupScreen />);
    await flush();
    mockAuth = { ...mockAuth, user: null, isLoading: true };
    render(<SignupScreen />);
    await flush();
    expect(calls("signup_viewed")).toHaveLength(0);
  });
});

describe("signup_submitted", () => {
  it("fires after a successful sign-up with exactly the listed props", async () => {
    mockAuth.signUp = jest.fn(() => Promise.resolve({ error: null, needsEmailConfirmation: true }));
    render(<SignupScreen />);
    fillSignup(false);
    fireEvent.press(screen.getByText("Continue"));
    await flush();
    expect(calls("signup_submitted")).toEqual([
      ["signup_submitted", { method: "email", needs_email_confirmation: true, has_invite: false, flow: "legacy" }],
    ]);
  });

  it("carries has_invite on the invite path", async () => {
    mockPending = { pending: { code: "ABC" }, loaded: true };
    render(<SignupScreen />);
    fillSignup(true);
    fireEvent.press(screen.getByText("Continue"));
    await flush();
    expect(calls("signup_submitted")).toEqual([
      ["signup_submitted", { method: "email", needs_email_confirmation: false, has_invite: true, flow: "legacy" }],
    ]);
  });

  it("sends nothing when sign-up fails", async () => {
    mockAuth.signUp = jest.fn(() => Promise.resolve({ error: { message: "taken" }, needsEmailConfirmation: false }));
    render(<SignupScreen />);
    fillSignup(false);
    fireEvent.press(screen.getByText("Continue"));
    await flush();
    expect(calls("signup_submitted")).toHaveLength(0);
  });
});

describe("signed_in", () => {
  async function submitLogin() {
    render(<LoginScreen />);
    fireEvent.changeText(screen.getByTestId("login-email"), "a@b.co");
    fireEvent.changeText(screen.getByTestId("login-password"), "password1");
    fireEvent.press(screen.getByTestId("login-submit"));
    await flush();
  }

  it("email: fires after a successful sign-in", async () => {
    await submitLogin();
    // Login carries the flow this run decided (jits-643p.24).
    expect(calls("signed_in")).toEqual([["signed_in", { method: "email", surface: "login", flow: "gk" }]]);
    expect(mockReplace).toHaveBeenCalledWith("/");
  });

  it("email: sends nothing on an error", async () => {
    mockAuth.signIn = jest.fn(() => Promise.resolve({ error: { message: "bad" } }));
    await submitLogin();
    expect(calls("signed_in")).toHaveLength(0);
  });

  it("google: fires after success, not on cancel or error", async () => {
    render(<LoginScreen />);
    fireEvent.press(screen.getByTestId("login-google"));
    await flush();
    expect(calls("signed_in")).toEqual([["signed_in", { method: "google", surface: "login", flow: "gk" }]]);

    mockTrack.mockClear();
    // The screen holds the first render's useAuth(): change what that function resolves.
    const google = mockAuth.signInWithGoogle as jest.Mock;
    google.mockImplementationOnce(() => Promise.resolve({ error: null, cancelled: true }));
    fireEvent.press(screen.getByTestId("login-google"));
    await flush();
    google.mockImplementationOnce(() => Promise.resolve({ error: { message: "x" }, cancelled: false }));
    fireEvent.press(screen.getByTestId("login-google"));
    await flush();
    expect(calls("signed_in")).toHaveLength(0);
  });

  it.each([
    ["sign-in", "login", "gk"],
    ["continue", "signup", "legacy"],
  ] as const)("apple (%s variant): surface %s, flow %s after signed_in", async (variant, surface, flow) => {
    mockAppleSignIn.mockResolvedValue({ status: "signed_in" });
    render(<AppleSignInButton variant={variant} />);
    await flush();
    fireEvent.press(screen.getByTestId("apple-native-button"));
    await flush();
    expect(calls("signed_in")).toEqual([["signed_in", { method: "apple", surface, flow }]]);
  });

  it.each([
    [{ status: "cancelled" }],
    [{ status: "error", message: "x" }],
  ])("apple: sends nothing for %p", async (result) => {
    mockAppleSignIn.mockResolvedValue(result);
    render(<AppleSignInButton />);
    await flush();
    fireEvent.press(screen.getByTestId("apple-native-button"));
    await flush();
    expect(calls("signed_in")).toHaveLength(0);
  });
});
