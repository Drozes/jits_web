/**
 * Typed wrappers for the unlisted-gym RPCs (jits-6mk1.1; spec
 * `specs/gym-signup-private-gyms/spec.md` sections 8 and 9.4; backend epic
 * jr_be-8csw).
 *
 * - `searchGyms`, `previewNewGym`: jr_be B3 (`20261211100200`), landed; typed
 *   from `database.ts`.
 * - `setMyHomeGym`, `getMyInviterGym`, `logGymCityUnsupported`: jr_be B4
 *   (`20261211100300`), NOT landed when this was written; signatures are
 *   from spec 8.3 to 8.6. See the "PENDING B4/B6" section below.
 * - The admin queue RPCs: jr_be B6 (`20261211100500`), NOT landed; spec 8.7.
 *
 * Every wrapper returns `Result<T>` and never throws. Server refusals (P0001
 * with a HINT) map through `GYM_HINTS` (spec 9.4), then the shared table. An
 * RPC that does not exist yet maps to `RPC_MISSING`.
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
}

export type GymResult<T> = { ok: true; data: T } | { ok: false; error: GymDomainError };

/** AQ-12's error toast, the copy of every admin refusal. */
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
  invalid_arguments: { code: "INVALID_ARGUMENTS", message: "Something's missing. Try again." },
  not_authorized: { code: "NOT_AUTHORIZED", message: "Sign in again to pick your gym." },
  not_admin: ADMIN_FAILED,
  target_not_public: ADMIN_FAILED,
  gym_not_unlisted: ADMIN_FAILED,
  gym_not_found: ADMIN_FAILED,
  already_undone: ADMIN_FAILED,
  athlete_not_on_gym: ADMIN_FAILED,
};

/** Maps a PostgREST error from a gym RPC (spec 9.4 first, then the shared mapping). */
export function mapGymRpcError(error: PostgrestError): GymDomainError {
  if (isMissingRpcError(error)) {
    return { code: "RPC_MISSING", message: "This needs the latest backend.", raw: error };
  }
  const hint = error.hint ?? "";
  if (hint && Object.prototype.hasOwnProperty.call(GYM_HINTS, hint)) {
    const out: GymDomainError = { ...GYM_HINTS[hint], hint, raw: error };
    if (hint === "gym_exists" && typeof error.details === "string" && error.details.trim()) {
      out.existingGymId = error.details.trim();
    }
    return out;
  }
  const shared = domainErrorFromHint(hint, null);
  if (hint && shared.code !== "UNKNOWN") return { ...shared, hint, raw: error };
  return { ...mapPostgrestError(error), ...(hint ? { hint } : {}) };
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

function rpcResult<T>(data: unknown, error: PostgrestError | null, parse: (d: unknown) => T | null): GymResult<T> {
  if (error) return { ok: false, error: mapGymRpcError(error) };
  const parsed = parse(data);
  return parsed === null ? { ok: false, error: UNEXPECTED } : { ok: true, data: parsed };
}

// ---------------------------------------------------------------------------
// search_gyms (B3, spec 8.1)
// ---------------------------------------------------------------------------

/** One `search_gyms` row (snake case, as the RPC returns it, so `rankGyms` takes it). */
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

/** `search_gyms`: the picker search, server ordered (tier, prefix, score, name). */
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
// preview_new_gym (B3, spec 8.2)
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
  /** GS-19: up to 3 close listed gyms. */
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
// PENDING B4/B6. The RPCs below are not in jr_be yet (B4 20261211100300 and
// B6 20261211100500 were being built when this was written). Names,
// arguments and result shapes come from spec 8.3 to 8.7; the guesses where
// the spec is silent are marked GUESS. When the slices land: run
// `npm run db:types`, switch `pendingRpc` calls to typed `supabase.rpc`, and
// re-check every GUESS against `docs/rpc-contracts.md`.
// ===========================================================================

/** Untyped RPC call for functions not yet in `database.ts`. */
function pendingRpc(supabase: Client, fn: string, args: Record<string, unknown> = {}) {
  const call = supabase.rpc as unknown as (
    f: string,
    a: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: PostgrestError | null }>;
  return call.call(supabase, fn, args);
}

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
  if (!id || !name) return null;
  return { id, name, city_label: str(v.city_label), status: isGymStatus(v.status) ? v.status : "active" };
}

// --- set_my_home_gym (B4, spec 8.3) ----------------------------------------

export type SetMyHomeGymInput =
  | { mode: "free_agent" }
  | { mode: "existing"; gymId: string; staffClaim?: boolean }
  | { mode: "new"; name: string; cityLabel: string; instagram?: string | null; staffClaim?: boolean };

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
  return { outcome: r.outcome as SetMyHomeGymOutcome, gym: parseGymRef(r.gym) };
}

/**
 * `set_my_home_gym`: the ONE atomic write of the caller's gym (free agent, an
 * existing gym, or a new or joined unlisted entry). Never pair it with a
 * direct `primary_gym_id` write. A pending athlete with complete fields
 * activates inside this call.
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
  const { data, error } = await pendingRpc(supabase, "set_my_home_gym", args);
  return rpcResult(data, error, parseSetMyHomeGym);
}

// --- get_my_inviter_gym (B4, spec 8.5) -------------------------------------

export interface InviterGym {
  inviter_athlete_id: string;
  inviter_first_name: string | null;
  gym: HomeGymRef;
}

export function parseInviterGym(d: unknown): InviterGym | null {
  const r = one(d);
  if (!r) return null;
  const inviter = str(r.inviter_athlete_id);
  const gym = parseGymRef(r.gym);
  return inviter && gym ? { inviter_athlete_id: inviter, inviter_first_name: str(r.inviter_first_name), gym } : null;
}

/** `get_my_inviter_gym`: the inviter's current gym for GS-24, or null when there is none. */
export async function getMyInviterGym(supabase: Client): Promise<GymResult<InviterGym | null>> {
  const { data, error } = await pendingRpc(supabase, "get_my_inviter_gym");
  if (error) return { ok: false, error: mapGymRpcError(error) };
  return { ok: true, data: data == null ? null : parseInviterGym(data) };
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
  athlete_count: number;
  waiting_days: number;
  staff_claim: UnlistedGymStaffClaim | null;
  /** Only from `adminGetUnlistedGymGroup`. */
  athletes?: UnlistedGymAthlete[];
}

/** GUESS: spec 8.7 types `likely_match` as jsonb without fields; assumed {gym_id|id, name, city_label}. */
export interface UnlistedGymLikelyMatch {
  gym_id: string;
  name: string;
  city_label: string | null;
}

export interface UnlistedGymGroup {
  group_id: string;
  entries: UnlistedGymEntry[];
  athlete_count: number;
  entry_count: number;
  waiting_days: number;
  has_staff_claim: boolean;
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
    athlete_count: num(r.athlete_count) ?? 0,
    waiting_days: num(r.waiting_days) ?? 0,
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
  const id = str(v.gym_id) ?? str(v.id);
  const name = str(v.name);
  return id && name ? { gym_id: id, name, city_label: str(v.city_label) } : null;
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

/** `admin_list_unlisted_gym_groups`: the queue, clustered (AQ-2 to AQ-6). */
export async function adminListUnlistedGymGroups(
  supabase: Client,
  params: { limit?: number } = {},
): Promise<GymResult<UnlistedGymGroup[]>> {
  const { data, error } = await pendingRpc(
    supabase,
    "admin_list_unlisted_gym_groups",
    params.limit != null ? { p_limit: params.limit } : {},
  );
  return rpcResult(data, error, (d) =>
    Array.isArray(d) ? d.map(parseUnlistedGymGroup).filter((g): g is UnlistedGymGroup => g !== null) : null,
  );
}

/**
 * `admin_get_unlisted_gym_group`: one group with each entry's athletes.
 * GUESS: the spec gives no return shape; assumed one group row (jsonb or a
 * one-row TABLE) in the list's shape, with `entries[].athletes`.
 */
export async function adminGetUnlistedGymGroup(supabase: Client, gymId: string): Promise<GymResult<UnlistedGymGroup>> {
  const { data, error } = await pendingRpc(supabase, "admin_get_unlisted_gym_group", { p_gym_id: gymId });
  return rpcResult(data, error, (d) => parseUnlistedGymGroup(one(d)));
}

export interface AdminPublishGymResult {
  gym_id: string;
  merged_gym_ids: string[];
  athletes_notified: number;
  staff_claim_athlete_id: string | null;
}

/**
 * `admin_publish_gym`: publish the kept entry as a listed gym, merging the
 * other ticked entries into it (AQ-9). "Make {claimant} a manager" is a
 * separate `admin_add_gym_manager` call after this succeeds (PM4).
 */
export async function adminPublishGym(
  supabase: Client,
  params: { gymId: string; name: string; cityLabel: string; instagram?: string | null; mergeEntryIds?: string[] },
): Promise<GymResult<AdminPublishGymResult>> {
  const args: Record<string, unknown> = {
    p_gym_id: params.gymId,
    p_name: params.name,
    p_city_label: params.cityLabel,
    p_merge_entry_ids: params.mergeEntryIds ?? [],
  };
  if (params.instagram) args.p_instagram = params.instagram;
  const { data, error } = await pendingRpc(supabase, "admin_publish_gym", args);
  return rpcResult(data, error, (d) => {
    const r = one(d);
    const gymId = r ? str(r.gym_id) : null;
    if (!r || !gymId) return null;
    return {
      gym_id: gymId,
      merged_gym_ids: strs(r.merged_gym_ids),
      athletes_notified: num(r.athletes_notified) ?? 0,
      staff_claim_athlete_id: str(r.staff_claim_athlete_id),
    };
  });
}

export interface AdminMergeGymsResult {
  target_gym_id: string;
  merged_gym_ids: string[];
  athletes_moved: number;
  merge_log_ids: number[];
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
  return rpcResult(data, error, (d) => {
    const r = one(d);
    const target = r ? str(r.target_gym_id) : null;
    if (!r || !target) return null;
    return {
      target_gym_id: target,
      merged_gym_ids: strs(r.merged_gym_ids),
      athletes_moved: num(r.athletes_moved) ?? 0,
      merge_log_ids: nums(r.merge_log_ids),
    };
  });
}

/** `admin_rename_unlisted_gym`: rename one still-unlisted entry (no push). GUESS: the result is ignored. */
export async function adminRenameUnlistedGym(
  supabase: Client,
  params: { gymId: string; name: string; cityLabel?: string | null },
): Promise<GymResult<null>> {
  const args: Record<string, unknown> = { p_gym_id: params.gymId, p_name: params.name };
  if (params.cityLabel) args.p_city_label = params.cityLabel;
  const { error } = await pendingRpc(supabase, "admin_rename_unlisted_gym", args);
  return error ? { ok: false, error: mapGymRpcError(error) } : { ok: true, data: null };
}

/**
 * GUESS: spec 8.7 says "rows from gym_merge_log joined to gym names"; the
 * name columns are assumed to be `merged_gym_name` and `target_gym_name`.
 */
export interface GymMergeLogRow {
  id: number;
  merged_gym_id: string;
  merged_gym_name: string | null;
  target_gym_id: string;
  target_gym_name: string | null;
  previous_status: string | null;
  athlete_ids: string[];
  via: "publish" | "merge";
  actor_athlete_id: string | null;
  created_at: string | null;
  undone_at: string | null;
}

function parseMergeRow(r: Row): GymMergeLogRow | null {
  const id = num(r.id);
  const merged = str(r.merged_gym_id);
  const target = str(r.target_gym_id);
  if (id == null || !merged || !target) return null;
  return {
    id,
    merged_gym_id: merged,
    merged_gym_name: str(r.merged_gym_name),
    target_gym_id: target,
    target_gym_name: str(r.target_gym_name),
    previous_status: str(r.previous_status),
    athlete_ids: strs(r.athlete_ids),
    via: r.via === "publish" ? "publish" : "merge",
    actor_athlete_id: str(r.actor_athlete_id),
    created_at: str(r.created_at),
    undone_at: str(r.undone_at),
  };
}

/** `admin_list_gym_merges`: recent merges, newest first (AQ-11). */
export async function adminListGymMerges(
  supabase: Client,
  params: { limit?: number } = {},
): Promise<GymResult<GymMergeLogRow[]>> {
  const { data, error } = await pendingRpc(
    supabase,
    "admin_list_gym_merges",
    params.limit != null ? { p_limit: params.limit } : {},
  );
  return rpcResult(data, error, (d) =>
    Array.isArray(d) ? rows(d).map(parseMergeRow).filter((m): m is GymMergeLogRow => m !== null) : null,
  );
}

/** `admin_undo_gym_merge`: restore a merged entry (AQ-11). GUESS: the result is ignored. */
export async function adminUndoGymMerge(supabase: Client, mergeLogId: number): Promise<GymResult<null>> {
  const { error } = await pendingRpc(supabase, "admin_undo_gym_merge", { p_merge_log_id: mergeLogId });
  return error ? { ok: false, error: mapGymRpcError(error) } : { ok: true, data: null };
}

/** `admin_detach_athlete`: make an athlete on an unlisted entry a free agent (AQ-13, PM12). */
export async function adminDetachAthlete(
  supabase: Client,
  params: { gymId: string; athleteId: string },
): Promise<GymResult<{ athlete_id: string; gym_id: string }>> {
  const { data, error } = await pendingRpc(supabase, "admin_detach_athlete", {
    p_gym_id: params.gymId,
    p_athlete_id: params.athleteId,
  });
  return rpcResult(data, error, (d) => {
    const r = one(d);
    const athleteId = r ? str(r.athlete_id) : null;
    const gymId = r ? str(r.gym_id) : null;
    return athleteId && gymId ? { athlete_id: athleteId, gym_id: gymId } : null;
  });
}
