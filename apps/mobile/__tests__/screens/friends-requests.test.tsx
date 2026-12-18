/**
 * The Friends screen with friend requests (PFA Track 3, M-3): the Requests
 * section above the list only while the flag is on and a request is open,
 * blocked athletes' requests hidden, and an accept re-reads the friends.
 */
import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";

jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
jest.mock("lucide-react-native", () => {
  const R = require("react");
  const RN = require("react-native");
  const stub = () => R.createElement(RN.View);
  return new Proxy({}, { get: (_t, p) => (p === "__esModule" ? true : stub) });
});
jest.mock("expo-router", () => {
  const R = require("react");
  return {
    useFocusEffect: (cb: () => void) => R.useEffect(() => cb(), [cb]),
    useRouter: () => ({ push: jest.fn() }),
  };
});
jest.mock("@/components/layout/app-header", () => ({ AppHeader: () => null }));
jest.mock("@/components/invite/open-challenges", () => ({ OpenChallenges: () => null }));
// Like the real sheet: it stays mounted while closed and reports onClosed
// once a shown sheet has gone (after its close animation).
const mockSheetEvents: string[] = [];
jest.mock("@/components/ui/form-sheet", () => {
  const R = require("react");
  const RN = require("react-native");
  return {
    FormSheet: ({ open, onClosed, children }: { open: boolean; onClosed: () => void; children: React.ReactNode }) => {
      const shown = R.useRef(false);
      R.useEffect(() => {
        if (open) shown.current = true;
        else if (shown.current) {
          shown.current = false;
          mockSheetEvents.push("closed");
          onClosed();
        }
      }, [open, onClosed]);
      R.useEffect(() => () => mockSheetEvents.push("unmounted"), []);
      return R.createElement(RN.View, { testID: "form-sheet-host" }, open ? children : null);
    },
  };
});
jest.mock("@/components/ui/toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("@/lib/auth/hooks", () => ({ useAuth: () => ({ athlete: { id: "me" } }) }));
jest.mock("@/lib/invites/use-invites-enabled", () => ({ useInvitesEnabled: () => false }));
jest.mock("@/lib/invites/use-friend-ids", () => ({ notifyFriendsChanged: jest.fn() }));
const mockFriends = { getMyFriends: jest.fn() };
jest.mock("@jits/shared/api/friends", () => ({
  getMyFriends: (...a: unknown[]) => mockFriends.getMyFriends(...a),
  removeFriend: jest.fn(),
}));
const mockApi = { getFriendRequests: jest.fn(), acceptFriendRequest: jest.fn(), declineFriendRequest: jest.fn() };
jest.mock("@jits/shared/api/friend-requests", () => ({
  ...jest.requireActual("@jits/shared/api/friend-requests"),
  getFriendRequests: (...a: unknown[]) => mockApi.getFriendRequests(...a),
  acceptFriendRequest: (...a: unknown[]) => mockApi.acceptFriendRequest(...a),
  declineFriendRequest: (...a: unknown[]) => mockApi.declineFriendRequest(...a),
}));

import FriendsScreen from "@/app/(app)/friends";
import { __resetFriendRequestsForTests } from "@/lib/friends/use-friend-requests";
import { __resetBlocksForTests } from "@/lib/moderation/block-store";
import { toast } from "@/components/ui/toast";

const FRIEND = {
  athlete_id: "f-1",
  display_name: "Sam Lee",
  current_elo: 1490,
  is_live: false,
  profile_photo_url: null,
  avatar_url: null,
};
function req(athleteId: string, name: string) {
  return {
    requestId: `r-${athleteId}`,
    athleteId,
    displayName: name,
    firstName: null,
    lastName: null,
    profilePhotoUrl: null,
    currentElo: 1612,
    gymName: null,
    createdAt: "2026-12-16T12:00:00Z",
    expiresAt: "2027-01-15T12:00:00Z",
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockSheetEvents.length = 0;
  __resetFriendRequestsForTests();
  __resetBlocksForTests({ athleteId: "me", loaded: true });
  mockFriends.getMyFriends.mockResolvedValue({ ok: true, data: [FRIEND] });
  mockApi.getFriendRequests.mockResolvedValue({ ok: true, data: { enabled: true, incoming: [req("a-1", "Tristan Moreau")], outgoing: [] } });
  mockApi.acceptFriendRequest.mockResolvedValue({ ok: true, data: { status: "friends" } });
});

async function mount() {
  const s = render(<FriendsScreen />);
  await act(async () => {});
  return s;
}

it("an open request: the Requests section, then the Friends header over the list", async () => {
  const s = await mount();
  expect(s.getByTestId("friend-requests-section")).toBeTruthy();
  expect(s.getByText("Tristan Moreau")).toBeTruthy();
  expect(s.getByText("Friends")).toBeTruthy();
  expect(s.getByText("Sam Lee")).toBeTruthy();
});

it("flag off: no section and no extra header", async () => {
  mockApi.getFriendRequests.mockResolvedValue({ ok: true, data: { enabled: false, incoming: [], outgoing: [] } });
  const s = await mount();
  expect(s.queryByTestId("friend-requests-section")).toBeNull();
  expect(s.queryByText("Friends")).toBeNull();
  expect(s.getByText("Sam Lee")).toBeTruthy();
});

it("no open requests: no section", async () => {
  mockApi.getFriendRequests.mockResolvedValue({ ok: true, data: { enabled: true, incoming: [], outgoing: [] } });
  const s = await mount();
  expect(s.queryByTestId("friend-requests-section")).toBeNull();
});

it("a blocked athlete's request is hidden", async () => {
  __resetBlocksForTests({ athleteId: "me", loaded: true, ids: new Set(["a-1"]) });
  const s = await mount();
  expect(s.queryByText("Tristan Moreau")).toBeNull();
  expect(s.queryByTestId("friend-requests-section")).toBeNull();
});

it("Accept re-reads the friends list", async () => {
  const s = await mount();
  mockFriends.getMyFriends.mockResolvedValue({
    ok: true,
    data: [FRIEND, { ...FRIEND, athlete_id: "a-1", display_name: "Tristan Moreau" }],
  });
  await act(async () => {
    fireEvent.press(s.getByTestId("friend-request-accept-a-1"));
  });
  await act(async () => {});
  expect(mockApi.acceptFriendRequest).toHaveBeenCalledWith({ tag: "client" }, "a-1");
  expect(mockFriends.getMyFriends).toHaveBeenCalledTimes(2);
  expect(s.queryByTestId("friend-requests-section")).toBeNull();
  expect(s.getByText("Tristan Moreau")).toBeTruthy();
});

describe("declining the last request (the sheet must close, not vanish)", () => {
  async function declineWithPendingCall() {
    let resolve: (v: unknown) => void = () => {};
    mockApi.declineFriendRequest.mockReturnValue(new Promise((r) => (resolve = r)));
    const s = await mount();
    fireEvent.press(s.getByTestId("friend-request-decline-a-1"));
    expect(s.getByTestId("friend-request-decline-sheet")).toBeTruthy();
    await act(async () => {
      fireEvent.press(s.getByTestId("friend-request-decline-only"));
    });
    // Optimistic: the row (and so the section) is gone at once, but the sheet
    // is still up, busy, until the call settles.
    expect(s.queryByTestId("friend-requests-section")).toBeNull();
    expect(s.queryByText("Friends")).toBeNull();
    expect(s.getByTestId("friend-request-decline-sheet")).toBeTruthy();
    expect(mockSheetEvents).toEqual([]);
    return { s, resolve };
  }

  it("success: the sheet closes through onClosed, then the section goes away", async () => {
    const { s, resolve } = await declineWithPendingCall();
    await act(async () => {
      resolve({ ok: true, data: { declined: true, blocked: false } });
    });
    await act(async () => {});
    expect(mockApi.declineFriendRequest).toHaveBeenCalledWith({ tag: "client" }, "a-1", { block: false });
    expect(mockSheetEvents).toEqual(["closed", "unmounted"]);
    expect(s.queryByTestId("friend-request-decline-sheet")).toBeNull();
    expect(s.queryByTestId("form-sheet-host")).toBeNull();
    expect(s.queryByTestId("friend-requests-section")).toBeNull();
    expect(s.getByText("Sam Lee")).toBeTruthy();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("failure: the row comes back, the sheet closes normally and the error toasts", async () => {
    const { s, resolve } = await declineWithPendingCall();
    await act(async () => {
      resolve({ ok: false, error: { code: "UNKNOWN", message: "Couldn't decline. Try again." } });
    });
    await act(async () => {});
    expect(toast.error).toHaveBeenCalledWith("Couldn't decline. Try again.");
    expect(mockSheetEvents).toEqual(["closed"]);
    expect(s.queryByTestId("friend-request-decline-sheet")).toBeNull();
    expect(s.getByTestId("friend-requests-section")).toBeTruthy();
    expect(s.getByText("Tristan Moreau")).toBeTruthy();
    expect(s.getByText("Friends")).toBeTruthy();
  });

  it("declining one of several closes the sheet and keeps the section", async () => {
    mockApi.getFriendRequests.mockResolvedValue({
      ok: true,
      data: { enabled: true, incoming: [req("a-1", "Tristan Moreau"), req("a-2", "Luis Ortega")], outgoing: [] },
    });
    mockApi.declineFriendRequest.mockResolvedValue({ ok: true, data: { declined: true, blocked: false } });
    const s = await mount();
    fireEvent.press(s.getByTestId("friend-request-decline-a-1"));
    await act(async () => {
      fireEvent.press(s.getByTestId("friend-request-decline-only"));
    });
    await act(async () => {});
    expect(mockSheetEvents).toEqual(["closed"]);
    expect(s.queryByText("Tristan Moreau")).toBeNull();
    expect(s.getByText("Luis Ortega")).toBeTruthy();
    expect(s.getByTestId("friend-requests-section")).toBeTruthy();
  });
});
