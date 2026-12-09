/**
 * Rankings ladder and the admin "hide from rankings" tool (jits-022u, backend
 * jr_be `get_leaderboard`, `admin_set_ranking_hidden`, `admin_list_ranking_hidden`).
 *
 * The server owns who is on the ladder and each athlete's rank: hidden
 * athletes (first use: the App Store review accounts) are left out for
 * everyone but themselves, so the client must use the server `rank` and never
 * renumber rows. Results never throw; failures are `{ ok: false, error }`.
 */
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";
import { mapPostgrestError, type Result } from "./errors";
import { isMissingRpcError } from "./film-room";

type Client = SupabaseClient<Database>;

/** Untyped RPC call: these functions are not in `database.ts` until `npm run db:types` runs against the jits-022u migration. */
function rpc(supabase: Client, fn: string, args: Record<string, unknown> = {}) {
  const call = supabase.rpc as unknown as (
    f: string,
    a: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: PostgrestError | null }>;
  return call.call(supabase, fn, args);
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function num(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
}

function rpcFailure(error: PostgrestError): { ok: false; error: ReturnType<typeof mapPostgrestError> } {
  if (isMissingRpcError(error)) {
    return { ok: false, error: { code: "RPC_MISSING", message: "This needs the latest backend.", raw: error } };
  }
  return { ok: false, error: mapPostgrestError(error) };
}

function unknownFailure(err: unknown): { ok: false; error: { code: "UNKNOWN"; message: string } } {
  return { ok: false, error: { code: "UNKNOWN", message: err instanceof Error ? err.message : "Something went wrong." } };
}

// ---------------------------------------------------------------------------
// Ladder
// ---------------------------------------------------------------------------

/**
 * One ladder row: the old direct-select columns plus the server-computed rank.
 * get_leaderboard returns id, display_name, current_elo, primary_gym_id,
 * profile_photo_url, gender, gyms jsonb ({ name } or null) and rank int.
 */
export interface LeaderboardRow {
  id: string;
  rank: number;
  display_name: string;
  current_elo: number;
  primary_gym_id: string | null;
  gym_name: string | null;
  profile_photo_url: string | null;
  gender: "M" | "F" | null;
}

export const LEADERBOARD_LIMIT = 50;

/**
 * The gym name rides in `gyms`: jsonb `{ name }` or null from get_leaderboard,
 * or the embedded relation (`{ name }` or `[{ name }]`) of the fallback select.
 */
function gymNameOf(raw: Record<string, unknown>): string | null {
  const gyms = raw.gyms as { name?: unknown } | { name?: unknown }[] | null | undefined;
  if (!gyms) return null;
  return str(Array.isArray(gyms) ? gyms[0]?.name : gyms.name);
}

function toGender(value: unknown): "M" | "F" | null {
  return value === "M" || value === "F" ? value : null;
}

/** Parse ladder rows in server order. `fallbackRank` numbers rows by position (the pre-migration path only). */
export function parseLeaderboardRows(data: unknown, fallbackRank = false): LeaderboardRow[] {
  if (!Array.isArray(data)) return [];
  const out: LeaderboardRow[] = [];
  for (const value of data) {
    const raw = (value ?? {}) as Record<string, unknown>;
    const id = str(raw.id);
    // Fallback: number the rows actually kept, so a dropped malformed row leaves no gap.
    const rank = fallbackRank ? out.length + 1 : num(raw.rank);
    if (!id || rank == null) continue;
    out.push({
      id,
      rank,
      display_name: typeof raw.display_name === "string" ? raw.display_name : "",
      current_elo: num(raw.current_elo) ?? 0,
      primary_gym_id: str(raw.primary_gym_id),
      gym_name: gymNameOf(raw),
      profile_photo_url: str(raw.profile_photo_url),
      gender: toGender(raw.gender),
    });
  }
  return out;
}

/**
 * The Rankings ladder, best first, with the server's `rank` (hidden athletes
 * excluded except the caller; only active athletes with a rated match).
 *
 * FALLBACK (jits-022u, remove once jr_be `get_leaderboard` is on prod and the
 * OTA carrying this has been out for a release): a backend without the RPC
 * (PGRST202 / 42883) gets the old direct select, numbered by position, so an
 * OTA shipped before the migration does not break the tab.
 */
export async function getLeaderboard(
  supabase: Client,
  limit: number = LEADERBOARD_LIMIT,
): Promise<Result<LeaderboardRow[]>> {
  try {
    const { data, error } = await rpc(supabase, "get_leaderboard", { p_limit: limit });
    if (!error) return { ok: true, data: parseLeaderboardRows(data) };
    if (!isMissingRpcError(error)) return { ok: false, error: mapPostgrestError(error) };

    const legacy = await supabase
      .from("athletes")
      .select("id, display_name, current_elo, primary_gym_id, profile_photo_url, gender, gyms!fk_athletes_primary_gym(name)")
      .eq("status", "active")
      .gt("rated_match_count", 0)
      .order("current_elo", { ascending: false })
      .limit(limit);
    if (legacy.error) return { ok: false, error: mapPostgrestError(legacy.error) };
    return { ok: true, data: parseLeaderboardRows(legacy.data, true) };
  } catch (err) {
    return unknownFailure(err);
  }
}

// ---------------------------------------------------------------------------
// Admin: hide from rankings
// ---------------------------------------------------------------------------

/**
 * An athlete an admin has hidden from the ladder (admin_list_ranking_hidden:
 * id, display_name, first_name, last_name, profile_photo_url, avatar_url,
 * current_elo, rated_match_count, status).
 */
export interface RankingHiddenAthlete {
  id: string;
  display_name: string;
  /** `profile_photo_url`, else `avatar_url`, else null (the avatar shows initials). */
  profile_photo_url: string | null;
  current_elo: number | null;
  rated_match_count: number | null;
  status: string | null;
}

export function parseRankingHidden(data: unknown): RankingHiddenAthlete[] {
  if (!Array.isArray(data)) return [];
  const out: RankingHiddenAthlete[] = [];
  for (const value of data) {
    const raw = (value ?? {}) as Record<string, unknown>;
    const id = str(raw.id) ?? str(raw.athlete_id);
    if (!id) continue;
    const fullName = [str(raw.first_name), str(raw.last_name)].filter(Boolean).join(" ");
    out.push({
      id,
      // display_name first; the legal name only when an athlete has none.
      display_name: str(raw.display_name) ?? fullName,
      profile_photo_url: str(raw.profile_photo_url) ?? str(raw.avatar_url),
      current_elo: num(raw.current_elo),
      rated_match_count: num(raw.rated_match_count),
      status: str(raw.status),
    });
  }
  return out;
}

/** Admin-only: every athlete hidden from the ladder. Non-admin gets `NOT_ADMIN`; an older backend gets `RPC_MISSING`. */
export async function adminListRankingHidden(supabase: Client): Promise<Result<RankingHiddenAthlete[]>> {
  try {
    const { data, error } = await rpc(supabase, "admin_list_ranking_hidden");
    if (error) return rpcFailure(error);
    return { ok: true, data: parseRankingHidden(data) };
  } catch (err) {
    return unknownFailure(err);
  }
}

/** Admin-only: hide (`hidden: true`) or unhide an athlete from the ladder and rank numbers. */
export async function adminSetRankingHidden(
  supabase: Client,
  params: { athleteId: string; hidden: boolean },
): Promise<Result<null>> {
  try {
    const { error } = await rpc(supabase, "admin_set_ranking_hidden", {
      p_athlete_id: params.athleteId,
      p_hidden: params.hidden,
    });
    if (error) return rpcFailure(error);
    return { ok: true, data: null };
  } catch (err) {
    return unknownFailure(err);
  }
}
