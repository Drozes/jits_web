/**
 * Forgot password's back chevron always works (jits-643p.13): with history it
 * pops; opened with none (a cold link, or after the reset flow cleared the
 * stack) it replaces to "/", where the launch gate picks the signed-out front
 * door (Welcome with signup_gk on, Login with it off).
 *
 * Source: app/(auth)/forgot-password.tsx, components/layout/app-header.tsx
 */
import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";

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

import ForgotPasswordScreen from "@/app/(auth)/forgot-password";

beforeEach(() => {
  mockBack.mockClear();
  mockReplace.mockClear();
});

it("with no history, back replaces to the launch gate", () => {
  mockCanGoBack = false;
  render(<ForgotPasswordScreen />);
  fireEvent.press(screen.getByLabelText("Go back"));
  expect(mockReplace).toHaveBeenCalledWith("/");
  expect(mockBack).not.toHaveBeenCalled();
});

it("with history, back pops as before", () => {
  mockCanGoBack = true;
  render(<ForgotPasswordScreen />);
  fireEvent.press(screen.getByLabelText("Go back"));
  expect(mockBack).toHaveBeenCalledTimes(1);
  expect(mockReplace).not.toHaveBeenCalled();
});
