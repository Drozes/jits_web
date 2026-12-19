/**
 * Forgot password's back chevron always works (jits-643p.13): with history it
 * pops; opened with none (a cold link, or after the reset flow cleared the
 * stack) it replaces to Login, exactly as the rest of the signed-out app does
 * with signup_gk off, or to Welcome ("/onboarding/welcome") only when the
 * flag is known on (jits-643p.9; never "/", jits-643p.17). Computed on mount,
 * "/login" until then.
 *
 * Source: app/(auth)/forgot-password.tsx, components/layout/app-header.tsx,
 * lib/onboarding/signup-flow-flag.ts
 */
import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

let mockCanGoBack = false;
const mockBack = jest.fn();
const mockReplace = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn(), back: mockBack, canGoBack: () => mockCanGoBack }),
}));
jest.mock("@/lib/auth/hooks", () => ({
  useAuth: () => ({ user: null, isLoading: false, resetPassword: jest.fn() }),
}));
jest.mock("@/lib/auth/use-signed-in-redirect", () => ({ useSignedInRedirect: () => undefined }));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));

import AsyncStorage from "@react-native-async-storage/async-storage";
import ForgotPasswordScreen from "@/app/(auth)/forgot-password";
import * as flag from "@/lib/onboarding/signup-flow-flag";

const CACHE = (enabled: boolean) => JSON.stringify({ enabled, at: "2026-12-18T00:00:00Z" });

beforeEach(async () => {
  mockBack.mockClear();
  mockReplace.mockClear();
  flag.__resetSignupFlagForTests();
  await AsyncStorage.clear();
});
afterAll(() => flag.__resetSignupFlagForTests());

async function renderSettled() {
  render(<ForgotPasswordScreen />);
  // Let the on-mount cache read settle.
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

it("flag off (cached off), no history: back replaces to Login", async () => {
  mockCanGoBack = false;
  await AsyncStorage.setItem(flag.SIGNUP_GK_CACHE_KEY, CACHE(false));
  await renderSettled();
  fireEvent.press(screen.getByLabelText("Go back"));
  expect(mockReplace).toHaveBeenCalledWith("/login");
  expect(mockBack).not.toHaveBeenCalled();
});

it("flag unknown, no history, pressed before anything settles: Login", () => {
  mockCanGoBack = false;
  render(<ForgotPasswordScreen />);
  fireEvent.press(screen.getByLabelText("Go back"));
  expect(mockReplace).toHaveBeenCalledWith("/login");
});

it("flag known on (cache), no history: back replaces to Welcome", async () => {
  mockCanGoBack = false;
  await AsyncStorage.setItem(flag.SIGNUP_GK_CACHE_KEY, CACHE(true));
  await renderSettled();
  fireEvent.press(screen.getByLabelText("Go back"));
  expect(mockReplace).toHaveBeenCalledWith("/onboarding/welcome");
});

it("flag known on (this run's resolution), no history: Welcome from the first frame", async () => {
  mockCanGoBack = false;
  await flag.refreshSignupFlag({ ...flag.defaultSignupFlagDeps, override: null, fetchRemote: async () => true });
  render(<ForgotPasswordScreen />);
  fireEvent.press(screen.getByLabelText("Go back"));
  expect(mockReplace).toHaveBeenCalledWith("/onboarding/welcome");
});

it("with history, back pops as before", async () => {
  mockCanGoBack = true;
  await renderSettled();
  fireEvent.press(screen.getByLabelText("Go back"));
  expect(mockBack).toHaveBeenCalledTimes(1);
  expect(mockReplace).not.toHaveBeenCalled();
});
