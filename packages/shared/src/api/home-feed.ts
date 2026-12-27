/**
 * The Home highlight feed (jits_web specs/home-feed section 4):
 * `get_home_flags` and `get_home_feed`.
 *
 * Both read as "off" from a backend that does not have them yet, and every
 * flag is fail closed. The parsers are tolerant: a post the client cannot
 * draw (an unknown `kind`, a missing reel) is dropped, never a failed page.
 * The server's order is kept exactly; nothing here sorts.
 */
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";
import { mapPostgrestError, type DomainError, type Result } from "./errors";
import { isMissingRpcError } from "./film-room";
import { toPublicHighlightItem, type PublicHighlightItem } from "./highlight-share";

type Client = SupabaseClient<Database>;

export interface HomeFlags {
  /** The new Home is on. */
  feed: boolean;
  /** The centred post may play silently. */
  autoplay: boolean;
  /** The strip may ask for location. */
  nearbyAsk: boolean;
}

export const HOME_FLAGS_OFF: HomeFlags = { feed: false, autoplay: false, nearbyAsk: false };

export type HomeScope = "for_you" | "my_gym";

/** Precedence: own, timed_by_you, friend, gym_mate, other. */
export type HomeRelation = "own" | "timed_by_you" | "friend" | "gym_mate" | "other";

export interface HomeAthlete {
  athleteId: string;
  displayName: string;
  firstName: string | null;
  lastName: string | null;
  profilePhotoUrl: string | null;
  isViewer: boolean;
}

export interface HomeSessionGym {
  id: string;
  name: string;
  isMine: boolean;
}

/** A day at a gym. */
export interface HomeSession {
  /** Stable: "<day>:<gym id or 'none'>". */
  key: string;
  /** The completion day in the caller's time zone, `YYYY-MM-DD`. */
  day: string;
  gym: HomeSessionGym | null;
  /** Posts of this session visible to the viewer in this scope. */
  highlights: number;
}

export type HomeReel = PublicHighlightItem & {
  /** The viewer's own reel (`relation: "own"` on the wire). */
  isOwn: boolean;
};

export interface HomePost {
  kind: "highlight";
  /** The match id: one post per match. */
  id: string;
  relation: HomeRelation;
  session: HomeSession;
  outcome: "win" | "draw";
  /** Winner first; on a draw the reel's athlete first. */
  athletes: [HomeAthlete, HomeAthlete];
  /** Submission display name; null when unknown or a decision. */
  method: string | null;
  elapsedS: number | null;
  completedAt: string;
  /** Only on own posts. */
  ownEloDelta: number | null;
  reel: HomeReel;
  /** Further reels of this match the viewer may see (a timekeeper's second). */
  alternates: HomeReel[];
}

/** Opaque: pass it back unchanged. */
export type HomeCursor = Record<string, unknown>;

export interface HomeFeedPage {
  /** False (with no items) while the feed flag is off or the RPC is missing. */
  enabled: boolean;
  scope: HomeScope;
  hasGym: boolean;
  items: HomePost[];
  nextCursor: HomeCursor | null;
}

export interface GetHomeFeedOptions {
  scope?: HomeScope;
  limit?: number;
  cursor?: HomeCursor | null;
  /** IANA zone for the session days. */
  timeZone?: string;
}

interface RpcResponse {
  data: unknown;
  error: PostgrestError | null;
}

/** The two functions are newer than the generated database types. */
function callRpc(supabase: Client, fn: string, args?: Record<string, unknown>): PromiseLike<RpcResponse> {
  const rpc = supabase.rpc as unknown as (f: string, a?: Record<string, unknown>) => PromiseLike<RpcResponse>;
  return rpc.call(supabase, fn, args);
}

const MALFORMED: DomainError = { code: "UNKNOWN", message: "Unexpected response from the server." };

function unexpected(context: string, err: unknown): DomainError {
  console.error(`[shared] ${context} failed`, err);
  return { code: "UNKNOWN", message: "Something went wrong. Check your connection and try again." };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function intOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

function relationOf(value: unknown): HomeRelation {
  switch (value) {
    case "own":
    case "timed_by_you":
    case "friend":
    case "gym_mate":
      return value;
    default:
      return "other";
  }
}

export function toHomeFlags(raw: unknown): HomeFlags {
  if (!isObject(raw)) return HOME_FLAGS_OFF;
  return { feed: raw.feed === true, autoplay: raw.autoplay === true, nearbyAsk: raw.nearby_ask === true };
}

function toHomeAthlete(raw: unknown): HomeAthlete | null {
  if (!isObject(raw)) return null;
  const athleteId = str(raw.athlete_id);
  if (!athleteId) return null;
  return {
    athleteId,
    displayName: str(raw.display_name) ?? "Athlete",
    firstName: str(raw.first_name),
    lastName: str(raw.last_name),
    profilePhotoUrl: str(raw.profile_photo_url),
    isViewer: raw.is_viewer === true,
  };
}

function toHomeSession(raw: unknown): HomeSession | null {
  if (!isObject(raw)) return null;
  const key = str(raw.key);
  const day = str(raw.day);
  if (!key || !day) return null;
  const gym = isObject(raw.gym) ? raw.gym : null;
  const gymId = gym ? str(gym.id) : null;
  const gymName = gym ? str(gym.name) : null;
  return {
    key,
    day,
    gym: gymId && gymName ? { id: gymId, name: gymName, isMine: gym?.is_mine === true } : null,
    highlights: Math.max(0, intOrNull(raw.highlights) ?? 0),
  };
}

function toHomeReel(raw: unknown): HomeReel | null {
  const item = toPublicHighlightItem(raw);
  if (!item) return null;
  return { ...item, isOwn: isObject(raw) && raw.relation === "own" };
}

/** One post, or null for anything this client cannot draw. */
export function toHomePost(raw: unknown): HomePost | null {
  if (!isObject(raw) || raw.kind !== "highlight") return null;
  const id = str(raw.id);
  const session = toHomeSession(raw.session);
  const reel = toHomeReel(raw.reel);
  const completedAt = str(raw.completed_at);
  const outcome = raw.outcome === "win" || raw.outcome === "draw" ? raw.outcome : null;
  const athletes = Array.isArray(raw.athletes) ? raw.athletes.map(toHomeAthlete) : [];
  const [first, second] = athletes;
  if (!id || !session || !reel || !completedAt || !outcome || !first || !second) return null;
  const relation = relationOf(raw.relation);
  const alternates = Array.isArray(raw.alternates)
    ? raw.alternates.map(toHomeReel).filter((r): r is HomeReel => r !== null)
    : [];
  return {
    kind: "highlight",
    id,
    relation,
    session,
    outcome,
    athletes: [first, second],
    method: str(raw.method),
    elapsedS: intOrNull(raw.elapsed_s),
    completedAt,
    ownEloDelta: relation === "own" ? intOrNull(raw.own_elo_delta) : null,
    reel,
    alternates,
  };
}

export async function getHomeFlags(supabase: Client): Promise<Result<HomeFlags>> {
  try {
    const { data, error } = await callRpc(supabase, "get_home_flags");
    if (error) {
      if (isMissingRpcError(error)) return { ok: true, data: HOME_FLAGS_OFF };
      return { ok: false, error: mapPostgrestError(error, "home_flags") };
    }
    if (!isObject(data)) return { ok: false, error: MALFORMED };
    return { ok: true, data: toHomeFlags(data) };
  } catch (err) {
    return { ok: false, error: unexpected("getHomeFlags", err) };
  }
}

/**
 * One page of the feed. A cursor the server rejects comes back as
 * `INVALID_ARGUMENTS`: the caller starts again from the first page.
 */
export async function getHomeFeed(supabase: Client, options: GetHomeFeedOptions = {}): Promise<Result<HomeFeedPage>> {
  const scope = options.scope ?? "for_you";
  const args: Record<string, unknown> = { p_scope: scope };
  if (options.limit != null) args.p_limit = options.limit;
  if (options.cursor) args.p_cursor = options.cursor;
  if (options.timeZone) args.p_tz = options.timeZone;
  try {
    const { data, error } = await callRpc(supabase, "get_home_feed", args);
    if (error) {
      if (isMissingRpcError(error)) {
        return { ok: true, data: { enabled: false, scope, hasGym: false, items: [], nextCursor: null } };
      }
      if (error.hint === "invalid_cursor") {
        return { ok: false, error: { code: "INVALID_ARGUMENTS", message: "The feed has to start again.", raw: error } };
      }
      return { ok: false, error: mapPostgrestError(error, "home_feed") };
    }
    if (!isObject(data) || !Array.isArray(data.items)) return { ok: false, error: MALFORMED };
    return {
      ok: true,
      data: {
        enabled: data.enabled === true,
        scope: data.scope === "my_gym" ? "my_gym" : "for_you",
        hasGym: data.has_gym === true,
        items: data.items.map(toHomePost).filter((p): p is HomePost => p !== null),
        nextCursor: isObject(data.next_cursor) ? data.next_cursor : null,
      },
    };
  } catch (err) {
    return { ok: false, error: unexpected("getHomeFeed", err) };
  }
}
