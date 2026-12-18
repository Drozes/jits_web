/**
 * Agreement, step 1 of 4 (specs/signup-gk 5 row 1, 7.3, PM10, PM15;
 * jits-643p.4): G-02 copy, no back chevron but a quiet Sign out, the version
 * line in the pinned bar, "Agree and continue" dimmed but never dead (G-03:
 * negative alert line and focus to the first unticked box on every failed
 * tap), the record RPC with the bundle's EN versions, platform, app version
 * and flow, then the push hold, `signup_consent_accepted` and the resolver.
 * A refusal stays on the screen with friendly copy and the button works again.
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
jest.mock("@/lib/onboarding/use-onboarding-guard", () => ({
  useOnboardingGuard: () => ({ status: "ready", resolved: "agreement", hasInvite: false }),
}));
const mockReplace = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: mockReplace, push: jest.fn() }) }));
const mockSignOut = jest.fn(() => Promise.resolve());
jest.mock("@/lib/auth/hooks", () => ({ useAuth: () => ({ signOut: mockSignOut }) }));
jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
jest.mock("expo-application", () => ({ nativeApplicationVersion: "1.2.0" }));
const mockTrack = jest.fn();
jest.mock("@/lib/analytics", () => ({ track: (...a: unknown[]) => mockTrack(...a), trackOnce: jest.fn() }));
const mockRecord = jest.fn();
jest.mock("@jits/shared/api/onboarding", () => ({
  ...jest.requireActual("@jits/shared/api/onboarding"),
  recordLegalAcceptance: (...a: unknown[]) => mockRecord(...a),
}));
const mockDefer = jest.fn(() => Promise.resolve());
jest.mock("@/lib/invites/pending-invite", () => ({ deferPushUntilFirstMatch: () => mockDefer() }));

import OnboardingAgreementScreen, { AGREEMENT_COPY } from "@/app/onboarding/agreement";
import { CONSENT_COPY } from "@/components/onboarding/consent-copy";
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
  mockRecord.mockResolvedValue(OK);
  jest.spyOn(global, "requestAnimationFrame").mockImplementation((cb: FrameRequestCallback) => {
    cb(0);
    return 0;
  });
});

afterEach(() => jest.restoreAllMocks());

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
  [{ code: "ATHLETE_NOT_FOUND", message: "We couldn't find your profile. Try again." }, "We couldn't find your profile. Try again."],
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

it("Sign out signs out and goes back to the launch route", async () => {
  render(<OnboardingAgreementScreen />);
  fireEvent.press(screen.getByLabelText("Sign out"));
  await flush();
  expect(mockSignOut).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledWith("/");
});
