import { describe, it, expect, vi } from "vitest";
import {
  getMyLegalAcceptance,
  getPublicFlags,
  mapOnboardingRpcError,
  parseMyLegalAcceptance,
  parsePublicFlags,
  recordLegalAcceptance,
} from "./onboarding";

function rpcClient(result: { data: unknown; error: unknown }) {
  const rpc = vi.fn().mockResolvedValue(result);
  return { client: { rpc } as never, rpc };
}

const pgError = (code: string, hint = "", message = "boom") => ({ code, hint, message, details: "" });

describe("getPublicFlags", () => {
  it("calls get_public_flags with no args and keeps boolean values only", async () => {
    const { client, rpc } = rpcClient({ data: { signup_gk: true, junk: "yes", other: false }, error: null });
    await expect(getPublicFlags(client)).resolves.toEqual({ ok: true, data: { signup_gk: true, other: false } });
    expect(rpc).toHaveBeenCalledWith("get_public_flags");
  });

  it("an old backend without the RPC is RPC_MISSING (caller fails closed)", async () => {
    for (const code of ["PGRST202", "42883"]) {
      const { client } = rpcClient({ data: null, error: pgError(code) });
      const res = await getPublicFlags(client);
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.code).toBe("RPC_MISSING");
    }
  });

  it("a non-object payload is UNKNOWN", async () => {
    const { client } = rpcClient({ data: [true], error: null });
    const res = await getPublicFlags(client);
    expect(res.ok).toBe(false);
  });

  it("never throws on a rejecting or broken client", async () => {
    const rejecting = { rpc: () => Promise.reject(new Error("offline")) } as never;
    await expect(getPublicFlags(rejecting)).resolves.toEqual({
      ok: false,
      error: { code: "UNKNOWN", message: "offline" },
    });
    expect((await getPublicFlags({} as never)).ok).toBe(false);
  });
});

describe("parsePublicFlags", () => {
  it("null for non-objects", () => {
    expect(parsePublicFlags(null)).toBeNull();
    expect(parsePublicFlags("x")).toBeNull();
    expect(parsePublicFlags({})).toEqual({});
  });
});

describe("recordLegalAcceptance", () => {
  const params = {
    termsVersion: "9d3bb596e3e5",
    privacyVersion: "abc123",
    acceptedTerms: true,
    acceptedInjuryWaiver: true,
    platform: "ios" as const,
    appVersion: "1.1.0",
    flow: "signup_gk" as const,
  };

  it("sends the contract's argument names and parses the record", async () => {
    const { client, rpc } = rpcClient({
      data: { accepted_at: "2026-12-18T10:00:00Z", terms_version: "9d3bb596e3e5" },
      error: null,
    });
    await expect(recordLegalAcceptance(client, params)).resolves.toEqual({
      ok: true,
      data: { acceptedAt: "2026-12-18T10:00:00Z", termsVersion: "9d3bb596e3e5" },
    });
    expect(rpc).toHaveBeenCalledWith("record_legal_acceptance", {
      p_terms_version: "9d3bb596e3e5",
      p_privacy_version: "abc123",
      p_accepted_terms: true,
      p_accepted_injury_waiver: true,
      p_platform: "ios",
      p_app_version: "1.1.0",
      p_flow: "signup_gk",
    });
  });

  it("maps each refusal hint to its own code", async () => {
    const cases: Array<[string, string]> = [
      ["athlete_not_found", "ATHLETE_NOT_FOUND"],
      ["consent_required", "CONSENT_REQUIRED"],
      ["legal_version_unknown", "INVALID_ARGUMENTS"],
      ["not_authenticated", "NOT_AUTHORIZED"],
    ];
    for (const [hint, code] of cases) {
      const { client } = rpcClient({ data: null, error: pgError("P0001", hint) });
      const res = await recordLegalAcceptance(client, params);
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.code).toBe(code);
    }
  });

  it("a malformed reply is UNKNOWN", async () => {
    const { client } = rpcClient({ data: { accepted_at: null }, error: null });
    const res = await recordLegalAcceptance(client, params);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("UNKNOWN");
  });

  it("never throws", async () => {
    const rejecting = { rpc: () => Promise.reject(new Error("offline")) } as never;
    expect((await recordLegalAcceptance(rejecting, params)).ok).toBe(false);
  });
});

describe("getMyLegalAcceptance", () => {
  it("parses the flat shape", async () => {
    const { client, rpc } = rpcClient({
      data: { terms_version: "t1", privacy_version: "p1", accepted_at: "2026-12-18T10:00:00Z", is_current: true },
      error: null,
    });
    await expect(getMyLegalAcceptance(client)).resolves.toEqual({
      ok: true,
      data: {
        isCurrent: true,
        latest: { termsVersion: "t1", privacyVersion: "p1", acceptedAt: "2026-12-18T10:00:00Z" },
      },
    });
    expect(rpc).toHaveBeenCalledWith("get_my_legal_acceptance");
  });

  it("parses a { latest, is_current } wrapper and an outdated acceptance", () => {
    expect(
      parseMyLegalAcceptance({ latest: { terms_version: "old", privacy_version: "p0", accepted_at: null }, is_current: false }),
    ).toEqual({ isCurrent: false, latest: { termsVersion: "old", privacyVersion: "p0", acceptedAt: null } });
  });

  it("null, {} or { latest: null } means no acceptance", () => {
    for (const data of [null, {}, { latest: null, is_current: false }]) {
      expect(parseMyLegalAcceptance(data)).toEqual({ isCurrent: false, latest: null });
    }
  });

  it("is_current without a version never reads as current", () => {
    expect(parseMyLegalAcceptance({ is_current: true })).toEqual({ isCurrent: false, latest: null });
  });

  it("an RPC error is mapped, never thrown", async () => {
    const { client } = rpcClient({ data: null, error: pgError("PGRST202") });
    const res = await getMyLegalAcceptance(client);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("RPC_MISSING");
  });
});

describe("mapOnboardingRpcError", () => {
  it("falls back to the shared hint table, then UNKNOWN with the message", () => {
    expect(mapOnboardingRpcError(pgError("P0001", "", "weird") as never).code).toBe("UNKNOWN");
  });
});
