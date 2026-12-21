/**
 * The shared "Continue with Google" button (login and signup, jits-r75.5):
 * success replaces to `/` (which routes a brand-new athlete into profile
 * setup), a cancel is silent, an error toasts, and it reports busy so the
 * screen can hold its email form.
 *
 * Source: components/auth/google-sign-in-button.tsx
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native";

const mockReplace = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: mockReplace, push: jest.fn() }) }));
const mockGoogle = jest.fn();
jest.mock("@/lib/auth/hooks", () => ({ useAuth: () => ({ signInWithGoogle: mockGoogle }) }));
const mockToastError = jest.fn();
jest.mock("@/components/ui", () => ({ toast: { error: (...a: unknown[]) => mockToastError(...a) } }));
const mockTrack = jest.fn();
let mockFlow: "gk" | "legacy" | null = null;
jest.mock("@/lib/analytics", () => ({
  track: (...a: unknown[]) => mockTrack(...a),
  getSignupFlowProperty: () => mockFlow,
}));

import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";

beforeEach(() => {
  jest.clearAllMocks();
  mockFlow = null;
});

async function press() {
  await act(async () => {
    fireEvent.press(screen.getByTestId("signup-google"));
  });
}

describe("GoogleSignInButton", () => {
  it("signs in and replaces to / so a new athlete lands in setup", async () => {
    mockGoogle.mockResolvedValue({ error: null });
    const onBusy = jest.fn();
    render(<GoogleSignInButton testID="signup-google" surface="signup" onBusyChange={onBusy} />);
    expect(screen.getByText("Continue with Google")).toBeTruthy();
    await press();
    expect(mockGoogle).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith("/");
    expect(onBusy.mock.calls).toEqual([[true], [false]]);
  });

  it("stays put on cancel, without a toast", async () => {
    mockGoogle.mockResolvedValue({ error: null, cancelled: true });
    render(<GoogleSignInButton testID="signup-google" surface="signup" />);
    await press();
    expect(mockReplace).not.toHaveBeenCalled();
    expect(mockToastError).not.toHaveBeenCalled();
  });

  it("toasts the error and stays put", async () => {
    mockGoogle.mockResolvedValue({ error: { message: "Google did not return an ID token." } });
    render(<GoogleSignInButton testID="signup-google" surface="signup" />);
    await press();
    expect(mockToastError).toHaveBeenCalledWith("Google did not return an ID token.");
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("does nothing while disabled", async () => {
    render(<GoogleSignInButton testID="signup-google" surface="signup" disabled />);
    await press();
    expect(mockGoogle).not.toHaveBeenCalled();
  });

  it("sends signed_in with its surface only after a successful sign-in", async () => {
    mockGoogle.mockResolvedValueOnce({ error: null, cancelled: true });
    const { rerender } = render(<GoogleSignInButton testID="signup-google" surface="signup" />);
    await press();
    mockGoogle.mockResolvedValueOnce({ error: { message: "x" } });
    await press();
    expect(mockTrack).not.toHaveBeenCalled();
    mockGoogle.mockResolvedValueOnce({ error: null });
    await press();
    // The old signup screen is the legacy flow, whatever this run decided.
    expect(mockTrack.mock.calls).toEqual([["signed_in", { method: "google", surface: "signup", flow: "legacy" }]]);
    mockTrack.mockClear();
    rerender(<GoogleSignInButton testID="signup-google" surface="login" />);
    mockGoogle.mockResolvedValueOnce({ error: null });
    await press();
    expect(mockTrack.mock.calls).toEqual([["signed_in", { method: "google", surface: "login", flow: null }]]);
    // Login carries the flow this run decided (jits-643p.24).
    mockTrack.mockClear();
    mockFlow = "gk";
    mockGoogle.mockResolvedValueOnce({ error: null });
    await press();
    expect(mockTrack.mock.calls).toEqual([["signed_in", { method: "google", surface: "login", flow: "gk" }]]);
  });
});
