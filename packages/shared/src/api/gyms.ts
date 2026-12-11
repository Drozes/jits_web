/**
 * Typed wrappers for the unlisted-gym RPCs (jits-6mk1.1; spec
 * `specs/gym-signup-private-gyms/spec.md` sections 8 and 9.4; backend epic
 * jr_be-8csw; contracts in jr_be `docs/rpc-contracts.md`).
 *
 * - `searchGyms`, `previewNewGym`: jr_be B3 (`20261211100200`, preview
 *   redefined by B4 `20261211100300`), landed; typed from `database.ts`.
 * - `setMyHomeGym`, `getMyInviterGym`, `logGymCityUnsupported`: jr_be B4
 *   (`20261211100300`, jr_be-8csw.5, contract at 84b3aa3).
 * - The admin queue RPCs: jr_be B6 (`20261211100500`, jr_be-8csw.6, contract
 *   at 7aa8212).
 * B4 and B6 were still in review when this was written, so their calls go
 * through `pendingRpc` (they are not in `database.ts` yet); see the
 * "PENDING B4/B6" section.
 *
 * Every wrapper returns `Result<T>` and never throws. Athlete-facing
 * refusals (P0001 with a HINT) map through `GYM_HINTS` (spec 9.4), then the
 * shared table. Admin wrappers map every refusal except `gym_exists` to
 * `ADMIN_GYM_ACTION_FAILED` (AQ-12) and keep the HINT. A missing function
 * maps to `RPC_MISSING`.
 */
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";
import type { GymSearchTier } from "../gyms/rank";
import type { GymEntryProblem } from "../gyms/normalize";
import type { GymStatus } from "../gyms/status";
import { isGymStatus } from "../gyms/status";
import { domainErrorFromHint, mapPostgrestError, type DomainError, type DomainErrorCode } from "./errors";
import { isMissingRpcError } from "./film-room";

type Client = SupabaseClient<Database>;

// ---------------------------------------------------------------------------
// Errors (spec 9.4)
// ---------------------------------------------------------------------------

/** A `DomainError` from these wrappers, with the detail some refusals carry. */
export interface GymDomainError extends DomainError {
  /** The server HINT, when there was one (admin refusals share one code). */
  hint?: string;
  /** `gym_exists`: the listed gym the client should offer with "Use this" (GS-17). */
  existingGymId?: string;
  /** The same call can simply be repeated (`gym_changed_retry`). */
  retryable?: boolean;
}

export type GymResult<T> = { ok: true; data: T } | { ok: false; error: GymDomainError };

/** AQ-12's error toast: the copy of every admin refusal, and of `gym_changed_retry`. */
export const ADMIN_GYM_ERROR_MESSAGE = "Couldn't save. Try again.";

const ADMIN_FAILED = { code: "ADMIN_GYM_ACTION_FAILED" as const, message: ADMIN_GYM_ERROR_MESSAGE };

/** Spec 9.4: HINT to code and copy, for the gym RPCs only (not the shared table). */
export const GYM_HINTS: Readonly<Record<string, { code: DomainErrorCode; message: string }>> = {
  gym_name_invalid: { code: "GYM_NAME_INVALID", message: "Enter a gym name (2 to 80 characters, no links)." },
  gym_name_blocked: { code: "GYM_NAME_BLOCKED", message: "That name isn't allowed. Try the gym's real name." },
  city_required: { code: "CITY_REQUIRED", message: "Pick a city from the list." },
  // The client renders the GS-17 card from `existingGymId`; this text is a fallback.
  gym_exists: { code: "GYM_EXISTS", message: "That gym is already listed. Use it instead." },
  too_many_unlisted_gyms: {
    code: "TOO_MANY_UNLISTED_GYMS",
    message: "You've added 3 gyms already. Pick one of them, or choose Free agent for now.",
  },
  rate_limited: { code: "RATE_LIMITED", message: "Too many new gyms today. Try again tomorrow." },
  gym_not_selectable: { code: "GYM_NOT_SELECTABLE", message: "That gym isn't available. Pick another one." },
  invalid_instagram_handle: { code: "INVALID_INSTAGRAM_HANDLE", message: "That Instagram handle isn't valid." },
  // B4: an admin changed the join entry between the lookup and the lock; the
  // same call can be repeated (setMyHomeGym retries once itself).
  gym_changed_retry: { code: "GYM_CHANGED_RETRY", message: ADMIN_GYM_ERROR_MESSAGE },
  invalid_arguments: { code: "INVALID_ARGUMENTS", message: "Something's missing. Try again." },
  not_authorized: { code: "NOT_AUTHORIZED", message: "Sign in again to pick your gym." },
  // Admin HINTs (B6 contract; spec 9.4 groups them under one code).
  not_admin: ADMIN_FAILED,
  target_not_public: ADMIN_FAILED,
  gym_not_unlisted: ADMIN_FAILED,
  gym_not_found: ADMIN_FAILED,
  gym_not_public: ADMIN_FAILED,
  already_undone: ADMIN_FAILED,
  merge_not_found: ADMIN_FAILED,
  merge_not_current: ADMIN_FAILED,
  athlete_not_on_gym: ADMIN_FAILED,
  athlete_not_found: ADMIN_FAILED,
};

/**
 * `RPC_MISSING`: PostgREST's PGRST202 means "no function with this name AND
 * these argument names", so a wrong argument name looks exactly like a
 * backend that does not have the function yet.
 */
function missingRpc(error: PostgrestError): GymDomainError {
  return { code: "RPC_MISSING", message: "This needs the latest backend.", raw: error };
}

/** Maps a PostgREST error from an athlete-facing gym RPC (spec 9.4 first, then the shared mapping). */
export function mapGymRpcError(error: PostgrestError): GymDomainError {
  if (isMissingRpcError(error)) return missingRpc(error);
  const hint = error.hint ?? "";
  if (hint && Object.prototype.hasOwnProperty.call(GYM_HINTS, hint)) {
    const out: GymDomainError = { ...GYM_HINTS[hint], hint, raw: error };
    if (hint === "gym_exists" && typeof error.details === "string" && error.details.trim()) {
      out.existingGymId = error.details.trim();
    }
    if (hint === "gym_changed_retry") out.retryable = true;
    return out;
  }
  const shared = domainErrorFromHint(hint, null);
  if (hint && shared.code !== "UNKNOWN") return { ...shared, hint, raw: error };
  return { ...mapPostgrestError(error), ...(hint ? { hint } : {}) };
}

/**
 * Maps an error from an admin queue RPC: every refusal becomes
 * `ADMIN_GYM_ACTION_FAILED` (AQ-12) with its HINT kept, except `gym_exists`
 * (publish: merge into the listed gym instead), which keeps its code and id.
 */
export function mapAdminGymError(error: PostgrestError): GymDomainError {
  if (isMissingRpcError(error)) return missingRpc(error);
  const mapped = mapGymRpcError(error);
  if (mapped.code === "GYM_EXISTS") return mapped;
  return { ...ADMIN_FAILED, raw: error, ...(error.hint ? { hint: error.hint } : {}) };
}

const UNEXPECTED: GymDomainError = { code: "UNKNOWN", message: "Unexpected response from the server." };

// ---------------------------------------------------------------------------
// Parsing helpers
// ---------------------------------------------------------------------------

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const num = (v: unknown): number | null => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};
const bool = (v: unknown): boolean => v === true;
const rows = (v: unknown): Row[] => (Array.isArray(v) ? v.filter(isRow) : []);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const nums = (v: unknown): number[] => (Array.isArray(v) ? v.map(num).filter((x): x is number => x != null) : []);
/** A jsonb RPC result, or the single row of a TABLE result. */
const one = (v: unknown): Row | null => (isRow(v) ? v : Array.isArray(v) && isRow(v[0]) ? v[0] : null);

function parseWith<T>(
  data: unknown,
  error: PostgrestError | null,
  parse: (d: unknown) => T | null,
  mapError: (e: PostgrestError) => GymDomainError,
): GymResult<T> {
  if (error) return { ok: false, error: mapError(error) };
  const parsed = parse(data);
  return parsed === null ? { ok: false, error: UNEXPECTED } : { ok: true, data: parsed };
}

const rpcResult = <T>(data: unknown, error: PostgrestError | null, parse: (d: unknown) => T | null) =>
  parseWith(data, error, parse, mapGymRpcError);
const adminResult = <T>(data: unknown, error: PostgrestError | null, parse: (d: unknown) => T | null) =>
  parseWith(data, error, parse, mapAdminGymError);

// ---------------------------------------------------------------------------
// search_gyms (B3, spec 8.1)
// ---------------------------------------------------------------------------

/** One `search_gyms` row (snake case, as the RPC returns it). */
export interface GymSearchRow {
  id: string;
  name: string;
  city: string | null;
  region: string | null;
  country: string | null;
  city_label: string | null;
  instagram_handle: string | null;
  /** Listed (`active`); false for the caller's own unlisted gym ("NOT LISTED YET"). */
  is_listed: boolean;
  /** The caller created it or is on it. */
  is_mine: boolean;
  tier: GymSearchTier;
  score: number;
}

const TIERS: readonly GymSearchTier[] = ["city", "nearby", "other"];

function parseSearchRow(r: Row): GymSearchRow | null {
  const id = str(r.id);
  const name = str(r.name);
  if (!id || !name) return null;
  const tier = TIERS.includes(r.tier as GymSearchTier) ? (r.tier as GymSearchTier) : "other";
  return {
    id,
    name,
    city: str(r.city),
    region: str(r.region),
    country: str(r.country),
    city_label: str(r.city_label),
    instagram_handle: str(r.instagram_handle),
    is_listed: bool(r.is_listed),
    is_mine: bool(r.is_mine),
    tier,
    score: num(r.score) ?? 0,
  };
}

export interface SearchGymsParams {
  query: string;
  /** Reference city (a list label or free text); blank means the caller's own city. */
  city?: string | null;
  /** 1..50, default 20. */
  limit?: number;
  /** Listed gyms only (no "NOT LISTED YET" rows). */
  listedOnly?: boolean;
}

/**
 * `search_gyms`: the picker search, already in server order (tier, prefix,
 * score, name, id). Render the rows as returned: do NOT re-sort them with
 * `rankGyms`, which is for ranking a local list the server did not order
 * (its name collation is an approximation).
 */
export async function searchGyms(supabase: Client, params: SearchGymsParams): Promise<GymResult<GymSearchRow[]>> {
  const { data, error } = await supabase.rpc("search_gyms", {
    p_query: params.query,
    p_city: params.city ?? undefined,
    p_limit: params.limit ?? undefined,
    p_listed_only: params.listedOnly ?? undefined,
  });
  return rpcResult(data, error, (d) =>
    Array.isArray(d) ? rows(d).map(parseSearchRow).filter((r): r is GymSearchRow => r !== null) : null,
  );
}

// ---------------------------------------------------------------------------
// preview_new_gym (B3, redefined by B4 on the cleaned name; spec 8.2)
// ---------------------------------------------------------------------------

export interface GymPreviewListed {
  id: string;
  name: string;
  city: string | null;
  region: string | null;
  country: string | null;
  city_label: string | null;
  instagram_handle: string | null;
}

export interface GymJoinMatch {
  gym_id: string;
  name: string;
  city_label: string | null;
  athlete_count: number;
}

export interface GymDidYouMean extends GymPreviewListed {
  tier: GymSearchTier;
  score: number;
}

export interface GymPreview {
  normalized_name: string;
  core_key: string;
  /** GS-17: an exact listed match in the same city ("Use this"). */
  listed_exact: GymPreviewListed | null;
  /** GS-18: an unlisted entry in the same city to join (signed-in only). */
  join_match: GymJoinMatch | null;
  /** GS-19: up to 3 close listed gyms, in server order. */
  did_you_mean: GymDidYouMean[];
  /** The first validation failure `set_my_home_gym` would raise, if any. */
  blocked: GymEntryProblem | null;
}

function parseListed(r: Row): GymPreviewListed | null {
  const id = str(r.id);
  const name = str(r.name);
  if (!id || !name) return null;
  return {
    id,
    name,
    city: str(r.city),
    region: str(r.region),
    country: str(r.country),
    city_label: str(r.city_label),
    instagram_handle: str(r.instagram_handle),
  };
}

const PROBLEMS: readonly GymEntryProblem[] = ["gym_name_invalid", "gym_name_blocked", "city_required"];

export function parseGymPreview(d: unknown): GymPreview | null {
  if (!isRow(d)) return null;
  const exact = isRow(d.listed_exact) ? parseListed(d.listed_exact) : null;
  const jm = isRow(d.join_match) ? d.join_match : null;
  const joinId = jm ? str(jm.gym_id) : null;
  const joinName = jm ? str(jm.name) : null;
  return {
    normalized_name: typeof d.normalized_name === "string" ? d.normalized_name : "",
    core_key: typeof d.core_key === "string" ? d.core_key : "",
    listed_exact: exact,
    join_match:
      jm && joinId && joinName
        ? { gym_id: joinId, name: joinName, city_label: str(jm.city_label), athlete_count: num(jm.athlete_count) ?? 0 }
        : null,
    did_you_mean: rows(d.did_you_mean)
      .map((r) => {
        const base = parseListed(r);
        if (!base) return null;
        const tier = TIERS.includes(r.tier as GymSearchTier) ? (r.tier as GymSearchTier) : "other";
        return { ...base, tier, score: num(r.score) ?? 0 };
      })
      .filter((r): r is GymDidYouMean => r !== null),
    blocked: PROBLEMS.includes(d.blocked as GymEntryProblem) ? (d.blocked as GymEntryProblem) : null,
  };
}

/** `preview_new_gym`: what the New gym sheet shows before "Use {name}". Never raises for bad input. */
export async function previewNewGym(
  supabase: Client,
  params: { name: string; cityLabel: string | null },
): Promise<GymResult<GymPreview>> {
  const { data, error } = await supabase.rpc("preview_new_gym", {
    p_name: params.name,
    p_city_label: params.cityLabel ?? "",
  });
  return rpcResult(data, error, parseGymPreview);
}

// ===========================================================================
// PENDING B4/B6. Typed to the contracts in jr_be docs/rpc-contracts.md at
// B4 84b3aa3 and B6 7aa8212, both still in review. When they merge: run
// `npm run db:types`, switch `pendingRpc` calls to typed `supabase.rpc`, and
// re-check these shapes against the merged contract.
// ===========================================================================

/** Untyped RPC call for functions not yet in `database.ts`. */
function pendingRpc(supabase: Client, fn: string, args: Record<string, unknown> = {}) {
  const call = supabase.rpc as unknown as (
    f: string,
    a: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: PostgrestError | null }>;
  return call.call(supabase, fn, args);
}

/** `_gym_brief`: `{id, name, city_label, status}`. */
export interface HomeGymRef {
  id: string;
  name: string;
  city_label: string | null;
  status: GymStatus;
}

function parseGymRef(v: unknown): HomeGymRef | null {
  if (!isRow(v)) return null;
  const id = str(v.id);
  const name = str(v.name);
  if (!id || !name || !isGymStatus(v.status)) return null;
  return { id, name, city_label: str(v.city_label), status: v.status };
}

// --- set_my_home_gym (B4, spec 8.3) ----------------------------------------

export type SetMyHomeGymInput =
  | { mode: "free_agent" }
  | { mode: "existing"; gymId: string; staffClaim?: boolean }
  | { mode: "new"; name: string; cityLabel: string; instagram?: string | null; staffClaim?: boolean };

/** `created` is also returned when the caller joins an entry they created (an idempotent retry). */
export type SetMyHomeGymOutcome = "free_agent" | "set" | "joined" | "created";

export interface SetMyHomeGymResult {
  outcome: SetMyHomeGymOutcome;
  /** Null for free agent. */
  gym: HomeGymRef | null;
}

const OUTCOMES: readonly SetMyHomeGymOutcome[] = ["free_agent", "set", "joined", "created"];

export function parseSetMyHomeGym(d: unknown): SetMyHomeGymResult | null {
  const r = one(d);
  if (!r || !OUTCOMES.includes(r.outcome as SetMyHomeGymOutcome)) return null;
  const gym = parseGymRef(r.gym);
  if (r.outcome !== "free_agent" && !gym) return null;
  return { outcome: r.outcome as SetMyHomeGymOutcome, gym };
}

/**
 * `set_my_home_gym`: the ONE atomic write of the caller's gym (free agent, an
 * existing gym, or a new or joined unlisted entry). Never pair it with a
 * direct `primary_gym_id` write. A pending athlete with complete fields
 * activates inside this call. On `gym_changed_retry` (an admin changed the
 * join entry mid-call) it repeats the call once: the call is idempotent
 * through the join match, so the repeat sees the new state.
 */
export async function setMyHomeGym(supabase: Client, input: SetMyHomeGymInput): Promise<GymResult<SetMyHomeGymResult>> {
  const args: Record<string, unknown> = { p_mode: input.mode };
  if (input.mode === "existing") {
    args.p_gym_id = input.gymId;
    if (input.staffClaim) args.p_staff_claim = true;
  } else if (input.mode === "new") {
    args.p_name = input.name;
    args.p_city_label = input.cityLabel;
    if (input.instagram) args.p_instagram = input.instagram;
    if (input.staffClaim) args.p_staff_claim = true;
  }
  let res = await pendingRpc(supabase, "set_my_home_gym", args);
  if (res.error?.hint === "gym_changed_retry") res = await pendingRpc(supabase, "set_my_home_gym", args);
  return rpcResult(res.data, res.error, parseSetMyHomeGym);
}

// --- get_my_inviter_gym (B4, spec 8.5) -------------------------------------

export interface InviterGym {
  inviter_athlete_id: string;
  inviter_first_name: string | null;
  /** The ACTIVE inviter's current gym, `active` or `unlisted`. */
  gym: HomeGymRef;
}

export function parseInviterGym(d: unknown): InviterGym | null {
  const r = one(d);
  if (!r) return null;
  const inviter = str(r.inviter_athlete_id);
  const gym = parseGymRef(r.gym);
  return inviter && gym ? { inviter_athlete_id: inviter, inviter_first_name: str(r.inviter_first_name), gym } : null;
}

/** `get_my_inviter_gym`: the active inviter's current gym for GS-24, or null when there is none. Never raises server side. */
export async function getMyInviterGym(supabase: Client): Promise<GymResult<InviterGym | null>> {
  const { data, error } = await pendingRpc(supabase, "get_my_inviter_gym");
  if (error) return { ok: false, error: mapGymRpcError(error) };
  if (data == null) return { ok: true, data: null };
  const parsed = parseInviterGym(data);
  return parsed ? { ok: true, data: parsed } : { ok: false, error: UNEXPECTED };
}

/**
 * One gym's stored (normalized) Instagram handle, by id, or null when it has
 * none, the row cannot be read, or the read fails (never throws). For a gym
 * picked from a source that does not carry the handle, such as the inviter's
 * `_gym_brief` (jits-jtqh); a single-row read, never a list.
 */
export async function getGymInstagramHandle(supabase: Client, gymId: string): Promise<string | null> {
  try {
    const { data, error } = await supabase.from("gyms").select("instagram_handle").eq("id", gymId).maybeSingle();
    if (error || !data) return null;
    return str((data as { instagram_handle?: unknown }).instagram_handle);
  } catch {
    return null;
  }
}

// --- log_gym_city_unsupported (B4, spec 8.6) -------------------------------

/** Logs a non-US/Canada city at gym entry (PM9). The server never raises; fire and forget. */
export async function logGymCityUnsupported(
  supabase: Client,
  params: { cityText: string; gymName?: string | null },
): Promise<GymResult<null>> {
  const args: Record<string, unknown> = { p_city_text: params.cityText };
  if (params.gymName) args.p_gym_name = params.gymName;
  const { error } = await pendingRpc(supabase, "log_gym_city_unsupported", args);
  return error ? { ok: false, error: mapGymRpcError(error) } : { ok: true, data: null };
}

// --- gym_city_suggestions (jits-n1f3, jr_be parallel change) ---------------
// Not in `database.ts` yet, so it goes through `pendingRpc` like B4/B6; when
// the migration lands, run `npm run db:types` and switch to `supabase.rpc`.

/** One `gym_city_suggestions` row: a city that has listed gyms, busiest first. */
export interface GymCitySuggestion {
  /** "City, Region, Country", the same shape as a `@jits/shared/geo` list label. */
  city_label: string;
  city: string | null;
  region: string | null;
  country: string | null;
  gym_count: number;
}

function parseCitySuggestion(r: Row): GymCitySuggestion | null {
  const label = str(r.city_label)?.trim();
  if (!label) return null;
  return {
    city_label: label,
    city: str(r.city),
    region: str(r.region),
    country: str(r.country),
    gym_count: num(r.gym_count) ?? 0,
  };
}

/**
 * `gym_city_suggestions`: the cities of listed gyms, ordered by gym count
 * (server order kept), for the City field before the athlete types. A
 * backend without the function returns `RPC_MISSING`; callers fall back.
 */
export async function getGymCitySuggestions(
  supabase: Client,
  limit = 20,
): Promise<GymResult<GymCitySuggestion[]>> {
  const { data, error } = await pendingRpc(supabase, "gym_city_suggestions", { p_limit: limit });
  return rpcResult(data, error, (d) =>
    Array.isArray(d) ? rows(d).map(parseCitySuggestion).filter((r): r is GymCitySuggestion => r !== null) : null,
  );
}

// --- Admin queue (B6, spec 8.7) --------------------------------------------

export interface UnlistedGymStaffClaim {
  id: string;
  display_name: string | null;
}

export interface UnlistedGymAthlete {
  id: string;
  display_name: string | null;
  status: string | null;
}

export interface UnlistedGymEntry {
  gym_id: string;
  name: string;
  city_label: string | null;
  instagram_handle: string | null;
  athlete_count: number;
  waiting_days: number;
  created_at: string | null;
  staff_claim: UnlistedGymStaffClaim | null;
  /** Only from `adminGetUnlistedGymGroup`: every athlete on the entry, pending included. */
  athletes?: UnlistedGymAthlete[];
}

/** The best listed gym for a group (AQ-5): similarity at least 0.4, same city first. */
export interface UnlistedGymLikelyMatch {
  gym_id: string;
  name: string;
  city_label: string | null;
  similarity: number;
  same_city: boolean;
}

export interface UnlistedGymGroup {
  /** The anchor entry's id. */
  group_id: string;
  /** Most athletes first. */
  entries: UnlistedGymEntry[];
  /** Active athletes only. */
  athlete_count: number;
  entry_count: number;
  /** The oldest entry's whole days. */
  waiting_days: number;
  has_staff_claim: boolean;
  /** The anchor's. */
  city_label: string | null;
  likely_match: UnlistedGymLikelyMatch | null;
}

function parseEntry(r: Row): UnlistedGymEntry | null {
  const gymId = str(r.gym_id);
  const name = str(r.name);
  if (!gymId || !name) return null;
  const claim = isRow(r.staff_claim) && str(r.staff_claim.id) ? r.staff_claim : null;
  const entry: UnlistedGymEntry = {
    gym_id: gymId,
    name,
    city_label: str(r.city_label),
    instagram_handle: str(r.instagram_handle),
    athlete_count: num(r.athlete_count) ?? 0,
    waiting_days: num(r.waiting_days) ?? 0,
    created_at: str(r.created_at),
    staff_claim: claim ? { id: str(claim.id) as string, display_name: str(claim.display_name) } : null,
  };
  if (Array.isArray(r.athletes)) {
    entry.athletes = rows(r.athletes)
      .map((a) => (str(a.id) ? { id: str(a.id) as string, display_name: str(a.display_name), status: str(a.status) } : null))
      .filter((a): a is UnlistedGymAthlete => a !== null);
  }
  return entry;
}

function parseLikely(v: unknown): UnlistedGymLikelyMatch | null {
  if (!isRow(v)) return null;
  const id = str(v.gym_id);
  const name = str(v.name);
  return id && name
    ? { gym_id: id, name, city_label: str(v.city_label), similarity: num(v.similarity) ?? 0, same_city: bool(v.same_city) }
    : null;
}

export function parseUnlistedGymGroup(r: unknown): UnlistedGymGroup | null {
  if (!isRow(r)) return null;
  const groupId = str(r.group_id);
  if (!groupId) return null;
  const entries = rows(r.entries)
    .map(parseEntry)
    .filter((e): e is UnlistedGymEntry => e !== null);
  return {
    group_id: groupId,
    entries,
    athlete_count: num(r.athlete_count) ?? 0,
    entry_count: num(r.entry_count) ?? entries.length,
    waiting_days: num(r.waiting_days) ?? 0,
    has_staff_claim: bool(r.has_staff_claim),
    city_label: str(r.city_label),
    likely_match: parseLikely(r.likely_match),
  };
}

/** `admin_list_unlisted_gym_groups` (TABLE): the queue, clustered (AQ-2 to AQ-6). `limit` 1..500. */
export async function adminListUnlistedGymGroups(
  supabase: Client,
  params: { limit?: number } = {},
): Promise<GymResult<UnlistedGymGroup[]>> {
  const { data, error } = await pendingRpc(
    supabase,
    "admin_list_unlisted_gym_groups",
    params.limit != null ? { p_limit: params.limit } : {},
  );
  return adminResult(data, error, (d) =>
    Array.isArray(d) ? d.map(parseUnlistedGymGroup).filter((g): g is UnlistedGymGroup => g !== null) : null,
  );
}

/** `admin_get_unlisted_gym_group` (jsonb): the group containing the gym, each entry with its athletes. */
export async function adminGetUnlistedGymGroup(supabase: Client, gymId: string): Promise<GymResult<UnlistedGymGroup>> {
  const { data, error } = await pendingRpc(supabase, "admin_get_unlisted_gym_group", { p_gym_id: gymId });
  return adminResult(data, error, (d) => parseUnlistedGymGroup(one(d)));
}

export interface AdminPublishGymResult {
  gym_id: string;
  merged_gym_ids: string[];
  merge_log_ids: number[];
  athletes_notified: number;
  staff_claim_athlete_id: string | null;
  /** `grantManager` made the claimant a manager in the same transaction. */
  manager_granted: boolean;
  /** A repeat on an already published survivor: no push, no audit. */
  already_published: boolean;
}

/**
 * `admin_publish_gym`: publish the kept entry as a listed gym, merging the
 * other ticked entries into it (AQ-9). `grantManager` (AQ-9 "Make
 * {claimant} a manager") makes the staff claimant a manager in the same
 * transaction; no separate `admin_add_gym_manager` call is needed.
 * `gym_exists` (a listed gym with this name in the city) keeps its code and
 * `existingGymId`: merge into that gym instead.
 */
export async function adminPublishGym(
  supabase: Client,
  params: {
    gymId: string;
    name: string;
    cityLabel: string;
    instagram?: string | null;
    mergeEntryIds?: string[];
    grantManager?: boolean;
  },
): Promise<GymResult<AdminPublishGymResult>> {
  const args: Record<string, unknown> = {
    p_gym_id: params.gymId,
    p_name: params.name,
    p_city_label: params.cityLabel,
    p_merge_entry_ids: params.mergeEntryIds ?? [],
  };
  if (params.instagram) args.p_instagram = params.instagram;
  if (params.grantManager) args.p_grant_manager = true;
  const { data, error } = await pendingRpc(supabase, "admin_publish_gym", args);
  return adminResult(data, error, (d) => {
    const r = one(d);
    const gymId = r ? str(r.gym_id) : null;
    if (!r || !gymId) return null;
    return {
      gym_id: gymId,
      merged_gym_ids: strs(r.merged_gym_ids),
      merge_log_ids: nums(r.merge_log_ids),
      athletes_notified: num(r.athletes_notified) ?? 0,
      staff_claim_athlete_id: str(r.staff_claim_athlete_id),
      manager_granted: bool(r.manager_granted),
      already_published: bool(r.already_published),
    };
  });
}

export interface AdminMergeGymsResult {
  target_gym_id: string;
  merged_gym_ids: string[];
  athletes_moved: number;
  merge_log_ids: number[];
  athletes_notified: number;
}

/** `admin_merge_gyms`: merge the ticked entries into a listed gym (AQ-10). Idempotent. */
export async function adminMergeGyms(
  supabase: Client,
  params: { entryIds: string[]; targetGymId: string },
): Promise<GymResult<AdminMergeGymsResult>> {
  const { data, error } = await pendingRpc(supabase, "admin_merge_gyms", {
    p_entry_ids: params.entryIds,
    p_target_gym_id: params.targetGymId,
  });
  return adminResult(data, error, (d) => {
    const r = one(d);
    const target = r ? str(r.target_gym_id) : null;
    if (!r || !target) return null;
    return {
      target_gym_id: target,
      merged_gym_ids: strs(r.merged_gym_ids),
      athletes_moved: num(r.athletes_moved) ?? 0,
      merge_log_ids: nums(r.merge_log_ids),
      athletes_notified: num(r.athletes_notified) ?? 0,
    };
  });
}

export interface AdminRenameUnlistedGymResult {
  gym_id: string;
  name: string;
  city_label: string | null;
  status: GymStatus;
  normalized_name: string;
  core_key: string;
}

/** `admin_rename_unlisted_gym`: rename one still-unlisted entry; the keys recompute; no push. */
export async function adminRenameUnlistedGym(
  supabase: Client,
  params: { gymId: string; name: string; cityLabel?: string | null },
): Promise<GymResult<AdminRenameUnlistedGymResult>> {
  const args: Record<string, unknown> = { p_gym_id: params.gymId, p_name: params.name };
  if (params.cityLabel) args.p_city_label = params.cityLabel;
  const { data, error } = await pendingRpc(supabase, "admin_rename_unlisted_gym", args);
  return adminResult(data, error, (d) => {
    const r = one(d);
    const gymId = r ? str(r.gym_id) : null;
    const name = r ? str(r.name) : null;
    if (!r || !gymId || !name || !isGymStatus(r.status)) return null;
    return {
      gym_id: gymId,
      name,
      city_label: str(r.city_label),
      status: r.status,
      normalized_name: typeof r.normalized_name === "string" ? r.normalized_name : "",
      core_key: typeof r.core_key === "string" ? r.core_key : "",
    };
  });
}

/** One `admin_list_gym_merges` row (B6: 13 columns). */
export interface GymMergeLogRow {
  merge_log_id: number;
  merged_gym_id: string;
  merged_gym_name: string | null;
  merged_city_label: string | null;
  target_gym_id: string;
  target_gym_name: string | null;
  via: "publish" | "merge";
  athlete_count: number;
  actor_athlete_id: string | null;
  actor_display_name: string | null;
  created_at: string | null;
  undone_at: string | null;
  /** Show Undo (AQ-11) only when true. */
  can_undo: boolean;
}

function parseMergeRow(r: Row): GymMergeLogRow | null {
  const id = num(r.merge_log_id);
  const merged = str(r.merged_gym_id);
  const target = str(r.target_gym_id);
  if (id == null || !merged || !target) return null;
  return {
    merge_log_id: id,
    merged_gym_id: merged,
    merged_gym_name: str(r.merged_gym_name),
    merged_city_label: str(r.merged_city_label),
    target_gym_id: target,
    target_gym_name: str(r.target_gym_name),
    via: r.via === "publish" ? "publish" : "merge",
    athlete_count: num(r.athlete_count) ?? 0,
    actor_athlete_id: str(r.actor_athlete_id),
    actor_display_name: str(r.actor_display_name),
    created_at: str(r.created_at),
    undone_at: str(r.undone_at),
    can_undo: bool(r.can_undo),
  };
}

/** `admin_list_gym_merges` (TABLE): recent merges, newest first (AQ-11). `limit` 1..200. */
export async function adminListGymMerges(
  supabase: Client,
  params: { limit?: number } = {},
): Promise<GymResult<GymMergeLogRow[]>> {
  const { data, error } = await pendingRpc(
    supabase,
    "admin_list_gym_merges",
    params.limit != null ? { p_limit: params.limit } : {},
  );
  return adminResult(data, error, (d) =>
    Array.isArray(d) ? rows(d).map(parseMergeRow).filter((m): m is GymMergeLogRow => m !== null) : null,
  );
}

export interface AdminUndoGymMergeResult {
  merge_log_id: number;
  gym_id: string;
  target_gym_id: string;
  status: GymStatus;
  athletes_moved_back: number;
  /** The target's staff claimant who moved back (claim cleared on the target), else null. */
  cleared_staff_claim_athlete_id: string | null;
  /** That claimant still manages the target: the admin may remove the grant by hand. */
  claimant_manager_kept: boolean;
}

/** `admin_undo_gym_merge`: restore a merged entry to `unlisted` (AQ-11); no push. */
export async function adminUndoGymMerge(supabase: Client, mergeLogId: number): Promise<GymResult<AdminUndoGymMergeResult>> {
  const { data, error } = await pendingRpc(supabase, "admin_undo_gym_merge", { p_merge_log_id: mergeLogId });
  return adminResult(data, error, (d) => {
    const r = one(d);
    const id = r ? num(r.merge_log_id) : null;
    const gymId = r ? str(r.gym_id) : null;
    const target = r ? str(r.target_gym_id) : null;
    if (!r || id == null || !gymId || !target || !isGymStatus(r.status)) return null;
    return {
      merge_log_id: id,
      gym_id: gymId,
      target_gym_id: target,
      status: r.status,
      athletes_moved_back: num(r.athletes_moved_back) ?? 0,
      cleared_staff_claim_athlete_id: str(r.cleared_staff_claim_athlete_id),
      claimant_manager_kept: bool(r.claimant_manager_kept),
    };
  });
}

export interface AdminDetachAthleteResult {
  athlete_id: string;
  gym_id: string;
  /** A repeat after a detach: no second push. */
  already_detached: boolean;
}

/** `admin_detach_athlete`: make an athlete on an unlisted entry a free agent (AQ-13, PM12). */
export async function adminDetachAthlete(
  supabase: Client,
  params: { gymId: string; athleteId: string },
): Promise<GymResult<AdminDetachAthleteResult>> {
  const { data, error } = await pendingRpc(supabase, "admin_detach_athlete", {
    p_gym_id: params.gymId,
    p_athlete_id: params.athleteId,
  });
  return adminResult(data, error, (d) => {
    const r = one(d);
    const athleteId = r ? str(r.athlete_id) : null;
    const gymId = r ? str(r.gym_id) : null;
    return r && athleteId && gymId ? { athlete_id: athleteId, gym_id: gymId, already_detached: bool(r.already_detached) } : null;
  });
}
