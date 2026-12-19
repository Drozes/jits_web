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
 * unknown. The invite claim's "Not you?" goes to Welcome when the flow is
 * known on (decided synchronously before the sign-out); in every other case
 * it runs exactly its pre-G·K `await signOut(); router.replace("/")` (PM4,
 * review S1), and where that lands is up to the existing guards, as before
 * signup G·K. This suite pins one outcome of that, in this harness only: its
 * auth mock notifies listeners synchronously inside `signOut()`, so the tab
 * guard beneath has replaced to /login before the claim's "/" runs, and "/"
 * is then the launch gate. A real sign-out may order these differently.
 *
 * One sign-out mounts Welcome once (review N1): the tab guard beneath a
 * pushed screen and the screen itself both replace there, and the second
 * replace is skipped (`lib/auth/signed-out-landing.ts`).
 *
 * Real: expo-router, `useRequireAthlete` (and the AuthContext consumer side),
 * `signedOutHref` / `knownSignedOutHref` with the AsyncStorage cache primed as
 * the root layout does, the signed-out landing latch, the invite claim screen
 * (its claim runner stubbed idle), `AgreementSignOut`, the Forgot password
 * screen, `launchRoute` (inside the gate stub), the pending invite store.
 * Stubbed: the AuthProvider (a tiny store feeding the real AuthContext), the
 * tab screens, Settings and Delete account (each running the exact navigation
 * its source runs: see the Source list), Welcome (it counts its mounts), Login.
 *
 * Source: lib/onboarding/signup-flow-flag.ts, lib/auth/hooks.ts,
 * lib/auth/signed-out-landing.ts,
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
// The real claim screen, its claim runner held idle (awaiting "Signed in as"
// confirmation): this suite is about where "Not you?" lands, not the claim.
jest.mock("@/lib/invites/use-claim-runner", () => ({
  useClaimRunner: () => ({
    state: { phase: "idle" },
    run: jest.fn(async () => undefined),
    locationDenied: false,
    submitDob: jest.fn(),
    dobError: null,
  }),
}));
jest.mock("@/lib/arena/match-location-flag", () => ({
  useMatchLocationRequired: () => false,
  readMatchLocationRequired: () => Promise.resolve(false),
  markMatchLocationRequired: jest.fn(),
}));

import { AuthContext, type AuthState } from "@/lib/auth/auth-context";
import { useAuth, useRequireAthlete } from "@/lib/auth/hooks";
import { AgreementSignOut } from "@/components/onboarding/agreement-sign-out";
import ForgotPasswordScreen from "@/app/(auth)/forgot-password";
import { launchRoute } from "@/lib/onboarding/routes";
import InviteClaimScreen from "@/app/(app)/invite/claim";
import {
  __resetSignedOutLandingForTests,
  replaceToSignedOutLanding,
  signedOutLandingMark,
} from "@/lib/auth/signed-out-landing";
import { PENDING_INVITE_KEY, makePendingInvite } from "@/lib/invites/pending-invite";
import {
  SIGNUP_GK_CACHE_KEY,
  __resetSignupFlagForTests,
  defaultSignupFlagDeps,
  primeSignupFlagCache,
  signedOutHref,
} from "@/lib/onboarding/signup-flow-flag";
import type { PendingInvite } from "@/lib/invites/pending-invite";

// ---- the auth store behind the real AuthContext ----

type AuthSnap = {
  user: { id: string; created_at?: string } | null;
  athlete: { id: string; status: string; display_name?: string } | null;
};
// An account older than any invite captured in a test: the claim asks
// "Signed in as" before it runs (AC3.3), which is where "Not you?" lives.
const ACTIVE: AuthSnap = {
  user: { id: "u1", created_at: "2026-01-01T00:00:00Z" },
  athlete: { id: "a1", status: "active", display_name: "Sam K" },
};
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
        refreshAthleteSoft: async () => undefined,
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
    const mark = signedOutLandingMark();
    const href = signedOutHref();
    await mockSignOut();
    replaceToSignedOutLanding(r, await href, mark);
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
    const mark = signedOutLandingMark();
    const href = signedOutHref();
    await mockSignOut();
    replaceToSignedOutLanding(r, await href, mark);
  };
  return (
    <>
      {label("delete-account")}
      <Pressable testID="sign-out" onPress={() => void onDelete()} />
    </>
  );
}
/** The real claim screen, tagged so `shown()` can see it. */
function ClaimScreen() {
  return (
    <>
      {label("claim")}
      <InviteClaimScreen />
    </>
  );
}
let welcomeMounts = 0;
/** Welcome, counting mounts: one sign-out must mount it once (review N1). */
function WelcomeStub() {
  React.useEffect(() => {
    welcomeMounts += 1;
  }, []);
  return label("welcome");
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
    "onboarding/welcome": WelcomeStub,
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
    "(app)/invite/claim": ClaimScreen,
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
  welcomeMounts = 0;
  __resetSignedOutLandingForTests();
});

/** A link captured now: the claim, the gate stub and Welcome all see it. */
async function keepPendingInvite() {
  const invite = makePendingInvite({ token: "Ab3_dE-fGhIjKlMnOpQrSt" }, "universal_link");
  await AsyncStorage.setItem(PENDING_INVITE_KEY, JSON.stringify(invite));
  pendingInvite = invite;
}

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
    await flush();
    // One sign-out, one Welcome (review N1): the guard beneath and the
    // screen both replace there, and only the first runs.
    expect(welcomeMounts).toBe(enabled ? 1 : 0);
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

});

describe("the invite claim's Not you? (the real screen)", () => {
  async function notMe() {
    await keepPendingInvite();
    const r = renderRouter(tree(), { initialUrl: "/invite/claim" });
    await waitFor(() => expect(r.queryByTestId("claim-confirm")).not.toBeNull());
    fireEvent.press(r.getByText("Sign out"));
    return r;
  }

  it("flag known on: Welcome, once, keeping the invite", async () => {
    await primeFlag(true);
    const r = await notMe();
    await waitFor(() => expect(shown(r)).toEqual(["welcome"]));
    await flush();
    expect(r.getPathname()).toBe("/onboarding/welcome");
    expect(r.getSegments()).not.toContain("(app)");
    expect(welcomeMounts).toBe(1);
    expect(gateMounts).toEqual([]);
    expect(await AsyncStorage.getItem(PENDING_INVITE_KEY)).not.toBeNull();
  });

  // Not known on: the claim runs exactly its pre-G·K code (PM4, review S1);
  // the landing is the existing guards' business. "Empty cache" is an empty
  // read primed at app start, so the guard knows Login synchronously.
  it.each([
    ["known off", false],
    ["empty cache, primed at app start", null],
  ] as const)("flag %s: the pre-G·K replace(\"/\"); with this harness's synchronous auth notify the guard reaches /login first, so the gate sends the kept invite to /signup", async (_n, enabled) => {
    if (enabled !== null) await primeFlag(enabled);
    else {
      primeSignupFlagCache({ ...defaultSignupFlagDeps, override: null });
      await flush();
    }
    const r = await notMe();
    // Harness ordering, not a product promise: the auth mock notifies inside
    // signOut(), so the Home guard beneath replaces to /login before signOut()
    // resolves; the claim's own "/" then runs from /login, where it is the
    // launch gate, not the Home tab.
    await waitFor(() => expect(shown(r)).toEqual(["signup"]));
    await flush();
    expect(r.getPathname()).toBe("/signup");
    expect(r.getSegments()).not.toContain("(app)");
    expect(gateMounts).toEqual(["gate"]);
    expect(welcomeMounts).toBe(0);
    expect(await AsyncStorage.getItem(PENDING_INVITE_KEY)).not.toBeNull();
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
