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
let mockHasAthlete = true;
jest.mock("@/lib/onboarding/use-onboarding-guard", () => ({
  useOnboardingGuard: () => ({ status: "ready", resolved: "agreement", hasInvite: false, hasAthlete: mockHasAthlete }),
}));
const mockReplace = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: mockReplace, push: jest.fn() }) }));
const mockSignOut = jest.fn(() => Promise.resolve());
const mockUser = { id: "0123456789abcdef", email: "ana@example.com", user_metadata: {} };
jest.mock("@/lib/auth/hooks", () => ({ useAuth: () => ({ signOut: mockSignOut, user: mockUser }) }));
jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
jest.mock("expo-application", () => ({ nativeApplicationVersion: "1.2.0" }));
const mockTrack = jest.fn();
jest.mock("@/lib/analytics", () => ({ track: (...a: unknown[]) => mockTrack(...a), trackOnce: jest.fn() }));
const mockRecord = jest.fn();
const mockEnsureRow = jest.fn();
jest.mock("@jits/shared/api/onboarding", () => ({
  ...jest.requireActual("@jits/shared/api/onboarding"),
  recordLegalAcceptance: (...a: unknown[]) => mockRecord(...a),
  ensureMyAthleteRow: (...a: unknown[]) => mockEnsureRow(...a),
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
  mockHasAthlete = true;
  mockRecord.mockResolvedValue(OK);
  mockEnsureRow.mockResolvedValue({ ok: true, data: { created: true } });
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
  // The guard found the row: no insert.
  expect(mockEnsureRow).not.toHaveBeenCalled();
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

describe("athlete-row insert fallback (spec 7.2 rule 2)", () => {
  it("no row: inserts it as the old wizard does, then records", async () => {
    mockHasAthlete = false;
    render(<OnboardingAgreementScreen />);
    tickBoth();
    fireEvent.press(screen.getByTestId("agreement-continue"));
    await flush();
    expect(mockEnsureRow).toHaveBeenCalledWith({ tag: "client" }, { authUserId: mockUser.id, displayName: "ana" });
    expect(mockEnsureRow.mock.invocationCallOrder[0]).toBeLessThan(mockRecord.mock.invocationCallOrder[0]);
    expect(mockRecord).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith("/onboarding");
  });

  it("a row that already exists (unique-violation race) carries on to record", async () => {
    mockHasAthlete = false;
    mockEnsureRow.mockResolvedValueOnce({ ok: true, data: { created: false } });
    render(<OnboardingAgreementScreen />);
    tickBoth();
    fireEvent.press(screen.getByTestId("agreement-continue"));
    await flush();
    expect(mockRecord).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith("/onboarding");
  });

  it("an insert failure shows friendly copy, records nothing, and the button works again", async () => {
    mockHasAthlete = false;
    mockEnsureRow.mockResolvedValueOnce({
      ok: false,
      error: { code: "RLS_VIOLATION", message: "new row violates row-level security policy" },
    });
    render(<OnboardingAgreementScreen />);
    tickBoth();
    fireEvent.press(screen.getByTestId("agreement-continue"));
    await flush();
    expect(screen.getByText(AGREEMENT_NETWORK_ERROR)).toBeTruthy();
    expect(screen.queryByText(/row-level security/)).toBeNull();
    expect(mockRecord).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.getByTestId("agreement-continue").props.accessibilityState?.busy).toBe(false);
    fireEvent.press(screen.getByTestId("agreement-continue"));
    await flush();
    expect(mockEnsureRow).toHaveBeenCalledTimes(2);
    expect(mockReplace).toHaveBeenCalledWith("/onboarding");
  });

  it("once inserted, a second try does not insert again", async () => {
    mockHasAthlete = false;
    mockRecord.mockResolvedValueOnce({ ok: false, error: { code: "UNKNOWN", message: "offline" } });
    render(<OnboardingAgreementScreen />);
    tickBoth();
    fireEvent.press(screen.getByTestId("agreement-continue"));
    await flush();
    fireEvent.press(screen.getByTestId("agreement-continue"));
    await flush();
    expect(mockEnsureRow).toHaveBeenCalledTimes(1);
    expect(mockRecord).toHaveBeenCalledTimes(2);
  });

  it("a no_athlete refusal runs the fallback and records once more", async () => {
    mockRecord.mockResolvedValueOnce({ ok: false, error: { code: "ATHLETE_NOT_FOUND", message: "We couldn't find your profile. Try again." } });
    render(<OnboardingAgreementScreen />);
    tickBoth();
    fireEvent.press(screen.getByTestId("agreement-continue"));
    await flush();
    expect(mockEnsureRow).toHaveBeenCalledTimes(1);
    expect(mockRecord).toHaveBeenCalledTimes(2);
    expect(mockReplace).toHaveBeenCalledWith("/onboarding");
  });

  it("a second no_athlete stays on the screen with its copy (one retry only)", async () => {
    const noAthlete = { ok: false, error: { code: "ATHLETE_NOT_FOUND", message: "We couldn't find your profile. Try again." } };
    mockRecord.mockResolvedValueOnce(noAthlete).mockResolvedValueOnce(noAthlete);
    render(<OnboardingAgreementScreen />);
    tickBoth();
    fireEvent.press(screen.getByTestId("agreement-continue"));
    await flush();
    expect(mockRecord).toHaveBeenCalledTimes(2);
    expect(screen.getByText("We couldn't find your profile. Try again.")).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
  });
});

it("busy never sticks, even when a step throws", async () => {
  mockDefer.mockRejectedValueOnce(new Error("storage full"));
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

it("Sign out signs out and goes back to the launch route", async () => {
  render(<OnboardingAgreementScreen />);
  fireEvent.press(screen.getByLabelText("Sign out"));
  await flush();
  expect(mockSignOut).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledWith("/");
});
