/**
 * Signup G·K backend wrappers (jits_web specs/signup-gk sections 6.1 and 7.3,
 * jr_be-zbl4):
 *
 * - `get_public_flags()`: anon-readable `{ key: enabled }` for an allowlist of
 *   `feature_flags` keys (initially only `signup_gk`). It runs before sign-in.
 * - `record_legal_acceptance(...)`: the versioned two-box consent record (and
 *   the legacy `app-liability-v1` acknowledgement, written by the RPC).
 * - `get_my_legal_acceptance()`: the caller's latest acceptance, whether it
 *   matches the server's current versions, and those versions.
 *
 * Contract: jr_be `feat/signup-gk-s1` (3ef5577). The client always sends the
 * EN canonical versions (`TERMS_EN.version`, `PRIVACY_EN.version`) whatever
 * language it displays; FR versions are not seeded server-side.
 *
 * The RPCs are newer than the generated types until jr_be-zbl4 is applied and
 * `npm run db:types` runs, so calls go through an untyped view of the client
 * (the `app-version-policy.ts` precedent). Results never throw. A backend
 * without the RPC (an old database) is `RPC_MISSING`, so the caller fails
 * closed to the old signup.
 *
 * `ensureMyAthleteRow(...)`: the Agreement step's athlete-row insert fallback
 * (spec 7.2 rule 2), for the rare case the signup trigger's row is not visible.
 *
 * Refusal HINTs of `record_legal_acceptance` (the S1 contract, see
 * `ONBOARDING_HINTS`): `not_authenticated`, `invalid_platform`,
 * `invalid_flow`, `invalid_app_version`, `no_athlete`, `consent_required`,
 * `unknown_legal_version`, `legacy_waiver_missing`.
 */
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";
import {
  domainErrorFromHint,
  mapPostgrestError,
  type DomainError,
  type DomainErrorCode,
  type Result,
} from "./errors";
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

/** `record_legal_acceptance()` reply. */
export interface LegalAcceptanceRecord {
  acceptedAt: string;
  termsVersion: string;
  privacyVersion: string | null;
  /** True when this exact version pair was already on file (idempotent repeat). */
  alreadyRecorded: boolean;
  /** True when the legacy `app-liability-v1` acknowledgement was written too. */
  legacyAckWritten: boolean;
}

/** `get_my_legal_acceptance()` reply. Version fields are null when there is no acceptance. */
export interface MyLegalAcceptance {
  hasAcceptance: boolean;
  /** The recorded pair equals the server's current pair. */
  isCurrent: boolean;
  acceptedAt: string | null;
  termsVersion: string | null;
  privacyVersion: string | null;
  flow: string | null;
  currentTermsVersion: string | null;
  currentPrivacyVersion: string | null;
}

/** The legal versions a bundle displays and sends (always the EN canonical ones). */
export interface BundleLegalVersions {
  termsVersion: string;
  privacyVersion: string;
}

/** Spec 7.3: one code per refusal of the onboarding RPCs. */
export const ONBOARDING_HINTS: Readonly<Record<string, { code: DomainErrorCode; message: string }>> = {
  not_authenticated: { code: "NOT_AUTHORIZED", message: "Sign in again to continue." },
  no_athlete: { code: "ATHLETE_NOT_FOUND", message: "We couldn't find your profile. Try again." },
  consent_required: { code: "CONSENT_REQUIRED", message: "Tick both boxes to continue" },
  unknown_legal_version: {
    code: "INVALID_ARGUMENTS",
    message: "These terms have been updated. Update the app and try again.",
  },
  invalid_platform: { code: "INVALID_ARGUMENTS", message: "Something went wrong. Try again." },
  invalid_flow: { code: "INVALID_ARGUMENTS", message: "Something went wrong. Try again." },
  invalid_app_version: { code: "INVALID_ARGUMENTS", message: "Something went wrong. Try again." },
  // Server setup problem (the legacy waiver row is missing): nothing the athlete can fix.
  legacy_waiver_missing: { code: "UNKNOWN", message: "Something went wrong on our side. Try again soon." },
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
    return {
      ok: true,
      data: {
        acceptedAt,
        termsVersion,
        privacyVersion: str(data.privacy_version),
        alreadyRecorded: data.already_recorded === true,
        legacyAckWritten: data.legacy_ack_written === true,
      },
    };
  } catch (err) {
    return thrown(err);
  }
}

const NO_ACCEPTANCE: MyLegalAcceptance = {
  hasAcceptance: false,
  isCurrent: false,
  acceptedAt: null,
  termsVersion: null,
  privacyVersion: null,
  flow: null,
  currentTermsVersion: null,
  currentPrivacyVersion: null,
};

/**
 * Parses `get_my_legal_acceptance()`: `{ has_acceptance, is_current,
 * accepted_at, terms_version, privacy_version, flow, current_terms_version,
 * current_privacy_version }`. Null means no acceptance; an acceptance without a
 * terms version never reads as one.
 */
export function parseMyLegalAcceptance(data: unknown): MyLegalAcceptance | null {
  if (data === null || data === undefined) return NO_ACCEPTANCE;
  if (!isRecord(data)) return null;
  const termsVersion = str(data.terms_version);
  const hasAcceptance = data.has_acceptance === true && termsVersion !== null;
  return {
    hasAcceptance,
    isCurrent: hasAcceptance && data.is_current === true,
    acceptedAt: hasAcceptance ? str(data.accepted_at) : null,
    termsVersion: hasAcceptance ? termsVersion : null,
    privacyVersion: hasAcceptance ? str(data.privacy_version) : null,
    flow: hasAcceptance ? str(data.flow) : null,
    currentTermsVersion: str(data.current_terms_version),
    currentPrivacyVersion: str(data.current_privacy_version),
  };
}

/**
 * Whether the Agreement step is done for THIS bundle (S1 contract rule 2): an
 * acceptance that is current on the server, or one whose recorded pair equals
 * the versions this bundle shows and sends. The second half stops a loop on an
 * old bundle after a server-side legal bump: it could only ever re-record its
 * own (now outdated) versions, so Agreement would never read as done.
 */
export function isAcceptanceSatisfied(acceptance: MyLegalAcceptance, bundle: BundleLegalVersions): boolean {
  if (!acceptance.hasAcceptance) return false;
  if (acceptance.isCurrent) return true;
  return acceptance.termsVersion === bundle.termsVersion && acceptance.privacyVersion === bundle.privacyVersion;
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

/** The auth user fields `athleteFallbackDisplayName` reads (a Supabase `User` fits). */
export interface FallbackNameUser {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}

function metaText(meta: Record<string, unknown> | null | undefined, key: string): string | null {
  const value = meta?.[key];
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

/**
 * The display name the fallback row carries, in the signup trigger's order
 * (jr_be `handle_new_user`): metadata display_name, "First Last", the email's
 * local part, else `Athlete_<first 8 of the id>`. Capped at the column's 100.
 * It is a derived label: the About step's names replace it.
 */
export function athleteFallbackDisplayName(user: FallbackNameUser): string {
  const meta = user.user_metadata ?? null;
  const fullName = [metaText(meta, "first_name"), metaText(meta, "last_name")].filter(Boolean).join(" ");
  const local = (user.email ?? "").split("@")[0]?.trim() ?? "";
  const name = metaText(meta, "display_name") || fullName || local || `Athlete_${user.id.slice(0, 8)}`;
  return name.slice(0, 100);
}

export interface EnsureMyAthleteRowParams {
  authUserId: string;
  displayName: string;
}

/**
 * Agreement's athlete-row insert fallback (spec 7.2 rule 2): inserts the
 * signed-in user's row as the old wizard does (`auth_user_id` plus the
 * required `display_name`; status takes its `pending` default; names, DOB,
 * gender and weight are filled by the later steps). A unique violation
 * (23505, `auth_user_id` is unique) means the row already exists, e.g. the
 * trigger's row became visible meanwhile: that is success with
 * `created: false`. Never throws.
 */
export async function ensureMyAthleteRow(
  supabase: Client,
  params: EnsureMyAthleteRowParams,
): Promise<Result<{ created: boolean }>> {
  try {
    const { error } = await supabase
      .from("athletes")
      .insert({ auth_user_id: params.authUserId, display_name: params.displayName });
    if (!error) return { ok: true, data: { created: true } };
    if (error.code === "23505") return { ok: true, data: { created: false } };
    return { ok: false, error: mapPostgrestError(error) };
  } catch (err) {
    return thrown(err);
  }
}
