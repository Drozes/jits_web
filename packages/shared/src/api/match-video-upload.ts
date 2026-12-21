import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";
import { mapPostgrestError, type DomainError, type Result } from "./errors";

type Client = SupabaseClient<Database>;

/**
 * The reserve-before-bytes upload lifecycle for `match_videos`
 * (jr_be-1qz.1 / .2 / .4, contract: jr_be
 * `specs/013-chunked-video-pipeline/INTEGRATION.md` section 10).
 *
 *   1. preflight   `canUploadMatchVideo`        (optional, before recording/bytes)
 *   2. reserve     `reserveMatchVideoUpload`    INSERT at 'uploading' (all gates fire here)
 *   3. progress    `touchMatchVideoUpload`      heartbeat, <= 1 / 30 s while bytes move
 *   4. land        `finalizeMatchVideoUpload`   PATCH 'uploading' -> 'ready' (the storage
 *                                               trigger may flip it first; both are fine)
 *   5. give up     `abandonMatchVideoUpload`    'uploading' -> 'failed' (upload_abandoned)
 *
 * Every function returns a `Result` and never throws. The raw PostgrestError
 * rides on `error.raw` so a caller can branch on `code` / `hint`
 * (`42501 invalid_storage_path`, the P0001 gate HINTs) without parsing text.
 */

export type MatchVideoUploadTransport = "tus" | "background";

/**
 * What a recording was captured with (`match_videos.capture_quality` /
 * `capture_lens`, jr_be `20261021100900`; timekeeper mode spec 13.4). The
 * server nulls any other value; NULL means unknown (older rows, web).
 */
export type MatchVideoCaptureQuality = "720p" | "1080p";
export type MatchVideoCaptureLens = "ultrawide" | "default";

/** The columns every lifecycle step reads back. */
const ROW_SELECT = "id, status, storage_path, failure_code";

interface LifecycleRow {
  id: string;
  status: string;
  storage_path: string | null;
  failure_code: string | null;
}

export interface ReservedMatchVideo {
  id: string;
  /** Status after the write. Not 'uploading' means the row already moved on. */
  status: string;
  /** The row's storage_path after the write. */
  storagePath: string | null;
  /** Machine failure reason (`upload_abandoned`), never parse `error_message`. */
  failureCode: string | null;
  /** True when an existing (match, uploader) row was taken over (23505 path). */
  resumed: boolean;
  /**
   * "reserved": the row is ours at our key (inserted, re-pathed, or the
   * same-key echo of a reservation a killed process made).
   * "deferred": the athlete already has a row WITH BYTES (ready, analyzed,
   * pipeline-failed, deleted, or one this client cannot read) at another
   * key. It was NOT touched: re-pathing it before the new bytes exist would
   * fire the server's re-upload reset (chunks, analysis, AI tags, poster,
   * highlights) and lose a good video if the new upload never lands. The
   * caller uploads the bytes first and replaces the row only then (the
   * wave 1 order). `id` / `status` / `storagePath` describe that row.
   */
  outcome: "reserved" | "deferred";
  /**
   * The key the row pointed at before this reservation re-pathed it, when it
   * did (an 'uploading' or abandoned row at another key). Nothing references
   * that object any more, so the caller may delete it. Null otherwise.
   */
  previousStoragePath: string | null;
}

export interface ReserveMatchVideoParams {
  matchId: string;
  uploaderAthleteId: string;
  /** Final key, `<match_id>/<uploader>/<file>` (see `buildMatchVideoStoragePath`). */
  storagePath: string;
  /** Exact byte size; also declared as `upload_bytes_total`. */
  fileSizeBytes: number;
  /** Wall-clock the recorder started (ISO). INSERT-only; the server sanity-checks it. */
  recordStartedAt?: string | null;
  /** Recorder-reported duration. INSERT-only. */
  recordDurationMs?: number | null;
  transport?: MatchVideoUploadTransport;
  requestedTier?: "standard" | "premium";
  /** The clip's capture quality. Sent on the INSERT and on a takeover (both a new recording). */
  captureQuality?: MatchVideoCaptureQuality | null;
  /** The lens the clip was recorded on, likewise. */
  captureLens?: MatchVideoCaptureLens | null;
}

type CaptureColumns = Pick<
  Database["public"]["Tables"]["match_videos"]["Insert"],
  "capture_quality" | "capture_lens"
>;

/** The capture columns this reservation writes: only the ones it was given. */
function captureColumns(params: ReserveMatchVideoParams): CaptureColumns {
  const columns: CaptureColumns = {};
  if (params.captureQuality) columns.capture_quality = params.captureQuality;
  if (params.captureLens) columns.capture_lens = params.captureLens;
  return columns;
}

/**
 * A database without the capture columns (jr_be `20261021100900` not yet
 * applied) refuses any write that names them: PostgREST answers PGRST204 from
 * its schema cache before any SQL runs, so nothing was written. The
 * reservation then repeats the write once without them (decision recorded on
 * jits-o47s.14): losing the capture metadata beats losing the match video.
 * The release order still puts that migration on prod first.
 */
function isMissingCaptureColumn(error: { code?: string; message?: string } | null): boolean {
  const missing = error?.code === "PGRST204" && /capture_(quality|lens)/.test(error.message ?? "");
  if (missing) warnMissingCaptureColumns(error?.message ?? "");
  return missing;
}

let warnedMissingCaptureColumns = false;

/**
 * Says so once per process when the fallback fires: a build that reaches a
 * database without `20261021100900` writes NULL capture columns on every
 * reservation, which would otherwise hide a broken release order and quietly
 * void the spec 13.4 data the 1080p decision depends on. (On mobile the Sentry
 * SDK keeps console warnings as breadcrumbs.)
 */
function warnMissingCaptureColumns(message: string): void {
  if (warnedMissingCaptureColumns) return;
  warnedMissingCaptureColumns = true;
  console.warn(
    `[match-video] ${message}: jr_be 20261021100900 is not applied, so match video reservations are written without capture_quality and capture_lens`,
  );
}

function toReserved(
  row: LifecycleRow,
  resumed: boolean,
  outcome: ReservedMatchVideo["outcome"] = "reserved",
  previousStoragePath: string | null = null,
): ReservedMatchVideo {
  return {
    id: row.id,
    status: row.status,
    storagePath: row.storage_path,
    failureCode: row.failure_code ?? null,
    resumed,
    outcome,
    previousStoragePath,
  };
}

/** A row whose key may be replaced before the new bytes exist: no slice ever ran on it. */
export function isRepathFree(status: string, failureCode: string | null | undefined): boolean {
  return status === "uploading" || (status === "failed" && failureCode === "upload_abandoned");
}

function unexpected(err: unknown): DomainError {
  return { code: "UNKNOWN", message: err instanceof Error ? err.message : String(err) };
}

/**
 * Reserve the `match_videos` row at `status='uploading'` BEFORE any byte is
 * sent. Every INSERT gate (uploads off, cohort, daily cap) fires here, so a
 * refused upload costs no bytes.
 *
 * On 23505 (the athlete already has a row for this match) the row is READ
 * first, and then:
 *   - at our own key: returned as is (a crash between the INSERT and the
 *     caller persisting the id; one row, never two);
 *   - 'uploading' or abandoned at another key: taken over with a re-path
 *     PATCH to 'uploading' (free: no slice ever ran on it), guarded on the
 *     key just read so a concurrent change is not overwritten;
 *   - anything else (it has bytes): left alone, `outcome: "deferred"`.
 *
 * The capture quality and lens ride on the INSERT and on the takeover, the
 * two writes that point the row at a new recording (spec 13.4).
 */
export async function reserveMatchVideoUpload(
  supabase: Client,
  params: ReserveMatchVideoParams,
): Promise<Result<ReservedMatchVideo>> {
  const transport = params.transport ?? "tus";
  try {
    const insert: Database["public"]["Tables"]["match_videos"]["Insert"] = {
      match_id: params.matchId,
      uploaded_by: params.uploaderAthleteId,
      storage_path: params.storagePath,
      status: "uploading",
      requested_tier: params.requestedTier ?? "standard",
      file_size_bytes: params.fileSizeBytes,
      upload_bytes_total: params.fileSizeBytes,
      upload_transport: transport,
    };
    if (params.recordStartedAt) insert.record_started_at = params.recordStartedAt;
    if (params.recordDurationMs != null && params.recordDurationMs > 0) {
      insert.record_duration_ms = Math.round(params.recordDurationMs);
    }
    const capture = captureColumns(params);

    const insertRow = (withCapture: boolean) =>
      supabase
        .from("match_videos")
        .insert(withCapture ? { ...insert, ...capture } : insert)
        .select(ROW_SELECT)
        .single();
    let created = await insertRow(true);
    if (isMissingCaptureColumn(created.error)) created = await insertRow(false);
    if (!created.error && created.data) return { ok: true, data: toReserved(created.data as LifecycleRow, false) };
    if (created.error?.code !== "23505") {
      return { ok: false, error: mapPostgrestError(created.error!, "match_video_create") };
    }

    const read = await supabase
      .from("match_videos")
      .select(ROW_SELECT)
      .eq("match_id", params.matchId)
      .eq("uploaded_by", params.uploaderAthleteId)
      .maybeSingle();
    if (read.error) return { ok: false, error: mapPostgrestError(read.error, "match_video_create") };
    const existing = read.data as LifecycleRow | null;
    if (!existing) {
      // The row exists (23505) but this client cannot read it: never touch
      // what it cannot see.
      return {
        ok: true,
        data: { id: "", status: "unknown", storagePath: null, failureCode: null, resumed: true, outcome: "deferred", previousStoragePath: null },
      };
    }
    if (existing.storage_path === params.storagePath) return { ok: true, data: toReserved(existing, true) };
    if (!isRepathFree(existing.status, existing.failure_code)) {
      return { ok: true, data: toReserved(existing, true, "deferred") };
    }

    const update: Database["public"]["Tables"]["match_videos"]["Update"] = {
      storage_path: params.storagePath,
      status: "uploading",
      file_size_bytes: params.fileSizeBytes,
      upload_bytes_total: params.fileSizeBytes,
      upload_transport: transport,
    };
    const takeoverRow = (withCapture: boolean) => {
      let takeover = supabase
        .from("match_videos")
        .update(withCapture ? { ...update, ...capture } : update)
        .eq("id", existing.id);
      takeover = existing.storage_path == null ? takeover.is("storage_path", null) : takeover.eq("storage_path", existing.storage_path);
      // R2-M1: guard on the STATUS read too. The landing trigger flips
      // 'uploading' -> 'ready' without changing the key, so a key-only guard
      // would still re-path a row whose bytes landed between the read and this
      // PATCH. With the status (and the abandon code) in the WHERE, which
      // Postgres re-checks under the row lock, such a row matches nothing and
      // the retry below re-reads it and defers.
      takeover = takeover.eq("status", existing.status);
      if (existing.status === "failed") takeover = takeover.eq("failure_code", "upload_abandoned");
      return takeover.select(ROW_SELECT).maybeSingle();
    };
    let taken = await takeoverRow(true);
    if (isMissingCaptureColumn(taken.error)) taken = await takeoverRow(false);
    if (taken.error) return { ok: false, error: mapPostgrestError(taken.error, "match_video_create") };
    if (!taken.data) {
      // The row changed between the read and the PATCH: report a transient
      // failure so the caller's backoff re-reads it.
      return { ok: false, error: { code: "UNKNOWN", message: "match video row changed during the reservation" } };
    }
    return { ok: true, data: toReserved(taken.data as LifecycleRow, true, "reserved", existing.storage_path) };
  } catch (err) {
    return { ok: false, error: unexpected(err) };
  }
}

export interface TouchMatchVideoParams {
  videoId: string;
  bytesConfirmed: number;
  bytesTotal?: number | null;
  transport?: MatchVideoUploadTransport | null;
}

export interface TouchMatchVideoResult {
  status: string;
  /** False once the row left 'uploading' (landed, abandoned). */
  updated: boolean;
}

/** Heartbeat for a reserved upload. Uploader only (42501 `not_uploader`). */
export async function touchMatchVideoUpload(
  supabase: Client,
  params: TouchMatchVideoParams,
): Promise<Result<TouchMatchVideoResult>> {
  try {
    const args: Database["public"]["Functions"]["touch_match_video_upload"]["Args"] = {
      p_video_id: params.videoId,
      p_bytes_confirmed: Math.max(0, Math.floor(params.bytesConfirmed)),
    };
    if (params.bytesTotal != null && params.bytesTotal > 0) args.p_bytes_total = Math.floor(params.bytesTotal);
    if (params.transport) args.p_transport = params.transport;
    const { data, error } = await supabase.rpc("touch_match_video_upload", args);
    if (error) return { ok: false, error: mapPostgrestError(error, "match_video_touch") };
    const payload = (data ?? {}) as { status?: unknown; updated?: unknown };
    return {
      ok: true,
      data: { status: typeof payload.status === "string" ? payload.status : "unknown", updated: payload.updated === true },
    };
  } catch (err) {
    return { ok: false, error: unexpected(err) };
  }
}

/**
 * What the land PATCH found.
 *
 *   landed     the row is past 'uploading' (this PATCH, or the storage
 *              trigger / cron got there first). Success either way.
 *   abandoned  the row is 'failed' (`failureCode` says why, e.g.
 *              `upload_abandoned`): the status PATCH cannot revive it; the
 *              bytes have to go up again under a new storage_path.
 *   moved      the row now points at a different storage_path (a newer
 *              recording re-pathed it). This upload is superseded.
 *   deleted    the athlete deleted the video (status 'deleted'): never
 *              revived; the caller drops the job.
 *   missing    the row is gone (hard-deleted). The bytes are in the bucket
 *              with no row: fall back to the legacy INSERT at 'ready'.
 */
export type FinalizeMatchVideoOutcome =
  | { outcome: "landed"; status: string }
  | { outcome: "deleted" }
  | { outcome: "abandoned"; failureCode: string | null }
  | { outcome: "moved" }
  | { outcome: "missing" };

/**
 * PATCH the reserved row `'uploading' -> 'ready'` once every byte is in.
 *
 * Filtered on `storage_path` as well as `id`, so a superseded runner whose
 * row was re-pathed by a newer recording can never flip that NEW reservation
 * to 'ready' before its bytes exist (which would dispatch the slicer at a
 * missing object). The status guard (jr_be-jv7) makes a PATCH on a row the
 * storage trigger already flipped a silent no-op, so the client/trigger race
 * resolves to exactly one slice.
 */
export async function finalizeMatchVideoUpload(
  supabase: Client,
  params: { videoId: string; storagePath: string },
): Promise<Result<FinalizeMatchVideoOutcome>> {
  try {
    const patched = await supabase
      .from("match_videos")
      .update({ status: "ready" })
      .eq("id", params.videoId)
      .eq("storage_path", params.storagePath)
      .select(ROW_SELECT)
      .maybeSingle();
    if (patched.error) return { ok: false, error: mapPostgrestError(patched.error, "match_video_finalize") };
    const row = patched.data as LifecycleRow | null;
    if (row) {
      if (row.status === "deleted") return { ok: true, data: { outcome: "deleted" } };
      if (row.status === "failed") return { ok: true, data: { outcome: "abandoned", failureCode: row.failure_code ?? null } };
      return { ok: true, data: { outcome: "landed", status: row.status } };
    }

    // Nothing matched both filters: tell "re-pathed" from "gone".
    const read = await supabase.from("match_videos").select(ROW_SELECT).eq("id", params.videoId).maybeSingle();
    if (read.error) return { ok: false, error: mapPostgrestError(read.error, "match_video_finalize") };
    const current = read.data as LifecycleRow | null;
    if (!current) return { ok: true, data: { outcome: "missing" } };
    if (current.status === "deleted") return { ok: true, data: { outcome: "deleted" } };
    if (current.storage_path !== params.storagePath) return { ok: true, data: { outcome: "moved" } };
    if (current.status === "failed") {
      return { ok: true, data: { outcome: "abandoned", failureCode: current.failure_code ?? null } };
    }
    return { ok: true, data: { outcome: "landed", status: current.status } };
  } catch (err) {
    return { ok: false, error: unexpected(err) };
  }
}

/**
 * Read one row's lifecycle columns (the uploader's own row). `null` when the
 * row is gone or not readable.
 */
export async function getMatchVideoLifecycle(
  supabase: Client,
  videoId: string,
): Promise<Result<{ status: string; storagePath: string | null; failureCode: string | null } | null>> {
  try {
    const { data, error } = await supabase.from("match_videos").select(ROW_SELECT).eq("id", videoId).maybeSingle();
    if (error) return { ok: false, error: mapPostgrestError(error, "match_video_read") };
    const row = data as LifecycleRow | null;
    return { ok: true, data: row ? { status: row.status, storagePath: row.storage_path, failureCode: row.failure_code ?? null } : null };
  } catch (err) {
    return { ok: false, error: unexpected(err) };
  }
}

export interface AbandonMatchVideoResult {
  status: string;
  /** True when the row is now (or already was) failed with `upload_abandoned`. */
  abandoned: boolean;
}

/**
 * Give up on a reserved upload: `'uploading' -> 'failed'`
 * (`failure_code = 'upload_abandoned'`). Idempotent; a row that already left
 * 'uploading' (it landed) is left alone and answers `abandoned: false`.
 */
export async function abandonMatchVideoUpload(
  supabase: Client,
  videoId: string,
): Promise<Result<AbandonMatchVideoResult>> {
  try {
    const { data, error } = await supabase.rpc("abandon_match_video_upload", { p_video_id: videoId });
    if (error) return { ok: false, error: mapPostgrestError(error, "match_video_abandon") };
    const payload = (data ?? {}) as { status?: unknown; abandoned?: unknown };
    return {
      ok: true,
      data: { status: typeof payload.status === "string" ? payload.status : "unknown", abandoned: payload.abandoned === true },
    };
  } catch (err) {
    return { ok: false, error: unexpected(err) };
  }
}

/** `can_upload_match_video` reasons, in the server's evaluation order. */
export type MatchVideoPreflightReason =
  | "match_not_found"
  | "not_participant"
  | "reslice_limit"
  | "duplicate"
  | "disabled"
  | "not_in_cohort"
  | "rate_limited"
  | "file_too_large";

export interface MatchVideoPreflight {
  allowed: boolean;
  /** Null when allowed. An unrecognised (future) reason is passed through as a string. */
  reason: MatchVideoPreflightReason | (string & {}) | null;
  remainingToday: number | null;
  dailyCap: number | null;
  /** When the oldest counted upload leaves the 24 h window (ISO), or null. */
  resetsAt: string | null;
  maxBytes: number | null;
  /** Set with reason `duplicate` / `reslice_limit`: the row to resume. */
  existingVideoId: string | null;
  existingStatus: string | null;
}

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function str(v: unknown): string | null {
  return typeof v === "string" && v.length > 0 ? v : null;
}

/**
 * Preflight for the CALLER (jr_be-1qz.2): may they upload a video for this
 * match right now, and if not, why. Shares its predicates with the INSERT /
 * UPDATE triggers, so an `allowed` answer means the reservation's gates pass
 * (barring a race with another upload).
 */
export async function canUploadMatchVideo(
  supabase: Client,
  matchId: string,
  fileSizeBytes?: number | null,
): Promise<Result<MatchVideoPreflight>> {
  try {
    const args: Database["public"]["Functions"]["can_upload_match_video"]["Args"] = { p_match_id: matchId };
    if (fileSizeBytes != null && fileSizeBytes > 0) args.p_file_size_bytes = Math.floor(fileSizeBytes);
    const { data, error } = await supabase.rpc("can_upload_match_video", args);
    if (error) return { ok: false, error: mapPostgrestError(error, "match_video_preflight") };
    const p = (data ?? {}) as Record<string, unknown>;
    return {
      ok: true,
      data: {
        allowed: p.allowed === true,
        reason: str(p.reason),
        remainingToday: num(p.remaining_today),
        dailyCap: num(p.daily_cap),
        resetsAt: str(p.resets_at),
        maxBytes: num(p.max_bytes),
        existingVideoId: str(p.existing_video_id),
        existingStatus: str(p.existing_status),
      },
    };
  } catch (err) {
    return { ok: false, error: unexpected(err) };
  }
}

/**
 * Declare whether the caller will record this match (jr_be-1qz.4). Last write
 * wins while the match is pending / in progress; afterwards P0001
 * `intent_frozen`.
 */
export async function setMatchRecordingIntent(
  supabase: Client,
  matchId: string,
  intends: boolean,
): Promise<Result<void>> {
  try {
    const { error } = await supabase.rpc("set_match_recording_intent", {
      p_match_id: matchId,
      p_intends: intends,
    });
    if (error) return { ok: false, error: mapPostgrestError(error, "match_recording_intent") };
    return { ok: true, data: undefined };
  } catch (err) {
    return { ok: false, error: unexpected(err) };
  }
}

/**
 * The upload reminder RPCs' errors (jr_be-1m4s). An older backend without
 * the function answers PostgREST `PGRST202` (HTTP 404) or Postgres `42883`:
 * that is `RPC_MISSING`, so the caller can stop re-sending for the session.
 */
function reminderRpcError(error: PostgrestError, status: number | undefined, context: string): DomainError {
  if (error.code === "PGRST202" || error.code === "42883" || status === 404) {
    return { code: "RPC_MISSING", message: error.message, raw: error };
  }
  return mapPostgrestError(error, context);
}

export interface MarkMatchRecordingSavedParams {
  matchId: string;
  /** The clip's length; null when the recorder could not tell (sent as SQL NULL). */
  durationMs: number | null;
  /** The retained clip's exact byte size. */
  sizeBytes: number;
}

/**
 * Tell the server this phone has a saved recording of the match (jr_be-1m4s,
 * upload reminders PLAN 2.2): `match_recording_intents.recording_saved_at`.
 * Lets the reminder sweep tell "recorded but not uploaded" from "maybe never
 * recorded". Allowed after the match ends; idempotent. Callers treat it as
 * fire and forget: an older backend without the RPC answers 404 / PGRST202.
 */
export async function markMatchRecordingSaved(
  supabase: Client,
  params: MarkMatchRecordingSavedParams,
): Promise<Result<void>> {
  try {
    const duration =
      params.durationMs != null && Number.isFinite(params.durationMs) && params.durationMs > 0
        ? Math.round(params.durationMs)
        : null;
    const args: Database["public"]["Functions"]["mark_match_recording_saved"]["Args"] = {
      p_match_id: params.matchId,
      // The contract's int accepts NULL for an unknown length.
      p_duration_ms: duration as number,
      p_size_bytes: Math.max(0, Math.floor(params.sizeBytes)),
    };
    const { error, status } = await supabase.rpc("mark_match_recording_saved", args);
    if (error) return { ok: false, error: reminderRpcError(error, status, "match_recording_saved") };
    return { ok: true, data: undefined };
  } catch (err) {
    return { ok: false, error: unexpected(err) };
  }
}

/**
 * "I didn't film this" (jr_be-1m4s, PLAN 2.4): stop upload reminders for the
 * caller's angle of this match. Idempotent; the caller must be a recorder of
 * the match. Does not change the reel gate (owner decision 2026-12-12).
 */
export async function dismissMatchUploadReminder(supabase: Client, matchId: string): Promise<Result<void>> {
  try {
    const { error, status } = await supabase.rpc("dismiss_match_upload_reminder", { p_match_id: matchId });
    if (error) return { ok: false, error: reminderRpcError(error, status, "match_upload_reminder_dismiss") };
    return { ok: true, data: undefined };
  } catch (err) {
    return { ok: false, error: unexpected(err) };
  }
}

/**
 * Upload telemetry (jits-oibe.2, jr_be slice 1A `log_upload_events`). One
 * row per event in the attempt's timeline, so an upload that stalls and
 * never finishes still leaves a trace on the server. Ids, offsets, the
 * device model id, OS and app version only: never a name, a URL or free
 * text.
 */
export type UploadEventName =
  | "attempt_started"
  | "progress"
  | "stalled"
  | "network_changed"
  | "parked"
  | "resumed"
  | "transport_switched"
  | "attempt_failed"
  | "attempt_succeeded"
  | "app_state_changed";

export interface UploadEventRecord {
  video_id: string;
  /** A uuid made on the phone, one per byte attempt. */
  attempt_id: string;
  event: UploadEventName;
  /** ISO 8601. */
  occurred_at: string;
  offset_bytes?: number | null;
  total_bytes?: number | null;
  transport?: MatchVideoUploadTransport | null;
  app_state?: string | null;
  network_type?: string | null;
  http_status?: number | null;
  /** A closed-set code, at most 64 characters. */
  error_code?: string | null;
  /** The model id, e.g. `iPhone15,2`. */
  device_class?: string | null;
  /** e.g. `ios 18.2`. */
  os?: string | null;
  /** The binary version plus build and update id. */
  app_version?: string | null;
  /** A small object of extra codes and numbers. */
  detail?: Record<string, string | number | boolean | null> | null;
}

/** The most events one `log_upload_events` call takes (the contract's cap). */
export const UPLOAD_EVENTS_MAX_PER_CALL = 50;

/**
 * What a `log_upload_events` call came to:
 *   - `ok` taken;
 *   - `missing` a backend without the function (PGRST202 / 42883 / 404);
 *   - `network` worth sending again: no answer at all (offline, a dropped
 *     socket or our own timeout: postgrest-js reports those as status 0), a
 *     server error (5xx) or a rate limit (429);
 *   - `unauthorized` the session was refused (401, or 42501): worth a few
 *     more tries, since the token may have been mid-refresh;
 *   - `rejected` any other answer (a 4xx such as 22023 validation), not worth
 *     sending again.
 */
export type LogUploadEventsOutcome = "ok" | "missing" | "network" | "unauthorized" | "rejected";

/** A `log_upload_events` call that has not answered in this long is given up on (and counted as `network`). */
export const LOG_UPLOAD_EVENTS_TIMEOUT_MS = 15_000;

type RpcAnswer = { error: PostgrestError | null; status?: number };
/** The rpc builder as far as this call needs it: awaitable, and abortable when the client supports it. */
type RpcBuilder = PromiseLike<RpcAnswer> & { abortSignal?: (signal: AbortSignal) => PromiseLike<RpcAnswer> };
type UntypedRpc = (fn: string, args: Record<string, unknown>) => RpcBuilder;

function outcomeOf({ error, status }: RpcAnswer): LogUploadEventsOutcome {
  if (!error) return "ok";
  if (error.code === "PGRST202" || error.code === "42883" || status === 404) return "missing";
  if (status === 0) return "network";
  if (status != null && (status === 429 || status >= 500)) return "network";
  if (status === 401 || error.code === "42501") return "unauthorized";
  return "rejected";
}

function isAbort(err: unknown): boolean {
  const e = err as { name?: unknown; code?: unknown } | null;
  return e?.name === "AbortError" || e?.code === "ABORT_ERR";
}

/**
 * Send a batch of upload events. Never throws, and always settles within
 * `timeoutMs`: the request is aborted then (`.abortSignal`), and a call that
 * still has not settled (an auth refresh that never returns, a client
 * without abort support) is answered `network` all the same. The function
 * is not in the generated types until jr_be 1A lands (then `npm run
 * db:types` and drop the cast).
 */
export async function logUploadEvents(
  supabase: Client,
  events: UploadEventRecord[],
  opts: { timeoutMs?: number } = {},
): Promise<LogUploadEventsOutcome> {
  if (events.length === 0) return "ok";
  const timeoutMs = opts.timeoutMs ?? LOG_UPLOAD_EVENTS_TIMEOUT_MS;
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const rpc = (supabase.rpc as unknown as UntypedRpc).bind(supabase);
    const builder = rpc("log_upload_events", { p_events: events.slice(0, UPLOAD_EVENTS_MAX_PER_CALL) });
    const request: PromiseLike<RpcAnswer> =
      controller && typeof builder?.abortSignal === "function" ? builder.abortSignal(controller.signal) : builder;
    const timedOut = new Promise<"timeout">((resolve) => {
      timer = setTimeout(() => {
        try {
          controller?.abort();
        } catch {
          /* nothing to abort */
        }
        resolve("timeout");
      }, timeoutMs);
    });
    const answer = await Promise.race([Promise.resolve(request), timedOut]);
    if (answer === "timeout") return "network";
    return outcomeOf(answer);
  } catch (err) {
    // An abort that surfaced as a throw is our own timeout: send again.
    if (isAbort(err)) return "network";
    // Not an answer and not a dropped socket (postgrest-js reports those as
    // status 0): a bug. Sending it again would only repeat it.
    return "rejected";
  } finally {
    if (timer) clearTimeout(timer);
  }
}
