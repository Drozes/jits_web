/**
 * Where every in-app sign-out lands, on the REAL expo-router (6.0.23), from
 * the screen it really runs on (jits-643p.17).
 *
 * The bug this pins: "/" matches both the launch gate (`app/index.tsx`) and
 * the Home tab (`app/(app)/(tabs)/(home)/index.tsx`). expo-router breaks the
 * tie by the current route's groups (getStateFromPath's group similarity), so
 * from any screen inside `(app)` "/" opens the Home tab, never the gate. With
 * signup_gk on, Profile's Sign out (which only signs out; the tab guard
 * `useRequireAthlete` navigates) replaced to "/", got Home, whose own guard
 * replaced to "/" again: an empty Home, never Welcome.
 *
 * Now a signed-out landing never uses "/": Welcome (`/onboarding/welcome`)
 * when the flow is known on, Login ("/login", unchanged) when it is off or
 * unknown. The invite claim's "Not you?" reads the same href.
 *
 * Real: expo-router, `useRequireAthlete` (and the AuthContext consumer side),
 * `signedOutHref` / `knownSignedOutHref` with the AsyncStorage cache primed as
 * the root layout does, `AgreementSignOut`, the Forgot password screen,
 * `launchRoute` (inside the gate stub).
 * Stubbed: the AuthProvider (a tiny store feeding the real AuthContext), the
 * tab screens, Settings, Delete account and the claim screen (each running the
 * exact navigation its source runs: see the Source list), Welcome, Login.
 *
 * Source: lib/onboarding/signup-flow-flag.ts, lib/auth/hooks.ts,
 * app/(app)/settings/index.tsx, app/(app)/settings/delete-account.tsx,
 * app/(app)/invite/claim.tsx, components/onboarding/agreement-sign-out.tsx,
 * app/(auth)/forgot-password.tsx
 */
import * as React from "react";
import { Pressable, Text } from "react-native";
import { Redirect, Stack, Tabs, router, useRouter } from "expo-router";
import { act, fireEvent, renderRouter, waitFor } from "expo-router/testing-library";
import AsyncStorage from "@react-native-async-storage/async-storage";

jest.mock("@/lib/layout/window-insets", () => ({ useWindowInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }) }));
jest.mock("@/components/ui", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("@/lib/theme/use-theme", () => ({
  useThemedTokens: () => ({ textSecondary: "#888", textPrimary: "#fff", textTertiary: "#666" }),
}));
// AppHeader's back, exactly: back when there is history, else the fallback.
jest.mock("@/components/layout/app-header", () => {
  const { Pressable: P, Text: T } = jest.requireActual("react-native");
  const { useRouter: useR } = jest.requireActual("expo-router");
  return {
    AppHeader: ({ backFallback }: { backFallback?: string }) => {
      const r = useR();
      return (
        <P testID="header-back" onPress={() => (r.canGoBack() ? r.back() : backFallback ? r.replace(backFallback) : undefined)}>
          <T>back</T>
        </P>
      );
    },
  };
});
jest.mock("@/lib/supabase/client", () => ({
  supabase: { auth: { getSession: jest.fn(async () => ({ data: { session: null }, error: null })) } },
}));

import { AuthContext, type AuthState } from "@/lib/auth/auth-context";
import { useAuth, useRequireAthlete } from "@/lib/auth/hooks";
import { AgreementSignOut } from "@/components/onboarding/agreement-sign-out";
import ForgotPasswordScreen from "@/app/(auth)/forgot-password";
import { launchRoute } from "@/lib/onboarding/routes";
import {
  SIGNUP_GK_CACHE_KEY,
  __resetSignupFlagForTests,
  defaultSignupFlagDeps,
  primeSignupFlagCache,
  signedOutHref,
} from "@/lib/onboarding/signup-flow-flag";
import type { PendingInvite } from "@/lib/invites/pending-invite";

// ---- the auth store behind the real AuthContext ----

type AuthSnap = { user: { id: string } | null; athlete: { id: string; status: string } | null };
const ACTIVE: AuthSnap = { user: { id: "u1" }, athlete: { id: "a1", status: "active" } };
let mockSnap: AuthSnap = ACTIVE;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
/** The provider's signOut in short: the user and athlete go to null. */
const mockSignOut = jest.fn(async () => {
  mockSnap = { user: null, athlete: null };
  for (const l of listeners) l();
});

function RootLayout() {
  const snap = React.useSyncExternalStore(subscribe, () => mockSnap);
  const value = React.useMemo(
    () =>
      ({
        user: snap.user,
        athlete: snap.athlete,
        isLoading: false,
        recoveryInProgress: false,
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

// ---- the launch gate (app/index.tsx) in short ----

let flowOn = false;
let pendingInvite: PendingInvite | null = null;
const gateMounts: string[] = [];

/** app/index.tsx in short: the table 6.2 route from the real `launchRoute`. */
function GateStub() {
  const { user, athlete } = useAuth();
  React.useEffect(() => {
    gateMounts.push("gate");
  }, []);
  const href = launchRoute({
    flow: flowOn ? "gk" : "legacy",
    pending: pendingInvite,
    signedIn: Boolean(user),
    athleteStatus: athlete?.status ?? null,
  });
  return <Redirect href={(href === "/(app)/(home)" ? "/home-tab" : href) as never} />;
}

// ---- the screens, each with the navigation its source runs ----

const label = (id: string) => <Text testID={id}>{id}</Text>;

/** A tab root: the real tab guard, nothing else (Home, Profile). */
function TabRoot({ id }: { id: string }) {
  useRequireAthlete();
  return label(id);
}
function HomeTab() {
  return <TabRoot id="home" />;
}
/** Profile: AccountSection's Sign Out only signs out; the tab guard navigates. */
function ProfileTab() {
  return (
    <>
      <TabRoot id="profile" />
      <Pressable testID="sign-out" onPress={() => void mockSignOut()} />
    </>
  );
}
/** Settings: its own guard plus the confirmed sign-out's replace. */
function SettingsStub() {
  useRequireAthlete();
  const r = useRouter();
  const onSignOut = async () => {
    const href = signedOutHref();
    await mockSignOut();
    r.replace(await href);
  };
  return (
    <>
      {label("settings")}
      <Pressable testID="sign-out" onPress={() => void onSignOut()} />
    </>
  );
}
/** Delete account (no guard of its own): both terminal paths replace to the read href. */
function DeleteStub() {
  const r = useRouter();
  const onDelete = async () => {
    const href = signedOutHref();
    await mockSignOut();
    r.replace(await href);
  };
  return (
    <>
      {label("delete-account")}
      <Pressable testID="sign-out" onPress={() => void onDelete()} />
    </>
  );
}
/** The invite claim's "Not you?": sign out keeping the invite, then the read href. */
function ClaimStub() {
  const r = useRouter();
  const notMe = async () => {
    const href = signedOutHref();
    await mockSignOut();
    r.replace(await href);
  };
  return (
    <>
      {label("claim")}
      <Pressable testID="sign-out" onPress={() => void notMe()} />
    </>
  );
}
function AgreementStub() {
  return (
    <>
      {label("agreement")}
      <AgreementSignOut />
    </>
  );
}

function tree() {
  const stack = () => <Stack screenOptions={{ headerShown: false }} />;
  return {
    _layout: RootLayout,
    index: GateStub,
    "(auth)/_layout": stack,
    "(auth)/login": () => label("login"),
    "(auth)/signup": () => label("signup"),
    "(auth)/forgot-password": ForgotPasswordScreen,
    "onboarding/_layout": stack,
    "onboarding/welcome": () => label("welcome"),
    "onboarding/agreement": AgreementStub,
    "(app)/_layout": { default: stack, unstable_settings: { initialRouteName: "(tabs)" } },
    "(app)/(tabs)/_layout": () => <Tabs screenOptions={{ headerShown: false }} />,
    "(app)/(tabs)/(home)/_layout": stack,
    "(app)/(tabs)/(home)/index": HomeTab,
    // A second path to the same Home screen, for the gate stub's Home redirect.
    "(app)/(tabs)/(home)/home-tab": HomeTab,
    "(app)/(tabs)/profile/_layout": stack,
    "(app)/(tabs)/profile/index": ProfileTab,
    "(app)/settings/_layout": stack,
    "(app)/settings/index": SettingsStub,
    "(app)/settings/delete-account": DeleteStub,
    "(app)/invite/claim": ClaimStub,
  };
}

const flush = () => act(async () => {});

/** The flag as the root layout primes it at app start (cache read into memory). */
async function primeFlag(enabled: boolean) {
  flowOn = enabled;
  await AsyncStorage.setItem(SIGNUP_GK_CACHE_KEY, JSON.stringify({ enabled, at: "2026-12-18T00:00:00Z" }));
  primeSignupFlagCache({ ...defaultSignupFlagDeps, override: null });
  await flush();
}

/** The screen the app shows: the one testID among the landings that is rendered. */
const LANDINGS = ["welcome", "login", "signup", "home", "profile", "settings", "delete-account", "claim", "agreement"] as const;
function shown(r: ReturnType<typeof renderRouter>): string[] {
  return LANDINGS.filter((id) => r.queryByTestId(id) !== null);
}

beforeEach(async () => {
  jest.clearAllMocks();
  __resetSignupFlagForTests();
  await AsyncStorage.clear();
  mockSnap = ACTIVE;
  flowOn = false;
  pendingInvite = null;
  gateMounts.length = 0;
});

describe('the root cause: "/" from inside (app) is the Home tab, not the launch gate', () => {
  it.each(["/profile", "/settings", "/settings/delete-account", "/invite/claim"])("from %s", async (start) => {
    const r = renderRouter(tree(), { initialUrl: start });
    await flush();
    act(() => router.replace("/"));
    await flush();
    expect(r.getSegments()).toEqual(["(app)", "(tabs)", "(home)"]);
    expect(r.queryByTestId("home")).not.toBeNull();
    expect(gateMounts).toEqual([]);
  });

  it.each(["/onboarding/agreement", "/forgot-password"])("but from %s (outside (app)) it is the gate", async (start) => {
    mockSnap = { user: null, athlete: null };
    const r = renderRouter(tree(), { initialUrl: start });
    await flush();
    act(() => router.replace("/"));
    await waitFor(() => expect(gateMounts).toEqual(["gate"]));
    expect(r.getSegments()).not.toContain("(app)");
  });
});

describe.each([
  [true, "welcome", "/onboarding/welcome"],
  [false, "login", "/login"],
] as const)("signup_gk known %s", (enabled, landing, pathname) => {
  beforeEach(async () => {
    await primeFlag(enabled);
  });

  it.each([
    ["Profile tab Sign out (the tab guard navigates)", "/profile"],
    ["Settings > Sign out", "/settings"],
    ["Delete account (success and not_authenticated)", "/settings/delete-account"],
  ])(`%s lands on ${landing} and leaves (app)`, async (_n, start) => {
    const r = renderRouter(tree(), { initialUrl: start });
    await flush();
    fireEvent.press(r.getByTestId("sign-out"));
    await waitFor(() => expect(shown(r)).toEqual([landing]));
    expect(r.getPathname()).toBe(pathname);
    expect(r.getSegments()).not.toContain("(app)");
    expect(r.queryByTestId("home")).toBeNull();
  });

  it(`an expired session on the Home tab lands on ${landing}`, async () => {
    const r = renderRouter(tree(), { initialUrl: "/" });
    await flush();
    expect(shown(r)).toEqual(["home"]);
    act(() => {
      mockSnap = { user: null, athlete: null };
      for (const l of listeners) l();
    });
    await waitFor(() => expect(shown(r)).toEqual([landing]));
    expect(r.getPathname()).toBe(pathname);
  });

  it(`Forgot password's back with no history lands on ${landing}`, async () => {
    mockSnap = { user: null, athlete: null };
    const r = renderRouter(tree(), { initialUrl: "/forgot-password" });
    await flush();
    fireEvent.press(r.getByTestId("header-back"));
    await waitFor(() => expect(shown(r)).toEqual([landing]));
    expect(r.getPathname()).toBe(pathname);
  });

  it(`the invite claim's Not you? lands on ${landing}, as the Home guard beneath it does`, async () => {
    // The kept invite would send the launch gate to the invite signup with
    // the flag off; the tab guard under the claim says Login. Both now read
    // the same href, so whichever lands last, the athlete sees one screen.
    pendingInvite = { token: "t", code: null } as unknown as PendingInvite;
    const r = renderRouter(tree(), { initialUrl: "/invite/claim" });
    await flush();
    fireEvent.press(r.getByTestId("sign-out"));
    await waitFor(() => expect(shown(r)).toEqual([landing]));
    expect(r.getPathname()).toBe(pathname);
    expect(r.getSegments()).not.toContain("(app)");
  });
});

it("Agreement's Sign out lands on Welcome (it only shows while the new flow is on)", async () => {
  await primeFlag(true);
  mockSnap = { user: { id: "u1" }, athlete: { id: "a1", status: "pending" } };
  const r = renderRouter(tree(), { initialUrl: "/onboarding/agreement" });
  await flush();
  fireEvent.press(r.getByTestId("agreement-sign-out"));
  await waitFor(() => expect(shown(r)).toEqual(["welcome"]));
  expect(mockSignOut).toHaveBeenCalledTimes(1);
  expect(r.getPathname()).toBe("/onboarding/welcome");
});
