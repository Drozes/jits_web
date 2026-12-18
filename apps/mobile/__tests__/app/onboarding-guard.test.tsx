/**
 * The onboarding route shell (specs/signup-gk 6.2, 7.2): the `/onboarding`
 * resolver and each step screen run `useOnboardingGuard`, which redirects to
 * the old flow when the flag reads off, to the resolved step from the
 * resolver, and away from a step the athlete may not see yet.
 *
 * Source: apps/mobile/app/onboarding/*, lib/onboarding/use-onboarding-guard.ts
 */
import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

let mockAuth: Record<string, unknown> = {};
jest.mock("@/lib/auth/hooks", () => ({ useAuth: () => mockAuth }));
jest.mock("@/lib/invites/use-pending-invite", () => ({ usePendingInvite: () => ({ pending: null, loaded: true }) }));
const mockReplace = jest.fn();
jest.mock("expo-router", () => {
  const { View } = jest.requireActual("react-native");
  // Stack.Screen: Agreement and You're in set screen options (no swipe back).
  const Stack = Object.assign(View, { Screen: () => null });
  return { useRouter: () => ({ replace: mockReplace, push: jest.fn() }), useFocusEffect: jest.fn(), Stack };
});
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
// The real step screens read the safe-area insets, directly (S5) or through
// useWindowInsets and the pinned CTA bar (S6/S7); there is no provider here.
jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
const mockTrack = jest.fn();
jest.mock("@/lib/analytics", () => ({ track: (...a: unknown[]) => mockTrack(...a), trackOnce: jest.fn() }));
const mockGetPublicFlags = jest.fn();
const mockGetMyLegalAcceptance = jest.fn();
const mockRecord = jest.fn();
jest.mock("@jits/shared/api/onboarding", () => ({
  ...jest.requireActual("@jits/shared/api/onboarding"),
  getPublicFlags: (...a: unknown[]) => mockGetPublicFlags(...a),
  getMyLegalAcceptance: (...a: unknown[]) => mockGetMyLegalAcceptance(...a),
  recordLegalAcceptance: (...a: unknown[]) => mockRecord(...a),
}));
const mockGetCurrentAthleteResult = jest.fn();
jest.mock("@jits/shared/api/queries", () => ({
  getCurrentAthleteResult: (...a: unknown[]) => mockGetCurrentAthleteResult(...a),
}));

import OnboardingResolverScreen from "@/app/onboarding/index";
import OnboardingAboutScreen from "@/app/onboarding/about";
import OnboardingAgreementScreen from "@/app/onboarding/agreement";
import OnboardingGameScreen from "@/app/onboarding/game";
import OnboardingWelcomeScreen from "@/app/onboarding/welcome";
import { __resetSignupFlagForTests } from "@/lib/onboarding/signup-flow-flag";
import { BUNDLE_LEGAL_VERSIONS } from "@/lib/onboarding/legal-versions";
import { PRIVACY_EN, TERMS_EN } from "@jits/shared/legal";

/** A parsed `get_my_legal_acceptance()` reply. */
function acceptance(over: Record<string, unknown> = {}) {
  return {
    ok: true,
    data: {
      hasAcceptance: true,
      isCurrent: true,
      acceptedAt: "2026-12-18T10:00:00Z",
      termsVersion: TERMS_EN.version,
      privacyVersion: PRIVACY_EN.version,
      flow: "signup_gk",
      currentTermsVersion: TERMS_EN.version,
      currentPrivacyVersion: PRIVACY_EN.version,
      ...over,
    },
  };
}

const pendingWithName = { status: "pending", first_name: "Ana", last_name: "Silva", date_of_birth: "1995-04-02" };

beforeEach(async () => {
  jest.clearAllMocks();
  __resetSignupFlagForTests();
  await AsyncStorage.clear();
  mockGetPublicFlags.mockResolvedValue({ ok: true, data: { signup_gk: true } });
  mockGetMyLegalAcceptance.mockResolvedValue(acceptance());
  mockGetCurrentAthleteResult.mockResolvedValue({ ok: true, data: null });
  mockAuth = { user: { id: "u1" }, athlete: pendingWithName, isLoading: false, refreshAthlete: jest.fn() };
});

it("the resolver sends a pending athlete to the first missing step", async () => {
  render(<OnboardingResolverScreen />);
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/onboarding/game"));
  expect(screen.getByTestId("onboarding-loading")).toBeTruthy();
});

it("the resolver sends an athlete without a current acceptance to Agreement", async () => {
  mockGetMyLegalAcceptance.mockResolvedValue({ ok: false, error: { code: "RPC_MISSING", message: "x" } });
  render(<OnboardingResolverScreen />);
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/onboarding/agreement"));
});

it("flag off: the resolver hands over to the old flow", async () => {
  mockGetPublicFlags.mockResolvedValue({ ok: true, data: { signup_gk: false } });
  render(<OnboardingResolverScreen />);
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/profile-setup"));
});

it("the allowed step renders and tracks onboarding_step_viewed once", async () => {
  render(<OnboardingGameScreen />);
  await waitFor(() => expect(screen.getByTestId("onboarding-game")).toBeTruthy());
  expect(mockReplace).not.toHaveBeenCalled();
  expect(mockTrack).toHaveBeenCalledTimes(1);
  expect(mockTrack).toHaveBeenCalledWith("onboarding_step_viewed", { step: "game", step_index: 3, has_invite: false });
});

it("an earlier step stays reachable (back chevron)", async () => {
  render(<OnboardingAboutScreen />);
  await waitFor(() => expect(screen.getByTestId("onboarding-about")).toBeTruthy());
});

it("a later step than the resolved one redirects back", async () => {
  mockAuth = { ...mockAuth, athlete: { status: "pending" } };
  render(<OnboardingGameScreen />);
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/onboarding/about"));
  expect(mockTrack).not.toHaveBeenCalled();
});

it("a missing athlete row is read once more before resolving to Agreement", async () => {
  mockAuth = { ...mockAuth, athlete: null };
  render(<OnboardingAgreementScreen />);
  await waitFor(() => expect(screen.getByTestId("onboarding-agreement")).toBeTruthy());
  expect(mockGetCurrentAthleteResult).toHaveBeenCalledWith({}, "u1");
});

it("a row still missing after the retry: Agreement records directly (the server makes the row) and refreshes the athlete", async () => {
  const refreshAthlete = jest.fn(() => Promise.resolve(true));
  mockAuth = { ...mockAuth, athlete: null, refreshAthlete };
  mockRecord.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "stop here" } });
  render(<OnboardingAgreementScreen />);
  await waitFor(() => expect(screen.getByTestId("onboarding-agreement")).toBeTruthy());
  fireEvent.press(screen.getByTestId("consent-terms"));
  fireEvent.press(screen.getByTestId("consent-waiver"));
  fireEvent.press(screen.getByTestId("agreement-continue"));
  await act(async () => {});
  expect(mockRecord).toHaveBeenCalledTimes(1);
  // A failed record does not refresh or route.
  expect(refreshAthlete).not.toHaveBeenCalled();
  mockRecord.mockResolvedValue({
    ok: true,
    data: { acceptedAt: "x", termsVersion: "t", privacyVersion: "p", alreadyRecorded: false, legacyAckWritten: true },
  });
  fireEvent.press(screen.getByTestId("agreement-continue"));
  await act(async () => {});
  expect(mockRecord).toHaveBeenCalledTimes(2);
  expect(refreshAthlete).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledWith("/onboarding");
});

it("signed out: Welcome renders", async () => {
  mockAuth = { user: null, athlete: null, isLoading: false, refreshAthlete: jest.fn() };
  render(<OnboardingWelcomeScreen />);
  await waitFor(() => expect(screen.getByTestId("onboarding-welcome")).toBeTruthy());
});

it("an active athlete on a step screen goes Home", async () => {
  mockAuth = { ...mockAuth, athlete: { ...pendingWithName, status: "active" } };
  render(<OnboardingAgreementScreen />);
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/(app)/(home)"));
});

describe("non-pending athletes never see a signup step", () => {
  it.each(["inactive", "something-new"])("a %s athlete on a step screen goes Home (flag on)", async (status) => {
    // Nothing filled and no acceptance: without the rule this would be Agreement.
    mockAuth = { ...mockAuth, athlete: { status } };
    mockGetMyLegalAcceptance.mockResolvedValue({ ok: false, error: { code: "RPC_MISSING", message: "x" } });
    render(<OnboardingAboutScreen />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/(app)/(home)"));
    expect(mockGetMyLegalAcceptance).not.toHaveBeenCalled();
    expect(mockTrack).not.toHaveBeenCalled();
  });

  it("an inactive athlete on the resolver goes Home (flag on)", async () => {
    mockAuth = { ...mockAuth, athlete: { status: "inactive" } };
    render(<OnboardingResolverScreen />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/(app)/(home)"));
  });

  it("an inactive athlete on a step screen goes Home (flag off)", async () => {
    mockGetPublicFlags.mockResolvedValue({ ok: true, data: { signup_gk: false } });
    mockAuth = { ...mockAuth, athlete: { status: "inactive" } };
    render(<OnboardingAgreementScreen />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/(app)/(home)"));
  });
});

it("the fail-safe fallback routes from the freshest athlete row, not the one captured at mount", async () => {
  // Mounted with no row; the retry read finds the athlete already active.
  mockGetCurrentAthleteResult.mockResolvedValue({ ok: true, data: { status: "active" } });
  const refreshAthlete = jest.fn(() => {
    throw new Error("boom");
  });
  mockAuth = { ...mockAuth, athlete: null, refreshAthlete };
  render(<OnboardingAgreementScreen />);
  // With the mount value (no row) the fallback would be /profile-setup.
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/(app)/(home)"));
  expect(refreshAthlete).toHaveBeenCalled();
  expect(mockReplace).not.toHaveBeenCalledWith("/profile-setup");
});

describe("S1 contract rules 1 and 2 (legal versions)", () => {
  it("the bundle records and compares the EN canonical versions", () => {
    expect(BUNDLE_LEGAL_VERSIONS).toEqual({ termsVersion: TERMS_EN.version, privacyVersion: PRIVACY_EN.version });
  });

  it("after a server legal bump, an acceptance of THIS bundle's versions still passes Agreement (no loop)", async () => {
    mockGetMyLegalAcceptance.mockResolvedValue(
      acceptance({ isCurrent: false, currentTermsVersion: "newer-terms", currentPrivacyVersion: "newer-privacy" }),
    );
    render(<OnboardingResolverScreen />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/onboarding/game"));
  });

  it("an outdated acceptance of versions this bundle does not show goes back to Agreement", async () => {
    mockGetMyLegalAcceptance.mockResolvedValue(acceptance({ isCurrent: false, termsVersion: "older-terms" }));
    render(<OnboardingResolverScreen />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/onboarding/agreement"));
  });

  it("no acceptance on file goes to Agreement", async () => {
    mockGetMyLegalAcceptance.mockResolvedValue(
      acceptance({ hasAcceptance: false, isCurrent: false, termsVersion: null, privacyVersion: null }),
    );
    render(<OnboardingResolverScreen />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/onboarding/agreement"));
  });
});
