/**
 * One-screen invite setup (jr_be spec 016, AC2.4 and AC2.5): attribution runs
 * once per pending invite (a code attribution counts against the throttle),
 * a wrong or throttled code goes back to code entry before setup, the waiver
 * and the 18+ rule gate saving, an active athlete is sent on, and the banner
 * reads as setup copy (the account already exists). The Terms and Privacy
 * Policy open in the legal modal (jits-rog5.8).
 *
 * J4 (jits-6mk1.4, spec gym-signup-private-gyms 5.2 and 10 J4): after
 * attribution, the inviter's gym is offered as `Join {first} at {gym}`
 * (default) or Free agent; no inviter gym or an error keeps free agent.
 *
 * Source: apps/mobile/app/invite-setup.tsx
 */
import * as React from "react";

import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { PENDING_INVITE_KEY, makePendingInvite } from "@/lib/invites/pending-invite";

const mockReplace = jest.fn();
const mockPush = jest.fn();
jest.mock("expo-router", () => {
  const RN = require("react-native");
  const R = require("react");
  return {
    useRouter: () => ({ replace: mockReplace, push: mockPush }),
    Redirect: ({ href }: { href: string }) => R.createElement(RN.Text, null, `redirect:${href}`),
  };
});
jest.mock("@/components/layout/app-header", () => ({ AppHeader: () => null }));
jest.mock("@/lib/theme/use-theme", () => ({ useThemedTokens: () => ({ textSecondary: "#999" }) }));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));

const mockAuth: { user: { id: string; user_metadata: Record<string, unknown> } | null; athlete: { status: string } | null } = {
  user: { id: "u1", user_metadata: {} },
  athlete: null,
};
jest.mock("@/lib/auth/hooks", () => ({ useAuth: () => ({ ...mockAuth, signOut: jest.fn() }) }));

const mockValues = { dob: "1990-01-01" };
jest.mock("@/lib/profile-setup/use-setup-data", () => ({
  useSetupData: () => ({
    data: {
      athlete: { id: "a1", first_name: "Sam", last_name: "K", current_weight: 170, gender: "male", date_of_birth: mockValues.dob, city: null },
      waiverId: "w1",
    },
    error: null,
    reload: jest.fn(),
  }),
}));
const mockSubmit = jest.fn();
const mockClearGymError = jest.fn();
const mockSubmitArgs: { hasGymField?: boolean; analyticsSource?: string; isEditing?: boolean }[] = [];
jest.mock("@/lib/profile-setup/use-setup-submit", () => ({
  useSetupSubmit: (args: { hasGymField?: boolean; analyticsSource?: string; isEditing?: boolean }) => {
    mockSubmitArgs.push(args);
    return { loading: false, error: null, submit: mockSubmit, clearGymError: mockClearGymError };
  },
}));
jest.mock("@/components/profile-setup/identity-step", () => {
  const RN = require("react-native");
  const R = require("react");
  return {
    IdentityStep: ({
      onNext,
      beforeContinue,
      continueLabel,
      continueBusy,
    }: {
      onNext: () => void;
      beforeContinue?: unknown;
      continueLabel?: string;
      continueBusy?: boolean;
    }) =>
      R.createElement(
        RN.View,
        null,
        beforeContinue,
        R.createElement(
          RN.Pressable,
          { onPress: onNext, testID: "identity-next", accessibilityState: { busy: !!continueBusy } },
          R.createElement(RN.Text, null, continueLabel ?? "Continue"),
        ),
      ),
  };
});

// Clearing the pending invite is visible to the screen (review N2): the
// mocked clear notifies the hook, which re-reads storage, so a redirect that
// clears it really does flip `pending` to null under the screen.
const mockPendingListeners = new Set<() => void>();
jest.mock("@/lib/invites/pending-invite", () => {
  const actual = jest.requireActual("@/lib/invites/pending-invite");
  return {
    ...actual,
    clearPendingInvite: async () => {
      await actual.clearPendingInvite();
      mockPendingListeners.forEach((l) => l());
    },
  };
});
jest.mock("@/lib/invites/use-pending-invite", () => {
  const R = require("react");
  const { loadPendingInvite } = jest.requireActual("@/lib/invites/pending-invite");
  return {
    usePendingInvite: () => {
      const [state, setState] = R.useState({ pending: null, loaded: false });
      R.useEffect(() => {
        let live = true;
        const read = () => void loadPendingInvite().then((pending: unknown) => live && setState({ pending, loaded: true }));
        read();
        mockPendingListeners.add(read);
        return () => {
          live = false;
          mockPendingListeners.delete(read);
        };
      }, []);
      return state;
    },
  };
});

const mockAttribution = jest.fn();
jest.mock("@jits/shared/api/invites", () => ({
  recordInviteAttribution: (...a: unknown[]) => mockAttribution(...a),
}));
const mockInviterGym = jest.fn();
jest.mock("@jits/shared/api/gyms", () => ({
  ...jest.requireActual("@jits/shared/api/gyms"),
  getMyInviterGym: (...a: unknown[]) => mockInviterGym(...a),
}));

let mockLastFlag: { enabled: boolean; source: string } | null = null;
jest.mock("@/lib/onboarding/signup-flow-flag", () => ({
  ...jest.requireActual("@/lib/onboarding/signup-flow-flag"),
  getLastSignupFlag: () => mockLastFlag,
}));

import InviteSetupScreen from "@/app/invite-setup";

const TOKEN = "Ab3_dE-fGhIjKlMnOpQrSt";

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockAuth.user = { id: "u1", user_metadata: {} };
  mockAuth.athlete = null;
  mockLastFlag = null;
  mockValues.dob = "1990-01-01";
  mockAttribution.mockResolvedValue({ ok: true, data: { ok: true, result: "attributed" } });
  mockInviterGym.mockResolvedValue({ ok: true, data: null });
});

async function withPending(input: { token?: string; code?: string }, gateway: "universal_link" | "code") {
  await AsyncStorage.setItem(PENDING_INVITE_KEY, JSON.stringify(makePendingInvite(input, gateway)));
}

it("attributes once, even when the user object changes identity (token refresh)", async () => {
  await withPending({ token: TOKEN }, "universal_link");
  const view = render(<InviteSetupScreen />);
  await waitFor(() => expect(mockAttribution).toHaveBeenCalledTimes(1));
  // Attributed to the device platform (jits-mafl.1): ios under the test preset.
  expect(mockAttribution).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ platform: "ios" }));
  mockAuth.user = { id: "u1", user_metadata: {} };
  view.rerender(<InviteSetupScreen />);
  await screen.findByTestId("invite-setup-banner");
  expect(mockAttribution).toHaveBeenCalledTimes(1);
  expect(screen.getByText("Finish your profile and we'll open your invite.")).toBeTruthy();
});

it("a wrong code goes back to code entry before setup", async () => {
  mockAttribution.mockResolvedValue({ ok: true, data: { ok: true, result: "invalid" } });
  await withPending({ code: "K7Q4M2" }, "code");
  render(<InviteSetupScreen />);
  await waitFor(() =>
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: "/invite-code",
      params: { msg: "That code didn't match. Check it and try again." },
    }),
  );
  expect(await AsyncStorage.getItem(PENDING_INVITE_KEY)).toBeNull();
});

it("a throttled code carries the countdown", async () => {
  mockAttribution.mockResolvedValue({ ok: true, data: { ok: false, code: "throttled", retry_after_s: 300 } });
  await withPending({ code: "K7Q4M2" }, "code");
  render(<InviteSetupScreen />);
  await waitFor(() =>
    expect(mockReplace).toHaveBeenCalledWith(
      expect.objectContaining({
        pathname: "/invite-code",
        params: expect.objectContaining({ msg: "Too many tries. Try again in 5 minutes.", until: expect.any(String) }),
      }),
    ),
  );
});

it("a valid code shows the challenge setup banner and stays", async () => {
  await withPending({ code: "K7Q4M2" }, "code");
  render(<InviteSetupScreen />);
  expect(await screen.findByText("Finish your profile to accept the challenge.")).toBeTruthy();
  await waitFor(() => expect(mockAttribution).toHaveBeenCalled());
  expect(mockReplace).not.toHaveBeenCalled();
});

it("saving waits for the waiver", async () => {
  await withPending({ token: TOKEN }, "universal_link");
  render(<InviteSetupScreen />);
  fireEvent.press(await screen.findByTestId("identity-next"));
  expect(mockSubmit).not.toHaveBeenCalled();
  fireEvent.press(screen.getByTestId("invite-setup-waiver"));
  fireEvent.press(screen.getByTestId("identity-next"));
  expect(mockSubmit).toHaveBeenCalledWith(expect.objectContaining({ firstName: "Sam" }));
});

it("shows the same waiver notice as profile setup: Terms key points with Section 5 first, links, an unticked box", async () => {
  await withPending({ token: TOKEN }, "universal_link");
  render(<InviteSetupScreen />);
  const box = await screen.findByTestId("invite-setup-waiver");
  expect(box.props.accessibilityState).toMatchObject({ checked: false });
  expect(screen.getByRole("header", { name: "Key points (please read)" })).toBeTruthy();
  const [first] = screen.getAllByTestId("legal-list-item");
  expect(first).toHaveTextContent(/^THESE TERMS INCLUDE AN ASSUMPTION OF RISK, WAIVER AND RELEASE OF LIABILITY \(SECTION 5\)\./);
  fireEvent.press(screen.getAllByTestId("legal-ref-terms-5")[0]);
  expect(mockPush).toHaveBeenLastCalledWith("/legal/terms?section=5");
  mockPush.mockClear();
  expect(box.props.accessibilityLabel).toMatch(/Assumption of Risk, Waiver and Release of Liability in Section 5/);
  expect(box.props.accessibilityLabel).toMatch(/Privacy Policy/);
  expect(screen.queryByText("Read terms")).toBeNull();
  fireEvent.press(screen.getByTestId("legal-link-terms"));
  fireEvent.press(screen.getByTestId("legal-link-privacy"));
  expect(mockPush.mock.calls).toEqual([["/legal/terms"], ["/legal/privacy"]]);
});

it("blocks an athlete under 18 (a 17 year old the old 16 minimum let through)", async () => {
  const d = new Date();
  mockValues.dob = `${d.getUTCFullYear() - 17}-01-01`;
  await withPending({ token: TOKEN }, "universal_link");
  render(<InviteSetupScreen />);
  expect(await screen.findByTestId("invite-setup-underage")).toBeTruthy();
  fireEvent.press(screen.getByTestId("invite-setup-waiver"));
  fireEvent.press(screen.getByTestId("identity-next"));
  expect(mockSubmit).not.toHaveBeenCalled();
});

it("an active athlete is sent on to the launch router", async () => {
  mockAuth.athlete = { status: "active" };
  render(<InviteSetupScreen />);
  expect(screen.getByText("redirect:/")).toBeTruthy();
});


it("tells the submit hook it activates from invite setup (PostHog athlete_activated source)", async () => {
  await withPending({ token: TOKEN }, "universal_link");
  render(<InviteSetupScreen />);
  await screen.findByTestId("invite-setup-banner");
  expect(mockSubmitArgs[mockSubmitArgs.length - 1]).toMatchObject({ analyticsSource: "invite_setup", isEditing: false });
});

describe("J4: Join {inviter} at {gym}", () => {
  const { FREE_AGENT_OPTION } = require("@/components/profile-setup/types");
  const RONIN = {
    inviter_athlete_id: "inv1",
    inviter_first_name: "Alex",
    gym: { id: "g1", name: "Ronin BJJ", city_label: "Toronto, ON, Canada", status: "unlisted" },
  };
  const flush = () =>
    act(async () => {
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });

  async function ready() {
    fireEvent.press(await screen.findByTestId("invite-setup-waiver"));
    await flush();
  }

  it("offers the inviter's unlisted gym by default (tag, city line) and saves it with no extra tap", async () => {
    mockInviterGym.mockResolvedValue({ ok: true, data: RONIN });
    await withPending({ token: TOKEN }, "universal_link");
    render(<InviteSetupScreen />);
    const join = await screen.findByTestId("invite-setup-gym-inviter");
    expect(join).toHaveTextContent(/Join Alex at Ronin BJJ/);
    expect(screen.getByTestId("invite-setup-gym-inviter-tag")).toHaveTextContent("NOT LISTED YET");
    expect(screen.getByText("Toronto, ON")).toBeTruthy();
    expect(join.props.accessibilityState).toMatchObject({ checked: true });
    expect(join.props.accessibilityLabel).toBe("Join Alex at Ronin BJJ, NOT LISTED YET, Toronto, ON");
    expect(screen.getByTestId("invite-setup-gym-free-agent")).toHaveTextContent("Free agent (no gym)");
    await ready();
    fireEvent.press(screen.getByTestId("identity-next"));
    await flush();
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(mockSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ gymId: "g1", gym: expect.objectContaining({ id: "g1", listed: false }) }),
    );
  });

  it("a listed inviter gym has no tag", async () => {
    mockInviterGym.mockResolvedValue({ ok: true, data: { ...RONIN, gym: { ...RONIN.gym, status: "active" } } });
    await withPending({ token: TOKEN }, "universal_link");
    render(<InviteSetupScreen />);
    await screen.findByTestId("invite-setup-gym-inviter");
    expect(screen.queryByTestId("invite-setup-gym-inviter-tag")).toBeNull();
  });

  it("Free agent can be chosen instead", async () => {
    mockInviterGym.mockResolvedValue({ ok: true, data: RONIN });
    await withPending({ token: TOKEN }, "universal_link");
    render(<InviteSetupScreen />);
    fireEvent.press(await screen.findByTestId("invite-setup-gym-free-agent"));
    expect(screen.getByTestId("invite-setup-gym-free-agent").props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByTestId("invite-setup-gym-inviter").props.accessibilityState).toMatchObject({ checked: false });
    // A gym refusal shown for the other choice is stale now.
    expect(mockClearGymError).toHaveBeenCalled();
    // A gym is on screen: save errors use the gym copy, not the neutral one.
    expect(mockSubmitArgs[mockSubmitArgs.length - 1].hasGymField).toBe(true);
    await ready();
    fireEvent.press(screen.getByTestId("identity-next"));
    await flush();
    expect(mockSubmit).toHaveBeenCalledWith(expect.objectContaining({ gymId: FREE_AGENT_OPTION, gym: null }));
  });

  it.each([
    ["no inviter gym", () => mockInviterGym.mockResolvedValue({ ok: true, data: null })],
    ["an RPC error", () => mockInviterGym.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } })],
    ["a thrown call", () => mockInviterGym.mockRejectedValue(new Error("offline"))],
  ])("%s keeps today's free agent with no choice group", async (_label, arrange) => {
    arrange();
    await withPending({ token: TOKEN }, "universal_link");
    render(<InviteSetupScreen />);
    await waitFor(() => expect(mockInviterGym).toHaveBeenCalledTimes(1));
    await flush();
    expect(screen.queryByTestId("invite-setup-gym-inviter")).toBeNull();
    expect(mockSubmitArgs[mockSubmitArgs.length - 1].hasGymField).toBe(false);
    await ready();
    fireEvent.press(screen.getByTestId("identity-next"));
    await flush();
    expect(mockSubmit).toHaveBeenCalledWith(expect.objectContaining({ gymId: FREE_AGENT_OPTION }));
  });

  it("attribution runs first: the gym is read only once it has resolved", async () => {
    let attributed!: (v: unknown) => void;
    mockAttribution.mockImplementation(() => new Promise((r) => (attributed = r)));
    mockInviterGym.mockResolvedValue({ ok: true, data: RONIN });
    await withPending({ token: TOKEN }, "universal_link");
    render(<InviteSetupScreen />);
    await waitFor(() => expect(mockAttribution).toHaveBeenCalledTimes(1));
    await flush();
    expect(mockInviterGym).not.toHaveBeenCalled();
    await act(async () => attributed({ ok: true, data: { ok: true, result: "attributed" } }));
    await flush();
    expect(mockInviterGym).toHaveBeenCalledTimes(1);
    expect(mockAttribution.mock.invocationCallOrder[0]).toBeLessThan(mockInviterGym.mock.invocationCallOrder[0]);
    expect(await screen.findByTestId("invite-setup-gym-inviter")).toBeTruthy();
  });

  it.each([
    ["wrong", { ok: true, data: { ok: true, result: "invalid" } }],
    ["throttled", { ok: true, data: { ok: false, code: "throttled", retry_after_s: 60 } }],
  ])("a %s code goes back to code entry without reading a gym, even once pending is cleared", async (_k, res) => {
    mockAttribution.mockResolvedValue(res);
    await withPending({ code: "K7Q4M2" }, "code");
    render(<InviteSetupScreen />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    await flush();
    // The clear reached the screen: the banner (shown only with a pending
    // invite) is gone, so the no-pending path really ran, and was guarded.
    expect(await AsyncStorage.getItem(PENDING_INVITE_KEY)).toBeNull();
    await waitFor(() => expect(screen.queryByTestId("invite-setup-banner")).toBeNull());
    expect(mockInviterGym).not.toHaveBeenCalled();
  });

  it("with no pending invite on this device, the gym is read straight away", async () => {
    mockInviterGym.mockResolvedValue({ ok: true, data: RONIN });
    render(<InviteSetupScreen />);
    expect(await screen.findByTestId("invite-setup-gym-inviter")).toBeTruthy();
    expect(mockAttribution).not.toHaveBeenCalled();
  });

  it("the final button reads Get Started", async () => {
    await withPending({ token: TOKEN }, "universal_link");
    render(<InviteSetupScreen />);
    await ready();
    expect(screen.getByText("Get Started")).toBeTruthy();
    expect(screen.queryByText("Continue")).toBeNull();
  });

  it("Save while the lookup is in flight: the button is busy, a gym that arrives is shown and announced, nothing is saved yet", async () => {
    const { AccessibilityInfo } = require("react-native");
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
    let answer!: (v: unknown) => void;
    mockInviterGym.mockImplementation(() => new Promise((r) => (answer = r)));
    await withPending({ token: TOKEN }, "universal_link");
    render(<InviteSetupScreen />);
    await ready();
    expect(screen.getByTestId("identity-next").props.accessibilityState).toMatchObject({ busy: false });
    fireEvent.press(screen.getByTestId("identity-next"));
    await flush();
    expect(screen.getByTestId("identity-next").props.accessibilityState).toMatchObject({ busy: true });
    expect(announce).not.toHaveBeenCalled();
    await act(async () => answer({ ok: true, data: RONIN }));
    await flush();
    expect(mockSubmit).not.toHaveBeenCalled();
    expect(screen.getByTestId("invite-setup-gym-inviter")).toBeTruthy();
    expect(screen.getByTestId("identity-next").props.accessibilityState).toMatchObject({ busy: false });
    expect(announce).toHaveBeenCalledWith(
      "Not saved yet. Your Home Gym is set to Join Alex at Ronin BJJ. You can pick Free agent instead, then tap Get Started.",
    );
    announce.mockRestore();
    fireEvent.press(screen.getByTestId("identity-next"));
    await flush();
    expect(mockSubmit).toHaveBeenCalledWith(expect.objectContaining({ gymId: "g1" }));
  });

  it("Save while the lookup hangs: after INVITER_GYM_WAIT_MS it saves today's free agent, once", async () => {
    const { INVITER_GYM_WAIT_MS } = require("@/lib/profile-setup/use-invite-home-gym");
    mockInviterGym.mockImplementation(() => new Promise(() => {}));
    await withPending({ token: TOKEN }, "universal_link");
    render(<InviteSetupScreen />);
    await ready();
    jest.useFakeTimers();
    try {
      fireEvent.press(screen.getByTestId("identity-next"));
      fireEvent.press(screen.getByTestId("identity-next"));
      await act(async () => {
        jest.advanceTimersByTime(INVITER_GYM_WAIT_MS - 1);
      });
      expect(mockSubmit).not.toHaveBeenCalled();
      await act(async () => {
        jest.advanceTimersByTime(1);
      });
      await flush();
      expect(mockSubmit).toHaveBeenCalledTimes(1);
      expect(mockSubmit).toHaveBeenCalledWith(expect.objectContaining({ gymId: FREE_AGENT_OPTION }));
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("signed out (jits-643p.8 S9)", () => {
  beforeEach(() => {
    mockAuth.user = null;
  });

  it("with signup_gk off or unresolved, goes to the old signup as before", () => {
    const first = render(<InviteSetupScreen />);
    expect(screen.getByText("redirect:/signup")).toBeTruthy();
    first.unmount();
    mockLastFlag = { enabled: false, source: "remote" };
    render(<InviteSetupScreen />);
    expect(screen.getByText("redirect:/signup")).toBeTruthy();
  });

  it("with signup_gk on, goes to the new flow's Welcome, which carries the invite", () => {
    mockLastFlag = { enabled: true, source: "remote" };
    render(<InviteSetupScreen />);
    expect(screen.getByText("redirect:/onboarding/welcome")).toBeTruthy();
    expect(mockAttribution).not.toHaveBeenCalled();
  });
});
