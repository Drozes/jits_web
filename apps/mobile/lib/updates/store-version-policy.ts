/**
 * Pure decision logic for the App Store version gate (force store update).
 *
 * No expo or React imports, like `update-policy.ts`: `use-store-version-gate.ts`
 * feeds this module. The server row is `public.app_version_policy` (jr_be),
 * read per platform. Everything here FAILS OPEN: an unknown installed
 * version, a missing or malformed policy, or garbage input gives "none", so a
 * network or server problem can never block the app.
 */
import type { UpdatePrompt } from "./update-policy";

/** Foreground re-checks are throttled to one per this interval. */
export const STORE_GATE_CHECK_MIN_INTERVAL_MS = 5 * 60_000;
/** A read that has not settled by then counts as failed (fail open, retry next foreground). */
export const STORE_GATE_READ_TIMEOUT_MS = 10_000;
/** Matches the server's 300-character limit on `app_version_policy.message`. */
export const STORE_GATE_MESSAGE_MAX_LENGTH = 300;

/** AsyncStorage key holding the recommended version the user tapped Later on. */
export const STORE_GATE_DISMISSED_KEY = "store-version-gate.dismissed-recommended";

export const APP_STORE_ID = "6774629438";

export type StoreGate = "none" | "recommended" | "required";

export interface StoreVersionPolicy {
  /** Parseable version string, or null when absent or malformed (no requirement). */
  minSupported: string | null;
  recommended: string | null;
  /** Server override for the required screen's body, trimmed and capped. */
  message: string | null;
}

const VERSION_RE = /^\d+(\.\d+)*$/;
const MAX_SEGMENTS = 6;

/** Numeric segments of a dotted version, or null when it is not one. */
export function parseVersion(v: unknown): number[] | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (!VERSION_RE.test(s)) return null;
  const parts = s.split(".").map(Number);
  if (parts.length > MAX_SEGMENTS || !parts.every(Number.isSafeInteger)) return null;
  return parts;
}

/**
 * Numeric dotted compare: -1, 0 or 1, or null when either side is unknown.
 * Missing segments are zeros, so 1.1 == 1.1.0, and 1.10 > 1.9.
 */
export function compareVersions(a: unknown, b: unknown): -1 | 0 | 1 | null {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa || !pb) return null;
  const n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i += 1) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

function versionOrNull(v: unknown): string | null {
  return parseVersion(v) ? (v as string).trim() : null;
}

/** A raw server row as a policy, or null when there is no row. Never throws. */
export function normalizeStoreVersionPolicy(row: unknown): StoreVersionPolicy | null {
  if (row === null || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  const msg = typeof r.message === "string" ? r.message.trim() : "";
  return {
    minSupported: versionOrNull(r.min_supported_version),
    recommended: versionOrNull(r.recommended_version),
    message: msg ? msg.slice(0, STORE_GATE_MESSAGE_MAX_LENGTH) : null,
  };
}

/**
 * required when installed < min; recommended when installed < recommended and
 * that version (or a later one) has not been dismissed; otherwise none.
 */
export function decideStoreGate(
  installed: unknown,
  policy: StoreVersionPolicy | null,
  dismissedRecommended: string | null,
): StoreGate {
  try {
    if (!policy || !parseVersion(installed)) return "none";
    if (compareVersions(installed, policy.minSupported) === -1) return "required";
    if (compareVersions(installed, policy.recommended) === -1) {
      const cmp = compareVersions(dismissedRecommended, policy.recommended);
      if (cmp === 0 || cmp === 1) return "none";
      return "recommended";
    }
    return "none";
  } catch {
    return "none";
  }
}

/** Same rule as the OTA control: off in dev and Expo Go. */
export function isStoreGateEnabled(args: { isDev: boolean; isExpoGo: boolean }): boolean {
  return !args.isDev && !args.isExpoGo;
}

/**
 * The store page, native scheme first, web fallback second. iOS only for now:
 * on any other platform this is null and the gate is off (no read at all),
 * so an `android` row cannot gate Android until a Play listing is wired here.
 */
export function storeUrlsFor(os: string): { primary: string; fallback: string } | null {
  if (os === "ios") {
    return {
      primary: `itms-apps://apps.apple.com/app/id${APP_STORE_ID}`,
      fallback: `https://apps.apple.com/app/id${APP_STORE_ID}`,
    };
  }
  return null;
}

export type UpdateSurface =
  | "none"
  | "store-required"
  | "ota-critical"
  | "store-recommended"
  | "ota-banner";

/**
 * The one update surface on screen. Precedence: store required, then the OTA
 * critical modal, then store recommended, then the OTA banner. Nothing shows
 * behind the launch splash or while an Arena match screen is mounted (the
 * OTA hook already defers itself there; the store gate is deferred here). The
 * two dismissible surfaces step aside while the challenge prompt is up; the
 * blocking ones never do.
 */
export function decideUpdateSurface(args: {
  store: StoreGate;
  ota: UpdatePrompt;
  inMatch: boolean;
  suppressed: boolean;
  challengePromptUp: boolean;
}): UpdateSurface {
  const { store, ota, inMatch, suppressed, challengePromptUp } = args;
  if (suppressed || inMatch) return "none";
  if (store === "required") return "store-required";
  if (ota === "modal") return "ota-critical";
  if (challengePromptUp) return "none";
  if (store === "recommended") return "store-recommended";
  if (ota === "banner") return "ota-banner";
  return "none";
}
