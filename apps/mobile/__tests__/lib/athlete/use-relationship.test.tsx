/**
 * useRelationship (PFA M-1, contract 5 and 6): the profile's friend button
 * state. Read once per athlete; each action shows its result at once and
 * rolls back with the server's message when the write fails; one write at a
 * time; Add friend is inert while a cooldown applies.
 */
import { act, renderHook } from "@testing-library/react-native";

jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
const mockToast = { error: jest.fn(), success: jest.fn(), info: jest.fn() };
jest.mock("@/components/ui", () => ({
  get toast() {
    return mockToast;
  },
}));
const mockNotify = jest.fn();
jest.mock("@/lib/invites/use-friend-ids", () => ({ notifyFriendsChanged: () => mockNotify() }));

const mockApi = {
  get: jest.fn(),
  send: jest.fn(),
  cancel: jest.fn(),
  accept: jest.fn(),
  decline: jest.fn(),
  remove: jest.fn(),
};
jest.mock("@jits/shared/api/friend-requests", () => ({
  ...jest.requireActual("@jits/shared/api/friend-requests"),
  getAthleteRelationship: (...a: unknown[]) => mockApi.get(...a),
  sendFriendRequest: (...a: unknown[]) => mockApi.send(...a),
  cancelFriendRequest: (...a: unknown[]) => mockApi.cancel(...a),
  acceptFriendRequest: (...a: unknown[]) => mockApi.accept(...a),
  declineFriendRequest: (...a: unknown[]) => mockApi.decline(...a),
}));
jest.mock("@jits/shared/api/friends", () => ({ removeFriend: (...a: unknown[]) => mockApi.remove(...a) }));

import { optimisticRelationship, UNFRIEND_FAILED, useRelationship } from "@/lib/athlete/use-relationship";
import type { Relationship } from "@jits/shared/api/friend-requests";

const rel = (over: Partial<Relationship> = {}): Relationship => ({ enabled: true, status: "none", requestId: null, canRequest: true, ...over });
const ok = <T,>(data: T) => ({ ok: true, data });
const fail = (message: string) => ({ ok: false, error: { code: "FRIEND_REQUEST_COOLDOWN", message } });

async function settle() {
  await act(async () => {
    for (let i = 0; i < 8; i++) await Promise.resolve();
  });
}

async function mounted(start: Relationship) {
  mockApi.get.mockResolvedValueOnce(ok(start));
  const hook = renderHook(() => useRelationship("rival"));
  await settle();
  return hook;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockApi.get.mockResolvedValue(ok(rel()));
});

describe("optimisticRelationship", () => {
  it.each([
    ["send", "none", "outgoing"],
    ["cancel", "outgoing", "none"],
    ["accept", "incoming", "friends"],
    ["decline", "incoming", "none"],
    ["unfriend", "friends", "none"],
  ] as const)("%s: %s -> %s", (action, from, to) => {
    expect(optimisticRelationship(rel({ status: from, requestId: "q" }), action).status).toBe(to);
  });
});

describe("useRelationship", () => {
  it("reads nothing with no athlete (your own profile, a block)", async () => {
    const { result } = renderHook(() => useRelationship(null));
    await settle();
    expect(result.current.relationship).toBeNull();
    expect(mockApi.get).not.toHaveBeenCalled();
  });

  it("a failed read reads as off (no button)", async () => {
    mockApi.get.mockResolvedValueOnce(fail("x"));
    const { result } = renderHook(() => useRelationship("rival"));
    await settle();
    expect(result.current.relationship?.enabled).toBe(false);
  });

  it("Add friend: Requested at once, kept when the server agrees", async () => {
    const { result } = await mounted(rel());
    let resolve!: (v: unknown) => void;
    mockApi.send.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    act(() => result.current.act("send"));
    expect(result.current.relationship?.status).toBe("outgoing");
    expect(result.current.busy).toBe(true);
    mockApi.get.mockResolvedValueOnce(ok(rel({ status: "outgoing", requestId: "q1", canRequest: true })));
    resolve(ok({ status: "requested", requestId: "q1" }));
    await settle();
    expect(mockApi.send).toHaveBeenCalledWith({}, "rival");
    expect(result.current.relationship).toMatchObject({ status: "outgoing", requestId: "q1" });
    expect(result.current.busy).toBe(false);
  });

  it("Add friend to someone who already asked: Friends (mutual auto-accept)", async () => {
    const { result } = await mounted(rel());
    mockApi.send.mockResolvedValueOnce(ok({ status: "friends", requestId: null }));
    mockApi.get.mockResolvedValueOnce(ok(rel({ status: "friends" })));
    act(() => result.current.act("send"));
    await settle();
    expect(result.current.relationship?.status).toBe("friends");
    expect(mockNotify).toHaveBeenCalled();
  });

  it("a refused Add friend rolls back and toasts the server's message", async () => {
    const { result } = await mounted(rel());
    mockApi.send.mockResolvedValueOnce(fail("You've sent a lot of requests today. Try again tomorrow."));
    act(() => result.current.act("send"));
    expect(result.current.relationship?.status).toBe("outgoing");
    await settle();
    expect(result.current.relationship?.status).toBe("none");
    expect(mockToast.error).toHaveBeenCalledWith("You've sent a lot of requests today. Try again tomorrow.");
  });

  it("Add friend does nothing while a request is not allowed", async () => {
    const { result } = await mounted(rel({ canRequest: false }));
    act(() => result.current.act("send"));
    await settle();
    expect(mockApi.send).not.toHaveBeenCalled();
    expect(result.current.relationship?.status).toBe("none");
  });

  it("Cancel request: none at once; a failure rolls back to Requested", async () => {
    const { result } = await mounted(rel({ status: "outgoing", requestId: "q1" }));
    mockApi.cancel.mockResolvedValueOnce(fail("This request is no longer open."));
    act(() => result.current.act("cancel"));
    expect(result.current.relationship?.status).toBe("none");
    await settle();
    expect(result.current.relationship).toMatchObject({ status: "outgoing", requestId: "q1" });
    expect(mockToast.error).toHaveBeenCalledWith("This request is no longer open.");
  });

  it("Accept: Friends, and the friend lists re-read", async () => {
    const { result } = await mounted(rel({ status: "incoming", requestId: "q2" }));
    mockApi.accept.mockResolvedValueOnce(ok({ status: "friends" }));
    mockApi.get.mockResolvedValueOnce(ok(rel({ status: "friends" })));
    act(() => result.current.act("accept"));
    expect(result.current.relationship?.status).toBe("friends");
    await settle();
    expect(mockApi.accept).toHaveBeenCalledWith({}, "rival");
    expect(result.current.relationship?.status).toBe("friends");
    expect(mockNotify).toHaveBeenCalledTimes(1);
  });

  it("Decline: none, never a block", async () => {
    const { result } = await mounted(rel({ status: "incoming", requestId: "q2" }));
    mockApi.decline.mockResolvedValueOnce(ok({ declined: true, blocked: false }));
    act(() => result.current.act("decline"));
    await settle();
    expect(mockApi.decline).toHaveBeenCalledWith({}, "rival");
    expect(result.current.relationship?.status).toBe("none");
  });

  it("Unfriend calls removeFriend; a failure rolls back with the unfriend copy", async () => {
    const { result } = await mounted(rel({ status: "friends" }));
    mockApi.remove.mockResolvedValueOnce({ ok: false, error: { hint: "unknown", message: "" } });
    act(() => result.current.act("unfriend"));
    expect(result.current.relationship?.status).toBe("none");
    await settle();
    expect(mockApi.remove).toHaveBeenCalledWith({}, "rival");
    expect(result.current.relationship?.status).toBe("friends");
    expect(mockToast.error).toHaveBeenCalledWith(UNFRIEND_FAILED);
    expect(mockNotify).not.toHaveBeenCalled();
  });

  it("Unfriend that lands: none, and the friend lists re-read", async () => {
    const { result } = await mounted(rel({ status: "friends" }));
    mockApi.remove.mockResolvedValueOnce({ ok: true, data: { removed: true } });
    act(() => result.current.act("unfriend"));
    await settle();
    expect(result.current.relationship?.status).toBe("none");
    expect(mockNotify).toHaveBeenCalledTimes(1);
  });

  it("one write at a time: a second tap while busy is ignored", async () => {
    const { result } = await mounted(rel({ status: "incoming", requestId: "q2" }));
    mockApi.accept.mockReturnValueOnce(new Promise(() => undefined));
    act(() => result.current.act("accept"));
    act(() => result.current.act("decline"));
    expect(mockApi.decline).not.toHaveBeenCalled();
  });

  it("a thrown write rolls back too", async () => {
    const { result } = await mounted(rel());
    mockApi.send.mockRejectedValueOnce(new Error("network"));
    act(() => result.current.act("send"));
    await settle();
    expect(result.current.relationship?.status).toBe("none");
    expect(mockToast.error).toHaveBeenCalledWith("Something went wrong.");
  });
});
