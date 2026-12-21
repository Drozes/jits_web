/**
 * Agreement, step 1 of 4 (specs/signup-gk 5 row 1, 7.3, PM10, PM15;
 * jits-643p.4): G-02 copy, no back chevron but a quiet Sign out, the version
 * line in the pinned bar, "Agree and continue" dimmed but never dead (G-03:
 * negative alert line and focus to the first unticked box on every failed
 * tap), the record RPC with the bundle's EN versions, platform, app version
 * and flow, then `signup_consent_accepted`, the best-effort push hold and the
 * resolver (jits-643p.24).
 * A refusal stays on the screen with friendly copy and the button works again.
 * Back from About you with a current acceptance on file: both boxes ticked,
 * Agree moves on without recording again, and back stays blocked.
 *
 * Source: app/onboarding/agreement.tsx, components/onboarding/agreement-sign-out.tsx,
 * lib/onboarding/use-agreement-accept.ts
 */
import * as React from "react";
import * as RN from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
let mockHasAthlete = true;
let mockHasInvite = false;
let mockResolved = "agreement";
jest.mock("@/lib/onboarding/use-onboarding-guard", () => ({
  useOnboardingGuard: () => ({
    status: "ready",
    resolved: mockResolved,
    hasInvite: mockHasInvite,
    hasAthlete: mockHasAthlete,
  }),
}));
const mockReplace = jest.fn();
const mockScreenOptions: unknown[] = [];
jest.mock("expo-router", () => {
  const { View } = jest.requireActual("react-native");
  const Stack = Object.assign(View, {
    Screen: ({ options }: { options: unknown }) => {
      mockScreenOptions.push(options);
      return null;
    },
  });
  return { useRouter: () => ({ replace: mockReplace, push: jest.fn() }), Stack };
});
const mockSignOut = jest.fn(() => Promise.resolve());
const mockRefreshAthlete = jest.fn((..._a: unknown[]) => Promise.resolve(true));
jest.mock("@/lib/auth/hooks", () => ({
  useAuth: () => ({ signOut: mockSignOut, refreshAthlete: (...a: unknown[]) => mockRefreshAthlete(...a) }),
}));
jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
jest.mock("expo-application", () => ({ nativeApplicationVersion: "1.2.0" }));
const mockTrack = jest.fn();
jest.mock("@/lib/analytics", () => ({
  track: (...a: unknown[]) => mockTrack(...a),
  trackOnce: jest.fn(),
  setSignupFlowProperty: jest.fn(),
  getSignupFlowProperty: jest.fn(() => null),
}));
const mockRecord = jest.fn();
jest.mock("@jits/shared/api/onboarding", () => ({
  ...jest.requireActual("@jits/shared/api/onboarding"),
  recordLegalAcceptance: (...a: unknown[]) => mockRecord(...a),
}));
const mockDefer = jest.fn(() => Promise.resolve());
jest.mock("@/lib/invites/pending-invite", () => ({ deferPushUntilFirstMatch: () => mockDefer() }));

import OnboardingAgreementScreen, { AGREEMENT_COPY } from "@/app/onboarding/agreement";
import { CONSENT_COPY } from "@/components/onboarding/consent-copy";
import { ONBOARDING_TITLE_MAX_FONT_SCALE } from "@/components/onboarding/onboarding-title";
import { STEP_BAR_MAX_FONT_SCALE } from "@/components/ui/elo-system/step-bar";
import { AGREEMENT_NETWORK_ERROR } from "@/lib/onboarding/use-agreement-accept";
import { BUNDLE_LEGAL_VERSIONS } from "@/lib/onboarding/legal-versions";
import { PRIVACY_EN, TERMS_EN } from "@jits/shared/legal";

const flush = () => act(async () => {});
const OK = {
  ok: true,
  data: { acceptedAt: "2026-12-18T10:00:00Z", termsVersion: TERMS_EN.version, privacyVersion: PRIVACY_EN.version, alreadyRecorded: false, legacyAckWritten: true },
};

function tickBoth() {
  fireEvent.press(screen.getByTestId("consent-terms"));
  fireEvent.press(screen.getByTestId("consent-waiver"));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockHasAthlete = true;
  mockHasInvite = false;
  mockResolved = "agreement";
  mockRecord.mockResolvedValue(OK);
  jest.spyOn(global, "requestAnimationFrame").mockImplementation((cb: FrameRequestCallback) => {
    cb(0);
    return 0;
  });
});

afterEach(() => jest.restoreAllMocks());

it("blocks swipe back and Android back, so the signed-out Welcome under it never shows again (PM15)", () => {
  mockScreenOptions.length = 0;
  const handlers: Array<() => boolean | null | undefined> = [];
  const remove = jest.fn();
  jest.spyOn(RN.BackHandler, "addEventListener").mockImplementation((event, handler) => {
    if (event === "hardwareBackPress") handlers.push(handler);
    return { remove };
  });
  const view = render(<OnboardingAgreementScreen />);
  expect(mockScreenOptions).toContainEqual({ gestureEnabled: false });
  expect(handlers).toHaveLength(1);
  expect(handlers[0]()).toBe(true);
  expect(mockReplace).not.toHaveBeenCalled();
  view.unmount();
  expect(remove).toHaveBeenCalled();
});

it("shows the G-02 copy, step 1 of 4 with Sign out instead of Back, and the version line", () => {
  render(<OnboardingAgreementScreen />);
  expect(screen.getByRole("header", { name: AGREEMENT_COPY.title })).toBeTruthy();
  expect(screen.getByText(AGREEMENT_COPY.lead)).toBeTruthy();
  expect(screen.getByText("1 of 4")).toBeTruthy();
  expect(screen.queryByLabelText("Back")).toBeNull();
  expect(screen.getByLabelText("Sign out")).toBeTruthy();
  expect(screen.getByText(CONSENT_COPY.version)).toBeTruthy();
  expect(screen.getByTestId("agreement-continue")).toBeTruthy();
});

it("largest text sizes: Sign out stays one line at the step bar's 1.3x cap; the title caps at 2x (jits-643p.15)", () => {
  render(<OnboardingAgreementScreen />);
  const label = screen.getByText("Sign out");
  expect(label.props.numberOfLines).toBe(1);
  expect(label.props.maxFontSizeMultiplier).toBe(STEP_BAR_MAX_FONT_SCALE);
  expect(screen.getByRole("header", { name: AGREEMENT_COPY.title }).props.maxFontSizeMultiplier).toBe(
    ONBOARDING_TITLE_MAX_FONT_SCALE,
  );
});

it("Agree and continue is dimmed until both boxes are ticked, never disabled", () => {
  render(<OnboardingAgreementScreen />);
  const opacity = () => RN.StyleSheet.flatten(screen.getByTestId("agreement-continue").props.style)?.opacity;
  expect(opacity()).toBe(0.5);
  expect(screen.getByTestId("agreement-continue").props.accessibilityState?.disabled).not.toBe(true);
  tickBoth();
  expect(opacity()).not.toBe(0.5);
});

it("an unticked tap shows the negative alert, moves focus to the first unticked box, and records nothing", async () => {
  const focus = jest.spyOn(RN.AccessibilityInfo, "sendAccessibilityEvent").mockImplementation(() => {});
  render(<OnboardingAgreementScreen />);
  fireEvent.press(screen.getByTestId("consent-terms"));
  fireEvent.press(screen.getByTestId("agreement-continue"));
  await flush();
  expect(screen.getByTestId("consent-error").props.accessibilityRole).toBe("alert");
  expect(screen.getByText(CONSENT_COPY.error)).toBeTruthy();
  expect((focus.mock.calls.at(-1)?.[0] as unknown as { props: { testID: string } }).props.testID).toBe("consent-waiver");
  // Every failed tap moves focus again.
  fireEvent.press(screen.getByTestId("agreement-continue"));
  await flush();
  expect(focus).toHaveBeenCalledTimes(2);
  expect(mockRecord).not.toHaveBeenCalled();
});

it("accept records the bundle's versions, then holds push, tracks and goes to the resolver", async () => {
  render(<OnboardingAgreementScreen />);
  tickBoth();
  fireEvent.press(screen.getByTestId("agreement-continue"));
  await flush();
  expect(mockRecord).toHaveBeenCalledWith(
    { tag: "client" },
    {
      termsVersion: BUNDLE_LEGAL_VERSIONS.termsVersion,
      privacyVersion: BUNDLE_LEGAL_VERSIONS.privacyVersion,
      acceptedTerms: true,
      acceptedInjuryWaiver: true,
      platform: "ios",
      appVersion: "1.2.0",
      flow: "signup_gk",
    },
  );
  expect(BUNDLE_LEGAL_VERSIONS).toEqual({ termsVersion: TERMS_EN.version, privacyVersion: PRIVACY_EN.version });
  expect(mockDefer).toHaveBeenCalledTimes(1);
  expect(mockTrack).toHaveBeenCalledWith("signup_consent_accepted", { error_shown: false });
  expect(mockReplace).toHaveBeenCalledWith("/onboarding");
  // The guard found the row: no athlete refresh needed.
  expect(mockRefreshAthlete).not.toHaveBeenCalled();
  expect(mockDefer.mock.invocationCallOrder[0]).toBeLessThan(mockReplace.mock.invocationCallOrder[0]);
});

it("error_shown is true once the unticked message was seen", async () => {
  render(<OnboardingAgreementScreen />);
  fireEvent.press(screen.getByTestId("agreement-continue"));
  await flush();
  tickBoth();
  expect(screen.queryByText(CONSENT_COPY.error)).toBeNull();
  fireEvent.press(screen.getByTestId("agreement-continue"));
  await flush();
  expect(mockTrack).toHaveBeenCalledWith("signup_consent_accepted", { error_shown: true });
});

it.each([
  [{ code: "CONSENT_REQUIRED", message: "Tick both boxes to continue" }, "Tick both boxes to continue"],
  [
    { code: "INVALID_ARGUMENTS", message: "These terms have been updated. Update the app and try again." },
    "These terms have been updated. Update the app and try again.",
  ],
  [{ code: "NOT_AUTHORIZED", message: "Sign in again to continue." }, "Sign in again to continue."],
  // An old backend without the RPC: never the developer copy, always the network copy.
  [{ code: "RPC_MISSING", message: "This needs the latest backend." }, AGREEMENT_NETWORK_ERROR],
  [{ code: "UNKNOWN", message: "TypeError: Network request failed" }, AGREEMENT_NETWORK_ERROR],
  [{ code: "UNKNOWN", message: "Unexpected response from the server." }, AGREEMENT_NETWORK_ERROR],
])("a refusal (%o) fails closed with friendly copy and the button works again", async (error, copy) => {
  mockRecord.mockResolvedValueOnce({ ok: false, error });
  render(<OnboardingAgreementScreen />);
  tickBoth();
  fireEvent.press(screen.getByTestId("agreement-continue"));
  await flush();
  const line = screen.getByTestId("agreement-error");
  expect(line.props.accessibilityRole).toBe("alert");
  expect(screen.getByText(copy)).toBeTruthy();
  expect(mockDefer).not.toHaveBeenCalled();
  expect(mockTrack).not.toHaveBeenCalled();
  expect(mockReplace).not.toHaveBeenCalled();
  fireEvent.press(screen.getByTestId("agreement-continue"));
  await flush();
  expect(mockRecord).toHaveBeenCalledTimes(2);
  expect(screen.queryByText(copy)).toBeNull();
  expect(mockReplace).toHaveBeenCalledWith("/onboarding");
});

it("RPC_MISSING never shows the developer copy", async () => {
  mockRecord.mockResolvedValueOnce({ ok: false, error: { code: "RPC_MISSING", message: "This needs the latest backend." } });
  render(<OnboardingAgreementScreen />);
  tickBoth();
  fireEvent.press(screen.getByTestId("agreement-continue"));
  await flush();
  expect(screen.queryByText("This needs the latest backend.")).toBeNull();
  expect(screen.getByText(AGREEMENT_NETWORK_ERROR)).toBeTruthy();
});

describe("missing athlete row: the server makes it (spec 7.2 rule 2)", () => {
  const NO_ATHLETE_COPY = "We couldn’t set up your profile. Sign out and sign in again.";
  const NO_ATHLETE = { ok: false, error: { code: "ATHLETE_NOT_FOUND", message: NO_ATHLETE_COPY } };

  it("no row: records directly (the client never inserts), refreshes the athlete, then routes on", async () => {
    mockHasAthlete = false;
    render(<OnboardingAgreementScreen />);
    tickBoth();
    fireEvent.press(screen.getByTestId("agreement-continue"));
    await flush();
    expect(mockRecord).toHaveBeenCalledTimes(1);
    expect(mockRecord.mock.calls[0][1]).toMatchObject({ flow: "signup_gk", acceptedTerms: true, acceptedInjuryWaiver: true });
    expect(mockRefreshAthlete).toHaveBeenCalledTimes(1);
    expect(mockRecord.mock.invocationCallOrder[0]).toBeLessThan(mockRefreshAthlete.mock.invocationCallOrder[0]);
    expect(mockRefreshAthlete.mock.invocationCallOrder[0]).toBeLessThan(mockReplace.mock.invocationCallOrder[0]);
    expect(mockReplace).toHaveBeenCalledWith("/onboarding");
  });

  it("a guard read blip with an existing row: the record succeeds and routes on", async () => {
    // hasAthlete false only because the guard's read failed; the server finds the row.
    mockHasAthlete = false;
    mockRecord.mockResolvedValueOnce({ ...OK, data: { ...OK.data, alreadyRecorded: true } });
    render(<OnboardingAgreementScreen />);
    tickBoth();
    fireEvent.press(screen.getByTestId("agreement-continue"));
    await flush();
    expect(mockRecord).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(AGREEMENT_NETWORK_ERROR)).toBeNull();
    expect(mockRefreshAthlete).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith("/onboarding");
  });

  it("a failed athlete refresh is not fatal: the resolver reads the row again", async () => {
    mockHasAthlete = false;
    mockRefreshAthlete.mockRejectedValueOnce(new Error("offline"));
    render(<OnboardingAgreementScreen />);
    tickBoth();
    fireEvent.press(screen.getByTestId("agreement-continue"));
    await flush();
    expect(screen.queryByText(AGREEMENT_NETWORK_ERROR)).toBeNull();
    expect(mockDefer).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith("/onboarding");
  });

  it("no_athlete (server creation failed) shows its terminal copy, not the network copy, and retries nothing", async () => {
    mockHasAthlete = false;
    mockRecord.mockResolvedValueOnce(NO_ATHLETE);
    render(<OnboardingAgreementScreen />);
    tickBoth();
    fireEvent.press(screen.getByTestId("agreement-continue"));
    await flush();
    expect(mockRecord).toHaveBeenCalledTimes(1);
    expect(screen.getByText(NO_ATHLETE_COPY)).toBeTruthy();
    expect(screen.queryByText(AGREEMENT_NETWORK_ERROR)).toBeNull();
    expect(mockRefreshAthlete).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.getByTestId("agreement-continue").props.accessibilityState?.busy).toBe(false);
  });

  it("no_athlete keeps the quiet Sign out visible and working (the copy's way out)", async () => {
    mockHasAthlete = false;
    mockRecord.mockResolvedValueOnce(NO_ATHLETE);
    render(<OnboardingAgreementScreen />);
    tickBoth();
    fireEvent.press(screen.getByTestId("agreement-continue"));
    await flush();
    expect(screen.getByText(NO_ATHLETE_COPY)).toBeTruthy();
    const signOut = screen.getByLabelText("Sign out");
    expect(signOut.props.accessibilityState?.disabled).not.toBe(true);
    fireEvent.press(signOut);
    await flush();
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockSignOut).toHaveBeenCalledWith();
    expect(mockReplace).toHaveBeenCalledWith("/onboarding/welcome");
  });

  it("RPC_MISSING keeps the network copy", async () => {
    mockHasAthlete = false;
    mockRecord.mockResolvedValueOnce({ ok: false, error: { code: "RPC_MISSING", message: "This needs the latest backend." } });
    render(<OnboardingAgreementScreen />);
    tickBoth();
    fireEvent.press(screen.getByTestId("agreement-continue"));
    await flush();
    expect(screen.getByText(AGREEMENT_NETWORK_ERROR)).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
  });
});

it("tracks signup_consent_accepted as soon as the record succeeds, before the refresh and the push hold (jits-643p.24)", async () => {
  mockDefer.mockRejectedValueOnce(new Error("storage full"));
  render(<OnboardingAgreementScreen />);
  tickBoth();
  fireEvent.press(screen.getByTestId("agreement-continue"));
  await flush();
  const consentCall = mockTrack.mock.calls.findIndex((c) => c[0] === "signup_consent_accepted");
  expect(consentCall).toBeGreaterThanOrEqual(0);
  expect(mockTrack.mock.invocationCallOrder[consentCall]).toBeLessThan(mockDefer.mock.invocationCallOrder[0]);
  // A failed push-hold write is best effort: no error, the athlete moves on.
  expect(screen.queryByText(AGREEMENT_NETWORK_ERROR)).toBeNull();
  expect(mockReplace).toHaveBeenCalledWith("/onboarding");
});

it("busy never sticks, even when a step throws", async () => {
  mockRecord.mockRejectedValueOnce(new Error("offline"));
  render(<OnboardingAgreementScreen />);
  tickBoth();
  fireEvent.press(screen.getByTestId("agreement-continue"));
  await flush();
  expect(screen.getByText(AGREEMENT_NETWORK_ERROR)).toBeTruthy();
  expect(screen.getByTestId("agreement-continue").props.accessibilityState?.busy).toBe(false);
  fireEvent.press(screen.getByTestId("agreement-continue"));
  await flush();
  expect(mockReplace).toHaveBeenCalledWith("/onboarding");
});

it("a second tap while recording is ignored", async () => {
  let resolve: (v: unknown) => void = () => {};
  mockRecord.mockReturnValueOnce(new Promise((r) => (resolve = r)));
  render(<OnboardingAgreementScreen />);
  tickBoth();
  fireEvent.press(screen.getByTestId("agreement-continue"));
  fireEvent.press(screen.getByTestId("agreement-continue"));
  await flush();
  expect(mockRecord).toHaveBeenCalledTimes(1);
  resolve(OK);
  await flush();
});

it("Sign out signs out and lands on Welcome (never the ambiguous \"/\", jits-643p.17)", async () => {
  render(<OnboardingAgreementScreen />);
  fireEvent.press(screen.getByLabelText("Sign out"));
  await flush();
  expect(mockSignOut).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledWith("/onboarding/welcome");
});

describe("invite banner (jits-643p.8 S9, spec 5.2)", () => {
  it("with a pending invite, shows the challenge banner", () => {
    mockHasInvite = true;
    render(<OnboardingAgreementScreen />);
    expect(screen.getByTestId("invite-banner").props.accessibilityLabel).toBe("Your training partner challenged you. Create your account to accept.");
    expect(screen.getByText("Your training partner challenged you.")).toBeTruthy();
  });

  it("without one, no banner", () => {
    render(<OnboardingAgreementScreen />);
    expect(screen.queryByTestId("invite-banner")).toBeNull();
  });
});

describe("Back from About you with a current acceptance on file (jits-643p.9 QA)", () => {
  beforeEach(() => {
    mockResolved = "about";
  });

  it("opens with both boxes ticked and Agree not dimmed", () => {
    render(<OnboardingAgreementScreen />);
    expect(screen.getByTestId("consent-terms").props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByTestId("consent-waiver").props.accessibilityState).toMatchObject({ checked: true });
    expect(RN.StyleSheet.flatten(screen.getByTestId("agreement-continue").props.style)?.opacity).not.toBe(0.5);
  });

  it("Agree goes to the resolver without recording, holding push or tracking again", async () => {
    render(<OnboardingAgreementScreen />);
    fireEvent.press(screen.getByTestId("agreement-continue"));
    await flush();
    expect(mockReplace).toHaveBeenCalledWith("/onboarding");
    expect(mockRecord).not.toHaveBeenCalled();
    expect(mockDefer).not.toHaveBeenCalled();
    expect(mockTrack).not.toHaveBeenCalledWith("signup_consent_accepted", expect.anything());
  });

  it("unticking a box still shows the unticked error and does not move on", async () => {
    render(<OnboardingAgreementScreen />);
    fireEvent.press(screen.getByTestId("consent-waiver"));
    fireEvent.press(screen.getByTestId("agreement-continue"));
    await flush();
    expect(screen.getByText(CONSENT_COPY.error)).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("swipe back and Android back stay blocked", () => {
    mockScreenOptions.length = 0;
    const handlers: Array<() => boolean | null | undefined> = [];
    jest.spyOn(RN.BackHandler, "addEventListener").mockImplementation((event, handler) => {
      if (event === "hardwareBackPress") handlers.push(handler);
      return { remove: jest.fn() };
    });
    render(<OnboardingAgreementScreen />);
    expect(mockScreenOptions).toContainEqual({ gestureEnabled: false });
    expect(handlers[0]()).toBe(true);
  });
});
