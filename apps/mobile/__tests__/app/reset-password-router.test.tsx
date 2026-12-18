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
 *
 * Real: expo-router, the reset screen and its hook, Forgot password,
 * `useSignedInRedirect`, `useRequireAthlete`, the AuthContext consumer side.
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

const mockSignOut = jest.fn(async () => setAuth({ user: null, athlete: null }));
const setRecoveryInProgress = (on: boolean) => setAuth({ recovery: on });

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

import { AuthContext, type AuthState } from "@/lib/auth/auth-context";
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
        setRecoveryInProgress,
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
  });

  it("opens Forgot password on a cold start with nothing in history", async () => {
    const r = renderRouter(tree(), { initialUrl: "/reset-password?error=access_denied" });
    await flush();
    fireEvent.press(r.getByText(RESET_COPY.sendNew));
    await flush();
    expect(r.getPathname()).toBe("/forgot-password");
    expect(rootNames(r.getRouterState())).toEqual(["(auth)"]);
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
  });
});
