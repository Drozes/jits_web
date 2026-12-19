/**
 * The friend requests store (PFA Track 3, M-3): flag off hides everything,
 * optimistic accept / decline / cancel with rollback, a gone request stays
 * gone, the push signal re-reads, and another athlete starts empty.
 */
import { act, renderHook } from "@testing-library/react-native";

jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
const mockApi = {
  getFriendRequests: jest.fn(),
  acceptFriendRequest: jest.fn(),
  declineFriendRequest: jest.fn(),
  cancelFriendRequest: jest.fn(),
};
jest.mock("@jits/shared/api/friend-requests", () => ({
  ...jest.requireActual("@jits/shared/api/friend-requests"),
  getFriendRequests: (...a: unknown[]) => mockApi.getFriendRequests(...a),
  acceptFriendRequest: (...a: unknown[]) => mockApi.acceptFriendRequest(...a),
  declineFriendRequest: (...a: unknown[]) => mockApi.declineFriendRequest(...a),
  cancelFriendRequest: (...a: unknown[]) => mockApi.cancelFriendRequest(...a),
}));

import {
  __resetFriendRequestsForTests,
  acceptRequest,
  cancelRequest,
  declineRequest,
  friendRequestErrorMessage,
  useFriendRequests,
} from "@/lib/friends/use-friend-requests";
import { notifyFriendRequestsChanged, subscribeFriendRequestsChanged } from "@/lib/friends/friend-requests-signal";
import type { FriendRequest } from "@jits/shared/api/friend-requests";

function req(athleteId: string, createdAt = "2026-12-15T10:00:00Z"): FriendRequest {
  return {
    requestId: `r-${athleteId}`,
    athleteId,
    displayName: `Athlete ${athleteId}`,
    firstName: "Athlete",
    lastName: athleteId,
    profilePhotoUrl: null,
    currentElo: 1500,
    gymName: "Northside BJJ",
    createdAt,
    expiresAt: "2027-01-14T10:00:00Z",
  };
}

const ON = (incoming: FriendRequest[], outgoing: FriendRequest[] = []) => ({
  ok: true,
  data: { enabled: true, incoming, outgoing },
});
const FAIL = (code: string, message = "Nope.") => ({ ok: false, error: { code, message } });

async function mount(athleteId: string | null = "me") {
  const hook = renderHook(({ id }: { id: string | null }) => useFriendRequests(id), { initialProps: { id: athleteId } });
  await act(async () => {});
  return hook;
}

beforeEach(() => {
  jest.clearAllMocks();
  __resetFriendRequestsForTests();
  mockApi.getFriendRequests.mockResolvedValue(ON([req("a"), req("b", "2026-12-14T10:00:00Z")], [req("c")]));
});

it("reads the open requests for the athlete", async () => {
  const { result } = await mount();
  expect(mockApi.getFriendRequests).toHaveBeenCalledWith({ tag: "client" });
  expect(result.current.enabled).toBe(true);
  expect(result.current.loaded).toBe(true);
  expect(result.current.incoming.map((r) => r.athleteId)).toEqual(["a", "b"]);
  expect(result.current.outgoing.map((r) => r.athleteId)).toEqual(["c"]);
});

it("flag off: disabled and empty", async () => {
  mockApi.getFriendRequests.mockResolvedValue({ ok: true, data: { enabled: false, incoming: [req("a")], outgoing: [] } });
  const { result } = await mount();
  expect(result.current.enabled).toBe(false);
  expect(result.current.incoming).toEqual([]);
});

it("no athlete: nothing is read", async () => {
  const { result } = await mount(null);
  expect(mockApi.getFriendRequests).not.toHaveBeenCalled();
  expect(result.current.enabled).toBe(false);
});

it("a failed read keeps the UI hidden and flags the error", async () => {
  mockApi.getFriendRequests.mockResolvedValue(FAIL("UNKNOWN"));
  const { result } = await mount();
  expect(result.current.enabled).toBe(false);
  expect(result.current.error).toBe(true);
});

it("accept removes the row at once", async () => {
  let resolve: (v: unknown) => void = () => {};
  mockApi.acceptFriendRequest.mockReturnValue(new Promise((r) => (resolve = r)));
  const { result } = await mount();
  let done: Promise<unknown> = Promise.resolve();
  act(() => {
    done = acceptRequest("a");
  });
  expect(result.current.incoming.map((r) => r.athleteId)).toEqual(["b"]);
  await act(async () => {
    resolve({ ok: true, data: { status: "friends" } });
    await done;
  });
  expect(mockApi.acceptFriendRequest).toHaveBeenCalledWith({ tag: "client" }, "a");
  expect(result.current.incoming.map((r) => r.athleteId)).toEqual(["b"]);
});

it("a failed accept puts the row back in order", async () => {
  mockApi.acceptFriendRequest.mockResolvedValue(FAIL("UNKNOWN"));
  const { result } = await mount();
  let res: { ok: boolean } = { ok: true };
  await act(async () => {
    res = await acceptRequest("a");
  });
  expect(res.ok).toBe(false);
  expect(result.current.incoming.map((r) => r.athleteId)).toEqual(["a", "b"]);
});

it("a request that is gone stays gone and the list is re-read", async () => {
  mockApi.declineFriendRequest.mockResolvedValue(FAIL("FRIEND_REQUEST_NOT_FOUND"));
  const { result } = await mount();
  mockApi.getFriendRequests.mockResolvedValue(ON([req("b")], [req("c")]));
  await act(async () => {
    await declineRequest("a");
  });
  await act(async () => {});
  expect(mockApi.getFriendRequests).toHaveBeenCalledTimes(2);
  expect(result.current.incoming.map((r) => r.athleteId)).toEqual(["b"]);
});

it("decline passes the block choice", async () => {
  mockApi.declineFriendRequest.mockResolvedValue({ ok: true, data: { declined: true, blocked: true } });
  await mount();
  await act(async () => {
    await declineRequest("b", true);
  });
  expect(mockApi.declineFriendRequest).toHaveBeenCalledWith({ tag: "client" }, "b", { block: true });
});

it("cancel removes the outgoing row; a failure restores it", async () => {
  mockApi.cancelFriendRequest.mockResolvedValue(FAIL("UNKNOWN"));
  const { result } = await mount();
  await act(async () => {
    await cancelRequest("c");
  });
  expect(result.current.outgoing.map((r) => r.athleteId)).toEqual(["c"]);
  mockApi.cancelFriendRequest.mockResolvedValue({ ok: true, data: { cancelled: true } });
  await act(async () => {
    await cancelRequest("c");
  });
  expect(result.current.outgoing).toEqual([]);
});

it("a friend push signal re-reads the requests", async () => {
  const { result } = await mount();
  mockApi.getFriendRequests.mockResolvedValue(ON([req("z"), req("a")]));
  await act(async () => {
    notifyFriendRequestsChanged();
  });
  expect(result.current.incoming.map((r) => r.athleteId)).toEqual(["z", "a"]);
});

describe("the friend requests signal (a mounted profile re-reads its friend button)", () => {
  let signals = 0;
  let off: () => void = () => undefined;
  beforeEach(() => {
    signals = 0;
    off = subscribeFriendRequestsChanged(() => (signals += 1));
  });
  afterEach(() => off());

  it("accept, decline and cancel that land each raise it once, without a re-read of the store", async () => {
    mockApi.acceptFriendRequest.mockResolvedValue({ ok: true, data: { status: "friends" } });
    mockApi.declineFriendRequest.mockResolvedValue({ ok: true, data: { declined: true, blocked: true } });
    mockApi.cancelFriendRequest.mockResolvedValue({ ok: true, data: { cancelled: true } });
    const { result } = await mount();
    await act(async () => {
      await acceptRequest("a");
    });
    expect(signals).toBe(1);
    await act(async () => {
      await declineRequest("b", true);
    });
    expect(signals).toBe(2);
    await act(async () => {
      await cancelRequest("c");
    });
    expect(signals).toBe(3);
    // Its own raises do not re-read: only the mount read happened, and the rows stay gone.
    expect(mockApi.getFriendRequests).toHaveBeenCalledTimes(1);
    expect(result.current.incoming).toEqual([]);
    expect(result.current.outgoing).toEqual([]);
  });

  it("a failed mutation does not raise it", async () => {
    mockApi.acceptFriendRequest.mockResolvedValue(FAIL("UNKNOWN"));
    mockApi.declineFriendRequest.mockResolvedValue(FAIL("FRIEND_REQUEST_NOT_FOUND"));
    await mount();
    await act(async () => {
      await acceptRequest("a");
      await declineRequest("b");
    });
    expect(signals).toBe(0);
  });

  it("someone else's raise (the profile's friend button) still re-reads the store", async () => {
    mockApi.acceptFriendRequest.mockResolvedValue({ ok: true, data: { status: "friends" } });
    const { result } = await mount();
    await act(async () => {
      await acceptRequest("a");
    });
    mockApi.getFriendRequests.mockResolvedValue(ON([], [req("c")]));
    await act(async () => {
      notifyFriendRequestsChanged();
    });
    expect(mockApi.getFriendRequests).toHaveBeenCalledTimes(2);
    expect(result.current.incoming).toEqual([]);
  });
});

it("a slow read never overwrites a newer optimistic change", async () => {
  const { result } = await mount();
  let resolveRead: (v: unknown) => void = () => {};
  mockApi.getFriendRequests.mockReturnValue(new Promise((r) => (resolveRead = r)));
  mockApi.acceptFriendRequest.mockResolvedValue({ ok: true, data: { status: "friends" } });
  act(() => {
    void result.current.refresh();
  });
  await act(async () => {
    await acceptRequest("a");
  });
  await act(async () => {
    resolveRead(ON([req("a"), req("b")]));
  });
  expect(result.current.incoming.map((r) => r.athleteId)).toEqual(["b"]);
});

describe("a refresh issued after the optimistic change (the flicker race)", () => {
  it("returning pre-mutation rows does not bring the row back while the mutation is in flight", async () => {
    const { result } = await mount();
    let resolveAccept: (v: unknown) => void = () => {};
    mockApi.acceptFriendRequest.mockReturnValue(new Promise((r) => (resolveAccept = r)));
    let done: Promise<unknown> = Promise.resolve();
    act(() => {
      done = acceptRequest("a");
    });
    // The read starts AFTER the patch and lands before the server applied the accept.
    mockApi.getFriendRequests.mockResolvedValue(ON([req("a"), req("b")], [req("c")]));
    await act(async () => {
      await result.current.refresh();
    });
    expect(result.current.incoming.map((r) => r.athleteId)).toEqual(["b"]);
    // The server has applied the accept: the re-read on release sees that.
    mockApi.getFriendRequests.mockResolvedValue(ON([req("b")], [req("c")]));
    await act(async () => {
      resolveAccept({ ok: true, data: { status: "friends" } });
      await done;
    });
    expect(result.current.incoming.map((r) => r.athleteId)).toEqual(["b"]);
    // Settled: the filter lifts, so a later read is taken as is.
    mockApi.getFriendRequests.mockResolvedValue(ON([req("a"), req("b")]));
    await act(async () => {
      await result.current.refresh();
    });
    expect(result.current.incoming.map((r) => r.athleteId)).toEqual(["a", "b"]);
  });

  it("filters the outgoing side too (cancel), and a failure still restores the row", async () => {
    const { result } = await mount();
    let resolveCancel: (v: unknown) => void = () => {};
    mockApi.cancelFriendRequest.mockReturnValue(new Promise((r) => (resolveCancel = r)));
    let done: Promise<unknown> = Promise.resolve();
    act(() => {
      done = cancelRequest("c");
    });
    await act(async () => {
      await result.current.refresh();
    });
    expect(result.current.outgoing).toEqual([]);
    expect(result.current.incoming.map((r) => r.athleteId)).toEqual(["a", "b"]);
    await act(async () => {
      resolveCancel(FAIL("UNKNOWN"));
      await done;
    });
    expect(result.current.outgoing.map((r) => r.athleteId)).toEqual(["c"]);
  });

  it("a push signal read during the mutation is filtered the same way", async () => {
    const { result } = await mount();
    let resolveDecline: (v: unknown) => void = () => {};
    mockApi.declineFriendRequest.mockReturnValue(new Promise((r) => (resolveDecline = r)));
    let done: Promise<unknown> = Promise.resolve();
    act(() => {
      done = declineRequest("b");
    });
    mockApi.getFriendRequests.mockResolvedValue(ON([req("z"), req("a"), req("b")]));
    await act(async () => {
      notifyFriendRequestsChanged();
    });
    expect(result.current.incoming.map((r) => r.athleteId)).toEqual(["z", "a"]);
    mockApi.getFriendRequests.mockResolvedValue(ON([req("z"), req("a")]));
    await act(async () => {
      resolveDecline({ ok: true, data: { declined: true, blocked: false } });
      await done;
    });
    expect(result.current.incoming.map((r) => r.athleteId)).toEqual(["z", "a"]);
  });
});

describe("a read that answers after the mutation settled (the release race)", () => {
  it("is dropped, and exactly one fresh read is issued on release", async () => {
    const { result } = await mount();
    let resolveAccept: (v: unknown) => void = () => {};
    mockApi.acceptFriendRequest.mockReturnValue(new Promise((r) => (resolveAccept = r)));
    let done: Promise<unknown> = Promise.resolve();
    act(() => {
      done = acceptRequest("a");
    });
    // A read starts while the accept is in flight and answers from before it.
    let resolveStale: (v: unknown) => void = () => {};
    mockApi.getFriendRequests.mockReturnValueOnce(new Promise((r) => (resolveStale = r)));
    let stale: Promise<void> = Promise.resolve();
    act(() => {
      stale = result.current.refresh();
    });
    // The accept lands first; the fresh read after it sees the server's truth.
    mockApi.getFriendRequests.mockResolvedValue(ON([req("b")], [req("c")]));
    const callsBefore = mockApi.getFriendRequests.mock.calls.length;
    await act(async () => {
      resolveAccept({ ok: true, data: { status: "friends" } });
      await done;
    });
    expect(mockApi.getFriendRequests.mock.calls.length).toBe(callsBefore + 1);
    // Now the stale read answers, listing "a" again: it must not bring it back.
    await act(async () => {
      resolveStale(ON([req("a"), req("b")], [req("c")]));
      await stale;
    });
    expect(result.current.incoming.map((r) => r.athleteId)).toEqual(["b"]);
    await act(async () => {});
    expect(result.current.incoming.map((r) => r.athleteId)).toEqual(["b"]);
    expect(mockApi.getFriendRequests.mock.calls.length).toBe(callsBefore + 1);
  });

  it("a mutation with no read during it issues no extra read", async () => {
    const { result } = await mount();
    mockApi.acceptFriendRequest.mockResolvedValue({ ok: true, data: { status: "friends" } });
    const callsBefore = mockApi.getFriendRequests.mock.calls.length;
    await act(async () => {
      await acceptRequest("a");
    });
    await act(async () => {});
    expect(mockApi.getFriendRequests.mock.calls.length).toBe(callsBefore);
    expect(result.current.incoming.map((r) => r.athleteId)).toEqual(["b"]);
  });

  it("a gone request that also had a read during it is re-read once, not twice", async () => {
    const { result } = await mount();
    let resolveDecline: (v: unknown) => void = () => {};
    mockApi.declineFriendRequest.mockReturnValue(new Promise((r) => (resolveDecline = r)));
    let done: Promise<unknown> = Promise.resolve();
    act(() => {
      done = declineRequest("a");
    });
    await act(async () => {
      await result.current.refresh();
    });
    mockApi.getFriendRequests.mockResolvedValue(ON([req("b")], [req("c")]));
    const callsBefore = mockApi.getFriendRequests.mock.calls.length;
    await act(async () => {
      resolveDecline(FAIL("FRIEND_REQUEST_NOT_FOUND"));
      await done;
    });
    await act(async () => {});
    expect(mockApi.getFriendRequests.mock.calls.length).toBe(callsBefore + 1);
    expect(result.current.incoming.map((r) => r.athleteId)).toEqual(["b"]);
  });
});

it("another athlete starts from an empty store", async () => {
  const hook = await mount("me");
  let resolveRead: (v: unknown) => void = () => {};
  mockApi.getFriendRequests.mockReturnValue(new Promise((r) => (resolveRead = r)));
  hook.rerender({ id: "other" });
  expect(hook.result.current.loaded).toBe(false);
  expect(hook.result.current.incoming).toEqual([]);
  await act(async () => {
    resolveRead(ON([req("q")]));
  });
  expect(hook.result.current.incoming.map((r) => r.athleteId)).toEqual(["q"]);
});

it("a mutation that settles after another athlete signed in does not re-read for the old one", async () => {
  const hook = await mount("me");
  let settle: (v: unknown) => void = () => {};
  mockApi.declineFriendRequest.mockReturnValue(new Promise((r) => (settle = r)));
  let pendingDecline: Promise<unknown> = Promise.resolve();
  act(() => {
    pendingDecline = declineRequest("a");
  });
  // Another athlete signs in while the decline is in flight.
  mockApi.getFriendRequests.mockResolvedValue(ON([req("q")]));
  hook.rerender({ id: "other" });
  await act(async () => {});
  expect(hook.result.current.incoming.map((r) => r.athleteId)).toEqual(["q"]);
  const callsBefore = mockApi.getFriendRequests.mock.calls.length;
  // The old athlete's decline lands as gone (which would otherwise re-read).
  mockApi.getFriendRequests.mockResolvedValue(ON([req("a")]));
  await act(async () => {
    settle(FAIL("FRIEND_REQUEST_NOT_FOUND"));
    await pendingDecline;
  });
  await act(async () => {});
  expect(mockApi.getFriendRequests.mock.calls.length).toBe(callsBefore);
  expect(hook.result.current.loaded).toBe(true);
  expect(hook.result.current.incoming.map((r) => r.athleteId)).toEqual(["q"]);
});

it("error copy: the server message, else a plain fallback", () => {
  expect(friendRequestErrorMessage({ code: "X", message: "You can't send more today." } as never)).toBe(
    "You can't send more today.",
  );
  expect(friendRequestErrorMessage({ code: "X", message: "" } as never)).toBe("Something went wrong. Try again.");
  expect(friendRequestErrorMessage(null)).toBe("Something went wrong. Try again.");
});
