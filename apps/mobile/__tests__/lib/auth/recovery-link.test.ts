/**
 * The recovery link the reset password screen receives (specs/signup-gk
 * 5.3): expo-router hands the query as params and the hash as the `#` param.
 *
 * Source: apps/mobile/lib/auth/recovery-link.ts
 */
import { parseRecoveryLink, recoveryLinkKey, recoveryLinkUserId } from "@/lib/auth/recovery-link";

describe("parseRecoveryLink", () => {
  it("reads implicit flow tokens from the hash", () => {
    expect(
      parseRecoveryLink({ "#": "access_token=a.b.c&expires_in=3600&refresh_token=r1&token_type=bearer&type=recovery" }),
    ).toEqual({ kind: "tokens", accessToken: "a.b.c", refreshToken: "r1" });
  });

  it("reads a PKCE code from the query", () => {
    expect(parseRecoveryLink({ code: "c-123" })).toEqual({ kind: "code", code: "c-123" });
  });

  it("reads a token hash from the query", () => {
    expect(parseRecoveryLink({ token_hash: "h1", type: "recovery" })).toEqual({ kind: "token_hash", tokenHash: "h1" });
  });

  it.each([
    [{ "#": "error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired" }, "otp_expired"],
    [{ error: "access_denied", error_code: "otp_expired" }, "otp_expired"],
    [{ error: "server_error" }, "server_error"],
  ])("reads an expired or failed link %j as an error", (params, code) => {
    expect(parseRecoveryLink(params)).toEqual({ kind: "error", code });
  });

  it("prefers the error over any token in the same link", () => {
    expect(parseRecoveryLink({ code: "c", "#": "error_code=otp_expired" }).kind).toBe("error");
  });

  it("decodes percent and plus encoded values", () => {
    expect(parseRecoveryLink({ "#": "access_token=a%2Bb&refresh_token=r%3D" })).toEqual({
      kind: "tokens",
      accessToken: "a+b",
      refreshToken: "r=",
    });
  });

  it("takes the first value of a repeated query param", () => {
    expect(parseRecoveryLink({ code: ["c1", "c2"] })).toEqual({ kind: "code", code: "c1" });
  });

  it.each([{}, { "#": "" }, { "#": "access_token=only" }, { type: "recovery" }, { "#": "&&=x" }])(
    "reads %j as no link",
    (params) => {
      expect(parseRecoveryLink(params)).toEqual({ kind: "none" });
    },
  );
});

describe("recoveryLinkKey", () => {
  it("keys each spendable link and nothing else", () => {
    expect(recoveryLinkKey({ kind: "tokens", accessToken: "a", refreshToken: "r" })).toBe("tokens:r");
    expect(recoveryLinkKey({ kind: "code", code: "c" })).toBe("code:c");
    expect(recoveryLinkKey({ kind: "token_hash", tokenHash: "h" })).toBe("hash:h");
    expect(recoveryLinkKey({ kind: "error", code: "otp_expired" })).toBeNull();
    expect(recoveryLinkKey({ kind: "none" })).toBeNull();
  });
});

describe("recoveryLinkUserId", () => {
  const b64url = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const token = (payload: object) => `${b64url({ alg: "HS256" })}.${b64url(payload)}.sig`;
  const tokens = (accessToken: string) => ({ kind: "tokens" as const, accessToken, refreshToken: "r" });

  it("reads the sub claim of an implicit link's access token", () => {
    expect(recoveryLinkUserId(tokens(token({ sub: "8d0f-ü-1", role: "authenticated" })))).toBe("8d0f-ü-1");
  });

  it.each([
    ["no payload", "opaque"],
    ["not base64 JSON", "a.%%%.c"],
    ["no sub", token({ role: "authenticated" })],
    ["an empty sub", token({ sub: "" })],
  ])("is null for a token with %s", (_label, accessToken) => {
    expect(recoveryLinkUserId(tokens(accessToken))).toBeNull();
  });

  it("is null for links that do not name their account", () => {
    expect(recoveryLinkUserId({ kind: "code", code: "c" })).toBeNull();
    expect(recoveryLinkUserId({ kind: "token_hash", tokenHash: "h" })).toBeNull();
    expect(recoveryLinkUserId({ kind: "none" })).toBeNull();
  });
});
