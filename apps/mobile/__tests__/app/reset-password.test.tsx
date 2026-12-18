/**
 * Reset password screen (jits-643p.7, specs/signup-gk 5.3, board G-10 /
 * GK-10; not behind the signup flag). The recovery link becomes a session
 * (implicit tokens, PKCE code or token hash), the new password is saved with
 * updateUser, and an expired or used link offers a new one.
 *
 * Source: apps/mobile/app/reset-password.tsx, lib/auth/use-password-reset.ts,
 * components/auth/password-field.tsx
 */
import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ChevronLeft } from "lucide-react-native";

let mockScheme: "light" | "dark" = "light";
jest.mock("nativewind", () => ({
  ...jest.requireActual("nativewind"),
  useColorScheme: () => ({ colorScheme: mockScheme, setColorScheme: jest.fn() }),
}));
jest.mock("@/lib/layout/window-insets", () => ({ useWindowInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }) }));

let mockParams: Record<string, string> = {};
const mockReplace = jest.fn();
const mockBack = jest.fn();
const mockDismissAll = jest.fn();
const mockDismissTo = jest.fn();
let mockCanGoBack = false;
let mockCanDismiss = false;
let mockRootState: unknown = undefined;
jest.mock("expo-router", () => ({
  useRouter: () => ({
    replace: mockReplace,
    push: jest.fn(),
    back: mockBack,
    canGoBack: () => mockCanGoBack,
    canDismiss: () => mockCanDismiss,
    dismissAll: mockDismissAll,
    dismissTo: mockDismissTo,
  }),
  useLocalSearchParams: () => mockParams,
  useNavigationContainerRef: () => ({ isReady: () => true, getRootState: () => mockRootState }),
}));

// The auth context: who is signed in, the full sign-out, the recovery hold.
const mockSignOut = jest.fn();
const mockReleaseRecovery = jest.fn();
const mockHoldRecovery = jest.fn(() => mockReleaseRecovery);
let mockUser: { id: string } | null = null;
jest.mock("@/lib/auth/hooks", () => ({
  useAuth: () => ({ user: mockUser, signOut: mockSignOut, holdRecovery: mockHoldRecovery }),
}));

const mockToastSuccess = jest.fn();
jest.mock("@/components/ui", () => ({ toast: { success: (m: string) => mockToastSuccess(m), error: jest.fn(), info: jest.fn() } }));

const session = { user: { email: "alex@example.com" } };
const mockAuth = {
  setSession: jest.fn(),
  exchangeCodeForSession: jest.fn(),
  verifyOtp: jest.fn(),
  getSession: jest.fn(),
  updateUser: jest.fn(),
};
// A getter: the factory runs when the screen is imported, before this file's consts exist.
jest.mock("@/lib/supabase/client", () => ({
  supabase: {
    get auth() {
      return mockAuth;
    },
  },
}));

import ResetPasswordScreen, { RESET_COPY } from "@/app/reset-password";
import { __resetRecoveryLinkAttempts, SAME_PASSWORD_COPY, WEAK_PASSWORD_COPY } from "@/lib/auth/use-password-reset";
import { darkTokens, lightTokens } from "@/lib/tokens";

const IMPLICIT = { "#": "access_token=at&expires_in=3600&refresh_token=rt&token_type=bearer&type=recovery" };
const flush = () => act(async () => {});

beforeEach(() => {
  jest.clearAllMocks();
  __resetRecoveryLinkAttempts();
  mockScheme = "light";
  mockCanGoBack = false;
  mockCanDismiss = false;
  mockRootState = undefined;
  mockUser = null;
  mockSignOut.mockResolvedValue(undefined);
  mockParams = IMPLICIT;
  const ok = { data: { session, user: session.user }, error: null };
  mockAuth.setSession.mockResolvedValue(ok);
  mockAuth.exchangeCodeForSession.mockResolvedValue(ok);
  mockAuth.verifyOtp.mockResolvedValue(ok);
  mockAuth.getSession.mockResolvedValue({ data: { session }, error: null });
  mockAuth.updateUser.mockResolvedValue({ data: { user: session.user }, error: null });
});

async function renderReady() {
  render(<ResetPasswordScreen />);
  await flush();
  return screen.getByTestId("password-field-input");
}

describe("recovery link to session", () => {
  it("turns implicit hash tokens into a session and shows the board copy", async () => {
    render(<ResetPasswordScreen />);
    expect(screen.getByTestId("reset-password-checking")).toBeTruthy();
    expect(screen.getByTestId("reset-password-save")).toBeDisabled();
    await flush();
    expect(mockAuth.setSession).toHaveBeenCalledWith({ access_token: "at", refresh_token: "rt" });
    expect(screen.getByText("Choose a new password")).toBeTruthy();
    expect(screen.getByText("For alex@example.com")).toBeTruthy();
    // The visible label is hidden from screen readers: the input carries it.
    expect(screen.getByText("New password", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText("Show")).toBeTruthy();
    expect(screen.getByText("At least 8 characters")).toBeTruthy();
    expect(screen.getByText("Save password")).toBeTruthy();
    expect(screen.queryByTestId("reset-password-checking")).toBeNull();
  });

  it("exchanges a PKCE code", async () => {
    mockParams = { code: "pkce-1" };
    await renderReady();
    expect(mockAuth.exchangeCodeForSession).toHaveBeenCalledWith("pkce-1");
    expect(mockAuth.setSession).not.toHaveBeenCalled();
  });

  it("verifies a token hash as a recovery", async () => {
    mockParams = { token_hash: "h-1", type: "recovery" };
    await renderReady();
    expect(mockAuth.verifyOtp).toHaveBeenCalledWith({ token_hash: "h-1", type: "recovery" });
  });

  it("spends a one-time code once, even when the screen mounts again", async () => {
    mockParams = { code: "pkce-1" };
    const first = render(<ResetPasswordScreen />);
    await flush();
    first.unmount();
    await renderReady();
    expect(mockAuth.exchangeCodeForSession).toHaveBeenCalledTimes(1);
    expect(screen.getByText("For alex@example.com")).toBeTruthy();
  });
});

describe("expired or used link", () => {
  const expectExpired = () => {
    expect(screen.getByText(RESET_COPY.expired)).toBeTruthy();
    expect(screen.queryByTestId("password-field-input")).toBeNull();
    expect(screen.queryByTestId("reset-password-save")).toBeNull();
  };

  it("shows the error and Send a new link for an error link, without calling auth", async () => {
    mockParams = { "#": "error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired" };
    render(<ResetPasswordScreen />);
    await flush();
    expectExpired();
    expect(mockAuth.setSession).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText("Send a new link"));
    expect(mockReplace).toHaveBeenCalledWith("/forgot-password");
  });

  it("treats a link the server refuses as expired", async () => {
    mockAuth.setSession.mockResolvedValue({ data: { session: null, user: null }, error: { message: "Invalid Refresh Token" } });
    render(<ResetPasswordScreen />);
    await flush();
    expectExpired();
  });

  it("treats a used PKCE code as expired", async () => {
    mockParams = { code: "used" };
    mockAuth.exchangeCodeForSession.mockRejectedValue(new Error("invalid flow state"));
    render(<ResetPasswordScreen />);
    await flush();
    expectExpired();
  });

  it("treats a screen opened without a link as expired", async () => {
    mockParams = {};
    render(<ResetPasswordScreen />);
    await flush();
    expectExpired();
  });

  it("announces the error as an alert", async () => {
    mockParams = { error: "access_denied" };
    render(<ResetPasswordScreen />);
    await flush();
    expect(screen.getByTestId("reset-password-expired").props.accessibilityRole).toBe("alert");
  });

  it("switches to Send a new link when the session is gone at save time", async () => {
    mockAuth.updateUser.mockResolvedValue({ data: { user: null }, error: { message: "Session not found", code: "session_not_found", status: 403 } });
    const input = await renderReady();
    fireEvent.changeText(input, "trainhard8");
    fireEvent.press(screen.getByText("Save password"));
    await flush();
    expectExpired();
    expect(mockToastSuccess).not.toHaveBeenCalled();
  });
});

describe("saving the new password", () => {
  it("saves, toasts Password updated and hands off to the launch router", async () => {
    const input = await renderReady();
    fireEvent.changeText(input, "trainhard8");
    fireEvent.press(screen.getByText("Save password"));
    await flush();
    expect(mockAuth.updateUser).toHaveBeenCalledWith({ password: "trainhard8" });
    expect(mockToastSuccess).toHaveBeenCalledWith("Password updated");
    // "/" is app/index.tsx: Home for an active athlete, the signup steps
    // (either flow, by the flag) for a pending one.
    expect(mockReplace).toHaveBeenCalledWith("/");
    // Nothing beneath to dismiss here (cold start).
    expect(mockDismissAll).not.toHaveBeenCalled();
  });

  it("clears the stack beneath before going Home (S2)", async () => {
    mockCanDismiss = true;
    const input = await renderReady();
    fireEvent.changeText(input, "trainhard8");
    fireEvent.press(screen.getByText("Save password"));
    await flush();
    expect(mockDismissAll).toHaveBeenCalledTimes(1);
    expect(mockDismissAll.mock.invocationCallOrder[0]).toBeLessThan(mockReplace.mock.invocationCallOrder[0]);
    expect(mockReplace).toHaveBeenCalledWith("/");
  });

  it("forgets the spent link after a save, so the same link is checked again (N4)", async () => {
    mockParams = { code: "pkce-1" };
    const first = render(<ResetPasswordScreen />);
    await flush();
    fireEvent.changeText(screen.getByTestId("password-field-input"), "trainhard8");
    fireEvent.press(screen.getByText("Save password"));
    await flush();
    first.unmount();
    mockAuth.exchangeCodeForSession.mockResolvedValue({ data: { session: null, user: null }, error: { message: "used" } });
    render(<ResetPasswordScreen />);
    await flush();
    expect(mockAuth.exchangeCodeForSession).toHaveBeenCalledTimes(2);
    expect(screen.getByText(RESET_COPY.expired)).toBeTruthy();
  });

  it.each(["", "short", "1234567"])("refuses a password under 8 characters (%j) without calling the server", async (pw) => {
    const input = await renderReady();
    fireEvent.changeText(input, pw);
    fireEvent.press(screen.getByText("Save password"));
    await flush();
    expect(mockAuth.updateUser).not.toHaveBeenCalled();
    const error = screen.getByTestId("password-field-error");
    expect(error.props.accessibilityRole).toBe("alert");
    expect(screen.getByText("At least 8 characters")).toBeTruthy();
    expect(screen.queryByTestId("password-field-hint")).toBeNull();
    // Typing again clears the error back to the quiet rule.
    fireEvent.changeText(input, `${pw}x`);
    expect(screen.getByTestId("password-field-hint")).toBeTruthy();
  });

  it("accepts exactly 8 characters", async () => {
    const input = await renderReady();
    fireEvent.changeText(input, "12345678");
    fireEvent.press(screen.getByText("Save password"));
    await flush();
    expect(mockAuth.updateUser).toHaveBeenCalledWith({ password: "12345678" });
  });

  it("maps same_password to friendly copy inline and stays on the screen", async () => {
    mockAuth.updateUser.mockResolvedValue({
      data: { user: null },
      error: { message: "New password should be different from the old password.", code: "same_password", status: 422 },
    });
    const input = await renderReady();
    fireEvent.changeText(input, "trainhard8");
    fireEvent.press(screen.getByText("Save password"));
    await flush();
    // Friendly copy, not the server's sentence (S8 review N2).
    expect(screen.getByText(SAME_PASSWORD_COPY)).toBeTruthy();
    expect(screen.queryByText("New password should be different from the old password.")).toBeNull();
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.getByTestId("password-field-input")).toBeTruthy();
  });

  it("maps weak_password to friendly copy", async () => {
    mockAuth.updateUser.mockResolvedValue({
      data: { user: null },
      error: { message: "Password is known to be weak and easy to guess", code: "weak_password", status: 422 },
    });
    const input = await renderReady();
    fireEvent.changeText(input, "password1");
    fireEvent.press(screen.getByText("Save password"));
    await flush();
    expect(screen.getByText(WEAK_PASSWORD_COPY)).toBeTruthy();
  });

  it("shows any other server reason as is", async () => {
    mockAuth.updateUser.mockResolvedValue({ data: { user: null }, error: { message: "Rate limit", code: "over_request_rate_limit", status: 429 } });
    const input = await renderReady();
    fireEvent.changeText(input, "trainhard8");
    fireEvent.press(screen.getByText("Save password"));
    await flush();
    expect(screen.getByText("Rate limit")).toBeTruthy();
  });

  it("shows a retry message when the save throws", async () => {
    mockAuth.updateUser.mockRejectedValue(new Error("network"));
    const input = await renderReady();
    fireEvent.changeText(input, "trainhard8");
    fireEvent.press(screen.getByText("Save password"));
    await flush();
    expect(screen.getByText("Couldn't save your password. Try again.")).toBeTruthy();
  });

  it("saves from the keyboard's return key", async () => {
    const input = await renderReady();
    fireEvent.changeText(input, "trainhard8");
    fireEvent(input, "submitEditing");
    await flush();
    expect(mockAuth.updateUser).toHaveBeenCalledTimes(1);
  });
});

describe("accessibility", () => {
  it("labels the field, the Show toggle, the back button and the title", async () => {
    const input = await renderReady();
    expect(input.props.accessibilityLabel).toBe("New password");
    expect(input.props.accessibilityHint).toBe("At least 8 characters");
    expect(input.props.secureTextEntry).toBe(true);
    expect(input.props.autoComplete).toBe("new-password");
    expect(screen.getByRole("header", { name: "Choose a new password" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Back to sign in" })).toBeTruthy();

    const toggle = screen.getByRole("button", { name: "Show password" });
    fireEvent.press(toggle);
    expect(screen.getByTestId("password-field-input").props.secureTextEntry).toBe(false);
    expect(screen.getByRole("button", { name: "Hide password" })).toBeTruthy();
    expect(screen.getByText("Hide")).toBeTruthy();
  });

  it("gives every control a 44pt target", async () => {
    await renderReady();
    // NativeWind classes do not resolve under jest; the class is the contract.
    expect(screen.getByTestId("reset-password-back").props.className).toMatch(/h-\[44px\] w-\[44px\]/);
    expect(screen.getByTestId("password-field-toggle").props.className).toMatch(/h-\[44px\]/);
  });

  it("goes back where the athlete came from, else to Sign in, while signed out", async () => {
    mockAuth.setSession.mockResolvedValue({ data: { session: null, user: null }, error: { message: "expired" } });
    render(<ResetPasswordScreen />);
    await flush();
    fireEvent.press(screen.getByTestId("reset-password-back"));
    expect(mockReplace).toHaveBeenCalledWith("/login");
    mockCanGoBack = true;
    fireEvent.press(screen.getByTestId("reset-password-back"));
    expect(mockBack).toHaveBeenCalledTimes(1);
  });
});

describe("back button label", () => {
  it("says Back to Home once someone is signed in (it goes Home then)", async () => {
    mockUser = { id: "u-link" };
    await renderReady();
    expect(screen.getByRole("button", { name: "Back to Home" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Back to sign in" })).toBeNull();
  });
});

describe.each([
  ["light", lightTokens],
  ["dark", darkTokens],
] as const)("%s theme", (scheme, tokens) => {
  it("matches the keyboard and icon colors to the theme", async () => {
    mockScheme = scheme;
    const input = await renderReady();
    expect(input.props.keyboardAppearance).toBe(scheme);
    expect(input.props.placeholderTextColor).toBe(tokens.textTertiary);
    expect(screen.UNSAFE_getByType(ChevronLeft).props.color).toBe(tokens.textSecondary);
  });
});

describe("recovery hold (S8 review B1)", () => {
  it("is taken before the link is used and released when the screen leaves", async () => {
    const r = render(<ResetPasswordScreen />);
    expect(mockHoldRecovery).toHaveBeenCalledTimes(1);
    await flush();
    expect(mockHoldRecovery.mock.invocationCallOrder[0]).toBeLessThan(mockAuth.setSession.mock.invocationCallOrder[0]);
    expect(mockReleaseRecovery).not.toHaveBeenCalled();
    r.unmount();
    expect(mockReleaseRecovery).toHaveBeenCalledTimes(1);
  });

  it("is kept on a successful save until the screen leaves", async () => {
    const input = await renderReady();
    fireEvent.changeText(input, "trainhard8");
    fireEvent.press(screen.getByText("Save password"));
    await flush();
    expect(mockReplace).toHaveBeenCalledWith("/");
    expect(mockReleaseRecovery).not.toHaveBeenCalled();
  });
});

/** An implicit-flow access token whose payload names `sub` (unsigned: only read). */
function jwtFor(sub: string): string {
  const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${enc({ alg: "HS256" })}.${enc({ sub, aud: "authenticated" })}.sig`;
}
const signedInAs = (id: string) => ({ data: { session: { user: { id, email: `${id}@example.com` } } }, error: null });

describe("another account signed in (S1)", () => {
  it("signs a different account out through the app's sign-out before using an implicit link", async () => {
    mockParams = { "#": `access_token=${jwtFor("u-link")}&refresh_token=rt&type=recovery` };
    mockAuth.getSession.mockResolvedValueOnce(signedInAs("u-other"));
    await renderReady();
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    // The screen still owns navigation: its sign-out keeps the recovery hold.
    expect(mockSignOut).toHaveBeenCalledWith({ keepRecovery: true });
    expect(mockSignOut.mock.invocationCallOrder[0]).toBeLessThan(mockAuth.setSession.mock.invocationCallOrder[0]);
  });

  it("keeps the same account signed in (no sign-out)", async () => {
    mockParams = { "#": `access_token=${jwtFor("u-link")}&refresh_token=rt&type=recovery` };
    mockAuth.getSession.mockResolvedValueOnce(signedInAs("u-link"));
    await renderReady();
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(mockAuth.setSession).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a PKCE code", { code: "pkce-1" }],
    ["a token hash", { token_hash: "h-1", type: "recovery" }],
  ])("treats any session as another account for %s", async (_label, params) => {
    mockParams = params as Record<string, string>;
    mockAuth.getSession.mockResolvedValueOnce(signedInAs("u-link"));
    await renderReady();
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  it("does not sign anyone out when nobody is signed in", async () => {
    mockParams = { code: "pkce-1" };
    mockAuth.getSession.mockResolvedValueOnce({ data: { session: null }, error: null });
    await renderReady();
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it("still uses the link when the sign-out fails", async () => {
    mockParams = { code: "pkce-1" };
    mockAuth.getSession.mockResolvedValueOnce(signedInAs("u-other"));
    mockSignOut.mockRejectedValueOnce(new Error("offline"));
    await renderReady();
    expect(mockAuth.exchangeCodeForSession).toHaveBeenCalledWith("pkce-1");
  });
});

describe("Send a new link (S3)", () => {
  const ERROR_LINK = { "#": "error=access_denied&error_code=otp_expired" };

  it("pops back to the Forgot password already in history", async () => {
    mockParams = ERROR_LINK;
    mockRootState = { routes: [{ name: "__root", state: { routes: [{ name: "(auth)", state: { routes: [{ name: "login" }, { name: "forgot-password" }] } }, { name: "reset-password" }] } }] };
    render(<ResetPasswordScreen />);
    await flush();
    fireEvent.press(screen.getByText("Send a new link"));
    await flush();
    expect(mockDismissTo).toHaveBeenCalledWith("/forgot-password");
    expect(mockReplace).not.toHaveBeenCalled();
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it("signs out first when the recovery session is gone at save time", async () => {
    mockUser = { id: "u-link" };
    mockCanDismiss = true;
    mockAuth.updateUser.mockResolvedValue({ data: { user: null }, error: { message: "Session not found", code: "session_not_found", status: 403 } });
    const input = await renderReady();
    fireEvent.changeText(input, "trainhard8");
    fireEvent.press(screen.getByText("Save password"));
    await flush();
    fireEvent.press(screen.getByText("Send a new link"));
    await flush();
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockSignOut).toHaveBeenCalledWith({ keepRecovery: true });
    // Nothing of the old stack is in history: emptied, then a fresh Forgot password.
    expect(mockSignOut.mock.invocationCallOrder[0]).toBeLessThan(mockDismissAll.mock.invocationCallOrder[0]);
    expect(mockReplace).toHaveBeenCalledWith("/forgot-password");
  });
});

describe("Back once the link has signed the athlete in (Q1: saving is optional)", () => {
  it("goes Home cleanly, never back through Sign in", async () => {
    mockUser = { id: "u-link" };
    mockCanGoBack = true;
    mockCanDismiss = true;
    await renderReady();
    fireEvent.press(screen.getByTestId("reset-password-back"));
    expect(mockBack).not.toHaveBeenCalled();
    expect(mockDismissAll).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith("/");
  });
});
