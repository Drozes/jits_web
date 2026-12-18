import { describe, it, expect, vi } from "vitest";
import {
  athleteFallbackDisplayName,
  ensureMyAthleteRow,
  getMyLegalAcceptance,
  isAcceptanceSatisfied,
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
      data: {
        accepted_at: "2026-12-18T10:00:00Z",
        terms_version: "9d3bb596e3e5",
        privacy_version: "abc123",
        already_recorded: false,
        legacy_ack_written: true,
      },
      error: null,
    });
    await expect(recordLegalAcceptance(client, params)).resolves.toEqual({
      ok: true,
      data: {
        acceptedAt: "2026-12-18T10:00:00Z",
        termsVersion: "9d3bb596e3e5",
        privacyVersion: "abc123",
        alreadyRecorded: false,
        legacyAckWritten: true,
      },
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
      ["not_authenticated", "NOT_AUTHORIZED"],
      ["no_athlete", "ATHLETE_NOT_FOUND"],
      ["consent_required", "CONSENT_REQUIRED"],
      ["unknown_legal_version", "INVALID_ARGUMENTS"],
      ["invalid_platform", "INVALID_ARGUMENTS"],
      ["invalid_flow", "INVALID_ARGUMENTS"],
      ["invalid_app_version", "INVALID_ARGUMENTS"],
      ["legacy_waiver_missing", "UNKNOWN"],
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

const SERVER_ROW = {
  has_acceptance: true,
  is_current: true,
  accepted_at: "2026-12-18T10:00:00Z",
  terms_version: "t1",
  privacy_version: "p1",
  flow: "signup_gk",
  current_terms_version: "t1",
  current_privacy_version: "p1",
};

describe("getMyLegalAcceptance", () => {
  it("parses the contract shape", async () => {
    const { client, rpc } = rpcClient({ data: SERVER_ROW, error: null });
    await expect(getMyLegalAcceptance(client)).resolves.toEqual({
      ok: true,
      data: {
        hasAcceptance: true,
        isCurrent: true,
        acceptedAt: "2026-12-18T10:00:00Z",
        termsVersion: "t1",
        privacyVersion: "p1",
        flow: "signup_gk",
        currentTermsVersion: "t1",
        currentPrivacyVersion: "p1",
      },
    });
    expect(rpc).toHaveBeenCalledWith("get_my_legal_acceptance");
  });

  it("no acceptance keeps the server's current versions", () => {
    const parsed = parseMyLegalAcceptance({
      has_acceptance: false,
      is_current: false,
      accepted_at: null,
      terms_version: null,
      privacy_version: null,
      flow: null,
      current_terms_version: "t2",
      current_privacy_version: "p2",
    });
    expect(parsed).toMatchObject({ hasAcceptance: false, isCurrent: false, termsVersion: null, currentTermsVersion: "t2" });
  });

  it("null or {} means no acceptance; is_current without a version never reads as current", () => {
    for (const data of [null, {}, { is_current: true }, { has_acceptance: true, is_current: true }]) {
      expect(parseMyLegalAcceptance(data)).toMatchObject({ hasAcceptance: false, isCurrent: false });
    }
    expect(parseMyLegalAcceptance("nope")).toBeNull();
  });

  it("an RPC error is mapped, never thrown", async () => {
    const { client } = rpcClient({ data: null, error: pgError("PGRST202") });
    const res = await getMyLegalAcceptance(client);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("RPC_MISSING");
  });
});

describe("isAcceptanceSatisfied (S1 contract rule 2)", () => {
  const bundle = { termsVersion: "t1", privacyVersion: "p1" };
  const parse = (over: Record<string, unknown>) => parseMyLegalAcceptance({ ...SERVER_ROW, ...over })!;

  it("a current acceptance is satisfied", () => {
    expect(isAcceptanceSatisfied(parse({}), bundle)).toBe(true);
    expect(isAcceptanceSatisfied(parse({}), { termsVersion: "t0", privacyVersion: "p0" })).toBe(true);
  });

  it("an old bundle after a server legal bump: its own recorded pair counts (no Agreement loop)", () => {
    const afterBump = parse({ is_current: false, current_terms_version: "t2", current_privacy_version: "p2" });
    expect(isAcceptanceSatisfied(afterBump, bundle)).toBe(true);
  });

  it("an outdated pair this bundle does not show is not satisfied", () => {
    const outdated = parse({ is_current: false, terms_version: "t0" });
    expect(isAcceptanceSatisfied(outdated, bundle)).toBe(false);
    const halfMatch = parse({ is_current: false, privacy_version: "p0" });
    expect(isAcceptanceSatisfied(halfMatch, bundle)).toBe(false);
  });

  it("no acceptance is never satisfied", () => {
    expect(isAcceptanceSatisfied(parseMyLegalAcceptance(null)!, bundle)).toBe(false);
  });
});

describe("mapOnboardingRpcError", () => {
  it("falls back to the shared hint table, then UNKNOWN with the message", () => {
    expect(mapOnboardingRpcError(pgError("P0001", "", "weird") as never).code).toBe("UNKNOWN");
  });
});

describe("ensureMyAthleteRow", () => {
  function insertClient(result: { error: unknown } | Error) {
    const insert = vi.fn(() => (result instanceof Error ? Promise.reject(result) : Promise.resolve(result)));
    const from = vi.fn(() => ({ insert }));
    return { client: { from } as never, from, insert };
  }
  const params = { authUserId: "user-1", displayName: "kai" };

  it("inserts auth_user_id and display_name into athletes", async () => {
    const { client, from, insert } = insertClient({ error: null });
    await expect(ensureMyAthleteRow(client, params)).resolves.toEqual({ ok: true, data: { created: true } });
    expect(from).toHaveBeenCalledWith("athletes");
    expect(insert).toHaveBeenCalledWith({ auth_user_id: "user-1", display_name: "kai" });
  });

  it("a unique violation (the row already exists) is success, not created", async () => {
    const { client } = insertClient({ error: pgError("23505") });
    await expect(ensureMyAthleteRow(client, params)).resolves.toEqual({ ok: true, data: { created: false } });
  });

  it("any other failure is an error", async () => {
    const { client } = insertClient({ error: pgError("42501", "", "new row violates row-level security") });
    const res = await ensureMyAthleteRow(client, params);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("RLS_VIOLATION");
  });

  it("never throws", async () => {
    const { client } = insertClient(new Error("offline"));
    await expect(ensureMyAthleteRow(client, params)).resolves.toEqual({
      ok: false,
      error: { code: "UNKNOWN", message: "offline" },
    });
  });
});

describe("athleteFallbackDisplayName", () => {
  const id = "0123456789abcdef";

  it("follows the signup trigger's order", () => {
    expect(athleteFallbackDisplayName({ id, email: "a@b.co", user_metadata: { display_name: " Kai ", first_name: "X" } })).toBe("Kai");
    expect(athleteFallbackDisplayName({ id, email: "a@b.co", user_metadata: { first_name: "Kai", last_name: "Lee" } })).toBe("Kai Lee");
    expect(athleteFallbackDisplayName({ id, email: "a@b.co", user_metadata: { last_name: "Lee" } })).toBe("Lee");
    expect(athleteFallbackDisplayName({ id, email: "kai.lee@b.co", user_metadata: {} })).toBe("kai.lee");
    expect(athleteFallbackDisplayName({ id, email: null, user_metadata: null })).toBe("Athlete_01234567");
    expect(athleteFallbackDisplayName({ id })).toBe("Athlete_01234567");
  });

  it("caps at 100 characters", () => {
    expect(athleteFallbackDisplayName({ id, email: `${"x".repeat(150)}@b.co` })).toHaveLength(100);
  });
});
