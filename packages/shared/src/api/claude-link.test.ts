import { describe, it, expect, vi } from "vitest";
import {
  approveStaffLink,
  denyStaffLink,
  getStaffLinkStatus,
  lookupStaffLink,
  revokeAllStaffLinks,
  revokeStaffLink,
} from "./claude-link";
import * as barrel from "./index";

/** A fake client that answers every RPC with the given result (contracts 15.5). */
function rpcClient(result: { data: unknown; error: unknown }) {
  const rpc = vi.fn().mockResolvedValue(result);
  return { client: { rpc } as never, rpc };
}
const answers = (data: unknown) => rpcClient({ data, error: null });

const D1 = "00000000-0000-4000-8000-0000000000d1";
const E1 = "00000000-0000-4000-8000-0000000000e1";

const MAC = {
  link_id: D1,
  name: "Test Mac",
  os: "mac",
  connected_at: "2026-12-24T12:00:00+00:00",
  last_used_at: null,
  expires_at: "2027-03-24T12:00:00+00:00",
  mine: true,
  owner_name: null,
};
const REQUEST = {
  request_id: E1,
  name: "Test Mac",
  os: "mac",
  started_seconds_ago: 30,
  expires_in_seconds: 570,
  same_name_connected_at: null,
  scopes: ["data.read", "highlight.read", "audit.read", "footage.download"],
  link_expires_at: "2027-03-24T12:00:00+00:00",
};

const CALLS = [
  ["status", (c: never) => getStaffLinkStatus(c)],
  ["lookup", (c: never) => lookupStaffLink(c, "ABCD1234")],
  ["approve", (c: never) => approveStaffLink(c, E1)],
  ["deny", (c: never) => denyStaffLink(c, E1, false)],
  ["revoke", (c: never) => revokeStaffLink(c, D1)],
  ["revokeAll", (c: never) => revokeAllStaffLinks(c)],
] as const;

describe("claude-link wrappers", () => {
  it("are exported from the api barrel", () => {
    expect(barrel.getStaffLinkStatus).toBe(getStaffLinkStatus);
    expect(barrel.approveStaffLink).toBe(approveStaffLink);
  });

  it("status: not staff", async () => {
    const { client, rpc } = answers({ staff: false });
    expect(await getStaffLinkStatus(client)).toEqual({ ok: true, data: { staff: false } });
    expect(rpc).toHaveBeenCalledWith("staff_link_status");
  });

  it("status: staff with computers and a blocker", async () => {
    const { client } = answers({ staff: true, blocker: "sign_in_method", computers: [MAC] });
    expect(await getStaffLinkStatus(client)).toEqual({
      ok: true,
      data: { staff: true, blocker: "sign_in_method", computers: [MAC] },
    });
  });

  it("status: an unknown blocker still blocks, and junk rows are dropped", async () => {
    const { client } = answers({ staff: true, blocker: "something_new", computers: [null, {}, MAC] });
    expect(await getStaffLinkStatus(client)).toEqual({
      ok: true,
      data: { staff: true, blocker: "not_allowed", computers: [MAC] },
    });
  });

  it.each([[null], [[]], [{}], [{ staff: "true", computers: [] }], [{ staff: true }]])(
    "status: %j is an unexpected answer, never staff",
    async (data) => {
      const res = await getStaffLinkStatus(answers(data).client);
      expect(res.ok).toBe(false);
      expect(!res.ok && res.error.code).toBe("UNKNOWN");
    },
  );

  it("lookup sends the typed code as p_code and returns the request", async () => {
    const { client, rpc } = answers({ ok: true, request: REQUEST });
    expect(await lookupStaffLink(client, "ABCD1234")).toEqual({ ok: true, data: REQUEST });
    expect(rpc).toHaveBeenCalledWith("staff_link_lookup", { p_code: "ABCD1234" });
  });

  it.each(["request_id", "name", "scopes", "link_expires_at", "started_seconds_ago", "expires_in_seconds"])(
    "lookup without %s cannot be approved",
    async (key) => {
      const res = await lookupStaffLink(answers({ ok: true, request: { ...REQUEST, [key]: undefined } }).client, "A");
      expect(!res.ok && res.error.code).toBe("UNKNOWN");
    },
  );

  it("approve sends confirm version 1 and returns the computer", async () => {
    const { client, rpc } = answers({ ok: true, computer: MAC });
    expect(await approveStaffLink(client, E1)).toEqual({ ok: true, data: MAC });
    expect(rpc).toHaveBeenCalledWith("staff_link_approve", { p_request_id: E1, p_confirm_version: 1 });
  });

  it("approve is not a success without a computer", async () => {
    for (const data of [{ ok: true }, { computer: MAC }, {}]) {
      expect((await approveStaffLink(answers(data).client, E1)).ok).toBe(false);
    }
  });

  it("deny, revoke and revoke all send their arguments", async () => {
    const deny = answers({ ok: true });
    expect(await denyStaffLink(deny.client, E1, true)).toEqual({ ok: true, data: null });
    expect(deny.rpc).toHaveBeenCalledWith("staff_link_deny", { p_request_id: E1, p_not_me: true });
    const revoke = answers({ ok: true });
    expect(await revokeStaffLink(revoke.client, D1)).toEqual({ ok: true, data: null });
    expect(revoke.rpc).toHaveBeenCalledWith("staff_link_revoke", { p_link_id: D1 });
    const all = answers({ ok: true, count: 2 });
    expect(await revokeAllStaffLinks(all.client)).toEqual({ ok: true, data: 2 });
    expect(all.rpc).toHaveBeenCalledWith("staff_link_revoke_all");
  });

  it.each([
    ["not_allowed", "STAFF_LINK_NOT_ALLOWED"],
    ["sign_in_method", "STAFF_LINK_SIGN_IN_METHOD"],
    ["account_check", "STAFF_LINK_ACCOUNT_CHECK"],
    ["locked", "STAFF_LINK_LOCKED"],
    ["code_not_valid", "STAFF_LINK_CODE_NOT_VALID"],
    ["computer_gone", "STAFF_LINK_COMPUTER_GONE"],
    ["linking_off", "STAFF_LINK_OFF"],
    ["alerts_not_ready", "STAFF_LINK_ALERTS_NOT_READY"],
    ["too_many", "STAFF_LINK_TOO_MANY"],
    ["update_app", "STAFF_LINK_UPDATE_APP"],
    ["request_gone", "STAFF_LINK_REQUEST_GONE"],
    ["brand_new", "UNKNOWN"],
  ])("refusal %s maps to %s with the payload in raw", async (reason, code) => {
    const payload = { ok: false, reason, retry_in_seconds: 420 };
    const res = await lookupStaffLink(answers(payload).client, "A");
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.error.code).toBe(code);
    expect(res.error.raw).toEqual(payload);
  });

  describe.each(CALLS)("%s", (_name, run) => {
    it.each([
      ["PGRST202", "RPC_MISSING"],
      ["42883", "RPC_MISSING"],
      ["", "STAFF_LINK_OFFLINE"],
      ["42501", "UNKNOWN"],
      [undefined, "UNKNOWN"],
    ])("error code %j is %s", async (code, expected) => {
      const res = await run(rpcClient({ data: null, error: { code, message: "m" } }).client);
      expect(!res.ok && res.error.code).toBe(expected);
    });

    it("never throws", async () => {
      const client = { rpc: vi.fn().mockRejectedValue(new Error("boom")) } as never;
      const res = await run(client);
      expect(!res.ok && res.error.code).toBe("UNKNOWN");
    });

    it("reads a refusal as an error, never a success", async () => {
      const res = await run(answers({ ok: false, reason: "not_allowed" }).client);
      expect(!res.ok && res.error.code).toBe("STAFF_LINK_NOT_ALLOWED");
    });
  });

  it("no error message carries the code", async () => {
    for (const result of [
      { data: { ok: false, reason: "code_not_valid" }, error: null },
      { data: null, error: { code: "", message: "TypeError: Network request failed" } },
      { data: {}, error: null },
    ]) {
      const res = await lookupStaffLink(rpcClient(result).client, "ZZZZ9999");
      expect(!res.ok && res.error.message).not.toContain("ZZZZ9999");
    }
  });
});
