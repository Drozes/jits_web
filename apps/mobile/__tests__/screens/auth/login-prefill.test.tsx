/**
 * Login's email prefill (specs/signup-gk 5 row E, jits-643p.4): the new
 * Email screen's "Sign in instead" opens `/login?email=...`, and Login
 * starts with that address in the Email field. Without the param it starts
 * empty, as before.
 *
 * Source: app/(auth)/login.tsx
 */
import * as React from "react";
import { render, screen } from "@testing-library/react-native";

let mockParams: Record<string, unknown> = {};
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock("@/lib/auth/hooks", () => ({
  useAuth: () => ({ user: null, isLoading: false, signIn: jest.fn(), signInWithGoogle: jest.fn() }),
}));
jest.mock("@/lib/invites/use-pending-invite", () => ({ usePendingInvite: () => ({ pending: null, loaded: true }) }));
jest.mock("@/components/layout/app-version-label", () => ({ AppVersionLabel: () => null }));
jest.mock("@/components/auth/AppleSignInButton", () => ({ AppleSignInButton: () => null }));
jest.mock("@/lib/onboarding/use-signup-flow", () => ({ useRegisterLink: () => jest.fn() }));

import LoginScreen from "@/app/(auth)/login";

it("prefills the email passed by Sign in instead", () => {
  mockParams = { email: "ana@example.com" };
  render(<LoginScreen />);
  expect(screen.getByTestId("login-email").props.value).toBe("ana@example.com");
  expect(screen.getByTestId("login-password").props.value).toBe("");
});

it("starts empty without the param (or with a repeated one)", () => {
  mockParams = {};
  const { unmount } = render(<LoginScreen />);
  expect(screen.getByTestId("login-email").props.value).toBe("");
  unmount();
  mockParams = { email: ["a@example.com", "b@example.com"] };
  render(<LoginScreen />);
  expect(screen.getByTestId("login-email").props.value).toBe("");
});
