/**
 * PFA integration: the profile's friend button (`useRelationship`) and the
 * friend requests store (`useFriendRequests`: the bell, its badge, the Friends
 * screen) stay in step through the friend requests signal, both ways, with
 * the real signal module and only the API mocked.
 */
import { act, renderHook } from "@testing-library/react-native";

jest.mock("expo-router", () => ({ useFocusEffect: () => undefined }));
jest.mock("@/lib/highlight/highlight-store", () => ({ useForegroundEffect: () => undefined }));
jest.mock("@/lib/moderation/block-store", () => ({ refreshBlocks: () => Promise.resolve(true) }));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
jest.mock("@/components/ui", () => ({ toast: { error: jest.fn(), success: jest.fn(), info: jest.fn() } }));
jest.mock("@/lib/invites/use-friend-ids", () => ({ notifyFriendsChanged: () => undefined }));

const mockApi = {
  relationship: jest.fn(),
  requests: jest.fn(),
  send: jest.fn(),
  cancel: jest.fn(),
  accept: jest.fn(),
  decline: jest.fn(),
};
jest.mock("@jits/shared/api/friend-requests", () => ({
  ...jest.requireActual("@jits/shared/api/friend-requests"),
  getAthleteRelationship: (...a: unknown[]) => mockApi.relationship(...a),
  getFriendRequests: (...a: unknown[]) => mockApi.requests(...a),
  sendFriendRequest: (...a: unknown[]) => mockApi.send(...a),
  cancelFriendRequest: (...a: unknown[]) => mockApi.cancel(...a),
  acceptFriendRequest: (...a: unknown[]) => mockApi.accept(...a),
  declineFriendRequest: (...a: unknown[]) => mockApi.decline(...a),
}));
jest.mock("@jits/shared/api/friends", () => ({ removeFriend: jest.fn() }));

import { useRelationship } from "@/lib/athlete/use-relationship";
import {
  __resetFriendRequestsForTests,
  acceptRequest,
  declineRequest,
  useFriendRequests,
} from "@/lib/friends/use-friend-requests";
import type { FriendRequest, Relationship } from "@jits/shared/api/friend-requests";

const rel = (over: Partial<Relationship> = {}): Relationship => ({ enabled: true, status: "none", requestId: null, canRequest: true, ...over });
const ok = <T,>(data: T) => ({ ok: true, data });
const row = (athleteId: string): FriendRequest => ({
  requestId: `r-${athleteId}`,
  athleteId,
  displayName: `Athlete ${athleteId}`,
  firstName: "Athlete",
  lastName: athleteId,
  profilePhotoUrl: null,
  currentElo: 1500,
  gymName: "Northside BJJ",
  createdAt: "2026-12-15T10:00:00Z",
  expiresAt: "2027-01-14T10:00:00Z",
});

async function settle() {
  await act(async () => {
    for (let i = 0; i < 8; i++) await Promise.resolve();
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  __resetFriendRequestsForTests();
});

it("profile -> bell: Add friend on a profile re-reads the store (the outgoing row and the badge appear)", async () => {
  mockApi.requests.mockResolvedValueOnce(ok({ enabled: true, incoming: [], outgoing: [] }));
  mockApi.relationship.mockResolvedValueOnce(ok(rel()));
  const store = renderHook(() => useFriendRequests("me"));
  const profile = renderHook(() => useRelationship("rival"));
  await settle();
  expect(store.result.current.outgoing).toEqual([]);

  mockApi.send.mockResolvedValueOnce(ok({ status: "requested", requestId: "r-rival" }));
  mockApi.relationship.mockResolvedValueOnce(ok(rel({ status: "outgoing", requestId: "r-rival" })));
  mockApi.requests.mockResolvedValueOnce(ok({ enabled: true, incoming: [], outgoing: [row("rival")] }));
  act(() => profile.result.current.act("send"));
  await settle();

  expect(mockApi.requests).toHaveBeenCalledTimes(2);
  expect(store.result.current.outgoing.map((r) => r.athleteId)).toEqual(["rival"]);
  expect(profile.result.current.relationship?.status).toBe("outgoing");
});

it("profile -> bell: Accept on a profile clears the incoming row (and the badge)", async () => {
  mockApi.requests.mockResolvedValueOnce(ok({ enabled: true, incoming: [row("rival")], outgoing: [] }));
  mockApi.relationship.mockResolvedValueOnce(ok(rel({ status: "incoming", requestId: "r-rival" })));
  const store = renderHook(() => useFriendRequests("me"));
  const profile = renderHook(() => useRelationship("rival"));
  await settle();
  expect(store.result.current.incoming).toHaveLength(1);

  mockApi.accept.mockResolvedValueOnce(ok({ status: "friends" }));
  mockApi.relationship.mockResolvedValueOnce(ok(rel({ status: "friends" })));
  mockApi.requests.mockResolvedValueOnce(ok({ enabled: true, incoming: [], outgoing: [] }));
  act(() => profile.result.current.act("accept"));
  await settle();

  expect(store.result.current.incoming).toEqual([]);
  expect(profile.result.current.relationship?.status).toBe("friends");
});

it("Friends screen -> profile: accepting in the store re-reads a mounted profile's button", async () => {
  mockApi.requests.mockResolvedValueOnce(ok({ enabled: true, incoming: [row("rival")], outgoing: [] }));
  mockApi.relationship.mockResolvedValueOnce(ok(rel({ status: "incoming", requestId: "r-rival" })));
  const store = renderHook(() => useFriendRequests("me"));
  const profile = renderHook(() => useRelationship("rival"));
  await settle();
  expect(profile.result.current.relationship?.status).toBe("incoming");

  mockApi.accept.mockResolvedValueOnce(ok({ status: "friends" }));
  mockApi.relationship.mockResolvedValueOnce(ok(rel({ status: "friends" })));
  await act(async () => {
    await acceptRequest("rival");
  });
  await settle();

  expect(mockApi.relationship).toHaveBeenCalledTimes(2);
  expect(profile.result.current.relationship?.status).toBe("friends");
  // The store did not re-read on its own raise.
  expect(mockApi.requests).toHaveBeenCalledTimes(1);
  expect(store.result.current.incoming).toEqual([]);
});

it("Friends screen -> profile: decline and block in the store re-reads the profile (the button hides)", async () => {
  mockApi.requests.mockResolvedValueOnce(ok({ enabled: true, incoming: [row("rival")], outgoing: [] }));
  mockApi.relationship.mockResolvedValueOnce(ok(rel({ status: "incoming", requestId: "r-rival" })));
  renderHook(() => useFriendRequests("me"));
  const profile = renderHook(() => useRelationship("rival"));
  await settle();

  mockApi.decline.mockResolvedValueOnce(ok({ declined: true, blocked: true }));
  mockApi.relationship.mockResolvedValueOnce(ok(rel({ status: "blocked", canRequest: false })));
  await act(async () => {
    await declineRequest("rival", true);
  });
  await settle();

  expect(profile.result.current.relationship?.status).toBe("blocked");
});
