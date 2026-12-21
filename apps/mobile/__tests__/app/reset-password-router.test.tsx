/**
 * The reset password screen on the REAL expo-router (6.0.23), with the
 * screens a recovery link opens it over (S8 review B1, S1, S2, S3, Q1).
 *
 * The bug this pins (B1): a warm-start link pushes /reset-password over Sign
 * in and Forgot password, which stay mounted. Once the link's session sets
 * `user`, their old `if (!authLoading && user) router.replace("/")` effect
 * replaced the FOCUSED reset screen with Home, so the athlete never chose a
 * password. Now those screens redirect only while focused and never while
 * `recoveryInProgress` is set; the tab guard (`useRequireAthlete`) waits too,
 * so signing another account out under the screen does not send it to Sign in.
 * The flag is held only while a reset screen is FOCUSED: a screen pushed over
 * it (a deep link, a notification tap) gets working guards back.
 *
 * Real: expo-router, the reset screen and its hook, Forgot password,
 * `useSignedInRedirect`, `useRequireAthlete`, the AuthContext consumer side,
 * the recovery holds (lib/auth/recovery-holds.ts).
 * Stubbed: the Supabase client and the AuthProvider (a tiny store feeding the
 * real AuthContext), Sign in and Home (each running the real guard hook).
 *
 * Source: apps/mobile/app/reset-password.tsx, lib/auth/use-password-reset.ts,
 * lib/auth/reset-exit.ts, lib/auth/use-signed-in-redirect.ts, lib/auth/hooks.ts
 */
import * as React from "react";
import { Text } from "react-native";
import { Redirect, Stack, router, useRouter } from "expo-router";
import { act, fireEvent, renderRouter, waitFor } from "expo-router/testing-library";

jest.mock("@/lib/layout/window-insets", () => ({ useWindowInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }) }));
jest.mock("@/components/layout/app-header", () => ({ AppHeader: () => null }));
jest.mock("@/components/ui", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));

// ---- the auth store behind the real AuthContext ----

type FakeUser = { id: string; email: string };
type AuthSnap = { user: FakeUser | null; athlete: { id: string; status: string } | null; recovery: boolean };
let mockSnap: AuthSnap = { user: null, athlete: null, recovery: false };
const listeners = new Set<() => void>();
function setAuth(patch: Partial<AuthSnap>) {
  mockSnap = { ...mockSnap, ...patch };
  for (const l of listeners) l();
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

const LINK_USER: FakeUser = { id: "u-link", email: "alex@example.com" };
const signInAs = (user: FakeUser) => setAuth({ user, athlete: { id: `a-${user.id}`, status: "active" } });

// The provider's own holds, feeding the store's flag.
const holds = createRecoveryHolds((on) => setAuth({ recovery: on }));
const holdRecovery = () => holds.hold();
/** The provider's signOut in short: drops every hold unless the reset screen keeps its own. */
const mockSignOut = jest.fn(async (options?: SignOutOptions) => {
  setAuth({ user: null, athlete: null });
  if (options?.keepRecovery !== true) holds.clear();
});

const mockAuthApi = {
  getSession: jest.fn(async () => ({
    data: { session: mockSnap.user ? { user: mockSnap.user } : null },
    error: null,
  })),
  exchangeCodeForSession: jest.fn(async () => {
    // onAuthStateChange: the link's account is signed in.
    signInAs(LINK_USER);
    return { data: { session: { user: LINK_USER } }, error: null };
  }),
  setSession: jest.fn(),
  verifyOtp: jest.fn(),
  updateUser: jest.fn(),
};
jest.mock("@/lib/supabase/client", () => ({
  supabase: {
    get auth() {
      return mockAuthApi;
    },
  },
}));

import { AuthContext, type AuthState, type SignOutOptions } from "@/lib/auth/auth-context";
import { createRecoveryHolds } from "@/lib/auth/recovery-holds";
import { useAuth, useRequireAthlete } from "@/lib/auth/hooks";
import { useSignedInRedirect } from "@/lib/auth/use-signed-in-redirect";
import { __resetRecoveryLinkAttempts } from "@/lib/auth/use-password-reset";
import ForgotPasswordScreen from "@/app/(auth)/forgot-password";
import ResetPasswordScreen, { RESET_COPY } from "@/app/reset-password";

function RootLayout() {
  const snap = React.useSyncExternalStore(subscribe, () => mockSnap);
  const value = React.useMemo(
    () =>
      ({
        user: snap.user,
        athlete: snap.athlete,
        isLoading: false,
        recoveryInProgress: snap.recovery,
        holdRecovery,
        signOut: mockSignOut,
        resetPassword: async () => ({ error: null }),
      }) as unknown as AuthState,
    [snap],
  );
  return (
    <AuthContext.Provider value={value}>
      <Stack screenOptions={{ headerShown: false }} />
    </AuthContext.Provider>
  );
}

/** Sign in, with the shipped guard hook. */
function LoginStub() {
  useSignedInRedirect();
  return <Text testID="login">login</Text>;
}

/** The pre-fix Sign in effect, to prove this harness catches the bug. */
function OldLoginStub() {
  const r = useRouter();
  const { user, isLoading } = useAuth();
  React.useEffect(() => {
    if (!isLoading && user) r.replace("/");
  }, [user, isLoading, r]);
  return <Text testID="login">login</Text>;
}

/** A tab screen, with the shipped tab guard. */
function HomeStub() {
  useRequireAthlete();
  return <Text testID="home">home</Text>;
}

/** app/index.tsx in short: Home when signed in, else Sign in. */
function IndexStub() {
  const { user } = useAuth();
  return <Redirect href={user ? "/home" : "/login"} />;
}

function tree(login: React.ComponentType = LoginStub) {
  const stack = () => <Stack screenOptions={{ headerShown: false }} />;
  return {
    _layout: RootLayout,
    index: IndexStub,
    "(auth)/_layout": stack,
    "(auth)/login": login,
    "(auth)/forgot-password": ForgotPasswordScreen,
    "(app)/_layout": stack,
    "(app)/home": HomeStub,
    "reset-password": ResetPasswordScreen,
  };
}

interface NavRoute {
  name: string;
  state?: { routes: NavRoute[] };
}
/** The root Stack's route names, bottom to top (under expo-router's __root). */
function rootNames(state: unknown): string[] {
  const root = (state as { routes: NavRoute[] }).routes[0];
  return root.state?.routes.map((r) => r.name) ?? [];
}
function childNames(state: unknown, group: string): string[] {
  const root = (state as { routes: NavRoute[] }).routes[0];
  return root.state?.routes.find((r) => r.name === group)?.state?.routes.map((r) => r.name) ?? [];
}

const flush = () => act(async () => {});

beforeEach(() => {
  jest.clearAllMocks();
  __resetRecoveryLinkAttempts();
  holds.clear();
  mockSnap = { user: null, athlete: null, recovery: false };
  mockAuthApi.updateUser.mockResolvedValue({ data: { user: LINK_USER }, error: null });
});

/** Warm start, signed out: Sign in > Forgot password > the email's link. */
async function openLinkOverAuthScreens(login?: React.ComponentType) {
  const r = renderRouter(tree(login), { initialUrl: "/login" });
  act(() => router.push("/forgot-password"));
  act(() => router.push("/reset-password?code=c1"));
  await flush();
  return r;
}

async function save(r: ReturnType<typeof renderRouter>) {
  fireEvent.changeText(r.getByTestId("password-field-input"), "trainhard8");
  fireEvent.press(r.getByText(RESET_COPY.save));
  await flush();
}

describe("a warm-start link over Sign in and Forgot password (B1)", () => {
  it("documents the bug: the old effect replaces the focused reset screen with Home", async () => {
    const r = await openLinkOverAuthScreens(OldLoginStub);
    await waitFor(() => expect(r.getByTestId("home")).toBeTruthy());
    expect(r.getPathname()).toBe("/home");
    expect(r.queryByTestId("password-field-input")).toBeNull();
  });

  it("stays on the reset screen once the link signs the athlete in", async () => {
    const r = await openLinkOverAuthScreens();
    expect(mockAuthApi.exchangeCodeForSession).toHaveBeenCalledWith("c1");
    expect(mockSnap.user?.id).toBe("u-link");
    expect(r.getPathname()).toBe("/reset-password");
    expect(r.getByTestId("password-field-input")).toBeTruthy();
    expect(r.getByText("For alex@example.com")).toBeTruthy();
    expect(rootNames(r.getRouterState())).toEqual(["(auth)", "reset-password"]);
    expect(mockSnap.recovery).toBe(true);
  });

  it("saves, then lands Home with nothing of (auth) left beneath (S2)", async () => {
    const r = await openLinkOverAuthScreens();
    await save(r);
    await waitFor(() => expect(r.getByTestId("home")).toBeTruthy());
    expect(r.getPathname()).toBe("/home");
    expect(rootNames(r.getRouterState())).toEqual(["(app)"]);
    expect(mockSnap.recovery).toBe(false);
  });

  it("Back after the link signed in goes Home cleanly (Q1)", async () => {
    const r = await openLinkOverAuthScreens();
    fireEvent.press(r.getByTestId("reset-password-back"));
    await waitFor(() => expect(r.getByTestId("home")).toBeTruthy());
    expect(rootNames(r.getRouterState())).toEqual(["(app)"]);
  });
});

describe("a link opened while another account is signed in (S1)", () => {
  it("signs that account out under the screen without being sent to Sign in", async () => {
    signInAs({ id: "u-other", email: "other@example.com" });
    const r = renderRouter(tree(), { initialUrl: "/home" });
    act(() => router.push("/reset-password?code=c1"));
    await flush();
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockSignOut.mock.invocationCallOrder[0]).toBeLessThan(mockAuthApi.exchangeCodeForSession.mock.invocationCallOrder[0]);
    expect(mockSnap.user?.id).toBe("u-link");
    expect(r.getPathname()).toBe("/reset-password");
    expect(rootNames(r.getRouterState())).toEqual(["(app)", "reset-password"]);

    await save(r);
    await waitFor(() => expect(r.getByTestId("home")).toBeTruthy());
    expect(rootNames(r.getRouterState())).toEqual(["(app)"]);
  });
});

describe("a dead link opened while another account is signed in (S1 failure)", () => {
  it("signs the other account out, shows the expired state, and Back releases the hold so the guard sends to Sign in", async () => {
    mockAuthApi.exchangeCodeForSession.mockResolvedValueOnce({
      data: { session: null },
      error: { message: "Invalid or expired link", code: "otp_expired", status: 403 },
    } as never);
    signInAs({ id: "u-other", email: "other@example.com" });
    const r = renderRouter(tree(), { initialUrl: "/home" });
    act(() => router.push("/reset-password?code=c-dead"));
    await flush();

    // The other account is gone (keepRecovery), the link failed, and the
    // screen still holds: Home underneath did not bounce it to Sign in.
    expect(mockSignOut).toHaveBeenCalledWith({ keepRecovery: true });
    expect(mockSnap.user).toBeNull();
    expect(r.getByText(RESET_COPY.expired)).toBeTruthy();
    expect(r.getPathname()).toBe("/reset-password");
    expect(rootNames(r.getRouterState())).toEqual(["(app)", "reset-password"]);
    expect(mockSnap.recovery).toBe(true);

    // Back, signed out: the screen leaves, its hold goes, and Home's guard
    // (useRequireAthlete) sends the signed-out athlete to Sign in.
    expect(r.getByTestId("reset-password-back").props.accessibilityLabel).toBe(RESET_COPY.back);
    fireEvent.press(r.getByTestId("reset-password-back"));
    await flush();
    expect(mockSnap.recovery).toBe(false);
    await waitFor(() => expect(r.getPathname()).toBe("/login"));
    expect(r.queryByTestId("home")).toBeNull();
  });
});

describe("Send a new link (S3)", () => {
  it("pops back to the Forgot password in history, one (auth) stack", async () => {
    const r = renderRouter(tree(), { initialUrl: "/login" });
    act(() => router.push("/forgot-password"));
    act(() => router.push("/reset-password?error=access_denied"));
    await flush();
    fireEvent.press(r.getByText(RESET_COPY.sendNew));
    await flush();
    expect(r.getPathname()).toBe("/forgot-password");
    expect(rootNames(r.getRouterState())).toEqual(["(auth)"]);
    expect(childNames(r.getRouterState(), "(auth)")).toEqual(["login", "forgot-password"]);
    // The reset screen is gone, and its hold with it.
    expect(mockSnap.recovery).toBe(false);
  });

  it("opens Forgot password on a cold start with nothing in history", async () => {
    const r = renderRouter(tree(), { initialUrl: "/reset-password?error=access_denied" });
    await flush();
    expect(mockSnap.recovery).toBe(true);
    fireEvent.press(r.getByText(RESET_COPY.sendNew));
    await flush();
    expect(r.getPathname()).toBe("/forgot-password");
    expect(rootNames(r.getRouterState())).toEqual(["(auth)"]);
    expect(mockSnap.recovery).toBe(false);
  });

  it("signs the dead recovery session out so Forgot password does not bounce Home", async () => {
    mockAuthApi.updateUser.mockResolvedValue({
      data: { user: null },
      error: { message: "Session not found", code: "session_not_found", status: 403 },
    });
    const r = await openLinkOverAuthScreens();
    await save(r);
    expect(r.getByText(RESET_COPY.expired)).toBeTruthy();
    fireEvent.press(r.getByText(RESET_COPY.sendNew));
    await flush();
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockSnap.user).toBeNull();
    expect(r.getPathname()).toBe("/forgot-password");
    expect(r.queryByTestId("home")).toBeNull();
    expect(rootNames(r.getRouterState())).toEqual(["(auth)"]);
    // Signed out with keepRecovery, then the screen left: no hold survives it.
    expect(mockSnap.recovery).toBe(false);
  });
});

describe("a screen pushed over the reset screen (focus, not mount)", () => {
  it("releases the hold, so Home's guard redirects again, and takes it back on return", async () => {
    const r = await openLinkOverAuthScreens();
    expect(mockSnap.recovery).toBe(true);

    // A notification tap or deep link opens Home over the reset screen.
    act(() => router.push("/home"));
    await flush();
    expect(r.getByTestId("home")).toBeTruthy();
    expect(rootNames(r.getRouterState())).toEqual(["(auth)", "reset-password", "(app)"]);
    expect(mockSnap.recovery).toBe(false);

    // Back on the reset screen, it holds again.
    act(() => router.back());
    await flush();
    expect(r.getPathname()).toBe("/reset-password");
    expect(mockSnap.recovery).toBe(true);

    // Over it again, then signed out elsewhere: useRequireAthlete sends Home to Sign in.
    act(() => router.push("/home"));
    await flush();
    expect(mockSnap.recovery).toBe(false);
    act(() => setAuth({ user: null, athlete: null }));
    await flush();
    await waitFor(() => expect(r.getPathname()).toBe("/login"));
  });

  it("keeps the hold while a second reset screen leaves the first one focused", async () => {
    const r = await openLinkOverAuthScreens();
    act(() => router.push("/reset-password?code=c2"));
    await flush();
    expect(rootNames(r.getRouterState())).toEqual(["(auth)", "reset-password", "reset-password"]);
    expect(mockSnap.recovery).toBe(true);

    act(() => router.back());
    await flush();
    expect(rootNames(r.getRouterState())).toEqual(["(auth)", "reset-password"]);
    expect(r.getPathname()).toBe("/reset-password");
    expect(mockSnap.recovery).toBe(true);
    expect(r.queryByTestId("home")).toBeNull();
  });

  it("drops a hold on a sign-out the reset screen did not ask to keep it through", async () => {
    await openLinkOverAuthScreens();
    expect(mockSnap.recovery).toBe(true);
    await act(async () => {
      await mockSignOut();
    });
    expect(mockSnap.recovery).toBe(false);
  });
});
