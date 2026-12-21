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
let mockPending: Record<string, unknown> | null = null;
jest.mock("@/lib/invites/use-pending-invite", () => ({ usePendingInvite: () => ({ pending: mockPending, loaded: true }) }));
const mockAttribution = jest.fn();
jest.mock("@jits/shared/api/invites", () => ({
  recordInviteAttribution: (...a: unknown[]) => mockAttribution(...a),
}));
const mockInviterGym = jest.fn();
jest.mock("@jits/shared/api/gyms", () => ({
  ...jest.requireActual("@jits/shared/api/gyms"),
  getMyInviterGym: (...a: unknown[]) => mockInviterGym(...a),
}));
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
jest.mock("@/lib/analytics", () => ({
  track: (...a: unknown[]) => mockTrack(...a),
  trackOnce: jest.fn(),
  setSignupFlowProperty: jest.fn(),
  getSignupFlowProperty: jest.fn(() => null),
}));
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
import { STEP_VIEW_DEDUPE_MS, __resetStepViewDedupeForTests } from "@/lib/onboarding/use-onboarding-guard";
import { InviteOnboardingProvider } from "@/lib/onboarding/use-invite-onboarding";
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
  mockPending = null;
  mockAttribution.mockResolvedValue({ ok: true, data: { ok: true, result: "attributed" } });
  mockInviterGym.mockResolvedValue({ ok: true, data: null });
  __resetSignupFlagForTests();
  __resetStepViewDedupeForTests();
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

describe("onboarding_step_viewed: one per visit (jits-643p.17 review N1)", () => {
  const welcomeViews = () => mockTrack.mock.calls.filter(([e, p]) => e === "onboarding_step_viewed" && p.step === "welcome");
  beforeEach(() => {
    mockAuth = { user: null, athlete: null, isLoading: false, refreshAthlete: jest.fn() };
  });

  it("Welcome replaced by Welcome (two replaces for one sign-out) tracks one view", async () => {
    const first = render(<OnboardingWelcomeScreen />);
    await waitFor(() => expect(screen.getByTestId("onboarding-welcome")).toBeTruthy());
    expect(welcomeViews()).toHaveLength(1);
    first.unmount(); // the second replace swaps in a fresh Welcome
    render(<OnboardingWelcomeScreen />);
    await waitFor(() => expect(screen.getByTestId("onboarding-welcome")).toBeTruthy());
    expect(welcomeViews()).toHaveLength(1);
  });

  it("a later visit (past the window) tracks again", async () => {
    const now = jest.spyOn(Date, "now");
    try {
      now.mockReturnValue(1_000_000);
      const first = render(<OnboardingWelcomeScreen />);
      await waitFor(() => expect(screen.getByTestId("onboarding-welcome")).toBeTruthy());
      first.unmount();
      now.mockReturnValue(1_000_000 + STEP_VIEW_DEDUPE_MS);
      render(<OnboardingWelcomeScreen />);
      await waitFor(() => expect(screen.getByTestId("onboarding-welcome")).toBeTruthy());
      expect(welcomeViews()).toHaveLength(2);
    } finally {
      now.mockRestore();
    }
  });

  it("another step in between is a new visit to Welcome", async () => {
    const first = render(<OnboardingWelcomeScreen />);
    await waitFor(() => expect(screen.getByTestId("onboarding-welcome")).toBeTruthy());
    first.unmount();
    mockAuth = { user: { id: "u1" }, athlete: pendingWithName, isLoading: false, refreshAthlete: jest.fn() };
    const game = render(<OnboardingGameScreen />);
    await waitFor(() => expect(screen.getByTestId("onboarding-game")).toBeTruthy());
    game.unmount();
    mockAuth = { user: null, athlete: null, isLoading: false, refreshAthlete: jest.fn() };
    render(<OnboardingWelcomeScreen />);
    await waitFor(() => expect(screen.getByTestId("onboarding-welcome")).toBeTruthy());
    expect(welcomeViews()).toHaveLength(2);
  });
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

describe("with a pending invite (jits-643p.8 S9)", () => {
  const INVITE = {
    token: "Ab3_dE-fGhIjKlMnOpQrSt",
    code: null,
    gateway: "universal_link",
    first_touch_at: "2026-12-18T10:00:00Z",
    expires_at: "2026-12-25T10:00:00Z",
  };
  beforeEach(() => {
    mockPending = INVITE;
  });

  it("tracks has_invite on onboarding_step_viewed, shows the banner, and the step starts the attribution", async () => {
    render(
      <InviteOnboardingProvider>
        <OnboardingGameScreen />
      </InviteOnboardingProvider>,
    );
    await waitFor(() => expect(screen.getByTestId("onboarding-game")).toBeTruthy());
    expect(mockTrack).toHaveBeenCalledWith("onboarding_step_viewed", { step: "game", step_index: 3, has_invite: true });
    expect(screen.getByTestId("invite-banner")).toBeTruthy();
    await waitFor(() => expect(mockAttribution).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mockInviterGym).toHaveBeenCalledTimes(1));
  });

  it("Agreement never starts the attribution; About you does once the acceptance is on file (QA fix)", async () => {
    mockGetMyLegalAcceptance.mockResolvedValue(
      acceptance({ hasAcceptance: false, isCurrent: false, termsVersion: null, privacyVersion: null }),
    );
    const view = render(
      <InviteOnboardingProvider>
        <OnboardingAgreementScreen />
      </InviteOnboardingProvider>,
    );
    await waitFor(() => expect(screen.getByTestId("onboarding-agreement")).toBeTruthy());
    expect(screen.getByTestId("invite-banner")).toBeTruthy();
    await act(() => new Promise<void>((r) => setTimeout(r, 30)));
    expect(mockAttribution).not.toHaveBeenCalled();

    // Agree recorded the acceptance; the resolver moves on to About you.
    mockGetMyLegalAcceptance.mockResolvedValue(acceptance());
    view.rerender(
      <InviteOnboardingProvider>
        <OnboardingAboutScreen />
      </InviteOnboardingProvider>,
    );
    await waitFor(() => expect(mockAttribution).toHaveBeenCalledTimes(1));
  });

  it("Welcome never starts the attribution, even after a sign-in there (the resolver decides first)", async () => {
    mockAuth = { ...mockAuth, user: null, athlete: null };
    const view = render(
      <InviteOnboardingProvider>
        <OnboardingWelcomeScreen />
      </InviteOnboardingProvider>,
    );
    await waitFor(() => expect(screen.getByTestId("onboarding-welcome")).toBeTruthy());
    expect(screen.getByTestId("invite-banner")).toBeTruthy();
    mockAuth = { ...mockAuth, user: { id: "u1" }, athlete: pendingWithName };
    view.rerender(
      <InviteOnboardingProvider>
        <OnboardingWelcomeScreen />
      </InviteOnboardingProvider>,
    );
    await act(() => new Promise<void>((r) => setTimeout(r, 30)));
    expect(mockAttribution).not.toHaveBeenCalled();
  });

  it("flag off: the old flow's invite setup takes the invite, and this flow never attributes it", async () => {
    mockGetPublicFlags.mockResolvedValue({ ok: true, data: { signup_gk: false } });
    render(
      <InviteOnboardingProvider>
        <OnboardingResolverScreen />
      </InviteOnboardingProvider>,
    );
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/invite-setup"));
    await act(() => new Promise<void>((r) => setTimeout(r, 30)));
    expect(mockAttribution).not.toHaveBeenCalled();
  });

  it("an activated athlete with an invite resolves to the invite claim", async () => {
    mockAuth = { ...mockAuth, athlete: { ...pendingWithName, status: "active" } };
    render(<OnboardingResolverScreen />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/invite/claim"));
  });
});
