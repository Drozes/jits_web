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
