/**
 * The password recovery link, read from the reset screen's route params
 * (specs/signup-gk 5.3). `resetPasswordForEmail` redirects to
 * `elorated://reset-password`, which `lib/deep-links/system-path.ts` routes
 * to `app/reset-password.tsx` with the query and hash kept. expo-router hands
 * the hash over as the `#` param (getStateFromPath-forks `parseQueryParams`).
 *
 * What the link carries depends on the auth flow:
 * - implicit (the mobile client's flow today, no `flowType` set): the hash
 *   `#access_token=...&refresh_token=...&type=recovery`, made a session with
 *   `setSession`;
 * - PKCE: `?code=...`, made a session with `exchangeCodeForSession`;
 * - a custom email template that links straight to the app:
 *   `?token_hash=...&type=recovery`, verified with `verifyOtp`;
 * - an expired or used link: `error` / `error_code` / `error_description`
 *   (in the hash for implicit, the query for PKCE).
 */
export type RecoveryLink =
  | { kind: "tokens"; accessToken: string; refreshToken: string }
  | { kind: "code"; code: string }
  | { kind: "token_hash"; tokenHash: string }
  | { kind: "error"; code: string }
  | { kind: "none" };

type RouteParams = Record<string, string | string[] | undefined>;

/** `a=1&b=2` (a URL hash or query without its marker) as a plain map. */
function parsePairs(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const pair of raw.replace(/^[#?]/, "").split("&")) {
    if (!pair) continue;
    const at = pair.indexOf("=");
    const key = decode(at === -1 ? pair : pair.slice(0, at));
    if (key) out[key] = decode(at === -1 ? "" : pair.slice(at + 1));
  }
  return out;
}

function decode(value: string): string {
  try {
    return decodeURIComponent(value.replace(/\+/g, " "));
  } catch {
    return value;
  }
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** The recovery link in the reset screen's route params (query and `#` hash). */
export function parseRecoveryLink(params: RouteParams): RecoveryLink {
  const query: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    if (key !== "#") query[key] = first(value);
  }
  // The hash wins: it is where the implicit flow puts both tokens and errors.
  const all = { ...query, ...parsePairs(first(params["#"])) };

  const error = all.error_code || all.error;
  if (error) return { kind: "error", code: error };
  if (all.access_token && all.refresh_token) {
    return { kind: "tokens", accessToken: all.access_token, refreshToken: all.refresh_token };
  }
  if (all.code) return { kind: "code", code: all.code };
  if (all.token_hash) return { kind: "token_hash", tokenHash: all.token_hash };
  return { kind: "none" };
}

/** A stable key for one link, so a remounted screen never spends it twice. */
export function recoveryLinkKey(link: RecoveryLink): string | null {
  switch (link.kind) {
    case "tokens":
      return `tokens:${link.refreshToken}`;
    case "code":
      return `code:${link.code}`;
    case "token_hash":
      return `hash:${link.tokenHash}`;
    default:
      return null;
  }
}

/** A base64url segment as text; null when it is not valid base64. */
function decodeBase64Url(segment: string): string | null {
  try {
    const b64 = segment.replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const binary = globalThis.atob(padded);
    // The JWT payload is UTF-8; atob gives one char per byte.
    return decodeURIComponent(
      Array.from(binary, (c) => `%${c.charCodeAt(0).toString(16).padStart(2, "0")}`).join(""),
    );
  } catch {
    return null;
  }
}

/**
 * The account the link belongs to, when the link says: the `sub` claim of an
 * implicit link's access token (read, not verified; the server verifies it
 * when the session is set). Null for a code or token hash link, whose user
 * is only known once it is spent, and for anything unreadable.
 */
export function recoveryLinkUserId(link: RecoveryLink): string | null {
  if (link.kind !== "tokens") return null;
  const payload = link.accessToken.split(".")[1];
  if (!payload) return null;
  const json = decodeBase64Url(payload);
  if (!json) return null;
  try {
    const sub = (JSON.parse(json) as { sub?: unknown }).sub;
    return typeof sub === "string" && sub ? sub : null;
  } catch {
    return null;
  }
}
