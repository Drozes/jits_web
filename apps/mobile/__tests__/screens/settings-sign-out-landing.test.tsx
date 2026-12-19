/**
 * Settings sign-out lands on Login, exactly as before signup G·K, unless the
 * new flow is known to be on, when it lands on Welcome (/onboarding/welcome,
 * never the ambiguous "/", jits-643p.17); jits-643p.9, spec 6.2. A pending
 * invite never sends it to the invite signup (the sign-out drops the invite
 * anyway, contract 6).
 *
 * Source: app/(app)/settings/index.tsx, lib/onboarding/signup-flow-flag.ts
 */
import * as React from "react";
import { Alert, type AlertButton } from "react-native";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

const mockReplace = jest.fn();
const mockSignOut = jest.fn(async () => undefined);

jest.mock("expo-router", () => {
  const R = require("react");
  return {
    useRouter: () => ({ push: jest.fn(), replace: mockReplace }),
    Link: ({ href, children }: { href: string; children: React.ReactElement }) =>
      R.cloneElement(children, { testID: `link-${href}` }),
  };
});
jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  const stub = () => R.createElement(RN.View);
  return new Proxy({}, { get: (_t, p) => (p === "__esModule" ? true : stub) });
});
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
jest.mock("@/components/layout/app-header", () => ({ AppHeader: () => null }));
jest.mock("@/components/layout/page-container", () => ({
  PageContainer: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("@/lib/error-tracking/sentry", () => ({ isSentryEnabled: () => false, showFeedback: jest.fn() }));
jest.mock("@/lib/auth/hooks", () => ({
  useAuth: () => ({ user: { email: "a@b.c" }, signOut: mockSignOut }),
  useIsAdmin: () => false,
  useRequireAthlete: () => ({ athlete: { practice_match_offered_at: null } }),
}));
jest.mock("@/lib/video/sign-out-guard", () => ({
  SIGN_OUT_UPLOAD_TITLE: "Upload in progress",
  pendingUploadSignOutMessage: async () => null,
}));

import AsyncStorage from "@react-native-async-storage/async-storage";
import SettingsScreen from "@/app/(app)/settings/index";
import * as flag from "@/lib/onboarding/signup-flow-flag";
import { PENDING_INVITE_KEY, makePendingInvite } from "@/lib/invites/pending-invite";
import * as landing from "@/lib/auth/signed-out-landing";

beforeEach(async () => {
  jest.clearAllMocks();
  flag.__resetSignupFlagForTests();
  landing.__resetSignedOutLandingForTests();
  await AsyncStorage.clear();
});
afterAll(() => flag.__resetSignupFlagForTests());

async function signOutFromSettings() {
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  const s = render(<SettingsScreen />);
  fireEvent.press(s.getByLabelText("Sign out"));
  await waitFor(() => expect(alert).toHaveBeenCalled());
  const buttons = alert.mock.calls[0][2] as AlertButton[];
  await act(async () => {
    await buttons.find((b) => b.style === "destructive")?.onPress?.();
  });
  alert.mockRestore();
}

it("flag off (cached off) with a pending invite in storage: Login, as before", async () => {
  await AsyncStorage.setItem(PENDING_INVITE_KEY, JSON.stringify(makePendingInvite({ code: "K7Q4M2" }, "code")));
  await AsyncStorage.setItem(flag.SIGNUP_GK_CACHE_KEY, JSON.stringify({ enabled: false, at: "2026-12-18T00:00:00Z" }));
  await signOutFromSettings();
  expect(mockSignOut).toHaveBeenCalled();
  expect(mockReplace).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledWith("/login");
  // The deliberate sign-out still drops the invite (contract 6).
  expect(await AsyncStorage.getItem(PENDING_INVITE_KEY)).toBeNull();
});

it("flag unknown (no resolution, empty cache): Login", async () => {
  await signOutFromSettings();
  expect(mockReplace).toHaveBeenCalledWith("/login");
});

it("flag known on (cache): Welcome, never the ambiguous \"/\" (jits-643p.17)", async () => {
  await AsyncStorage.setItem(flag.SIGNUP_GK_CACHE_KEY, JSON.stringify({ enabled: true, at: "2026-12-18T00:00:00Z" }));
  await signOutFromSettings();
  expect(mockReplace).toHaveBeenCalledWith("/onboarding/welcome");
  expect(mockReplace).not.toHaveBeenCalledWith("/login");
});

it("this run resolved off, even with a cache that now reads on: Login (the session stays on one flow)", async () => {
  await flag.refreshSignupFlag({ ...flag.defaultSignupFlagDeps, override: null, fetchRemote: async () => false });
  await AsyncStorage.setItem(flag.SIGNUP_GK_CACHE_KEY, JSON.stringify({ enabled: true, at: "2026-12-18T00:00:00Z" }));
  await signOutFromSettings();
  expect(mockReplace).toHaveBeenCalledWith("/login");
});

// jits-643p.17 review N3: the real screen reads its landing from
// signedOutHref, once, before the sign-out starts.
it("the landing comes from signedOutHref, read before the sign-out", async () => {
  const spy = jest.spyOn(flag, "signedOutHref").mockResolvedValue("/onboarding/welcome");
  try {
    await signOutFromSettings();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(mockSignOut.mock.invocationCallOrder[0]).toBeGreaterThan(spy.mock.invocationCallOrder[0]);
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith("/onboarding/welcome");
  } finally {
    spy.mockRestore();
  }
});

// jits-643p.17 review N1: a guard still mounted under Settings replaces to
// Welcome the moment the session drops; the screen's own replace is skipped,
// so Welcome mounts once. Login is replaced every time, as before (PM4).
describe("one Welcome per sign-out (review N1)", () => {
  function guardFiresDuringSignOut(href: "/onboarding/welcome" | "/login") {
    const guardRouter = { replace: jest.fn() };
    const guardMark = landing.signedOutLandingMark();
    mockSignOut.mockImplementationOnce(async () => {
      landing.replaceToSignedOutLanding(guardRouter, href, guardMark);
    });
    return guardRouter;
  }

  it("flag known on: the guard's Welcome replace is the only one", async () => {
    await AsyncStorage.setItem(flag.SIGNUP_GK_CACHE_KEY, JSON.stringify({ enabled: true, at: "2026-12-18T00:00:00Z" }));
    const guard = guardFiresDuringSignOut("/onboarding/welcome");
    await signOutFromSettings();
    expect(guard.replace).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("flag off: both replace to Login, exactly as before", async () => {
    await AsyncStorage.setItem(flag.SIGNUP_GK_CACHE_KEY, JSON.stringify({ enabled: false, at: "2026-12-18T00:00:00Z" }));
    const guard = guardFiresDuringSignOut("/login");
    await signOutFromSettings();
    expect(guard.replace).toHaveBeenCalledWith("/login");
    expect(mockReplace).toHaveBeenCalledWith("/login");
  });

  it("a later sign-out (a new mark) is never skipped", async () => {
    await AsyncStorage.setItem(flag.SIGNUP_GK_CACHE_KEY, JSON.stringify({ enabled: true, at: "2026-12-18T00:00:00Z" }));
    landing.replaceToSignedOutLanding({ replace: jest.fn() }, "/onboarding/welcome", landing.signedOutLandingMark());
    await signOutFromSettings();
    expect(mockReplace).toHaveBeenCalledWith("/onboarding/welcome");
  });
});
