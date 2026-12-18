/**
 * The verdict's friend prompt (PFA Track 3, M-3, board SHIP-FR-11): the
 * gating matrix, once per opponent, Add friend's outcomes, dismiss.
 */
import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
jest.mock("lucide-react-native", () => {
  const R = require("react");
  const RN = require("react-native");
  const stub = () => R.createElement(RN.View);
  return new Proxy({}, { get: (_t, p) => (p === "__esModule" ? true : stub) });
});
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock("@/components/ui/toast", () => ({
  get toast() {
    return mockToast;
  },
}));
const mockNotifyFriends = jest.fn();
jest.mock("@/lib/invites/use-friend-ids", () => ({ notifyFriendsChanged: () => mockNotifyFriends() }));
const mockApi = { getAthleteRelationship: jest.fn(), sendFriendRequest: jest.fn() };
jest.mock("@jits/shared/api/friend-requests", () => ({
  ...jest.requireActual("@jits/shared/api/friend-requests"),
  getAthleteRelationship: (...a: unknown[]) => mockApi.getAthleteRelationship(...a),
  sendFriendRequest: (...a: unknown[]) => mockApi.sendFriendRequest(...a),
}));

import { FriendPromptRow } from "@/components/match-flow/verdict/friend-prompt-row";
import {
  friendPromptKey,
  isFriendPromptEligible,
  promptFirstName,
  shouldShowFriendPrompt,
  type FriendPromptGate,
} from "@/lib/match-flow/use-friend-prompt";
import { subscribeFriendRequestsChanged } from "@/lib/friends/friend-requests-signal";
import type { Relationship } from "@jits/shared/api/friend-requests";

const OPP = { athleteId: "opp-1", displayName: "Luis Ortega", photoUrl: null };
const NONE: Relationship = { enabled: true, status: "none", requestId: null, canRequest: true };

describe("shouldShowFriendPrompt (the gating matrix)", () => {
  const base: FriendPromptGate = {
    bothConfirmed: true,
    timekeeperMode: false,
    disputed: false,
    relationship: NONE,
    alreadyShown: false,
  };

  it("shows when every condition holds", () => {
    expect(shouldShowFriendPrompt(base)).toBe(true);
  });

  it.each<[string, Partial<FriendPromptGate>]>([
    ["a confirmation is missing", { bothConfirmed: false }],
    ["timekeeper mode", { timekeeperMode: true }],
    ["the result is disputed", { disputed: true }],
    ["the flag is off", { relationship: { ...NONE, enabled: false } }],
    ["already friends", { relationship: { ...NONE, status: "friends", canRequest: false } }],
    ["a request is out", { relationship: { ...NONE, status: "outgoing", canRequest: false } }],
    ["they asked me", { relationship: { ...NONE, status: "incoming" } }],
    ["blocked", { relationship: { ...NONE, status: "blocked", canRequest: false } }],
    ["cannot request (cooldown or cap)", { relationship: { ...NONE, canRequest: false } }],
    ["the relationship read failed or is pending", { relationship: null }],
    ["shown before for this opponent", { alreadyShown: true }],
    ["the once-only read is pending", { alreadyShown: null }],
  ])("hidden when %s", (_name, over) => {
    expect(shouldShowFriendPrompt({ ...base, ...over })).toBe(false);
  });

  it("first name is the first word", () => {
    expect(promptFirstName("Luis Ortega")).toBe("Luis");
    expect(promptFirstName("  Mo  ")).toBe("Mo");
    expect(promptFirstName("")).toBe("them");
  });
});

describe("FriendPromptRow", () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    mockApi.getAthleteRelationship.mockResolvedValue({ ok: true, data: NONE });
    mockApi.sendFriendRequest.mockResolvedValue({ ok: true, data: { status: "requested", requestId: "r-1" } });
  });

  const GATE = { bothConfirmed: true, disputed: false, timekeeperMode: false };
  type Gate = typeof GATE;

  async function mount(over: Partial<Gate> = {}) {
    const s = render(<FriendPromptRow opponent={OPP} {...GATE} {...over} />);
    await act(async () => {});
    return s;
  }

  it("shows once eligible and records the showing for this opponent", async () => {
    const s = await mount();
    expect(s.getByText("Add Luis as a friend?")).toBeTruthy();
    expect(s.getByText("Add friend")).toBeTruthy();
    expect(mockApi.getAthleteRelationship).toHaveBeenCalledWith({ tag: "client" }, "opp-1");
    expect(await AsyncStorage.getItem(friendPromptKey("opp-1"))).not.toBeNull();
    expect(friendPromptKey("opp-1")).toBe("friend-prompt:v1:opp-1");
  });

  it("never again for the same opponent", async () => {
    await AsyncStorage.setItem(friendPromptKey("opp-1"), "2026-12-01T00:00:00Z");
    const s = await mount();
    expect(s.queryByTestId("verdict-friend-prompt")).toBeNull();
    expect(mockApi.getAthleteRelationship).not.toHaveBeenCalled();
  });

  it.each<[string, Partial<Gate>]>([
    ["timekeeper mode", { timekeeperMode: true }],
    ["a dispute", { disputed: true }],
    ["a missing confirmation", { bothConfirmed: false }],
  ])("not eligible (%s): nothing is read or shown", async (_name, over) => {
    const s = await mount(over);
    expect(s.queryByTestId("verdict-friend-prompt")).toBeNull();
    expect(mockApi.getAthleteRelationship).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(friendPromptKey("opp-1"))).toBeNull();
  });

  it("isFriendPromptEligible states every match-side condition", () => {
    expect(isFriendPromptEligible(GATE)).toBe(true);
    expect(isFriendPromptEligible({ ...GATE, timekeeperMode: true })).toBe(false);
    expect(isFriendPromptEligible({ ...GATE, disputed: true })).toBe(false);
    expect(isFriendPromptEligible({ ...GATE, bothConfirmed: false })).toBe(false);
  });

  it("a dispute filed after it showed hides it; the shown key stays, so it never returns", async () => {
    const s = await mount();
    expect(s.getByTestId("verdict-friend-prompt")).toBeTruthy();
    s.rerender(<FriendPromptRow opponent={OPP} {...GATE} disputed />);
    await act(async () => {});
    expect(s.queryByTestId("verdict-friend-prompt")).toBeNull();
    expect(await AsyncStorage.getItem(friendPromptKey("opp-1"))).not.toBeNull();
    // A fresh verdict for the same opponent: never again.
    s.unmount();
    mockApi.getAthleteRelationship.mockClear();
    const again = await mount();
    expect(again.queryByTestId("verdict-friend-prompt")).toBeNull();
    expect(mockApi.getAthleteRelationship).not.toHaveBeenCalled();
  });

  it("a switch to timekeeper mode after it showed hides it too", async () => {
    const s = await mount();
    expect(s.getByTestId("verdict-friend-prompt")).toBeTruthy();
    s.rerender(<FriendPromptRow opponent={OPP} {...GATE} timekeeperMode />);
    await act(async () => {});
    expect(s.queryByTestId("verdict-friend-prompt")).toBeNull();
  });

  it("flag off: hidden and not recorded", async () => {
    mockApi.getAthleteRelationship.mockResolvedValue({ ok: true, data: { ...NONE, enabled: false, canRequest: false } });
    const s = await mount();
    expect(s.queryByTestId("verdict-friend-prompt")).toBeNull();
    expect(await AsyncStorage.getItem(friendPromptKey("opp-1"))).toBeNull();
  });

  it("Add friend sends the request and shows Requested", async () => {
    let signals = 0;
    const off = subscribeFriendRequestsChanged(() => (signals += 1));
    const s = await mount();
    await act(async () => {
      fireEvent.press(s.getByTestId("verdict-friend-prompt-add"));
    });
    expect(mockApi.sendFriendRequest).toHaveBeenCalledWith({ tag: "client" }, "opp-1");
    expect(s.getByText("Requested")).toBeTruthy();
    expect(signals).toBe(1);
    expect(mockNotifyFriends).not.toHaveBeenCalled();
    off();
  });

  it("a mutual request becomes Friends at once", async () => {
    mockApi.sendFriendRequest.mockResolvedValue({ ok: true, data: { status: "friends", requestId: null } });
    const s = await mount();
    await act(async () => {
      fireEvent.press(s.getByTestId("verdict-friend-prompt-add"));
    });
    expect(s.getByText("Friends")).toBeTruthy();
    expect(mockNotifyFriends).toHaveBeenCalled();
  });

  it("a refused send toasts the server message and offers Add friend again", async () => {
    mockApi.sendFriendRequest.mockResolvedValue({ ok: false, error: { code: "FRIEND_REQUEST_RATE_LIMITED", message: "You've sent a lot of requests today." } });
    const s = await mount();
    await act(async () => {
      fireEvent.press(s.getByTestId("verdict-friend-prompt-add"));
    });
    expect(mockToast.error).toHaveBeenCalledWith("You've sent a lot of requests today.");
    expect(s.getByText("Add friend")).toBeTruthy();
  });

  it("dismiss hides it", async () => {
    const s = await mount();
    fireEvent.press(s.getByTestId("verdict-friend-prompt-dismiss"));
    expect(s.queryByTestId("verdict-friend-prompt")).toBeNull();
  });
});
