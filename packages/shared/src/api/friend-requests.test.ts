import { describe, it, expect, vi } from "vitest";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  declineFriendRequest,
  getAthleteRelationship,
  getFriendRequestNotificationsEnabled,
  getFriendRequests,
  parseFriendRequest,
  parseFriendRequests,
  parseRelationship,
  sendFriendRequest,
  setFriendRequestNotificationsEnabled,
} from "./friend-requests";

const A = "11111111-1111-4111-8111-111111111111";
const R = "22222222-2222-4222-8222-222222222222";

function rpcClient(result: { data: unknown; error: unknown }) {
  const rpc = vi.fn().mockResolvedValue(result);
  return { client: { rpc } as never, rpc };
}
function pgErr(hint: string) {
  return { code: "P0001", message: "db text", details: "", hint };
}
const MISSING = { code: "PGRST202", message: "Could not find the function", details: "", hint: "" };

const ROW = {
  request_id: R,
  athlete_id: A,
  display_name: "Dana Okafor",
  first_name: "Dana",
  last_name: "Okafor",
  profile_photo_url: "athletes/a/p.jpg",
  current_elo: 1234,
  gym_name: "Gracie Barra",
  created_at: "2026-12-18T10:00:00Z",
  expires_at: "2027-01-17T10:00:00Z",
};
const MAPPED = {
  requestId: R,
  athleteId: A,
  displayName: "Dana Okafor",
  firstName: "Dana",
  lastName: "Okafor",
  profilePhotoUrl: "athletes/a/p.jpg",
  currentElo: 1234,
  gymName: "Gracie Barra",
  createdAt: "2026-12-18T10:00:00Z",
  expiresAt: "2027-01-17T10:00:00Z",
};

describe("parseRelationship", () => {
  it("maps every key", () => {
    expect(parseRelationship({ enabled: true, status: "incoming", request_id: R, can_request: true })).toEqual({
      enabled: true,
      status: "incoming",
      requestId: R,
      canRequest: true,
    });
  });
  it("reads absent keys tolerantly", () => {
    expect(parseRelationship({ enabled: true })).toEqual({
      enabled: true,
      status: "none",
      requestId: null,
      canRequest: false,
    });
  });
  it("reads an unknown status as none", () => {
    expect(parseRelationship({ enabled: true, status: "frenemies" })?.status).toBe("none");
  });
  it.each(["self", "none", "outgoing", "incoming", "friends", "blocked"])("keeps status %s", (status) => {
    expect(parseRelationship({ enabled: true, status })?.status).toBe(status);
  });
  it("reads enabled false or absent as the disabled shape, ignoring other keys", () => {
    const off = { enabled: false, status: "none", requestId: null, canRequest: false };
    expect(parseRelationship({ enabled: false, status: "friends", can_request: true })).toEqual(off);
    expect(parseRelationship({ status: "friends" })).toEqual(off);
    // Flag off reads 'none' even for the caller's own id (the server still says 'self').
    expect(parseRelationship({ enabled: false, status: "self" })?.status).toBe("none");
  });
  it("returns null for a non-object", () => {
    expect(parseRelationship(null)).toBeNull();
    expect(parseRelationship([])).toBeNull();
  });
});

describe("parseFriendRequest(s)", () => {
  it("maps a full row", () => {
    expect(parseFriendRequest(ROW)).toEqual(MAPPED);
  });
  it("reads absent optional keys as null, 0 or empty", () => {
    expect(parseFriendRequest({ request_id: R, athlete_id: A })).toEqual({
      requestId: R,
      athleteId: A,
      displayName: "",
      firstName: null,
      lastName: null,
      profilePhotoUrl: null,
      currentElo: 0,
      gymName: null,
      createdAt: "",
      expiresAt: "",
    });
  });
  it("accepts a numeric-string elo", () => {
    expect(parseFriendRequest({ ...ROW, current_elo: "1500" })?.currentElo).toBe(1500);
  });
  it("drops a row without ids, never the list", () => {
    expect(parseFriendRequest({ ...ROW, request_id: null })).toBeNull();
    expect(parseFriendRequest({ ...ROW, athlete_id: "" })).toBeNull();
    expect(
      parseFriendRequests({ enabled: true, incoming: [ROW, { athlete_id: A }, "x"], outgoing: [ROW] }),
    ).toEqual({ enabled: true, incoming: [MAPPED], outgoing: [MAPPED] });
  });
  it("reads absent lists as empty", () => {
    expect(parseFriendRequests({ enabled: true })).toEqual({ enabled: true, incoming: [], outgoing: [] });
  });
  it("reads disabled as empty lists", () => {
    expect(parseFriendRequests({ enabled: false, incoming: [ROW] })).toEqual({
      enabled: false,
      incoming: [],
      outgoing: [],
    });
    expect(parseFriendRequests("nope")).toBeNull();
  });
});

describe("getAthleteRelationship", () => {
  it("calls get_athlete_relationship and maps the body", async () => {
    const { client, rpc } = rpcClient({ data: { enabled: true, status: "outgoing", request_id: R, can_request: false }, error: null });
    const res = await getAthleteRelationship(client, A);
    expect(rpc).toHaveBeenCalledWith("get_athlete_relationship", { p_athlete_id: A });
    expect(res).toEqual({ ok: true, data: { enabled: true, status: "outgoing", requestId: R, canRequest: false } });
  });
  it("reads a backend without the RPC as disabled, ok", async () => {
    const { client } = rpcClient({ data: null, error: MISSING });
    expect(await getAthleteRelationship(client, A)).toEqual({
      ok: true,
      data: { enabled: false, status: "none", requestId: null, canRequest: false },
    });
  });
  it("returns UNKNOWN for a malformed body and for a throw", async () => {
    const { client } = rpcClient({ data: 7, error: null });
    expect((await getAthleteRelationship(client, A)).ok).toBe(false);
    const throwing = { rpc: vi.fn().mockRejectedValue(new Error("offline")) } as never;
    expect(await getAthleteRelationship(throwing, A)).toEqual({
      ok: false,
      error: { code: "UNKNOWN", message: "offline" },
    });
  });
});

describe("getFriendRequests", () => {
  it("calls get_friend_requests with no args and maps both lists", async () => {
    const { client, rpc } = rpcClient({ data: { enabled: true, incoming: [ROW], outgoing: [] }, error: null });
    const res = await getFriendRequests(client);
    expect(rpc).toHaveBeenCalledWith("get_friend_requests", {});
    expect(res).toEqual({ ok: true, data: { enabled: true, incoming: [MAPPED], outgoing: [] } });
  });
  it("reads a backend without the RPC as disabled, ok", async () => {
    const { client } = rpcClient({ data: null, error: { ...MISSING, code: "42883" } });
    expect(await getFriendRequests(client)).toEqual({ ok: true, data: { enabled: false, incoming: [], outgoing: [] } });
  });
  it("maps a raised error", async () => {
    const { client } = rpcClient({ data: null, error: pgErr("friend_requests_disabled") });
    const res = await getFriendRequests(client);
    expect(res).toEqual({
      ok: false,
      error: expect.objectContaining({ code: "FRIEND_REQUESTS_DISABLED", message: "Friend requests aren't available yet." }),
    });
  });
});

describe("mutations", () => {
  it("sendFriendRequest: requested with its id", async () => {
    const { client, rpc } = rpcClient({ data: { status: "requested", request_id: R }, error: null });
    expect(await sendFriendRequest(client, A)).toEqual({ ok: true, data: { status: "requested", requestId: R } });
    expect(rpc).toHaveBeenCalledWith("send_friend_request", { p_athlete_id: A });
  });
  it("sendFriendRequest: mutual auto-accept reads as friends with no request id", async () => {
    const { client } = rpcClient({ data: { status: "friends", request_id: R }, error: null });
    expect(await sendFriendRequest(client, A)).toEqual({ ok: true, data: { status: "friends", requestId: null } });
  });
  it.each([
    ["null", null],
    ["a string", "requested"],
    ["an array", [{ status: "requested" }]],
    ["an object without status", { request_id: "r" }],
    ["an unknown status", { status: "pending", request_id: "r" }],
  ])("sendFriendRequest: %s body is MALFORMED, never a made-up success", async (_label, data) => {
    const { client } = rpcClient({ data, error: null });
    expect(await sendFriendRequest(client, A)).toEqual({ ok: false, error: { code: "UNKNOWN", message: "Unexpected response from the server." } });
  });
  it("cancelFriendRequest maps cancelled, absent is false", async () => {
    const { client, rpc } = rpcClient({ data: { cancelled: true }, error: null });
    expect(await cancelFriendRequest(client, A)).toEqual({ ok: true, data: { cancelled: true } });
    expect(rpc).toHaveBeenCalledWith("cancel_friend_request", { p_athlete_id: A });
    const { client: c2 } = rpcClient({ data: { cancelled: false }, error: null });
    expect(await cancelFriendRequest(c2, A)).toEqual({ ok: true, data: { cancelled: false } });
  });
  it.each([null, "ok", [], {}, { cancelled: "yes" }])("cancelFriendRequest: body %j is MALFORMED", async (data) => {
    const { client } = rpcClient({ data, error: null });
    expect(await cancelFriendRequest(client, A)).toEqual({ ok: false, error: { code: "UNKNOWN", message: "Unexpected response from the server." } });
  });
  it("acceptFriendRequest", async () => {
    const { client, rpc } = rpcClient({ data: { status: "friends" }, error: null });
    expect(await acceptFriendRequest(client, A)).toEqual({ ok: true, data: { status: "friends" } });
    expect(rpc).toHaveBeenCalledWith("accept_friend_request", { p_athlete_id: A });
  });
  it.each([null, 42, [], {}, { status: "requested" }])("acceptFriendRequest: body %j is MALFORMED", async (data) => {
    const { client } = rpcClient({ data, error: null });
    expect(await acceptFriendRequest(client, A)).toEqual({ ok: false, error: { code: "UNKNOWN", message: "Unexpected response from the server." } });
  });
  it("declineFriendRequest sends p_block only when blocking", async () => {
    const { client, rpc } = rpcClient({ data: { declined: true, blocked: false }, error: null });
    expect(await declineFriendRequest(client, A)).toEqual({ ok: true, data: { declined: true, blocked: false } });
    expect(rpc).toHaveBeenLastCalledWith("decline_friend_request", { p_athlete_id: A });
    await declineFriendRequest(client, A, { block: true });
    expect(rpc).toHaveBeenLastCalledWith("decline_friend_request", { p_athlete_id: A, p_block: true });
    const { client: c2 } = rpcClient({ data: { declined: false }, error: null });
    expect(await declineFriendRequest(c2, A)).toEqual({ ok: true, data: { declined: false, blocked: false } });
  });
  it.each([null, true, [], {}, { blocked: true }])("declineFriendRequest: body %j is MALFORMED", async (data) => {
    const { client } = rpcClient({ data, error: null });
    expect(await declineFriendRequest(client, A)).toEqual({ ok: false, error: { code: "UNKNOWN", message: "Unexpected response from the server." } });
  });
  it("a backend without the RPC is FRIEND_REQUESTS_DISABLED", async () => {
    const { client } = rpcClient({ data: null, error: MISSING });
    const res = await sendFriendRequest(client, A);
    expect(res).toEqual({ ok: false, error: { code: "FRIEND_REQUESTS_DISABLED", message: "Friend requests aren't available yet." } });
  });
  it("never throws", async () => {
    const throwing = { rpc: vi.fn().mockRejectedValue(new Error("offline")) } as never;
    expect(await acceptFriendRequest(throwing, A)).toEqual({ ok: false, error: { code: "UNKNOWN", message: "offline" } });
  });

  it.each([
    ["friend_requests_disabled", "FRIEND_REQUESTS_DISABLED", "Friend requests aren't available yet."],
    ["cannot_friend_self", "INVALID_ATHLETE", "You can't add yourself."],
    ["already_friends", "ALREADY_FRIENDS", "You're already friends."],
    ["friend_request_blocked", "BLOCKED", "You can't add this athlete."],
    ["friend_request_cooldown", "FRIEND_REQUEST_COOLDOWN", "You can't send a request right now."],
    ["friend_request_rate_limited", "FRIEND_REQUEST_RATE_LIMITED", "You've sent a lot of requests today. Try again tomorrow."],
    ["friend_request_not_found", "FRIEND_REQUEST_NOT_FOUND", "This request is no longer open."],
    ["cannot_block_self", "INVALID_ATHLETE", "You can't add yourself."],
    ["not_authenticated", "UNKNOWN", "Please sign in again."],
    ["athlete_not_found", "ATHLETE_NOT_FOUND", undefined],
  ])("maps hint %s to %s", async (hint, code, message) => {
    const { client } = rpcClient({ data: null, error: pgErr(hint) });
    const res = await sendFriendRequest(client, A);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error.code).toBe(code);
    if (message) expect(res.error.message).toBe(message);
  });
});

describe("cannot_block_self friend copy is local to the friend mutations", () => {
  it("decline and block on yourself reads the friend copy", async () => {
    const { client } = rpcClient({ data: null, error: pgErr("cannot_block_self") });
    const res = await declineFriendRequest(client, A, { block: true });
    expect(res).toMatchObject({ ok: false, error: { code: "INVALID_ATHLETE", message: "You can't add yourself." } });
    if (!res.ok) expect(res.error.raw).toBeDefined();
  });
  it("only a P0001 business error gets the local copy", async () => {
    const { client } = rpcClient({ data: null, error: { code: "XX000", message: "db text", details: "", hint: "cannot_block_self" } });
    const res = await declineFriendRequest(client, A, { block: true });
    expect(res).toMatchObject({ ok: false, error: { code: "UNKNOWN", message: "db text" } });
  });
  it("other hints still use the global table", async () => {
    const { client } = rpcClient({ data: null, error: pgErr("friend_request_not_found") });
    const res = await declineFriendRequest(client, A);
    expect(res).toMatchObject({ ok: false, error: { code: "FRIEND_REQUEST_NOT_FOUND", message: "This request is no longer open." } });
  });
});

describe("friend request push preference", () => {
  function prefsClient(result: { data: unknown; error: unknown }) {
    const maybeSingle = vi.fn().mockResolvedValue(result);
    const select = vi.fn(() => ({ maybeSingle }));
    const upsert = vi.fn().mockResolvedValue({ error: result.error });
    const from = vi.fn(() => ({ select, upsert }));
    return { client: { from } as never, from, select, upsert };
  }

  it("reads enable_friend_requests", async () => {
    const { client, from, select } = prefsClient({ data: { enable_friend_requests: false }, error: null });
    expect(await getFriendRequestNotificationsEnabled(client)).toBe(false);
    expect(from).toHaveBeenCalledWith("notification_preferences");
    expect(select).toHaveBeenCalledWith("enable_friend_requests");
  });
  it("reads an absent row, an absent column, an error or a throw as on", async () => {
    expect(await getFriendRequestNotificationsEnabled(prefsClient({ data: null, error: null }).client)).toBe(true);
    expect(await getFriendRequestNotificationsEnabled(prefsClient({ data: {}, error: null }).client)).toBe(true);
    expect(
      await getFriendRequestNotificationsEnabled(prefsClient({ data: null, error: { code: "42703", message: "no col" } }).client),
    ).toBe(true);
    const throwing = { from: () => { throw new Error("x"); } } as never;
    expect(await getFriendRequestNotificationsEnabled(throwing)).toBe(true);
  });
  it("upserts on athlete_id", async () => {
    const { client, upsert } = prefsClient({ data: null, error: null });
    expect(await setFriendRequestNotificationsEnabled(client, A, false)).toEqual({ ok: true, data: undefined });
    expect(upsert).toHaveBeenCalledWith({ athlete_id: A, enable_friend_requests: false }, { onConflict: "athlete_id" });
  });
  it("maps an upsert error", async () => {
    const { client } = prefsClient({ data: null, error: { code: "42501", message: "rls", details: "", hint: "" } });
    const res = await setFriendRequestNotificationsEnabled(client, A, true);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("RLS_VIOLATION");
  });
});
