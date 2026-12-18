/**
 * Signup G·K backend wrappers (jits_web specs/signup-gk sections 6.1 and 7.3,
 * jr_be-zbl4):
 *
 * - `get_public_flags()`: anon-readable `{ key: enabled }` for an allowlist of
 *   `feature_flags` keys (initially only `signup_gk`). It runs before sign-in.
 * - `record_legal_acceptance(...)`: the versioned two-box consent record (and
 *   the legacy `app-liability-v1` acknowledgement, written by the RPC).
 * - `get_my_legal_acceptance()`: the caller's latest acceptance and whether it
 *   matches the current versions (the step resolver reads it).
 *
 * The RPCs are newer than the generated types until jr_be-zbl4 is applied and
 * `npm run db:types` runs, so calls go through an untyped view of the client
 * (the `app-version-policy.ts` precedent). Results never throw. A backend
 * without the RPC (an old database) is `RPC_MISSING`, so the caller fails
 * closed to the old signup.
 *
 * Refusal HINTs this client maps (the S1 contract; keep in step with the
 * migration): `athlete_not_found`, `consent_required` (a box was false),
 * `legal_version_unknown` (a version pair the server does not list),
 * `not_authenticated` (anon caller).
 */
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";
import { domainErrorFromHint, type DomainError, type DomainErrorCode, type Result } from "./errors";
import { isMissingRpcError } from "./film-room";

type Client = SupabaseClient<Database>;

/** The flag keys the server allowlists today (spec 6.1). */
export type PublicFlagKey = "signup_gk";

/** `get_public_flags()`: only boolean values are kept; anything else is dropped. */
export type PublicFlags = Partial<Record<PublicFlagKey, boolean>> & Record<string, boolean>;

export type LegalAcceptanceFlow = "signup_gk" | "legacy" | "reaccept";
export type LegalAcceptancePlatform = "ios" | "android" | "web";

export interface RecordLegalAcceptanceParams {
  termsVersion: string;
  privacyVersion: string;
  acceptedTerms: boolean;
  acceptedInjuryWaiver: boolean;
  platform: LegalAcceptancePlatform;
  appVersion: string | null;
  flow: LegalAcceptanceFlow;
}

export interface LegalAcceptanceRecord {
  acceptedAt: string;
  termsVersion: string;
}

/** The caller's latest acceptance; `latest` null when there is none. */
export interface MyLegalAcceptance {
  isCurrent: boolean;
  latest: { termsVersion: string; privacyVersion: string | null; acceptedAt: string | null } | null;
}

/** Spec 7.3: one code per refusal of the onboarding RPCs. */
export const ONBOARDING_HINTS: Readonly<Record<string, { code: DomainErrorCode; message: string }>> = {
  athlete_not_found: { code: "ATHLETE_NOT_FOUND", message: "We couldn't find your profile. Try again." },
  consent_required: { code: "CONSENT_REQUIRED", message: "Tick both boxes to continue" },
  legal_version_unknown: {
    code: "INVALID_ARGUMENTS",
    message: "These terms have been updated. Update the app and try again.",
  },
  not_authenticated: { code: "NOT_AUTHORIZED", message: "Sign in again to continue." },
};

/** Maps a PostgREST error from an onboarding RPC (spec 7.3 hints first, then the shared table). */
export function mapOnboardingRpcError(error: PostgrestError): DomainError {
  if (isMissingRpcError(error)) {
    return { code: "RPC_MISSING", message: "This needs the latest backend.", raw: error };
  }
  const hint = error.hint ?? "";
  if (hint && Object.prototype.hasOwnProperty.call(ONBOARDING_HINTS, hint)) {
    return { ...ONBOARDING_HINTS[hint], raw: error };
  }
  return { ...domainErrorFromHint(hint, error.message), raw: error };
}

function thrown(err: unknown): { ok: false; error: DomainError } {
  return {
    ok: false,
    error: { code: "UNKNOWN", message: err instanceof Error ? err.message : "Something went wrong." },
  };
}

const UNEXPECTED: DomainError = { code: "UNKNOWN", message: "Unexpected response from the server." };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

async function callRpc(
  supabase: Client,
  fn: string,
  args?: Record<string, unknown>,
): Promise<{ data: unknown; error: PostgrestError | null }> {
  const untyped = supabase as unknown as SupabaseClient;
  return (await (args ? untyped.rpc(fn, args) : untyped.rpc(fn))) as {
    data: unknown;
    error: PostgrestError | null;
  };
}

/** Parses the `get_public_flags()` jsonb: keeps boolean values only. */
export function parsePublicFlags(data: unknown): PublicFlags | null {
  if (!isRecord(data)) return null;
  const out: Record<string, boolean> = {};
  for (const [key, value] of Object.entries(data)) {
    if (typeof value === "boolean") out[key] = value;
  }
  return out as PublicFlags;
}

/** Anon-readable allowlisted flags (spec 6.1). Never throws. */
export async function getPublicFlags(supabase: Client): Promise<Result<PublicFlags>> {
  try {
    const { data, error } = await callRpc(supabase, "get_public_flags");
    if (error) return { ok: false, error: mapOnboardingRpcError(error) };
    const flags = parsePublicFlags(data);
    return flags ? { ok: true, data: flags } : { ok: false, error: UNEXPECTED };
  } catch (err) {
    return thrown(err);
  }
}

/** Records the two-box consent for the signed-in athlete (spec 7.3). Idempotent server-side. */
export async function recordLegalAcceptance(
  supabase: Client,
  params: RecordLegalAcceptanceParams,
): Promise<Result<LegalAcceptanceRecord>> {
  try {
    const { data, error } = await callRpc(supabase, "record_legal_acceptance", {
      p_terms_version: params.termsVersion,
      p_privacy_version: params.privacyVersion,
      p_accepted_terms: params.acceptedTerms,
      p_accepted_injury_waiver: params.acceptedInjuryWaiver,
      p_platform: params.platform,
      p_app_version: params.appVersion,
      p_flow: params.flow,
    });
    if (error) return { ok: false, error: mapOnboardingRpcError(error) };
    if (!isRecord(data)) return { ok: false, error: UNEXPECTED };
    const acceptedAt = str(data.accepted_at);
    const termsVersion = str(data.terms_version);
    if (!acceptedAt || !termsVersion) return { ok: false, error: UNEXPECTED };
    return { ok: true, data: { acceptedAt, termsVersion } };
  } catch (err) {
    return thrown(err);
  }
}

/**
 * Parses `get_my_legal_acceptance()`. Accepts the flat shape
 * `{ terms_version, privacy_version, accepted_at, is_current }` or a
 * `{ latest: {...}, is_current }` wrapper; null or `{}` means no acceptance.
 */
export function parseMyLegalAcceptance(data: unknown): MyLegalAcceptance | null {
  if (data === null || data === undefined) return { isCurrent: false, latest: null };
  if (!isRecord(data)) return null;
  const row = isRecord(data.latest) ? data.latest : data.latest === null ? null : data;
  const termsVersion = row ? str(row.terms_version) : null;
  const latest = termsVersion
    ? { termsVersion, privacyVersion: str(row?.privacy_version), acceptedAt: str(row?.accepted_at) }
    : null;
  return { isCurrent: latest !== null && data.is_current === true, latest };
}

/** The caller's latest acceptance and whether it is current (spec 7.3). Never throws. */
export async function getMyLegalAcceptance(supabase: Client): Promise<Result<MyLegalAcceptance>> {
  try {
    const { data, error } = await callRpc(supabase, "get_my_legal_acceptance");
    if (error) return { ok: false, error: mapOnboardingRpcError(error) };
    const parsed = parseMyLegalAcceptance(data);
    return parsed ? { ok: true, data: parsed } : { ok: false, error: UNEXPECTED };
  } catch (err) {
    return thrown(err);
  }
}
