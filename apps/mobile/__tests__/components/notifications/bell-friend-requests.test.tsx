/**
 * The bell host with friend requests (PFA Track 3, M-3): open incoming
 * requests are rows in the panel and count in the badge while
 * `friend_requests_enabled` is on; an accept or a decline drops the badge by
 * one at once (the store is optimistic); the flag off adds nothing; a return
 * to the foreground, a bell open and Home's pull-to-refresh each re-read the
 * requests exactly once.
 */
import * as React from "react";
import { act, render } from "@testing-library/react-native";
import { AppState, Text } from "react-native";

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), navigate: jest.fn(), dismissTo: jest.fn() }),
  usePathname: () => "/",
  useSegments: () => [],
}));
jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
jest.mock("@/lib/auth/hooks", () => ({ useAuth: () => ({ athlete: { id: "me", status: "active" } }) }));

const mockRefetchPending = jest.fn(() => Promise.resolve());
// Stable references, as the real hook keeps them between renders.
const mockNoChallenges: unknown[] = [];
jest.mock("@jits/shared/hooks/use-pending-challenges", () => ({
  usePendingChallenges: () => ({ challenges: mockNoChallenges, refetch: mockRefetchPending, loaded: true }),
}));

let mockUnseen = 0;
const mockRefreshHistory = jest.fn(() => Promise.resolve());
const mockNoRows: unknown[] = [];
jest.mock("@/hooks/use-notification-history", () => ({
  useNotificationHistory: () => ({
    history: mockNoRows,
    highlights: mockNoRows,
    unseenHighlights: mockUnseen,
    refresh: mockRefreshHistory,
  }),
}));

let mockPanelItems: { type: string; id: string }[] = [];
jest.mock("@/components/notifications/notification-panel", () => ({
  NotificationPanel: ({ items }: { items: { type: string; id: string }[] }) => {
    mockPanelItems = items;
    return null;
  },
}));

const mockApi = { getFriendRequests: jest.fn(), acceptFriendRequest: jest.fn(), declineFriendRequest: jest.fn() };
jest.mock("@jits/shared/api/friend-requests", () => ({
  ...jest.requireActual("@jits/shared/api/friend-requests"),
  getFriendRequests: (...a: unknown[]) => mockApi.getFriendRequests(...a),
  acceptFriendRequest: (...a: unknown[]) => mockApi.acceptFriendRequest(...a),
  declineFriendRequest: (...a: unknown[]) => mockApi.declineFriendRequest(...a),
}));

import { BellBootstrap } from "@/components/notifications/bell-bootstrap";
import { openBell, resetBellStore, useBellBadgeCount } from "@/lib/notifications/bell-store";
import { requestBellRefresh } from "@/lib/highlight/highlight-store";
import {
  __resetFriendRequestsForTests,
  acceptRequest,
  declineRequest,
} from "@/lib/friends/use-friend-requests";
import { __resetBlocksForTests, noteBlocked } from "@/lib/moderation/block-store";
import type { FriendRequest } from "@jits/shared/api/friend-requests";

function req(athleteId: string, name: string): FriendRequest {
  return {
    requestId: `r-${athleteId}`,
    athleteId,
    displayName: name,
    firstName: null,
    lastName: null,
    profilePhotoUrl: null,
    currentElo: 1500,
    gymName: null,
    createdAt: "2026-12-17T12:00:00Z",
    expiresAt: "2027-01-16T12:00:00Z",
  };
}

const TWO = { ok: true, data: { enabled: true, incoming: [req("a-1", "Tristan Moreau"), req("a-2", "Luis Ortega")], outgoing: [] } };

function Badge() {
  return <Text testID="badge">{String(useBellBadgeCount())}</Text>;
}

async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  });
}

async function mount() {
  const u = render(
    <>
      <Badge />
      <BellBootstrap />
    </>,
  );
  await settle();
  return u;
}

const badge = (u: ReturnType<typeof render>) => u.getByTestId("badge").props.children;
const friendRows = () => mockPanelItems.filter((i) => i.type === "friend_request").map((i) => i.id);

let appStateListeners: ((s: string) => void)[] = [];

beforeEach(() => {
  jest.clearAllMocks();
  resetBellStore();
  __resetFriendRequestsForTests();
  __resetBlocksForTests();
  mockUnseen = 1;
  mockPanelItems = [];
  mockApi.getFriendRequests.mockResolvedValue(TWO);
  mockApi.acceptFriendRequest.mockResolvedValue({ ok: true, data: { status: "friends" } });
  mockApi.declineFriendRequest.mockResolvedValue({ ok: true, data: { declined: true, blocked: false } });
  appStateListeners = [];
  jest.spyOn(AppState, "addEventListener").mockImplementation(((_type: string, l: (s: string) => void) => {
    appStateListeners.push(l);
    return {
      remove: () => {
        appStateListeners = appStateListeners.filter((x) => x !== l);
      },
    };
  }) as never);
});

afterEach(() => {
  jest.restoreAllMocks();
});

it("two incoming requests add two to the badge and list two rows", async () => {
  const u = await mount();
  expect(badge(u)).toBe("3");
  expect(friendRows()).toEqual(["friend-request-r-a-1", "friend-request-r-a-2"]);
  u.unmount();
});

it("an accept drops the badge by one, then a decline by one more", async () => {
  const u = await mount();
  expect(badge(u)).toBe("3");
  await act(async () => {
    await acceptRequest("a-1");
  });
  expect(badge(u)).toBe("2");
  expect(friendRows()).toEqual(["friend-request-r-a-2"]);
  await act(async () => {
    await declineRequest("a-2");
  });
  expect(badge(u)).toBe("1");
  expect(friendRows()).toEqual([]);
  u.unmount();
});

it("the badge drops while the accept is still in flight (optimistic)", async () => {
  let resolve: (v: unknown) => void = () => {};
  mockApi.acceptFriendRequest.mockReturnValue(new Promise((r) => (resolve = r)));
  const u = await mount();
  let done: Promise<unknown> = Promise.resolve();
  act(() => {
    done = acceptRequest("a-2");
  });
  expect(badge(u)).toBe("2");
  await act(async () => {
    resolve({ ok: true, data: { status: "friends" } });
    await done;
  });
  expect(badge(u)).toBe("2");
  u.unmount();
});

it("flag off: requests add nothing to the badge and no rows", async () => {
  mockApi.getFriendRequests.mockResolvedValue({ ...TWO, data: { ...TWO.data, enabled: false } });
  const u = await mount();
  expect(badge(u)).toBe("1");
  expect(friendRows()).toEqual([]);
  u.unmount();
});

describe("blocked athletes are left out (as the Friends screen does)", () => {
  it("a request from an athlete already in a block with me is no row and no count", async () => {
    __resetBlocksForTests({ athleteId: "me", loaded: true, settled: true, ids: new Set(["a-1"]) });
    const u = await mount();
    expect(badge(u)).toBe("2");
    expect(friendRows()).toEqual(["friend-request-r-a-2"]);
    u.unmount();
  });

  it("blocking an athlete drops their request from the bell at once", async () => {
    __resetBlocksForTests({ athleteId: "me", loaded: true, settled: true });
    const u = await mount();
    expect(badge(u)).toBe("3");
    await act(async () => {
      noteBlocked("a-2", "Luis Ortega");
    });
    expect(badge(u)).toBe("2");
    expect(friendRows()).toEqual(["friend-request-r-a-1"]);
    u.unmount();
  });
});

it("flag off: a foreground, a bell open and Home's pull-to-refresh spend no friend request read", async () => {
  mockApi.getFriendRequests.mockResolvedValue({ ...TWO, data: { ...TWO.data, enabled: false } });
  const u = await mount();
  expect(mockApi.getFriendRequests).toHaveBeenCalledTimes(1);
  mockApi.getFriendRequests.mockClear();
  mockRefetchPending.mockClear();
  await act(async () => {
    for (const l of [...appStateListeners]) l("background");
    for (const l of [...appStateListeners]) l("active");
    openBell();
    requestBellRefresh();
  });
  await settle();
  expect(mockApi.getFriendRequests).not.toHaveBeenCalled();
  // The challenges still re-read.
  expect(mockRefetchPending).toHaveBeenCalled();
  u.unmount();
});

it("a failed first read is retried by the next resync (the flag state is unknown yet)", async () => {
  mockApi.getFriendRequests.mockResolvedValueOnce({ ok: false, error: { code: "UNKNOWN", message: "x" } });
  const u = await mount();
  expect(badge(u)).toBe("1");
  await act(async () => {
    requestBellRefresh();
  });
  await settle();
  expect(mockApi.getFriendRequests).toHaveBeenCalledTimes(2);
  expect(badge(u)).toBe("3");
  u.unmount();
});

describe("re-reads the requests exactly once per trigger", () => {
  async function afterMount() {
    const u = await mount();
    expect(mockApi.getFriendRequests).toHaveBeenCalledTimes(1);
    mockApi.getFriendRequests.mockClear();
    mockRefetchPending.mockClear();
    return u;
  }

  it("a return to the foreground", async () => {
    const u = await afterMount();
    await act(async () => {
      for (const l of [...appStateListeners]) l("background");
      for (const l of [...appStateListeners]) l("active");
    });
    await settle();
    expect(mockApi.getFriendRequests).toHaveBeenCalledTimes(1);
    expect(mockRefetchPending).toHaveBeenCalledTimes(1);
    u.unmount();
  });

  it("a bell open", async () => {
    const u = await afterMount();
    await act(async () => {
      openBell();
    });
    await settle();
    expect(mockApi.getFriendRequests).toHaveBeenCalledTimes(1);
    expect(mockRefreshHistory).toHaveBeenCalledTimes(1);
    u.unmount();
  });

  it("Home's pull-to-refresh", async () => {
    const u = await afterMount();
    await act(async () => {
      requestBellRefresh();
    });
    await settle();
    expect(mockApi.getFriendRequests).toHaveBeenCalledTimes(1);
    u.unmount();
  });

  it("a refresh that lands with a new request raises the badge", async () => {
    const u = await afterMount();
    mockApi.getFriendRequests.mockResolvedValue({
      ok: true,
      data: { enabled: true, incoming: [...TWO.data.incoming, req("a-3", "Mina Park")], outgoing: [] },
    });
    await act(async () => {
      requestBellRefresh();
    });
    await settle();
    expect(badge(u)).toBe("4");
    u.unmount();
  });
});
