import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";
import {
  HIGHLIGHT_DOWNLOAD_URL_TTL_S,
  type HighlightShareEventDetail,
  type HighlightShareSourceTag,
  type HighlightShareStep,
} from "../constants/highlights";
import { mapPostgrestError, type DomainError, type Result } from "./errors";
import { isStorageObjectMissing, MATCH_VIDEO_BUCKET } from "./queries";
import { isMissingRpcError } from "./film-room";
import { isValidInstagramHandle, normalizeInstagramHandle } from "../utils/instagram-handle";

/**
 * Highlight reels phase 2: discovery and the share funnel (jr_be spec 015
 * sections 16.3 and 16.5). Own reels, plus the read-only public winner
 * reels of jr_be spec 025 (`getPublicHighlights`, `getPublicHighlightDetail`;
 * nothing outbound is ever offered on those). Every wrapper returns a
 * `Result<T>` and never throws. The kill switch for every outbound action is
 * `prepare_highlight_share`, which refuses with HIGHLIGHT_SHARE_DISABLED
 * while `highlight_share_enabled` is off; the app calls it before every
 * download. Kept apart from `highlights.ts`, whose "nothing here shares or
 * exports footage" promise still holds.
 */

type Client = SupabaseClient<Database>;

/*
 * JSONB narrowing shapes. The RPCs are in the generated `database.ts`
 * (their Returns is `Json`); these describe what that Json holds.
 */

/** `get_highlight_flags()` */
export interface RawHighlightFlags {
  clips_enabled: boolean;
  share_enabled: boolean;
  /** Additive (home feed, 2026-12): the public Home feed is on (`public_highlights_enabled` AND clips on). Absent on an older backend. */
  public_enabled?: boolean;
}

/** One item of `get_my_highlights(...)`.items (spec 16.3.3). */
export interface RawMyHighlightItem {
  highlight_id: string;
  match_id: string;
  match_video_id: string;
  version: number;
  duration_s: number | string;
  poster_path: string | null;
  ready_at: string;
  opponent_name: string | null;
  match_type: string;
  outcome: string | null;
  played_at: string;
  notified_at: string | null;
  unseen: boolean;
  /** Additive: origin of the ledger row for the live version (`auto` | `regen` | `retry`), else null. */
  origin?: string | null;
}

/**
 * One entry of `get_my_highlights(...)`.in_flight (jr_be-cl1, B2): a reel of
 * the caller's that is still being made. Additive; every key is read
 * tolerantly (`phase` / `poster_key` are accepted as spellings of
 * `reel_state` / `poster_path`).
 */
export interface RawInFlightReel {
  match_id: string;
  match_video_id?: string | null;
  highlight_id?: string | null;
  reel_state?: string | null;
  phase?: string | null;
  step?: number | null;
  wait_deadline_at?: string | null;
  server_now?: string | null;
  opponent_name?: string | null;
  played_at?: string | null;
  poster_path?: string | null;
  poster_key?: string | null;
}

/** `get_my_highlights(p_limit, p_before, p_unseen_only, p_before_id)` */
export interface RawMyHighlights {
  clips_enabled: boolean;
  share_enabled: boolean;
  items: RawMyHighlightItem[];
  /** B1 (jr_be-405): keyset cursor of the last item; absent on an older backend. */
  next_before?: string | null;
  next_before_id?: string | null;
  /** B2 (jr_be-cl1): first page only; absent on an older backend. */
  in_flight?: RawInFlightReel[] | null;
}

/**
 * One item of `get_public_highlights(...)`.items and the body of
 * `get_public_highlight_detail` (jr_be spec 025 sections 5.4 and 14): a winner reel of a
 * match the caller did not compete in. Storage KEYS, never URLs: the client
 * signs them (900 s TTL, jr_be spec 025 section 14).
 */
export interface RawPublicHighlightItem {
  highlight_id: string;
  match_id: string;
  match_video_id: string;
  version: number | string;
  duration_s: number | string;
  storage_path: string;
  poster_path: string | null;
  ready_at: string;
  played_at: string;
  match_type: string;
  outcome: string;
  /** `profile_photo_url` is the raw column value (PFA BE-A); absent on an older backend. */
  subject: {
    athlete_id: string;
    display_name: string | null;
    instagram_handle: string | null;
    profile_photo_url?: string | null;
  };
  opponent: { athlete_id: string; display_name: string | null; profile_photo_url?: string | null } | null;
  scope: string | null;
  source_video_ids: string[] | null;
  audio_mode: string | null;
  /** How the reel relates to the caller (home feed contract, 2026-12). Absent on an older backend: read as `other`. */
  relation?: string | null;
  /** The caller has not watched this render (jr_be-iirf). Absent on an older backend: read as false (no ring). */
  unseen?: boolean | null;
}

/** `get_public_highlights(p_limit, p_before, p_before_id, p_circle)` */
export interface RawPublicHighlights {
  enabled: boolean;
  items: unknown[];
  next_before: string | null;
  next_before_id: string | null;
}

/** `get_highlight_detail(p_highlight_id)` */
export interface RawHighlightDetail {
  highlight_id: string;
  match_video_id: string;
  match_id: string;
  version: number | null;
  clips_enabled: boolean;
  share_enabled: boolean;
  caption: {
    athlete_name: string;
    opponent_name: string | null;
    match_type: string;
    outcome: string | null;
    elo_after: number | null;
    elo_delta: number | null;
    technique: string | null;
    played_at: string;
    /** M11: the timekeeper's Instagram handle (no "@"). ABSENT when the reel does not credit one. */
    filmed_by?: string;
  };
}

/** `prepare_highlight_share(p_highlight_id)` */
export interface RawHighlightShareSource {
  highlight_id: string;
  version: number;
  storage_path: string;
  duration_s: number | string;
  file_name: string;
}

export type { HighlightShareStep, HighlightShareSourceTag } from "../constants/highlights";

export interface HighlightFlags {
  clipsEnabled: boolean;
  shareEnabled: boolean;
  /** The public Home feed (other athletes' winner reels, timekeeper reels); false when the key is missing (older backend). */
  publicEnabled: boolean;
}

export type HighlightMatchType = "ranked" | "casual";
export type HighlightOutcome = "win" | "loss" | "draw";

/** Origin of a ready notification (`video_highlight_ready_notifications.origin`). */
export type HighlightReadyOrigin = "auto" | "regen" | "retry";

const READY_ORIGINS: ReadonlySet<string> = new Set<HighlightReadyOrigin>(["auto", "regen", "retry"]);

/** Unknown / missing -> null (the key is additive; older backends omit it). */
export function readyOriginOf(raw: unknown): HighlightReadyOrigin | null {
  return typeof raw === "string" && READY_ORIGINS.has(raw) ? (raw as HighlightReadyOrigin) : null;
}

export interface MyHighlightItem {
  highlightId: string;
  matchId: string;
  matchVideoId: string;
  version: number;
  durationS: number;
  posterPath: string | null;
  readyAt: string;
  opponentName: string | null;
  matchType: HighlightMatchType;
  outcome: HighlightOutcome | null;
  playedAt: string;
  notifiedAt: string | null;
  unseen: boolean;
  /** Why the live version exists (ledger row): `regen` is a regeneration; null when unknown. */
  origin: HighlightReadyOrigin | null;
}

/** Where an in-flight reel is: `waiting` for another angle, `planning` the cut, `rendering` it. */
export type InFlightReelState = "waiting" | "planning" | "rendering";

/** A reel still being made (B2), for the carousel's building tile. */
export interface InFlightReel {
  matchId: string;
  /** Any visible angle of the match (opens match detail's Film status); null when not sent. */
  matchVideoId: string | null;
  /** The reel's id when the server sends one; null otherwise. */
  highlightId: string | null;
  reelState: InFlightReelState;
  /** Two-step copy: 1 while waiting / planning, 2 while rendering. */
  step: 1 | 2;
  /** Only while `waiting`; null otherwise or when unknown. */
  waitDeadlineAt: string | null;
  /** Server clock at read time, for a countdown that does not trust the device clock. */
  serverNow: string | null;
  opponentName: string | null;
  playedAt: string | null;
  /** Poster storage key (sign before display), or null. */
  posterPath: string | null;
}

export interface MyHighlights {
  clipsEnabled: boolean;
  shareEnabled: boolean;
  items: MyHighlightItem[];
  /**
   * Keyset cursor for the next page, verbatim from the server (B1). Null on
   * the last page AND on a backend without B1; callers that need to page an
   * older backend fall back to the last item's `readyAt` (time-only).
   */
  nextBefore: string | null;
  nextBeforeId: string | null;
  /** In-flight reels (B2); `[]` when the key is absent, on later pages, or with clips off. */
  inFlight: InFlightReel[];
  /**
   * True when the server sent an `in_flight` array (a B2 backend). False on an
   * older backend: the Matches tab then derives building tiles from library
   * phases instead (spec 12.3).
   */
  inFlightSupported: boolean;
}

/**
 * How a public reel relates to the caller (home feed contract O1, server
 * precedence own > timed_by_you > friend > other; own reels never come from
 * the public RPCs): `timed_by_you` is a match the caller filmed as its
 * timekeeper (both athletes' reels, any outcome), `friend` a reel whose
 * subject is an accepted friend, `other` everyone else's winner reel.
 */
export type PublicHighlightRelation = "friend" | "timed_by_you" | "other";

/** Which slice of the public feed to read: `close` = friend + timed_by_you, `others` = other. */
export type PublicHighlightCircle = "all" | "close" | "others";

/** A public reel (jr_be spec 025 sections 5.4 and 14 plus `relation`, camel-cased). */
export interface PublicHighlightItem {
  highlightId: string;
  matchId: string;
  matchVideoId: string;
  /** The live render (`live_render_total`). */
  version: number;
  durationS: number;
  /** Storage key of the live mp4; sign before playing. */
  storagePath: string;
  /** Storage key of the live poster, or null. */
  posterPath: string | null;
  /** `live_ready_at`: the merge and cursor key. */
  readyAt: string;
  playedAt: string;
  matchType: HighlightMatchType;
  /** The reel's athlete: the match winner (or either athlete on a match you timed). */
  /**
   * `profilePhotoUrl` is the raw `profile_photo_url` (storage key or SSO URL);
   * resolve it with `resolveProfilePhotoUrl`. Absent on the wire reads as null.
   */
  subject: { athleteId: string; displayName: string; instagramHandle: string | null; profilePhotoUrl?: string | null };
  /** The other competitor (in the footage), or null when unknown. */
  opponent: { athleteId: string; displayName: string; profilePhotoUrl?: string | null } | null;
  /** Fusion fields while multi-angle highlights are on, else null. */
  scope: string | null;
  sourceVideoIds: string[] | null;
  audioMode: string | null;
  /** How the reel relates to the caller; an unknown or missing value reads as `other` (no badge). */
  relation: PublicHighlightRelation;
  /**
   * The caller has not watched the live render (jr_be-iirf, specs/matches-tab
   * 8.9). Only a literal `true` counts: a missing key (a backend without
   * jr_be-iirf) reads as false, so no ring appears until the server sends it.
   */
  unseen: boolean;
}

export interface PublicHighlights {
  /** False while `public_highlights_enabled` (or clips) is off, and on a backend without jr_be spec 025. */
  enabled: boolean;
  items: PublicHighlightItem[];
  /** Keyset cursor, verbatim from the server (never round-trip through Date); null on the last page. */
  nextBefore: string | null;
  nextBeforeId: string | null;
}

export interface GetPublicHighlightsOptions {
  limit?: number;
  before?: string;
  beforeId?: string | null;
  /** The slice to read (`p_circle`); omitted means the server default (`all`). */
  circle?: PublicHighlightCircle;
}

export interface HighlightCaptionContext {
  athleteName: string;
  opponentName: string | null;
  matchType: HighlightMatchType;
  outcome: HighlightOutcome | null;
  eloAfter: number | null;
  eloDelta: number | null;
  technique: string | null;
  playedAt: string;
  /** The timekeeper's Instagram handle without "@"; absent (not null) when the reel credits no one. */
  filmedBy?: string;
}

export interface HighlightDetail {
  highlightId: string;
  matchVideoId: string;
  matchId: string;
  version: number | null;
  clipsEnabled: boolean;
  shareEnabled: boolean;
  caption: HighlightCaptionContext;
}

export interface HighlightShareSource {
  highlightId: string;
  version: number;
  storagePath: string;
  durationS: number;
  fileName: string;
}

export interface GetMyHighlightsOptions {
  limit?: number;
  before?: string;
  /** `next_before_id` of the previous page; sent as `p_before_id` only when set (B1). */
  beforeId?: string | null;
  unseenOnly?: boolean;
}

function unexpected(context: string, err: unknown): DomainError {
  console.error(`${context}:`, err);
  return {
    code: "UNKNOWN",
    message: err instanceof Error ? err.message : "Something went wrong.",
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function num(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function numOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

function strOrNull(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/** Anything but "ranked" is casual: the lower-stakes reading of an unknown value. */
function matchTypeOf(value: unknown): HighlightMatchType {
  return value === "ranked" ? "ranked" : "casual";
}

function outcomeOf(value: unknown): HighlightOutcome | null {
  return value === "win" || value === "loss" || value === "draw" ? value : null;
}

const MALFORMED: DomainError = { code: "UNKNOWN", message: "Unexpected response from the server." };

export function toMyHighlightItem(raw: RawMyHighlightItem): MyHighlightItem {
  return {
    highlightId: raw.highlight_id,
    matchId: raw.match_id,
    matchVideoId: raw.match_video_id,
    version: num(raw.version),
    durationS: num(raw.duration_s),
    posterPath: strOrNull(raw.poster_path),
    readyAt: raw.ready_at,
    opponentName: strOrNull(raw.opponent_name),
    matchType: matchTypeOf(raw.match_type),
    outcome: outcomeOf(raw.outcome),
    playedAt: raw.played_at,
    notifiedAt: strOrNull(raw.notified_at),
    unseen: raw.unseen === true,
    origin: readyOriginOf(raw.origin),
  };
}

const IN_FLIGHT_STATES: ReadonlySet<string> = new Set<InFlightReelState>(["waiting", "planning", "rendering"]);

/**
 * One B2 entry, or null when it is unusable (no match id, or a state that is
 * not in flight: a `ready` or `failed` reel never draws a building tile).
 */
export function toInFlightReel(raw: unknown): InFlightReel | null {
  if (!isObject(raw)) return null;
  const matchId = strOrNull(raw.match_id);
  const state = strOrNull(raw.reel_state) ?? strOrNull(raw.phase);
  if (!matchId || !state || !IN_FLIGHT_STATES.has(state)) return null;
  const reelState = state as InFlightReelState;
  const step: 1 | 2 = raw.step === 1 || raw.step === 2 ? raw.step : reelState === "rendering" ? 2 : 1;
  return {
    matchId,
    matchVideoId: strOrNull(raw.match_video_id),
    highlightId: strOrNull(raw.highlight_id),
    reelState,
    step,
    waitDeadlineAt: reelState === "waiting" ? strOrNull(raw.wait_deadline_at) : null,
    serverNow: strOrNull(raw.server_now),
    opponentName: strOrNull(raw.opponent_name),
    playedAt: strOrNull(raw.played_at),
    posterPath: strOrNull(raw.poster_path) ?? strOrNull(raw.poster_key),
  };
}

export function toHighlightDetail(raw: RawHighlightDetail): HighlightDetail {
  const c: Partial<RawHighlightDetail["caption"]> = isObject(raw.caption) ? raw.caption : {};
  return {
    highlightId: raw.highlight_id,
    matchVideoId: raw.match_video_id,
    matchId: raw.match_id,
    version: numOrNull(raw.version),
    clipsEnabled: raw.clips_enabled === true,
    shareEnabled: raw.share_enabled === true,
    caption: {
      athleteName: typeof c.athlete_name === "string" ? c.athlete_name : "",
      opponentName: strOrNull(c.opponent_name),
      matchType: matchTypeOf(c.match_type),
      outcome: outcomeOf(c.outcome),
      eloAfter: numOrNull(c.elo_after),
      eloDelta: numOrNull(c.elo_delta),
      technique: strOrNull(c.technique),
      playedAt: typeof c.played_at === "string" ? c.played_at : "",
      ...filmedByOf(c.filmed_by),
    },
  };
}

/** The M11 credit: only a well-formed handle is kept, so a bad value can never reach a caption. */
function filmedByOf(value: unknown): { filmedBy?: string } {
  if (typeof value !== "string") return {};
  const handle = normalizeInstagramHandle(value);
  return handle !== null && isValidInstagramHandle(handle) ? { filmedBy: handle } : {};
}

/**
 * The highlight flags (`get_highlight_flags`). On ANY failure the result is
 * `{ ok: false }` and callers treat every flag as false (fail-closed). Only a
 * literal `true` turns a flag on; a missing key (an older backend) is false.
 */
export async function getHighlightFlags(supabase: Client): Promise<Result<HighlightFlags>> {
  try {
    const { data, error } = await supabase.rpc("get_highlight_flags");
    if (error) return { ok: false, error: mapPostgrestError(error, "highlight_flags") };
    if (!isObject(data)) return { ok: false, error: MALFORMED };
    const raw = data as Partial<RawHighlightFlags>;
    return {
      ok: true,
      data: {
        clipsEnabled: raw.clips_enabled === true,
        shareEnabled: raw.share_enabled === true,
        publicEnabled: raw.public_enabled === true,
      },
    };
  } catch (err) {
    return { ok: false, error: unexpected("getHighlightFlags", err) };
  }
}

/**
 * The caller's own ready reels, newest first (`get_my_highlights`). Omitted
 * options fall back to the SQL defaults (20, no cursor, all items).
 *
 * `beforeId` (B1 keyset tiebreak) is sent only when set. A backend without
 * B1 answers a call carrying `p_before_id` with "function not found"; the
 * read is then retried once without it (time-only cursor). The B1 cursor and
 * the B2 `in_flight` array are read when present and default to null / `[]`.
 */
export async function getMyHighlights(
  supabase: Client,
  opts: GetMyHighlightsOptions = {},
): Promise<Result<MyHighlights>> {
  try {
    const base = {
      ...(opts.limit !== undefined ? { p_limit: opts.limit } : {}),
      ...(opts.before !== undefined ? { p_before: opts.before } : {}),
      ...(opts.unseenOnly !== undefined ? { p_unseen_only: opts.unseenOnly } : {}),
    };
    const withId = opts.beforeId ? { ...base, p_before_id: opts.beforeId } : null;
    // `p_before_id` is newer than the generated types until `db:types` runs against B1.
    const call = (args: Record<string, unknown>) => supabase.rpc("get_my_highlights", args as never);
    let { data, error } = await call(withId ?? base);
    if (error && withId && isMissingRpcError(error)) {
      ({ data, error } = await call(base));
    }
    if (error) return { ok: false, error: mapPostgrestError(error, "highlight_my_highlights") };
    if (!isObject(data)) return { ok: false, error: MALFORMED };
    const raw = data as Partial<RawMyHighlights>;
    const items = Array.isArray(raw.items)
      ? raw.items
          .filter((item): item is RawMyHighlightItem => isObject(item) && typeof item.highlight_id === "string")
          .map(toMyHighlightItem)
      : [];
    const inFlight = Array.isArray(raw.in_flight)
      ? raw.in_flight.map(toInFlightReel).filter((r): r is InFlightReel => r !== null)
      : [];
    const nextBefore = strOrNull(raw.next_before);
    return {
      ok: true,
      data: {
        clipsEnabled: raw.clips_enabled === true,
        shareEnabled: raw.share_enabled === true,
        items,
        nextBefore,
        nextBeforeId: nextBefore ? strOrNull(raw.next_before_id) : null,
        inFlight: raw.clips_enabled === true ? inFlight : [],
        inFlightSupported: Array.isArray(raw.in_flight),
      },
    };
  } catch (err) {
    return { ok: false, error: unexpected("getMyHighlights", err) };
  }
}

/**
 * One public item, or null when it is unusable: a missing `highlight_id`,
 * `match_id`, `match_video_id`, `storage_path` or `subject.athlete_id` drops
 * THAT item only, never the page. Every other key is read tolerantly.
 */
export function toPublicHighlightItem(raw: unknown): PublicHighlightItem | null {
  if (!isObject(raw)) return null;
  const highlightId = strOrNull(raw.highlight_id);
  const matchId = strOrNull(raw.match_id);
  const storagePath = strOrNull(raw.storage_path);
  const subject = isObject(raw.subject) ? raw.subject : null;
  const subjectId = subject ? strOrNull(subject.athlete_id) : null;
  const matchVideoId = strOrNull(raw.match_video_id);
  if (!highlightId || !matchId || !matchVideoId || !storagePath || !subject || !subjectId) return null;
  const opponent = isObject(raw.opponent) ? raw.opponent : null;
  const opponentId = opponent ? strOrNull(opponent.athlete_id) : null;
  const sourceIds = Array.isArray(raw.source_video_ids)
    ? raw.source_video_ids.filter((v): v is string => typeof v === "string" && v.length > 0)
    : null;
  return {
    highlightId,
    matchId,
    matchVideoId,
    version: num(raw.version),
    durationS: num(raw.duration_s),
    storagePath,
    posterPath: strOrNull(raw.poster_path),
    readyAt: typeof raw.ready_at === "string" ? raw.ready_at : "",
    playedAt: typeof raw.played_at === "string" ? raw.played_at : "",
    matchType: matchTypeOf(raw.match_type),
    subject: {
      athleteId: subjectId,
      displayName: strOrNull(subject.display_name) ?? "",
      instagramHandle: strOrNull(subject.instagram_handle),
      profilePhotoUrl: strOrNull(subject.profile_photo_url),
    },
    opponent:
      opponent && opponentId
        ? {
            athleteId: opponentId,
            displayName: strOrNull(opponent.display_name) ?? "",
            profilePhotoUrl: strOrNull(opponent.profile_photo_url),
          }
        : null,
    scope: strOrNull(raw.scope),
    sourceVideoIds: sourceIds,
    audioMode: strOrNull(raw.audio_mode),
    relation: relationOf(raw.relation),
    unseen: raw.unseen === true,
  };
}

function relationOf(v: unknown): PublicHighlightRelation {
  return v === "friend" || v === "timed_by_you" ? v : "other";
}

const PUBLIC_DISABLED: PublicHighlights = { enabled: false, items: [], nextBefore: null, nextBeforeId: null };

/**
 * Other athletes' public reels, newest first (`get_public_highlights`):
 * winner reels of completed ranked matches the caller did not compete in,
 * plus both athletes' reels of matches the caller timed, each tagged with
 * its `relation`; `circle` reads one slice (`close` or `others`). Each
 * option is sent only when set. A backend without jr_be spec 025 ("function not found")
 * reads as the disabled empty result with `ok: true`: never an error surface.
 */
export async function getPublicHighlights(
  supabase: Client,
  opts: GetPublicHighlightsOptions = {},
): Promise<Result<PublicHighlights>> {
  try {
    const args = {
      ...(opts.limit !== undefined ? { p_limit: opts.limit } : {}),
      ...(opts.before ? { p_before: opts.before } : {}),
      ...(opts.beforeId ? { p_before_id: opts.beforeId } : {}),
      ...(opts.circle ? { p_circle: opts.circle } : {}),
    };
    const { data, error } = await supabase.rpc("get_public_highlights", args);
    if (error) {
      if (isMissingRpcError(error)) return { ok: true, data: { ...PUBLIC_DISABLED } };
      return { ok: false, error: mapPostgrestError(error, "highlight_public_highlights") };
    }
    if (!isObject(data)) return { ok: false, error: MALFORMED };
    const raw = data as Partial<RawPublicHighlights>;
    if (raw.enabled !== true) return { ok: true, data: { ...PUBLIC_DISABLED } };
    const items = Array.isArray(raw.items)
      ? raw.items.map(toPublicHighlightItem).filter((i): i is PublicHighlightItem => i !== null)
      : [];
    const nextBefore = strOrNull(raw.next_before);
    return {
      ok: true,
      data: { enabled: true, items, nextBefore, nextBeforeId: nextBefore ? strOrNull(raw.next_before_id) : null },
    };
  } catch (err) {
    return { ok: false, error: unexpected("getPublicHighlights", err) };
  }
}

/** An athlete profile's reel wall (`get_athlete_public_highlights`, PFA BE-A). */
export interface AthletePublicHighlights {
  /** False while the public flags are off, and on a backend without the RPC. */
  enabled: boolean;
  /** Every deduped visible reel of this athlete for the caller, on every page. */
  total: number;
  items: PublicHighlightItem[];
  /** Keyset cursor, verbatim from the server; null on the last page. */
  nextBefore: string | null;
  nextBeforeId: string | null;
}

export interface GetAthletePublicHighlightsOptions {
  limit?: number;
  before?: string | null;
  beforeId?: string | null;
}

const ATHLETE_PUBLIC_DISABLED: AthletePublicHighlights = {
  enabled: false,
  total: 0,
  items: [],
  nextBefore: null,
  nextBeforeId: null,
};

/** Parse the RPC body; null when it is not an object (MALFORMED). */
export function toAthletePublicHighlights(data: unknown): AthletePublicHighlights | null {
  if (!isObject(data)) return null;
  if (data.enabled !== true) return { ...ATHLETE_PUBLIC_DISABLED };
  const items = Array.isArray(data.items)
    ? data.items.map(toPublicHighlightItem).filter((i): i is PublicHighlightItem => i !== null)
    : [];
  const nextBefore = strOrNull(data.next_before);
  return {
    enabled: true,
    total: Math.max(0, Math.trunc(num(data.total, items.length))),
    items,
    nextBefore,
    nextBeforeId: nextBefore ? strOrNull(data.next_before_id) : null,
  };
}

/**
 * One athlete's public reels for the caller, newest first
 * (`get_athlete_public_highlights`): the Home rule exactly (so never the
 * caller's own matches), deduped per match, paged by the same keyset as
 * Home. A missing, hidden or blocked athlete is an empty list, never an
 * error; a backend without the RPC reads as disabled with `ok: true`.
 * Cast-call until the db:types regen adds the function.
 */
export async function getAthletePublicHighlights(
  supabase: Client,
  athleteId: string,
  opts: GetAthletePublicHighlightsOptions = {},
): Promise<Result<AthletePublicHighlights>> {
  try {
    const args = {
      p_athlete_id: athleteId,
      ...(opts.limit !== undefined ? { p_limit: opts.limit } : {}),
      ...(opts.before ? { p_before: opts.before } : {}),
      ...(opts.beforeId ? { p_before_id: opts.beforeId } : {}),
    };
    const rpc = supabase.rpc as unknown as (
      fn: string,
      a: Record<string, unknown>,
    ) => PromiseLike<{ data: unknown; error: PostgrestError | null }>;
    const { data, error } = await rpc.call(supabase, "get_athlete_public_highlights", args);
    if (error) {
      if (isMissingRpcError(error)) return { ok: true, data: { ...ATHLETE_PUBLIC_DISABLED } };
      return { ok: false, error: mapPostgrestError(error, "highlight_athlete_public_highlights") };
    }
    const parsed = toAthletePublicHighlights(data);
    if (!parsed) return { ok: false, error: MALFORMED };
    return { ok: true, data: parsed };
  } catch (err) {
    return { ok: false, error: unexpected("getAthletePublicHighlights", err) };
  }
}

/**
 * One public winner reel by id (`get_public_highlight_detail`): the deep-link
 * fallback and the re-sign read. HINT `highlight_not_found` (every "not
 * public for you" case, identically) maps to HIGHLIGHT_NOT_FOUND, the same
 * code `getHighlightDetail` uses. A backend without jr_be spec 025 reads as not
 * found too.
 */
export async function getPublicHighlightDetail(
  supabase: Client,
  highlightId: string,
): Promise<Result<PublicHighlightItem>> {
  try {
    const { data, error } = await supabase.rpc("get_public_highlight_detail", { p_highlight_id: highlightId });
    if (error) {
      if (isMissingRpcError(error)) {
        return { ok: false, error: { code: "HIGHLIGHT_NOT_FOUND", message: "That highlight no longer exists." } };
      }
      return { ok: false, error: mapPostgrestError(error, "highlight_public_detail") };
    }
    const item = toPublicHighlightItem(data);
    if (!item) return { ok: false, error: MALFORMED };
    return { ok: true, data: item };
  } catch (err) {
    return { ok: false, error: unexpected("getPublicHighlightDetail", err) };
  }
}

/** The viewer's context for one own reel (`get_highlight_detail`). */
export async function getHighlightDetail(
  supabase: Client,
  highlightId: string,
): Promise<Result<HighlightDetail>> {
  try {
    const { data, error } = await supabase.rpc("get_highlight_detail", {
      p_highlight_id: highlightId,
    });
    if (error) return { ok: false, error: mapPostgrestError(error, "highlight_detail") };
    if (!isObject(data) || typeof data.highlight_id !== "string") {
      return { ok: false, error: MALFORMED };
    }
    return { ok: true, data: toHighlightDetail(data as unknown as RawHighlightDetail) };
  } catch (err) {
    return { ok: false, error: unexpected("getHighlightDetail", err) };
  }
}

/** Mark every ready notification up to `version` seen (`mark_highlight_seen`). Idempotent. */
export async function markHighlightSeen(
  supabase: Client,
  highlightId: string,
  version: number,
): Promise<Result<null>> {
  try {
    const { error } = await supabase.rpc("mark_highlight_seen", {
      p_highlight_id: highlightId,
      p_version: version,
    });
    if (error) return { ok: false, error: mapPostgrestError(error, "highlight_seen") };
    return { ok: true, data: null };
  } catch (err) {
    return { ok: false, error: unexpected("markHighlightSeen", err) };
  }
}

/**
 * Mark another athlete's public reel watched up to `version`
 * (`mark_public_highlight_seen`, jr_be-iirf; specs/matches-tab 8.9). Idempotent;
 * the server keeps the higher version. Resolves `ok: true` with `true` once the
 * server recorded it, and `ok: true` with `false` on a backend without the
 * function ("function not found", the client is fail-safe before jr_be-iirf
 * ships) or when the server answers HINT `highlight_not_found` (the reel
 * stopped being visible to the caller while it was watched): the caller
 * then only clears the ring locally and reports nothing. Not in the generated
 * types until `npm run db:types` runs against that migration.
 */
export async function markPublicHighlightSeen(
  supabase: Client,
  highlightId: string,
  version: number,
): Promise<Result<boolean>> {
  try {
    const call = supabase.rpc as unknown as (
      f: string,
      a: Record<string, unknown>,
    ) => PromiseLike<{ data: unknown; error: PostgrestError | null }>;
    const { error } = await call.call(supabase, "mark_public_highlight_seen", {
      p_highlight_id: highlightId,
      p_version: version,
    });
    if (error) {
      // A missing function (no jr_be-iirf yet), or a reel that stopped being visible while it
      // was watched (a block, the flag off, a disputed match, a superseded angle pick: HINT
      // highlight_not_found), is swallowed: not recorded, no error surface, the local ring stays cleared.
      if (isMissingRpcError(error) || (error.code === "P0001" && error.hint === "highlight_not_found")) return { ok: true, data: false };
      return { ok: false, error: mapPostgrestError(error, "highlight_public_seen") };
    }
    return { ok: true, data: true };
  } catch (err) {
    return { ok: false, error: unexpected("markPublicHighlightSeen", err) };
  }
}

/**
 * The server-side kill-switch check and the download source
 * (`prepare_highlight_share`): the LIVE render's key and a file name.
 * HIGHLIGHT_SHARE_DISABLED while the share flag is off.
 */
export async function prepareHighlightShare(
  supabase: Client,
  highlightId: string,
): Promise<Result<HighlightShareSource>> {
  try {
    const { data, error } = await supabase.rpc("prepare_highlight_share", {
      p_highlight_id: highlightId,
    });
    if (error) return { ok: false, error: mapPostgrestError(error, "highlight_prepare_share") };
    if (!isObject(data)) return { ok: false, error: MALFORMED };
    const raw = data as Partial<RawHighlightShareSource>;
    if (typeof raw.storage_path !== "string" || !raw.storage_path || typeof raw.file_name !== "string" || !raw.file_name) {
      return { ok: false, error: MALFORMED };
    }
    return {
      ok: true,
      data: {
        highlightId: typeof raw.highlight_id === "string" ? raw.highlight_id : highlightId,
        version: num(raw.version),
        storagePath: raw.storage_path,
        durationS: num(raw.duration_s),
        fileName: raw.file_name,
      },
    };
  } catch (err) {
    return { ok: false, error: unexpected("prepareHighlightShare", err) };
  }
}

/**
 * Short-lived signed URL for downloading the reel (private `match-videos`
 * bucket, participant storage RLS; no public URL). A missing object maps to
 * VIDEO_FILE_MISSING like `signHighlightPlayback`.
 */
export async function signHighlightDownload(
  supabase: Client,
  storagePath: string,
  expiresInSeconds: number = HIGHLIGHT_DOWNLOAD_URL_TTL_S,
): Promise<Result<{ url: string }>> {
  try {
    const { data, error } = await supabase.storage
      .from(MATCH_VIDEO_BUCKET)
      .createSignedUrl(storagePath, expiresInSeconds);
    if (error) {
      if (isStorageObjectMissing(error)) {
        return {
          ok: false,
          error: { code: "VIDEO_FILE_MISSING", message: "The highlight file was not found." },
        };
      }
      return { ok: false, error: { code: "UNKNOWN", message: error.message } };
    }
    if (!data?.signedUrl) {
      return { ok: false, error: { code: "UNKNOWN", message: "Storage returned no signed URL." } };
    }
    return { ok: true, data: { url: data.signedUrl } };
  } catch (err) {
    return { ok: false, error: unexpected("signHighlightDownload", err) };
  }
}

/**
 * Fire-and-forget share-funnel event (`log_highlight_share_event`). Resolves
 * in every case, including an RPC error or a throw: telemetry must never
 * break or delay the flow it measures.
 */
export async function logHighlightShareEvent(
  supabase: Client,
  highlightId: string,
  step: HighlightShareStep,
  detail?: HighlightShareEventDetail,
): Promise<void> {
  try {
    await supabase.rpc("log_highlight_share_event", {
      p_highlight_id: highlightId,
      p_step: step,
      p_detail: detail ?? {},
    });
  } catch {
    // Swallowed on purpose (see above).
  }
}

/*
 * Timekeeper mode, simplified (P-TKS-08): the athlete's own Instagram handle
 * for the one-time sheet, and the two TIMEKEEPING settings (M11 columns).
 * Plain owner writes (the columns are owner-writable); every wrapper returns
 * a `Result<T>` and never throws.
 */

/** Saves the athlete's own Instagram handle (normalised; the server trigger and CHECK normalise and verify again). Blank or malformed input is refused before any request. */
export async function setOwnInstagramHandle(
  supabase: Client,
  athleteId: string,
  raw: string,
): Promise<Result<{ handle: string }>> {
  const handle = normalizeInstagramHandle(raw);
  if (handle === null || !isValidInstagramHandle(handle)) {
    return { ok: false, error: { code: "UNKNOWN", message: "Enter a valid Instagram handle." } };
  }
  try {
    const { error } = await supabase.from("athletes").update({ instagram_handle: handle }).eq("id", athleteId);
    if (error) return { ok: false, error: mapPostgrestError(error, "instagram_handle") };
    return { ok: true, data: { handle } };
  } catch {
    return { ok: false, error: MALFORMED };
  }
}

export interface TimekeepingPrefs {
  /** `athletes.timekeeper_credit_opt_out` inverted: true when "Filmed by" may be shown (the default). */
  creditMe: boolean;
  /** `notification_preferences.enable_timekeeper_first_look` (default true). Stored only; no first-look flow reads it yet. */
  firstLook: boolean;
}

/** The two TIMEKEEPING settings. A missing row reads as the defaults (credit on, first look on). */
export async function getTimekeepingPrefs(supabase: Client, athleteId: string): Promise<Result<TimekeepingPrefs>> {
  try {
    const [athlete, prefs] = await Promise.all([
      supabase.from("athletes").select("timekeeper_credit_opt_out").eq("id", athleteId).maybeSingle(),
      supabase.from("notification_preferences").select("enable_timekeeper_first_look").eq("athlete_id", athleteId).maybeSingle(),
    ]);
    if (athlete.error) return { ok: false, error: mapPostgrestError(athlete.error, "timekeeping_prefs") };
    if (prefs.error) return { ok: false, error: mapPostgrestError(prefs.error, "timekeeping_prefs") };
    return {
      ok: true,
      data: {
        creditMe: athlete.data?.timekeeper_credit_opt_out !== true,
        firstLook: prefs.data?.enable_timekeeper_first_look !== false,
      },
    };
  } catch {
    return { ok: false, error: MALFORMED };
  }
}

/** "Credit me on reels I film": off removes Filmed by from FUTURE renders and captions (already rendered reels keep it). */
export async function setTimekeeperCreditMe(supabase: Client, athleteId: string, creditMe: boolean): Promise<Result<void>> {
  try {
    const { error } = await supabase.from("athletes").update({ timekeeper_credit_opt_out: !creditMe }).eq("id", athleteId);
    if (error) return { ok: false, error: mapPostgrestError(error, "timekeeper_credit") };
    return { ok: true, data: undefined };
  } catch {
    return { ok: false, error: MALFORMED };
  }
}

/** "First look at winners' reels": stored only (first look is held, no flow reads it). */
export async function setTimekeeperFirstLook(supabase: Client, athleteId: string, on: boolean): Promise<Result<void>> {
  try {
    const { error } = await supabase
      .from("notification_preferences")
      .upsert({ athlete_id: athleteId, enable_timekeeper_first_look: on }, { onConflict: "athlete_id" });
    if (error) return { ok: false, error: mapPostgrestError(error, "timekeeper_first_look") };
    return { ok: true, data: undefined };
  } catch {
    return { ok: false, error: MALFORMED };
  }
}
