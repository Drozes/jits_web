/**
 * Friend requests (PFA Track 3, jr_be BE-B `20261218100100_friend_requests`).
 * Keyed by athlete id, not request id, so the athlete profile and the Friends
 * screen share one API. `remove_friend` (friends.ts) stays the Unfriend action.
 *
 * Every wrapper returns `Result<T>` and never throws. RPC errors map through
 * the shared HINT table (`errors.ts`, contract section 5). The functions are
 * called through one string-keyed helper (the cast-call pattern of
 * `friends.ts`), which every wrapper shares. A backend without the RPCs
 * ("function not found") reads as disabled: the two reads return
 * `enabled:false` with `ok:true`, and a mutation is FRIEND_REQUESTS_DISABLED.
 */
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";
import { mapPostgrestError, type DomainError, type Result } from "./errors";
import { isMissingRpcError } from "./film-room";

type Client = SupabaseClient<Database>;

export type RelationshipStatus = "self" | "none" | "outgoing" | "incoming" | "friends" | "blocked";

export interface Relationship {
  /** False while `friend_requests_enabled` is off (hide every friend request UI). */
  enabled: boolean;
  status: RelationshipStatus;
  /** The open request between the pair (outgoing or incoming), else null. */
  requestId: string | null;
  /** False while a cooldown or the daily cap applies; the reason is never exposed. */
  canRequest: boolean;
}

export interface FriendRequest {
  requestId: string;
  /** The other party: the requester on an incoming row, the recipient on an outgoing one. */
  athleteId: string;
  displayName: string;
  firstName: string | null;
  lastName: string | null;
  /** Raw `profile_photo_url`; resolve with `resolveProfilePhotoUrl`. */
  profilePhotoUrl: string | null;
  currentElo: number;
  gymName: string | null;
  createdAt: string;
  expiresAt: string;
}

export interface FriendRequests {
  enabled: boolean;
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
}

const RELATIONSHIP_STATUSES: readonly RelationshipStatus[] = ["self", "none", "outgoing", "incoming", "friends", "blocked"];

export const RELATIONSHIP_OFF: Relationship = { enabled: false, status: "none", requestId: null, canRequest: false };
export const FRIEND_REQUESTS_OFF: FriendRequests = { enabled: false, incoming: [], outgoing: [] };

const DISABLED_ERROR: DomainError = {
  code: "FRIEND_REQUESTS_DISABLED",
  message: "Friend requests aren't available yet.",
};
const MALFORMED: DomainError = { code: "UNKNOWN", message: "Unexpected response from the server." };

/**
 * Hints whose friend copy differs from the global table, applied only to the
 * friend mutations (the mutations.ts GYM_INSTAGRAM_HINT_ERRORS pattern). The
 * global table stays untouched for these hints, so Block elsewhere keeps its
 * own reading (moderation-copy.ts maps the raw hint itself).
 */
const FRIEND_HINT_ERRORS: Record<string, { code: DomainError["code"]; message: string }> = {
  // Decline and block on yourself: block_athlete's own refusal, reached
  // through decline_friend_request p_block.
  cannot_block_self: { code: "INVALID_ATHLETE", message: "You can't add yourself." },
};

/** A friend mutation's error: the local friend copy first, else the global mapping. */
function mapFriendError(error: PostgrestError, fn: string): DomainError {
  const local =
    error.code === "P0001" && error.hint && Object.prototype.hasOwnProperty.call(FRIEND_HINT_ERRORS, error.hint)
      ? FRIEND_HINT_ERRORS[error.hint]
      : undefined;
  if (local) return { ...local, raw: error };
  return mapPostgrestError(error, fn);
}

type RpcResponse = { data: unknown; error: PostgrestError | null };

async function call(supabase: Client, fn: string, args: Record<string, unknown>): Promise<RpcResponse> {
  const rpc = supabase.rpc as unknown as (f: string, a: Record<string, unknown>) => PromiseLike<RpcResponse>;
  return rpc.call(supabase, fn, args);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function strOrNull(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function thrown(err: unknown): DomainError {
  return { code: "UNKNOWN", message: err instanceof Error ? err.message : "Something went wrong." };
}

/** `get_athlete_relationship` body; null when it is not an object. */
export function parseRelationship(data: unknown): Relationship | null {
  if (!isObject(data)) return null;
  // Flag off: always 'none', even for the caller's own id, so callers must not rely on 'self' while disabled.
  if (data.enabled !== true) return { ...RELATIONSHIP_OFF };
  const status = RELATIONSHIP_STATUSES.includes(data.status as RelationshipStatus)
    ? (data.status as RelationshipStatus)
    : "none";
  return {
    enabled: true,
    status,
    requestId: strOrNull(data.request_id),
    canRequest: data.can_request === true,
  };
}

/** One `Req` row; null when it has no request or athlete id (that row only is dropped). */
export function parseFriendRequest(raw: unknown): FriendRequest | null {
  if (!isObject(raw)) return null;
  const requestId = strOrNull(raw.request_id);
  const athleteId = strOrNull(raw.athlete_id);
  if (!requestId || !athleteId) return null;
  const elo = typeof raw.current_elo === "number" ? raw.current_elo : Number(raw.current_elo);
  return {
    requestId,
    athleteId,
    displayName: typeof raw.display_name === "string" ? raw.display_name : "",
    firstName: strOrNull(raw.first_name),
    lastName: strOrNull(raw.last_name),
    profilePhotoUrl: strOrNull(raw.profile_photo_url),
    currentElo: Number.isFinite(elo) ? elo : 0,
    gymName: strOrNull(raw.gym_name),
    createdAt: typeof raw.created_at === "string" ? raw.created_at : "",
    expiresAt: typeof raw.expires_at === "string" ? raw.expires_at : "",
  };
}

function parseRows(value: unknown): FriendRequest[] {
  return Array.isArray(value) ? value.map(parseFriendRequest).filter((r): r is FriendRequest => r !== null) : [];
}

/** `get_friend_requests` body; null when it is not an object. */
export function parseFriendRequests(data: unknown): FriendRequests | null {
  if (!isObject(data)) return null;
  if (data.enabled !== true) return { ...FRIEND_REQUESTS_OFF, incoming: [], outgoing: [] };
  return { enabled: true, incoming: parseRows(data.incoming), outgoing: parseRows(data.outgoing) };
}

/** The pair's state for the profile button. Never raises for the target. */
export async function getAthleteRelationship(supabase: Client, athleteId: string): Promise<Result<Relationship>> {
  try {
    const { data, error } = await call(supabase, "get_athlete_relationship", { p_athlete_id: athleteId });
    if (error) {
      if (isMissingRpcError(error)) return { ok: true, data: { ...RELATIONSHIP_OFF } };
      return { ok: false, error: mapPostgrestError(error, "friend_relationship") };
    }
    const parsed = parseRelationship(data);
    return parsed ? { ok: true, data: parsed } : { ok: false, error: MALFORMED };
  } catch (err) {
    return { ok: false, error: thrown(err) };
  }
}

/** Open (pending, unexpired) requests both ways, newest first. */
export async function getFriendRequests(supabase: Client): Promise<Result<FriendRequests>> {
  try {
    const { data, error } = await call(supabase, "get_friend_requests", {});
    if (error) {
      if (isMissingRpcError(error)) return { ok: true, data: { ...FRIEND_REQUESTS_OFF, incoming: [], outgoing: [] } };
      return { ok: false, error: mapPostgrestError(error, "friend_requests") };
    }
    const parsed = parseFriendRequests(data);
    return parsed ? { ok: true, data: parsed } : { ok: false, error: MALFORMED };
  } catch (err) {
    return { ok: false, error: thrown(err) };
  }
}

/**
 * Run a friend mutation. A success body that is not an object, or that
 * `parse` rejects (returns null), is MALFORMED: never a made-up success.
 */
async function mutate<T>(
  supabase: Client,
  fn: string,
  args: Record<string, unknown>,
  parse: (body: Record<string, unknown>) => T | null,
): Promise<Result<T>> {
  try {
    const { data, error } = await call(supabase, fn, args);
    if (error) {
      if (isMissingRpcError(error)) return { ok: false, error: { ...DISABLED_ERROR } };
      return { ok: false, error: mapFriendError(error, fn) };
    }
    const parsed = isObject(data) ? parse(data) : null;
    return parsed === null ? { ok: false, error: { ...MALFORMED } } : { ok: true, data: parsed };
  } catch (err) {
    return { ok: false, error: thrown(err) };
  }
}

/**
 * Send (or re-send, idempotently). `friends` means the target had already
 * asked the caller, so the server accepted both at once (mutual auto-accept).
 */
export function sendFriendRequest(
  supabase: Client,
  athleteId: string,
): Promise<Result<{ status: "requested" | "friends"; requestId: string | null }>> {
  return mutate(supabase, "send_friend_request", { p_athlete_id: athleteId }, (b) => {
    if (b.status !== "requested" && b.status !== "friends") return null;
    const status: "requested" | "friends" = b.status;
    return { status, requestId: status === "friends" ? null : strOrNull(b.request_id) };
  });
}

/** Withdraw the caller's open request to the athlete; `false` when there was none. */
export function cancelFriendRequest(supabase: Client, athleteId: string): Promise<Result<{ cancelled: boolean }>> {
  return mutate(supabase, "cancel_friend_request", { p_athlete_id: athleteId }, (b) =>
    typeof b.cancelled === "boolean" ? { cancelled: b.cancelled } : null,
  );
}

/** Accept the athlete's open request to the caller. */
export function acceptFriendRequest(supabase: Client, athleteId: string): Promise<Result<{ status: "friends" }>> {
  return mutate(supabase, "accept_friend_request", { p_athlete_id: athleteId }, (b) =>
    b.status === "friends" ? { status: "friends" as const } : null,
  );
}

/** Decline the athlete's open request (no push, ever); `block` also blocks them. */
export function declineFriendRequest(
  supabase: Client,
  athleteId: string,
  opts: { block?: boolean } = {},
): Promise<Result<{ declined: boolean; blocked: boolean }>> {
  return mutate(
    supabase,
    "decline_friend_request",
    { p_athlete_id: athleteId, ...(opts.block ? { p_block: true } : {}) },
    (b) => (typeof b.declined === "boolean" ? { declined: b.declined, blocked: b.blocked === true } : null),
  );
}

// ---------------------------------------------------------------------------
// The "Friend requests" push toggle (`notification_preferences.enable_friend_requests`).
// Mirrors getFriendsNotificationsEnabled: an absent row or column reads as on.

const prefsTable = (supabase: Client) => supabase.from("notification_preferences");

export async function getFriendRequestNotificationsEnabled(supabase: Client): Promise<boolean> {
  try {
    const { data, error } = await prefsTable(supabase).select("enable_friend_requests").maybeSingle();
    if (error || !data) return true;
    return data.enable_friend_requests !== false;
  } catch {
    return true;
  }
}

export async function setFriendRequestNotificationsEnabled(
  supabase: Client,
  athleteId: string,
  enabled: boolean,
): Promise<Result<void>> {
  try {
    const { error } = await prefsTable(supabase).upsert(
      { athlete_id: athleteId, enable_friend_requests: enabled },
      { onConflict: "athlete_id" },
    );
    if (error) return { ok: false, error: mapPostgrestError(error, "friend_request_prefs") };
    return { ok: true, data: undefined };
  } catch (err) {
    return { ok: false, error: thrown(err) };
  }
}
