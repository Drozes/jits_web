/**
 * Settings > Delete account: two-step confirmation, typed DELETE gate,
 * failure copy, and sign-out + return to login on success.
 */
import * as React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

const mockReplace = jest.fn();
const mockBack = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, back: mockBack, push: jest.fn() }),
}));
jest.mock("@/components/layout/app-header", () => ({ AppHeader: () => null }));
jest.mock("@/components/layout/page-container", () => ({
  PageContainer: ({ children }: { children: React.ReactNode }) => children,
}));
const mockSignOut = jest.fn(() => Promise.resolve());
jest.mock("@/lib/auth/hooks", () => ({ useAuth: () => ({ signOut: mockSignOut }) }));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
const mockToast = { error: jest.fn(), success: jest.fn() };
jest.mock("@/components/ui/toast", () => ({
  get toast() {
    return mockToast;
  },
}));
const mockClearLocations = jest.fn();
jest.mock("@/lib/location/device-location-store", () => ({
  clearAllDeviceLocations: () => mockClearLocations(),
}));
const mockClearHistory = jest.fn(() => Promise.resolve());
jest.mock("@/lib/video/capture-bitrate-history", () => ({
  throughputHistoryGeneration: () => 0,
  clearThroughputHistory: () => mockClearHistory(),
}));
const mockStripCells = jest.fn(() => Promise.resolve());
jest.mock("@/lib/video/upload-persistence", () => ({
  ...jest.requireActual("@/lib/video/upload-persistence"),
  stripCaptureGeoCells: () => mockStripCells(),
}));
const mockReleasePreps = jest.fn();
jest.mock("@/lib/video/capture-prep", () => ({
  releaseAllCapturePreps: () => mockReleasePreps(),
}));
const mockClearIntents = jest.fn(() => Promise.resolve());
jest.mock("@/lib/arena/live-intent-persist", () => ({
  clearAllPersistedLiveIntents: () => mockClearIntents(),
}));
const mockDelete = jest.fn();
jest.mock("@/lib/account/delete-account", () => {
  const actual = jest.requireActual("@/lib/account/delete-account");
  return { ...actual, deleteAccount: (...a: unknown[]) => mockDelete(...a) };
});

import AsyncStorage from "@react-native-async-storage/async-storage";
import DeleteAccountScreen from "@/app/(app)/settings/delete-account";
import * as flag from "@/lib/onboarding/signup-flow-flag";
import * as invites from "@/lib/invites/pending-invite";
import * as landing from "@/lib/auth/signed-out-landing";

beforeEach(() => {
  jest.clearAllMocks();
  landing.__resetSignedOutLandingForTests();
});

function toConfirm() {
  const s = render(<DeleteAccountScreen />);
  expect(s.getByText("This permanently deletes your profile, photos and ELO. Your past matches stay in your opponents' history as a deleted athlete. This can't be undone.")).toBeTruthy();
  expect(s.queryByTestId("delete-confirm-input")).toBeNull();
  fireEvent.press(s.getByTestId("delete-continue"));
  return s;
}

it("needs Continue, then the exact typed word, before deleting", async () => {
  const s = toConfirm();
  fireEvent.press(s.getByTestId("delete-submit"));
  expect(mockDelete).not.toHaveBeenCalled();
  fireEvent.changeText(s.getByTestId("delete-confirm-input"), "delete");
  fireEvent.press(s.getByTestId("delete-submit"));
  expect(mockDelete).not.toHaveBeenCalled();
});

it("signs out and returns to login on success", async () => {
  mockDelete.mockResolvedValue({ ok: true });
  const s = toConfirm();
  fireEvent.changeText(s.getByTestId("delete-confirm-input"), "DELETE");
  fireEvent.press(s.getByTestId("delete-submit"));
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/login"));
  expect(mockSignOut).toHaveBeenCalled();
  expect(mockToast.success).toHaveBeenCalledWith("Your account was deleted.");
  // The stored last location goes before sign-out (instant go-live 4.1).
  expect(mockClearLocations).toHaveBeenCalled();
  expect(mockClearLocations.mock.invocationCallOrder[0]).toBeLessThan(mockSignOut.mock.invocationCallOrder[0]);
  // Where their matches happened goes too (dynamic capture bitrate E14).
  expect(mockClearHistory).toHaveBeenCalledTimes(1);
  expect(mockReleasePreps).toHaveBeenCalledTimes(1);
  // The pending upload jobs are kept, without the face-off cell.
  expect(mockStripCells).toHaveBeenCalledTimes(1);
  // The persisted live choice goes too, after the sign-out that records one.
  expect(mockClearIntents).toHaveBeenCalledTimes(1);
  expect(mockClearIntents.mock.invocationCallOrder[0]).toBeGreaterThan(mockSignOut.mock.invocationCallOrder[0]);
});

it("a failed deletion keeps the stored location (the account still exists)", async () => {
  mockDelete.mockResolvedValue({ ok: false, code: "failed" });
  const s = toConfirm();
  fireEvent.changeText(s.getByTestId("delete-confirm-input"), "DELETE");
  fireEvent.press(s.getByTestId("delete-submit"));
  await waitFor(() => expect(mockToast.error).toHaveBeenCalled());
  expect(mockClearLocations).not.toHaveBeenCalled();
  expect(mockClearHistory).not.toHaveBeenCalled();
});

it("keeps the account and explains a failure", async () => {
  mockDelete.mockResolvedValue({ ok: false, code: "failed" });
  const s = toConfirm();
  fireEvent.changeText(s.getByTestId("delete-confirm-input"), "DELETE");
  fireEvent.press(s.getByTestId("delete-submit"));
  await waitFor(() =>
    expect(mockToast.error).toHaveBeenCalledWith(
      "We couldn't delete your account. Check your connection and try again.",
    ),
  );
  expect(mockSignOut).not.toHaveBeenCalled();
  expect(mockReplace).not.toHaveBeenCalled();
});

it("treats not_authenticated as terminal: signs out locally with neutral copy", async () => {
  mockDelete.mockResolvedValue({ ok: false, code: "not_authenticated" });
  const s = toConfirm();
  fireEvent.changeText(s.getByTestId("delete-confirm-input"), "DELETE");
  fireEvent.press(s.getByTestId("delete-submit"));
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/login"));
  expect(mockSignOut).toHaveBeenCalled();
  expect(mockToast.error).toHaveBeenCalledWith("You're signed out. If your account still exists, sign in to delete it.");
  expect(mockToast.success).not.toHaveBeenCalled();
});

it("refuses during a live match and keeps the account", async () => {
  mockDelete.mockResolvedValue({ ok: false, code: "match_in_progress" });
  const s = toConfirm();
  fireEvent.changeText(s.getByTestId("delete-confirm-input"), "DELETE");
  fireEvent.press(s.getByTestId("delete-submit"));
  await waitFor(() => expect(mockToast.error).toHaveBeenCalledWith("Finish your match first. You can delete your account once it ends."));
  expect(mockSignOut).not.toHaveBeenCalled();
  expect(mockReplace).not.toHaveBeenCalled();
  expect(s.getByTestId("delete-submit")).toBeTruthy();
});

it("shows confirm copy, not the connection copy, for confirm_required", async () => {
  mockDelete.mockResolvedValue({ ok: false, code: "confirm_required" });
  const s = toConfirm();
  fireEvent.changeText(s.getByTestId("delete-confirm-input"), "DELETE");
  fireEvent.press(s.getByTestId("delete-submit"));
  await waitFor(() => expect(mockToast.error).toHaveBeenCalledWith("Type DELETE exactly to confirm."));
  expect(mockSignOut).not.toHaveBeenCalled();
});

it("does not claim match records, weigh-ins or videos are erased", () => {
  const s = render(<DeleteAccountScreen />);
  expect(
    s.getByText(/Match records \(including weigh-ins, videos and stills\) stay with the matches they belong to, under a deleted athlete\./),
  ).toBeTruthy();
  expect(s.getByText(/open invites\s+and push devices are erased/)).toBeTruthy();
});

it("no longer mentions chat, which the app does not have (jits-rog5.11)", () => {
  const s = render(<DeleteAccountScreen />);
  expect(s.queryByText(/chat|messages/i)).toBeNull();
});

it("uses the destructive button (an outline in negative, WP3), not the accent CTA, for the final delete", () => {
  const s = toConfirm();
  const cls = String(s.getByTestId("delete-submit").props.className ?? "");
  expect(cls).toContain("border-negative");
  expect(cls).not.toContain("bg-cta");
  expect(cls).not.toContain("bg-destructive");
});

it("Keep my account goes back", () => {
  const s = render(<DeleteAccountScreen />);
  fireEvent.press(s.getByText("Keep my account"));
  expect(mockBack).toHaveBeenCalled();
});

// Where a deletion lands follows signup_gk (jits-643p.9, spec 6.2): Login,
// exactly as before signup G·K, unless the new flow is known to be on.
describe("delete-account landing and the signup_gk flag", () => {
  beforeEach(async () => {
    flag.__resetSignupFlagForTests();
    await AsyncStorage.clear();
  });
  afterAll(async () => {
    flag.__resetSignupFlagForTests();
    await AsyncStorage.clear();
  });

  async function deleteWith(result: { ok: true } | { ok: false; code: string }) {
    mockDelete.mockResolvedValue(result);
    const s = toConfirm();
    fireEvent.changeText(s.getByTestId("delete-confirm-input"), "DELETE");
    fireEvent.press(s.getByTestId("delete-submit"));
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
  }

  it.each([
    ["a success", { ok: true } as const],
    ["not_authenticated", { ok: false, code: "not_authenticated" } as const],
  ])("flag off with a pending invite in storage: %s lands on /login, never the invite signup", async (_n, result) => {
    await AsyncStorage.setItem(invites.PENDING_INVITE_KEY, JSON.stringify(invites.makePendingInvite({ code: "K7Q4M2" }, "code")));
    await AsyncStorage.setItem(flag.SIGNUP_GK_CACHE_KEY, JSON.stringify({ enabled: false, at: "2026-12-18T00:00:00Z" }));
    await deleteWith(result);
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith("/login");
  });

  it.each([
    ["a success", { ok: true } as const],
    ["not_authenticated", { ok: false, code: "not_authenticated" } as const],
  ])("flag known on (cache): %s lands on Welcome (jits-643p.17)", async (_n, result) => {
    await AsyncStorage.setItem(flag.SIGNUP_GK_CACHE_KEY, JSON.stringify({ enabled: true, at: "2026-12-18T00:00:00Z" }));
    await deleteWith(result);
    expect(mockReplace).toHaveBeenCalledWith("/onboarding/welcome");
    expect(mockReplace).not.toHaveBeenCalledWith("/login");
  });

  it("flag known on (this run's resolution): lands on Welcome", async () => {
    await flag.refreshSignupFlag({ ...flag.defaultSignupFlagDeps, override: null, fetchRemote: async () => true });
    await deleteWith({ ok: true });
    expect(mockReplace).toHaveBeenCalledWith("/onboarding/welcome");
  });

  // jits-643p.17 review N3: the real screen reads its landing from
  // signedOutHref (once per delete, before the delete), on both terminal paths.
  it.each([
    ["a success", { ok: true } as const],
    ["not_authenticated", { ok: false, code: "not_authenticated" } as const],
  ])("%s: the landing comes from signedOutHref", async (_n, result) => {
    const spy = jest.spyOn(flag, "signedOutHref").mockResolvedValue("/login");
    try {
      await deleteWith(result);
      expect(spy).toHaveBeenCalledTimes(1);
      expect(mockDelete.mock.invocationCallOrder[0]).toBeGreaterThan(spy.mock.invocationCallOrder[0]);
      expect(mockReplace).toHaveBeenCalledTimes(1);
      expect(mockReplace).toHaveBeenCalledWith("/login");
    } finally {
      spy.mockRestore();
    }
  });

  // jits-643p.17 review N1: the tab guard beneath already replaced to Welcome
  // when the session dropped, so the screen's own replace is skipped.
  it("flag known on: a Welcome replace the guard already issued for this sign-out is not repeated", async () => {
    await AsyncStorage.setItem(flag.SIGNUP_GK_CACHE_KEY, JSON.stringify({ enabled: true, at: "2026-12-18T00:00:00Z" }));
    const guardRouter = { replace: jest.fn() };
    const guardMark = landing.signedOutLandingMark();
    mockSignOut.mockImplementationOnce(async () => {
      landing.replaceToSignedOutLanding(guardRouter, "/onboarding/welcome", guardMark);
    });
    mockDelete.mockResolvedValue({ ok: true });
    const s = toConfirm();
    fireEvent.changeText(s.getByTestId("delete-confirm-input"), "DELETE");
    fireEvent.press(s.getByTestId("delete-submit"));
    await waitFor(() => expect(mockToast.success).toHaveBeenCalled());
    await act(async () => {});
    expect(guardRouter.replace).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();
  });
});
