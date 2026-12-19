/**
 * useRelationship (PFA M-1, contract 5 and 6): the profile's friend button
 * state. Read once per athlete; each action shows its result at once and
 * rolls back with the server's message when the write fails; one write at a
 * time; Add friend is inert while a cooldown applies; a stale read never
 * lands over a newer write; focus and foreground re-read; Decline and block;
 * the friend requests signal both ways (a write raises it, someone else's
 * raise re-reads, the hook's own raise does not).
 */
import { act, renderHook } from "@testing-library/react-native";

const mockFocus: (() => void)[] = [];
jest.mock("expo-router", () => ({
  useFocusEffect: (cb: () => void) => {
    const R = require("react");
    R.useEffect(() => {
      mockFocus.push(cb);
      cb();
    }, [cb]);
  },
}));
let mockForeground: (() => void) | null = null;
jest.mock("@/lib/highlight/highlight-store", () => ({
  useForegroundEffect: (cb: () => void) => {
    mockForeground = cb;
  },
}));
const mockRefreshBlocks = jest.fn(() => Promise.resolve(true));
const mockNoteBlocked = jest.fn();
jest.mock("@/lib/moderation/block-store", () => ({
  refreshBlocks: () => mockRefreshBlocks(),
  noteBlocked: (...a: unknown[]) => mockNoteBlocked(...a),
}));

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
import { notifyFriendRequestsChanged, subscribeFriendRequestsChanged } from "@/lib/friends/friend-requests-signal";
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
  mockFocus.length = 0;
  mockForeground = null;
  mockApi.get.mockResolvedValue(ok(rel()));
});

describe("optimisticRelationship", () => {
  it.each([
    ["send", "none", "outgoing"],
    ["cancel", "outgoing", "none"],
    ["accept", "incoming", "friends"],
    ["decline", "incoming", "none"],
    ["unfriend", "friends", "none"],
    ["decline_block", "incoming", "blocked"],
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
    expect(mockApi.decline).toHaveBeenCalledWith({}, "rival", undefined);
    expect(result.current.relationship?.status).toBe("none");
    expect(mockRefreshBlocks).not.toHaveBeenCalled();
    expect(mockNoteBlocked).not.toHaveBeenCalled();
  });

  it("Decline and block: declines with a block, hides the button (blocked), tells the block store, toasts", async () => {
    mockApi.get.mockResolvedValueOnce(ok(rel({ status: "incoming", requestId: "q2" })));
    const { result } = renderHook(() => useRelationship("rival", "Tristan"));
    await settle();
    mockApi.decline.mockResolvedValueOnce(ok({ declined: true, blocked: true }));
    mockApi.get.mockResolvedValueOnce(ok(rel({ status: "blocked", canRequest: false })));
    act(() => result.current.act("decline_block"));
    expect(result.current.relationship?.status).toBe("blocked");
    await settle();
    expect(mockApi.decline).toHaveBeenCalledWith({}, "rival", { block: true });
    expect(result.current.relationship?.status).toBe("blocked");
    expect(mockRefreshBlocks).toHaveBeenCalledTimes(1);
    // The block store learns of the block at once, before the re-read (which may fail).
    expect(mockNoteBlocked).toHaveBeenCalledWith("rival", "Tristan");
    expect(mockNoteBlocked.mock.invocationCallOrder[0]).toBeLessThan(mockRefreshBlocks.mock.invocationCallOrder[0]);
    expect(mockNotify).toHaveBeenCalled();
    expect(mockToast.success).toHaveBeenCalledWith("You blocked Tristan.");
  });

  it("Decline and block that fails rolls back to the request with the server's message", async () => {
    const { result } = await mounted(rel({ status: "incoming", requestId: "q2" }));
    mockApi.decline.mockResolvedValueOnce(fail("This request is no longer open."));
    act(() => result.current.act("decline_block"));
    await settle();
    expect(result.current.relationship).toMatchObject({ status: "incoming", requestId: "q2" });
    expect(mockToast.error).toHaveBeenCalledWith("This request is no longer open.");
    expect(mockRefreshBlocks).not.toHaveBeenCalled();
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

  it("a stale settle read never lands over a newer write (two writes, reads settling out of order)", async () => {
    const { result } = await mounted(rel());
    // Write 1: send. Its settle read (r1) hangs.
    let r1!: (v: unknown) => void;
    mockApi.send.mockResolvedValueOnce(ok({ status: "requested", requestId: "q1" }));
    mockApi.get.mockReturnValueOnce(new Promise((r) => (r1 = r)));
    act(() => result.current.act("send"));
    await settle();
    expect(result.current.relationship?.status).toBe("outgoing");
    // Write 2: cancel. Its settle read (r2) hangs too.
    let r2!: (v: unknown) => void;
    mockApi.cancel.mockResolvedValueOnce(ok({ cancelled: true }));
    mockApi.get.mockReturnValueOnce(new Promise((r) => (r2 = r)));
    act(() => result.current.act("cancel"));
    await settle();
    expect(result.current.relationship?.status).toBe("none");
    // r2 (the newest) lands first, then r1 (from before the cancel) lands late.
    r2(ok(rel({ status: "none" })));
    await settle();
    r1(ok(rel({ status: "outgoing", requestId: "q1" })));
    await settle();
    expect(result.current.relationship?.status).toBe("none");
  });

  it("a stale settle read is dropped even when it lands before the newer write's read", async () => {
    const { result } = await mounted(rel());
    let r1!: (v: unknown) => void;
    mockApi.send.mockResolvedValueOnce(ok({ status: "requested", requestId: "q1" }));
    mockApi.get.mockReturnValueOnce(new Promise((r) => (r1 = r)));
    act(() => result.current.act("send"));
    await settle();
    let w2!: (v: unknown) => void;
    mockApi.cancel.mockReturnValueOnce(new Promise((r) => (w2 = r)));
    act(() => result.current.act("cancel"));
    // r1 lands while the cancel is in flight, then after it: both times stale.
    r1(ok(rel({ status: "outgoing", requestId: "q1" })));
    await settle();
    expect(result.current.relationship?.status).toBe("none");
    mockApi.get.mockResolvedValueOnce(ok(rel({ status: "none" })));
    w2(ok({ cancelled: true }));
    await settle();
    expect(result.current.relationship?.status).toBe("none");
  });

  it("a focus read begun before a write is dropped when it lands after the write", async () => {
    const { result } = await mounted(rel({ status: "incoming", requestId: "q2" }));
    let stale!: (v: unknown) => void;
    mockApi.get.mockReturnValueOnce(new Promise((r) => (stale = r)));
    act(() => mockFocus[mockFocus.length - 1]());
    mockApi.accept.mockResolvedValueOnce(ok({ status: "friends" }));
    mockApi.get.mockResolvedValueOnce(ok(rel({ status: "friends" })));
    act(() => result.current.act("accept"));
    await settle();
    expect(result.current.relationship?.status).toBe("friends");
    stale(ok(rel({ status: "incoming", requestId: "q2" })));
    await settle();
    expect(result.current.relationship?.status).toBe("friends");
  });

  it("re-reads on focus and on foreground (the athlete may have answered meanwhile)", async () => {
    const { result } = await mounted(rel({ status: "outgoing", requestId: "q1" }));
    expect(mockApi.get).toHaveBeenCalledTimes(1);
    mockApi.get.mockResolvedValueOnce(ok(rel({ status: "friends" })));
    act(() => mockFocus[mockFocus.length - 1]());
    await settle();
    expect(mockApi.get).toHaveBeenCalledTimes(2);
    expect(result.current.relationship?.status).toBe("friends");
    mockApi.get.mockResolvedValueOnce(ok(rel({ status: "none" })));
    act(() => mockForeground?.());
    await settle();
    expect(mockApi.get).toHaveBeenCalledTimes(3);
    expect(result.current.relationship?.status).toBe("none");
  });

  it("no focus re-read while a write is in flight, nor before the first read", async () => {
    let first!: (v: unknown) => void;
    mockApi.get.mockReturnValueOnce(new Promise((r) => (first = r)));
    const { result } = renderHook(() => useRelationship("rival"));
    act(() => mockFocus[mockFocus.length - 1]());
    expect(mockApi.get).toHaveBeenCalledTimes(1);
    first(ok(rel()));
    await settle();
    mockApi.send.mockReturnValueOnce(new Promise(() => undefined));
    act(() => result.current.act("send"));
    act(() => mockFocus[mockFocus.length - 1]());
    expect(mockApi.get).toHaveBeenCalledTimes(1);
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

describe("useRelationship and the friend requests signal", () => {
  let signals = 0;
  let off: () => void = () => undefined;
  beforeEach(() => {
    signals = 0;
    off = subscribeFriendRequestsChanged(() => (signals += 1));
  });
  afterEach(() => off());

  it.each([
    ["send", rel(), "send", ok({ status: "requested", requestId: "q1" })],
    ["cancel", rel({ status: "outgoing", requestId: "q1" }), "cancel", ok({ cancelled: true })],
    ["accept", rel({ status: "incoming", requestId: "q2" }), "accept", ok({ status: "friends" })],
    ["decline", rel({ status: "incoming", requestId: "q2" }), "decline", ok({ declined: true, blocked: false })],
    ["decline_block", rel({ status: "incoming", requestId: "q2" }), "decline", ok({ declined: true, blocked: true })],
    ["unfriend", rel({ status: "friends" }), "remove", { ok: true, data: { removed: true } }],
  ] as const)("a %s that lands raises the signal once (bell, badge, Friends screen re-read)", async (action, start, api, res) => {
    const { result } = await mounted(start);
    mockApi[api].mockResolvedValueOnce(res);
    act(() => result.current.act(action));
    expect(signals).toBe(0);
    await settle();
    expect(signals).toBe(1);
  });

  it("a failed write does not raise the signal", async () => {
    const { result } = await mounted(rel({ status: "incoming", requestId: "q2" }));
    mockApi.accept.mockResolvedValueOnce(fail("This request is no longer open."));
    act(() => result.current.act("accept"));
    await settle();
    expect(signals).toBe(0);
  });

  it("its own raise does not re-read (the settle read covers it)", async () => {
    const { result } = await mounted(rel({ status: "incoming", requestId: "q2" }));
    mockApi.accept.mockResolvedValueOnce(ok({ status: "friends" }));
    mockApi.get.mockResolvedValueOnce(ok(rel({ status: "friends" })));
    act(() => result.current.act("accept"));
    await settle();
    expect(signals).toBe(1);
    // The first read plus the write's own settle read, nothing more.
    expect(mockApi.get).toHaveBeenCalledTimes(2);
    expect(result.current.relationship?.status).toBe("friends");
  });

  it("someone else's raise re-reads: the Friends screen accepted this athlete while the profile is mounted", async () => {
    const { result } = await mounted(rel({ status: "incoming", requestId: "q2" }));
    expect(mockApi.get).toHaveBeenCalledTimes(1);
    mockApi.get.mockResolvedValueOnce(ok(rel({ status: "friends" })));
    act(() => notifyFriendRequestsChanged());
    await settle();
    expect(mockApi.get).toHaveBeenCalledTimes(2);
    expect(result.current.relationship?.status).toBe("friends");
  });

  it("an outside raise after its own write still re-reads", async () => {
    const { result } = await mounted(rel({ status: "outgoing", requestId: "q1" }));
    mockApi.cancel.mockResolvedValueOnce(ok({ cancelled: true }));
    act(() => result.current.act("cancel"));
    await settle();
    expect(mockApi.get).toHaveBeenCalledTimes(2);
    mockApi.get.mockResolvedValueOnce(ok(rel({ status: "incoming", requestId: "q9" })));
    act(() => notifyFriendRequestsChanged());
    await settle();
    expect(mockApi.get).toHaveBeenCalledTimes(3);
    expect(result.current.relationship).toMatchObject({ status: "incoming", requestId: "q9" });
  });

  it("an outside raise while its own write is in flight is ignored (the write's settle read follows)", async () => {
    const { result } = await mounted(rel());
    mockApi.send.mockReturnValueOnce(new Promise(() => undefined));
    act(() => result.current.act("send"));
    act(() => notifyFriendRequestsChanged());
    await settle();
    expect(mockApi.get).toHaveBeenCalledTimes(1);
    expect(result.current.relationship?.status).toBe("outgoing");
  });

  it("no re-read before the first read, on your own profile, or after unmount", async () => {
    mockApi.get.mockReturnValueOnce(new Promise(() => undefined));
    const pending = renderHook(() => useRelationship("rival"));
    act(() => notifyFriendRequestsChanged());
    expect(mockApi.get).toHaveBeenCalledTimes(1);
    pending.unmount();

    renderHook(() => useRelationship(null));
    act(() => notifyFriendRequestsChanged());
    expect(mockApi.get).toHaveBeenCalledTimes(1);

    const { unmount } = await mounted(rel());
    expect(mockApi.get).toHaveBeenCalledTimes(2);
    unmount();
    act(() => notifyFriendRequestsChanged());
    await settle();
    expect(mockApi.get).toHaveBeenCalledTimes(2);
  });
});
