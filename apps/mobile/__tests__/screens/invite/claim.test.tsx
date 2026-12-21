/**
 * The invitee's claim screen (jr_be spec 016, AC3.3 and contract 7): a link
 * opened on an account older than the capture waits for "Signed in as" to be
 * confirmed, "Not you?" signs out keeping the pending invite (Welcome when
 * signup_gk is known on before the sign-out; else exactly the old
 * `await signOut(); router.replace("/")`, PM4, never waiting on a cache read),
 * a new account runs at once, a wrong code goes back to
 * code entry, and a booked claim with location off says so.
 *
 * Source: apps/mobile/app/(app)/invite/claim.tsx
 */
import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { PENDING_INVITE_KEY, makePendingInvite } from "@/lib/invites/pending-invite";
import {
  SIGNUP_GK_CACHE_KEY,
  __resetSignupFlagForTests,
  defaultSignupFlagDeps,
  primeSignupFlagCache,
} from "@/lib/onboarding/signup-flow-flag";

const mockReplace = jest.fn();
// match_location_required: on (these suites were written for it) unless a test turns it off.
let mockLocationRequired = true;
jest.mock("@/lib/arena/match-location-flag", () => ({
  useMatchLocationRequired: () => mockLocationRequired,
  readMatchLocationRequired: () => Promise.resolve(mockLocationRequired),
  markMatchLocationRequired: jest.fn(),
}));

jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn() }),
  Redirect: () => null,
}));
jest.mock("@/components/layout/app-header", () => ({ AppHeader: () => null }));
jest.mock("@/lib/theme/use-theme", () => ({ useThemedTokens: () => ({ textSecondary: "#999" }) }));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
jest.mock("@/lib/arena/arena-store", () => ({ isInArenaMatch: () => false }));

const mockSignOut = jest.fn(() => Promise.resolve());
const mockRefreshSoft = jest.fn(() => Promise.resolve());
const mockAuth = {
  user: { id: "u1", created_at: "2026-01-01T00:00:00Z" },
  athlete: { id: "me", status: "active", display_name: "Sam K" },
};
jest.mock("@/lib/auth/hooks", () => ({
  useAuth: () => ({ ...mockAuth, signOut: mockSignOut, refreshAthleteSoft: mockRefreshSoft }),
}));
// The native date picker cannot be driven in Jest: a press picks an adult date.
jest.mock("@/components/profile-setup/date-of-birth-picker", () => {
  const { Pressable, Text } = jest.requireActual("react-native");
  return {
    DateOfBirthPicker: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
      <Pressable testID="dob-picker" onPress={() => onChange("1990-05-01")}>
        <Text>{value || "Select your date of birth"}</Text>
      </Pressable>
    ),
  };
});

const mockReading = jest.fn();
jest.mock("@/lib/invites/location", () => ({ readLocationOnce: (...a: unknown[]) => mockReading(...a) }));
const mockClaim = jest.fn();
const mockJoin = jest.fn();
const mockSetDob = jest.fn();
jest.mock("@jits/shared/api/invites", () => ({
  setMyDateOfBirth: (...a: unknown[]) => mockSetDob(...a),
  claimChallengeInvite: (...a: unknown[]) => mockClaim(...a),
  acceptJoinInvite: (...a: unknown[]) => mockJoin(...a),
  logInviteEvent: jest.fn(() => Promise.resolve({ ok: true, data: { logged: true } })),
}));

// The `signup_gk` resolution this run (null: never resolved, the flag-off routes).
let mockLastFlag: { enabled: boolean; source: string } | null = null;
jest.mock("@/lib/onboarding/signup-flow-flag", () => ({
  ...jest.requireActual("@/lib/onboarding/signup-flow-flag"),
  getLastSignupFlag: () => mockLastFlag,
}));

import InviteClaimScreen from "@/app/(app)/invite/claim";

const TOKEN = "Ab3_dE-fGhIjKlMnOpQrSt";
const inviter = { athlete_id: "a1", first_name: "Alex", display_name: "Alex R" };

async function withPending(input: { token?: string; code?: string }, gateway: "universal_link" | "code") {
  await AsyncStorage.setItem(PENDING_INVITE_KEY, JSON.stringify(makePendingInvite(input, gateway)));
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  __resetSignupFlagForTests();
  mockAuth.user.created_at = "2026-01-01T00:00:00Z";
  mockLocationRequired = true;
  mockLastFlag = null;
  mockJoin.mockResolvedValue({ ok: true, data: { ok: false, code: "invalid" } });
  mockReading.mockResolvedValue({ status: "ok", reading: { lat: 1, lng: 2, accuracyM: 10 } });
});

it("an existing account must confirm before anything is claimed", async () => {
  await withPending({ token: TOKEN }, "universal_link");
  render(<InviteClaimScreen />);
  expect(await screen.findByTestId("claim-confirm")).toBeTruthy();
  expect(screen.getByText(/Signed in as Sam K/)).toBeTruthy();
  expect(mockJoin).not.toHaveBeenCalled();
  expect(mockClaim).not.toHaveBeenCalled();
  expect(mockReading).not.toHaveBeenCalled();
});

/** The cache as the root layout primes it at app start; `null` leaves it empty. */
async function primeFlag(cached: boolean | null) {
  if (cached !== null) {
    await AsyncStorage.setItem(SIGNUP_GK_CACHE_KEY, JSON.stringify({ enabled: cached, at: "2026-12-18T00:00:00Z" }));
  }
  primeSignupFlagCache({ ...defaultSignupFlagDeps, override: null });
  await act(async () => {});
}

it.each([
  // Not known on: the pre-G·K code, byte for byte (review S1, PM4). Where "/"
  // then lands is up to the existing guards, exactly as before signup G·K.
  ["never primed (unknown)", undefined, "/"],
  ["primed empty", null, "/"],
  ["known off", false, "/"],
  // On: Welcome, never "/" (from inside (app) it is the Home tab, jits-643p.17).
  ["known on", true, "/onboarding/welcome"],
] as const)("'Not you?' signs out, keeps the pending invite and lands per signup_gk (%s)", async (_n, cached, href) => {
  if (cached === undefined) {
    // A cache that says on but was never primed is not known: still "/".
    await AsyncStorage.setItem(SIGNUP_GK_CACHE_KEY, JSON.stringify({ enabled: true, at: "2026-12-18T00:00:00Z" }));
  } else {
    await primeFlag(cached);
  }
  await withPending({ token: TOKEN }, "universal_link");
  render(<InviteClaimScreen />);
  await screen.findByTestId("claim-confirm");
  fireEvent.press(screen.getByText("Sign out"));
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(href));
  expect(mockReplace).toHaveBeenCalledTimes(1);
  expect(mockSignOut).toHaveBeenCalled();
  expect(await AsyncStorage.getItem(PENDING_INVITE_KEY)).not.toBeNull();
  expect(mockClaim).not.toHaveBeenCalled();
  expect(mockJoin).not.toHaveBeenCalled();
});

it("'Not you?' with the flag unknown and a slow cache read: replace(\"/\") right after signOut, never waiting on the cache", async () => {
  // The app-start prime is still in flight: its cache read (which would say
  // on) has not settled, so the flag is unknown when "Not you?" is pressed.
  let settleCache: (() => void) | null = null;
  // The AsyncStorage jest mock's getItem is already a jest.fn: keep its own
  // implementation and put it back afterwards (mockRestore would wipe it).
  const getItem = AsyncStorage.getItem as jest.Mock;
  const realGetItem = getItem.getMockImplementation() as (key: string) => Promise<string | null>;
  getItem.mockImplementation((key: string) => {
    if (key !== SIGNUP_GK_CACHE_KEY) return realGetItem(key);
    return new Promise((resolve) => {
      settleCache = () => resolve(JSON.stringify({ enabled: true, at: "2026-12-18T00:00:00Z" }));
    });
  });
  try {
    primeSignupFlagCache({ ...defaultSignupFlagDeps, override: null });
    await withPending({ token: TOKEN }, "universal_link");
    render(<InviteClaimScreen />);
    await screen.findByTestId("claim-confirm");
    const cacheReadsBefore = getItem.mock.calls.filter(([k]) => k === SIGNUP_GK_CACHE_KEY).length;

    let finishSignOut: () => void = () => undefined;
    mockSignOut.mockImplementationOnce(() => new Promise<void>((resolve) => (finishSignOut = resolve)));
    fireEvent.press(screen.getByText("Sign out"));
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();

    // signOut settles; the replace follows with no further wait, while the
    // cache read is still pending.
    await act(async () => {
      finishSignOut();
    });
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith("/");
    expect(settleCache).not.toBeNull();
    // "Not you?" read nothing from the cache itself.
    expect(getItem.mock.calls.filter(([k]) => k === SIGNUP_GK_CACHE_KEY).length).toBe(cacheReadsBefore);

    // The late cache answer changes nothing.
    await act(async () => {
      settleCache?.();
    });
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalledWith("/onboarding/welcome");
  } finally {
    getItem.mockImplementation(realGetItem);
  }
});

it("'Not now' drops the pending invite and goes to the Arena without claiming", async () => {
  await withPending({ token: TOKEN }, "universal_link");
  render(<InviteClaimScreen />);
  await screen.findByTestId("claim-confirm");
  fireEvent.press(screen.getByText("Not now"));
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/arena"));
  expect(await AsyncStorage.getItem(PENDING_INVITE_KEY)).toBeNull();
  expect(mockSignOut).not.toHaveBeenCalled();
  expect(mockClaim).not.toHaveBeenCalled();
  expect(mockJoin).not.toHaveBeenCalled();
});

it("Continue runs the invite: a join link makes friends without a location read", async () => {
  mockJoin.mockResolvedValue({ ok: true, data: { ok: true, result: "friends", inviter } });
  await withPending({ token: TOKEN }, "universal_link");
  render(<InviteClaimScreen />);
  fireEvent.press(await screen.findByText("Continue"));
  expect(await screen.findByText("You and Alex are now friends.")).toBeTruthy();
  expect(mockReading).not.toHaveBeenCalled();
});

it("an account created after the capture runs at once", async () => {
  mockAuth.user.created_at = new Date(Date.now() + 60_000).toISOString();
  mockClaim.mockResolvedValue({
    ok: true,
    data: { ok: true, result: "started", challenge_id: "c1", match_id: "m1", inviter, start_blocked_reason: null },
  });
  await withPending({ token: TOKEN }, "universal_link");
  render(<InviteClaimScreen />);
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(expect.stringContaining("m1")));
  expect(screen.queryByTestId("claim-confirm")).toBeNull();
});

it("a wrong code goes back to code entry with the copy", async () => {
  mockClaim.mockResolvedValue({ ok: true, data: { ok: false, code: "invalid", inviter: null, attempts_left: 3 } });
  await withPending({ code: "K7Q4M2" }, "code");
  render(<InviteClaimScreen />);
  await waitFor(() =>
    expect(mockReplace).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: "/invite-code", params: { msg: "That code didn't match. 3 tries left." } }),
    ),
  );
  expect(mockJoin).not.toHaveBeenCalled();
  expect(await AsyncStorage.getItem(PENDING_INVITE_KEY)).toBeNull();
});

it("a throttled code carries the countdown to code entry", async () => {
  mockClaim.mockResolvedValue({ ok: true, data: { ok: false, code: "throttled", inviter: null, retry_after_s: 120 } });
  await withPending({ code: "K7Q4M2" }, "code");
  render(<InviteClaimScreen />);
  await waitFor(() =>
    expect(mockReplace).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: "/invite-code", params: expect.objectContaining({ until: expect.any(String) }) }),
    ),
  );
});

it("a booked claim with location off shows the booking and the location state", async () => {
  mockReading.mockResolvedValue({ status: "denied", canAskAgain: false });
  mockClaim.mockResolvedValue({
    ok: true,
    data: { ok: true, result: "booked", challenge_id: "c1", match_id: null, inviter, start_blocked_reason: "no_location" },
  });
  await withPending({ code: "K7Q4M2" }, "code");
  render(<InviteClaimScreen />);
  expect(await screen.findByTestId("claim-booked")).toBeTruthy();
  expect(screen.getByTestId("claim-location-off")).toBeTruthy();
});

it("dob_required asks for the date of birth, saves it and claims again to the booking", async () => {
  await withPending({ code: "K7Q4M2" }, "code");
  mockClaim
    .mockResolvedValueOnce({ ok: true, data: { ok: false, code: "dob_required", inviter } })
    .mockResolvedValueOnce({
      ok: true,
      data: { ok: true, result: "booked", challenge_id: "c1", match_id: null, inviter, start_blocked_reason: "far" },
    });
  mockSetDob.mockResolvedValue({ ok: true, data: { date_of_birth: "1990-05-01" } });
  render(<InviteClaimScreen />);
  expect(await screen.findByTestId("claim-dob")).toBeTruthy();
  expect(screen.getByText("Confirm your date of birth")).toBeTruthy();
  expect(screen.queryByText(/18 or older to compete/)).toBeNull();
  fireEvent.press(screen.getByTestId("dob-picker"));
  fireEvent.press(screen.getByTestId("claim-dob-save"));
  expect(await screen.findByTestId("claim-booked")).toBeTruthy();
  expect(mockSetDob).toHaveBeenCalledWith(expect.anything(), "me", "1990-05-01");
  expect(mockRefreshSoft).toHaveBeenCalled();
  expect(mockClaim).toHaveBeenCalledTimes(2);
});

it("dob_required: a failed save keeps the step with an error", async () => {
  await withPending({ code: "K7Q4M2" }, "code");
  mockClaim.mockResolvedValueOnce({ ok: true, data: { ok: false, code: "dob_required", inviter } });
  mockSetDob.mockResolvedValue({ ok: false, error: { hint: "unknown", message: "offline" } });
  render(<InviteClaimScreen />);
  await screen.findByTestId("claim-dob");
  fireEvent.press(screen.getByTestId("dob-picker"));
  fireEvent.press(screen.getByTestId("claim-dob-save"));
  expect(await screen.findByTestId("claim-dob-error")).toBeTruthy();
  expect(screen.getByText("Couldn't save your date of birth. Check your connection and try again.")).toBeTruthy();
  expect(mockClaim).toHaveBeenCalledTimes(1);
});

it("dob_required: the picked date survives a failed save, so Save works again without re-picking", async () => {
  await withPending({ code: "K7Q4M2" }, "code");
  mockClaim
    .mockResolvedValueOnce({ ok: true, data: { ok: false, code: "dob_required", inviter } })
    .mockResolvedValueOnce({
      ok: true,
      data: { ok: true, result: "booked", challenge_id: "c1", match_id: null, inviter, start_blocked_reason: "far" },
    });
  let failSave: (v: unknown) => void = () => {};
  mockSetDob
    .mockImplementationOnce(() => new Promise((resolve) => (failSave = resolve)))
    .mockResolvedValueOnce({ ok: true, data: { date_of_birth: "1990-05-01" } });
  render(<InviteClaimScreen />);
  await screen.findByTestId("claim-dob");
  fireEvent.press(screen.getByTestId("dob-picker"));
  fireEvent.press(screen.getByTestId("claim-dob-save"));
  // While saving: the step stays on screen with the date, Save busy and disabled.
  await waitFor(() => expect(screen.getByText("Saving...")).toBeTruthy());
  expect(screen.getByTestId("claim-dob")).toBeTruthy();
  expect(screen.getByText("1990-05-01")).toBeTruthy();
  expect(screen.getByTestId("claim-dob-save").props.accessibilityState).toMatchObject({ disabled: true });
  failSave({ ok: false, error: { hint: "unknown", message: "offline" } });
  expect(await screen.findByTestId("claim-dob-error")).toBeTruthy();
  // The date is still picked and Save is enabled: re-submit without touching the picker.
  expect(screen.getByText("1990-05-01")).toBeTruthy();
  expect(screen.getByTestId("claim-dob-save").props.accessibilityState).toMatchObject({ disabled: false });
  fireEvent.press(screen.getByTestId("claim-dob-save"));
  expect(await screen.findByTestId("claim-booked")).toBeTruthy();
  expect(mockSetDob).toHaveBeenCalledTimes(2);
  expect(mockSetDob).toHaveBeenLastCalledWith(expect.anything(), "me", "1990-05-01");
  expect(mockClaim).toHaveBeenCalledTimes(2);
});

describe("match_location_required off", () => {
  it("claims with no location prompt and books with the Start match line", async () => {
    mockLocationRequired = false;
    mockClaim.mockResolvedValue({
      ok: true,
      data: { ok: true, result: "booked", challenge_id: "c1", match_id: null, inviter, start_blocked_reason: "start_available" },
    });
    await withPending({ code: "K7Q4M2" }, "code");
    render(<InviteClaimScreen />);
    expect(await screen.findByTestId("claim-booked")).toBeTruthy();
    expect(mockReading).not.toHaveBeenCalled();
    // No reading is sent at all.
    expect(mockClaim).toHaveBeenCalledWith(expect.anything(), expect.anything(), null);
    expect(screen.getByText("You're booked. Tap Start match when you're both on the mat.")).toBeTruthy();
    expect(screen.queryByTestId("claim-location-off")).toBeNull();
    expect(screen.queryByText("Checking you're on the mat...")).toBeNull();
  });

  it("flag on: the claim still reads a location", async () => {
    mockClaim.mockResolvedValue({
      ok: true,
      data: { ok: true, result: "booked", challenge_id: "c1", match_id: null, inviter, start_blocked_reason: "waiting" },
    });
    await withPending({ code: "K7Q4M2" }, "code");
    render(<InviteClaimScreen />);
    expect(await screen.findByTestId("claim-booked")).toBeTruthy();
    expect(mockReading).toHaveBeenCalledWith({ ask: true });
    expect(mockClaim).toHaveBeenCalledWith(expect.anything(), expect.anything(), { lat: 1, lng: 2, accuracyM: 10 });
  });
});

describe("Android hardware back (jits-mafl.2 M7)", () => {
  type BackListener = () => boolean | null | undefined;
  let listeners: BackListener[] = [];
  const pressBack = () => [...listeners].reverse().some((l) => l() === true);

  beforeEach(() => {
    listeners = [];
    const { BackHandler } = jest.requireActual("react-native");
    jest.spyOn(BackHandler, "addEventListener").mockImplementation(((_e: string, fn: BackListener) => {
      listeners.push(fn);
      return { remove: () => (listeners = listeners.filter((l) => l !== fn)) };
    }) as never);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("is let through on the confirm step (nothing in flight)", async () => {
    await withPending({ token: TOKEN }, "universal_link");
    render(<InviteClaimScreen />);
    await screen.findByTestId("claim-confirm");
    expect(pressBack()).toBe(false);
  });

  it("is consumed while the claim is in flight, and let through once it settles", async () => {
    let answer!: (v: unknown) => void;
    mockReading.mockReturnValue(new Promise((r) => (answer = r)));
    mockClaim.mockResolvedValue({ ok: true, data: { ok: false, code: "expired", inviter: null } });
    await withPending({ code: "ABC123" }, "code");
    render(<InviteClaimScreen />);
    await screen.findByText("Checking you're on the mat...");
    expect(pressBack()).toBe(true);
    answer({ status: "ok", reading: { lat: 1, lng: 2, accuracyM: 10 } });
    await waitFor(() => expect(mockClaim).toHaveBeenCalled());
    await waitFor(() => expect(pressBack()).toBe(false));
  });

  it("a phase that never settles releases the back after 30 s (watchdog)", async () => {
    const { CLAIM_BACK_HOLD_MAX_MS } = jest.requireActual("@/lib/invites/claim-back-guard") as typeof import("@/lib/invites/claim-back-guard");
    mockReading.mockReturnValue(new Promise(() => undefined));
    await withPending({ code: "ABC123" }, "code");
    jest.useFakeTimers();
    try {
      render(<InviteClaimScreen />);
      await screen.findByText("Checking you're on the mat...");
      expect(pressBack()).toBe(true);
      act(() => {
        jest.advanceTimersByTime(CLAIM_BACK_HOLD_MAX_MS);
      });
      expect(pressBack()).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("not active yet: the setup step (specs/signup-gk PM4, jits-643p.8)", () => {
  const saved = { user: mockAuth.user, status: mockAuth.athlete.status };
  const auth = mockAuth as { user: typeof mockAuth.user | null; athlete: typeof mockAuth.athlete };

  beforeEach(async () => {
    auth.athlete.status = "pending";
    mockClaim.mockResolvedValue({ ok: true, data: { ok: false, code: "claimer_not_active", inviter: null } });
    await withPending({ code: "K7Q4M2" }, "code");
  });

  afterEach(() => {
    auth.user = saved.user;
    auth.athlete.status = saved.status;
  });

  it("flag off or unresolved: the old invite setup, as before", async () => {
    const first = render(<InviteClaimScreen />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/invite-setup"));
    first.unmount();
    mockReplace.mockClear();
    mockLastFlag = { enabled: false, source: "remote" };
    render(<InviteClaimScreen />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/invite-setup"));
  });

  it("flag on, signed in: the new flow's resolver, never the old screen", async () => {
    mockLastFlag = { enabled: true, source: "remote" };
    render(<InviteClaimScreen />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/onboarding"));
    expect(mockReplace).not.toHaveBeenCalledWith("/invite-setup");
  });

  it("flag on, signed out (the session ended here): Welcome, never the old screen", async () => {
    mockLastFlag = { enabled: true, source: "remote" };
    auth.user = null;
    render(<InviteClaimScreen />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/onboarding/welcome"));
    expect(mockReplace).not.toHaveBeenCalledWith("/invite-setup");
  });

  it("flag off, signed out: the old invite setup (its own /signup redirect), as before", async () => {
    mockLastFlag = { enabled: false, source: "remote" };
    auth.user = null;
    render(<InviteClaimScreen />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/invite-setup"));
  });
});
