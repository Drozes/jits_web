import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import { AppState, Platform, type AppStateStatus } from "react-native";
import {
  logUploadEvents,
  UPLOAD_EVENTS_MAX_PER_CALL,
  type LogUploadEventsOutcome,
  type MatchVideoUploadTransport,
  type UploadEventName,
  type UploadEventRecord,
} from "@jits/shared/api/match-video-upload";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@jits/shared/types/database";

/**
 * Server-side upload event log (jits-oibe.2, jr_be slice 1A
 * `log_upload_events`).
 *
 * WHY. Sentry hears about an upload once, at its end (`upload-telemetry.ts`),
 * and PostHog only at its end too. An upload that stalls and never finishes
 * left no trace at all. This module records the attempt's timeline (started,
 * progress, stalled, failed, parked, resumed, app state and network changes)
 * and sends it to the backend in batches, so a stuck upload can be read from
 * the server.
 *
 * RULES (it must never affect the upload):
 *   - every exported function is synchronous, returns nothing and swallows
 *     every error; nothing on the upload path awaits it;
 *   - sends are fire and forget, at most one in flight, at most 50 a call;
 *   - memory is bounded: at most BUFFER_MAX events (oldest dropped) and at
 *     most RUNS_MAX open runs;
 *   - the buffer is persisted (debounced, and at once on background), so
 *     events recorded just before iOS suspends the app are sent on the next
 *     launch or foreground;
 *   - a send never holds delivery up: the call times out at 15 s (shared
 *     `logUploadEvents`), and a flush still marked in flight after
 *     UPLOAD_EVENT_FLUSH_WATCHDOG_MS is given up on and its batch requeued;
 *   - a batch that got no answer, a 5xx or a 429 is kept for the next flush;
 *     a refused session (401 / 42501) is kept for UPLOAD_EVENT_AUTH_RETRIES
 *     flushes (the token may have been mid-refresh); a backend without the
 *     function keeps it too (bounded by the buffer cap) and pauses sends for
 *     30 minutes; only a validation refusal (4xx such as 22023) drops it;
 *   - runs are scoped by a token (the manager's runner generation): a
 *     superseded runner's late call never touches, and never ends, the
 *     newer runner's run;
 *   - each event is kept with the athlete who recorded it and only sent
 *     under that athlete's session (another account on the phone keeps
 *     them for when the first signs back in).
 *
 * PRIVACY. Ids (video, attempt), byte offsets, closed-set codes, the device
 * model id, OS and app version. Never a name, URL or free text.
 */

/** Most events kept (memory and disk). The oldest go first. */
export const UPLOAD_EVENT_BUFFER_MAX = 200;
/** A buffer this long is flushed at once. */
export const UPLOAD_EVENT_FLUSH_AT = 20;
/** Flush cadence while an upload runs. */
export const UPLOAD_EVENT_FLUSH_INTERVAL_MS = 30_000;
/** At most one `progress` event per attempt per this window (the heartbeat's cadence). */
export const UPLOAD_EVENT_PROGRESS_INTERVAL_MS = 30_000;
/** Buffer writes to AsyncStorage are debounced by this much. */
export const UPLOAD_EVENT_PERSIST_DEBOUNCE_MS = 2_000;
/** After a backend without the function, no send for this long. */
export const UPLOAD_EVENT_RPC_MISSING_BACKOFF_MS = 30 * 60_000;
/** An open run with no event for this long is forgotten (a missed end). */
export const UPLOAD_EVENT_RUN_IDLE_MS = 15 * 60_000;
/** A flush still in flight after this long is given up on (its batch goes back in the buffer). */
export const UPLOAD_EVENT_FLUSH_WATCHDOG_MS = 30_000;
/** A batch whose session was refused (401 / 42501) is tried this many flushes in all, then dropped. */
export const UPLOAD_EVENT_AUTH_RETRIES = 3;
/** Most runs tracked at once. */
export const UPLOAD_EVENT_RUNS_MAX = 8;
/** AsyncStorage key for the buffer. Exported for the tests. */
export const UPLOAD_EVENT_STORAGE_KEY = "upload-events.buffer.v1";

// Server clamps (jr_be log_upload_events, slice 1A): error_code and
// device_class 64 chars; app_state, network_type, os and app_version 32.
// `detail` must be flat: snake_case keys of at most 32 chars, at most 32
// keys, scalar values, strings cut to 128 (nested values are dropped there).
const ERROR_CODE_MAX = 64;
const SHORT_FIELD_MAX = 32;
const DETAIL_KEYS_MAX = 32;
const DETAIL_STRING_MAX = 128;
const DETAIL_KEY = /^[a-z][a-z0-9_]{0,31}$/;

interface Entry {
  /** The athlete signed in when it was recorded (never sent). */
  owner: string | null;
  e: UploadEventRecord;
  /** Flushes whose session the server refused so far (never sent). */
  authFails?: number;
}

/**
 * Identifies one run of one match: the upload manager's runner generation.
 * A newer recording on the same match has a larger token.
 */
export type UploadRunToken = number;

interface RunCtx {
  token: UploadRunToken;
  videoId: string | null;
  attemptId: string;
  offset: number | null;
  total: number | null;
  transport: MatchVideoUploadTransport;
  lastProgressAt: number;
  touchedAt: number;
  /** The run's first attempt keeps the id its `resumed` event carried; later ones get their own. */
  attemptIdUsed: boolean;
}

let buffer: Entry[] = [];
let inFlight: Entry[] = [];
let flushing = false;
/** When the in-flight flush started (the watchdog's clock). */
let flushStartedAt = 0;
/** Bumped per flush and when the watchdog gives one up: a stale send's answer is ignored. */
let flushSeq = 0;
let account: string | null = null;
let loaded = false;
let loading: Promise<void> | null = null;
let rpcMissingUntil = 0;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let flushSoonTimer: ReturnType<typeof setTimeout> | null = null;
let intervalTimer: ReturnType<typeof setInterval> | null = null;
const runs = new Map<string, RunCtx>();

interface NetSnapshot {
  type: string | null;
  connected: boolean | null;
  reachable: boolean | null;
}
let lastNet: NetSnapshot | null = null;
let lastAppState: string | null = null;
let bound = false;
let unbindFn: (() => void) | null = null;

let staticFields: Pick<UploadEventRecord, "device_class" | "os" | "app_version"> | null = null;

/** Run `fn`, never throw: telemetry is never allowed to fail an upload. */
function guard(fn: () => void): void {
  try {
    fn();
  } catch {
    /* dropped */
  }
}

function clip(value: string | null | undefined, max = ERROR_CODE_MAX): string | null {
  if (value == null) return null;
  const s = String(value);
  return s.length > max ? s.slice(0, max) : s;
}

type DetailValue = string | number | boolean | null;

/** The flat shape the server keeps; anything else is left out here, not there. */
export function flatUploadEventDetail(detail: unknown): Record<string, DetailValue> | null {
  if (detail == null || typeof detail !== "object" || Array.isArray(detail)) return null;
  const out: Record<string, DetailValue> = {};
  let n = 0;
  for (const [key, value] of Object.entries(detail as Record<string, unknown>)) {
    if (n >= DETAIL_KEYS_MAX) break;
    if (!DETAIL_KEY.test(key)) continue;
    if (typeof value === "string") out[key] = clip(value, DETAIL_STRING_MAX);
    else if (typeof value === "number") {
      if (!Number.isFinite(value)) continue;
      out[key] = value;
    } else if (typeof value === "boolean" || value === null) out[key] = value;
    else continue;
    n++;
  }
  return n > 0 ? out : null;
}

function newId(): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Crypto = require("expo-crypto") as typeof import("expo-crypto");
    const id = Crypto.randomUUID();
    if (typeof id === "string" && id.length > 0) return id;
  } catch {
    /* fall back below */
  }
  // RFC 4122 v4 shape from Math.random: an id, not a secret.
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** The device model id, OS and app version: read once (they never change in a process). */
function readStaticFields(): Pick<UploadEventRecord, "device_class" | "os" | "app_version"> {
  if (staticFields) return staticFields;
  let deviceClass: string | null = null;
  let osVersion: string | null = null;
  let appVersion: string | null = null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Device = require("expo-device") as typeof import("expo-device");
    // iOS: the model id (`iPhone15,2`). Android has none; its model name
    // (`Pixel 7`) is the same kind of fact.
    deviceClass = Device.modelId ?? Device.modelName ?? null;
    osVersion = Device.osVersion ?? null;
  } catch {
    /* no expo-device: keep the nulls */
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { readAppVersionInfo } = require("../updates/app-version") as typeof import("../updates/app-version");
    const v = readAppVersionInfo();
    const bundle = v.isEmbeddedLaunch || !v.updateId ? "embedded" : `ota ${v.updateId.slice(0, 8)}`;
    appVersion = `${v.appVersion ?? "?"} (${v.buildNumber ?? "?"}) ${bundle}`;
  } catch {
    /* expo-updates unavailable: keep the null */
  }
  staticFields = {
    device_class: clip(deviceClass),
    os: clip(`${Platform.OS} ${osVersion ?? String(Platform.Version ?? "")}`.trim(), SHORT_FIELD_MAX),
    app_version: clip(appVersion, SHORT_FIELD_MAX),
  };
  return staticFields;
}

function getClient(): SupabaseClient<Database> | null {
  try {
    // Lazy: importing this module must never load the Supabase client (Jest
    // without env, and the manager's import graph stays as light as it was).
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("../supabase/client") as { supabase?: SupabaseClient<Database> };
    return mod.supabase ?? null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// buffer
// ---------------------------------------------------------------------------

function trim(): void {
  const over = buffer.length + inFlight.length - UPLOAD_EVENT_BUFFER_MAX;
  if (over > 0) buffer.splice(0, Math.min(over, buffer.length));
}

function pruneRuns(now: number): void {
  for (const [matchId, ctx] of runs) {
    if (now - ctx.touchedAt > UPLOAD_EVENT_RUN_IDLE_MS) runs.delete(matchId);
  }
  while (runs.size > UPLOAD_EVENT_RUNS_MAX) {
    const oldest = runs.keys().next().value;
    if (oldest === undefined) break;
    runs.delete(oldest);
  }
  if (runs.size === 0) stopInterval();
}

function record(ctx: RunCtx, event: UploadEventName, extra: Partial<UploadEventRecord> = {}): void {
  ctx.touchedAt = Date.now();
  if (!ctx.videoId) return; // nothing to attach it to (a legacy job before its row exists)
  const e: UploadEventRecord = {
    video_id: ctx.videoId,
    attempt_id: ctx.attemptId,
    event,
    occurred_at: new Date(ctx.touchedAt).toISOString(),
    offset_bytes: ctx.offset,
    total_bytes: ctx.total,
    transport: ctx.transport,
    app_state: AppState.currentState ?? null,
    network_type: lastNet?.type ?? null,
    ...readStaticFields(),
    ...extra,
  };
  e.app_state = clip(e.app_state, SHORT_FIELD_MAX);
  e.network_type = clip(e.network_type, SHORT_FIELD_MAX);
  e.detail = flatUploadEventDetail(e.detail);
  buffer.push({ owner: account, e });
  trim();
  schedulePersist();
  if (buffer.length >= UPLOAD_EVENT_FLUSH_AT) flushSoon();
}

function schedulePersist(): void {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    void persistNow();
  }, UPLOAD_EVENT_PERSIST_DEBOUNCE_MS);
}

async function persistNow(): Promise<void> {
  // Before the stored buffer is merged in, a write would overwrite it.
  if (!loaded) return;
  try {
    // In-flight events too: a kill mid-send re-sends them (at least once)
    // rather than losing the last thing before the suspension.
    const all = [...inFlight, ...buffer];
    if (all.length === 0) await AsyncStorage.removeItem(UPLOAD_EVENT_STORAGE_KEY);
    else await AsyncStorage.setItem(UPLOAD_EVENT_STORAGE_KEY, JSON.stringify(all));
  } catch {
    /* a full disk loses telemetry, never an upload */
  }
}

function isEntry(x: unknown): x is Entry {
  const e = (x as Entry | null)?.e;
  return (
    e != null &&
    typeof e === "object" &&
    typeof e.video_id === "string" &&
    typeof e.attempt_id === "string" &&
    typeof e.event === "string" &&
    typeof e.occurred_at === "string"
  );
}

function ensureLoaded(): Promise<void> {
  if (loaded) return Promise.resolve();
  if (loading) return loading;
  loading = (async () => {
    let stored: Entry[] = [];
    try {
      const raw = await AsyncStorage.getItem(UPLOAD_EVENT_STORAGE_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        stored = parsed.filter(isEntry).map((x) => ({
          owner: typeof x.owner === "string" ? x.owner : null,
          e: x.e,
          ...(typeof x.authFails === "number" && x.authFails > 0 ? { authFails: x.authFails } : {}),
        }));
      }
    } catch {
      stored = [];
    }
    // Stored events are older than anything recorded since launch.
    buffer = [...stored, ...buffer];
    trim();
    loaded = true;
    loading = null;
    if (stored.length > 0 || buffer.length > 0) schedulePersist();
  })();
  return loading;
}

function flushSoon(): void {
  if (flushSoonTimer) return;
  flushSoonTimer = setTimeout(() => {
    flushSoonTimer = null;
    void flushUploadEvents();
  }, 0);
}

function startInterval(): void {
  if (intervalTimer) return;
  intervalTimer = setInterval(() => {
    // Forget runs whose end was missed; the last one gone stops this interval.
    guard(() => pruneRuns(Date.now()));
    void flushUploadEvents();
  }, UPLOAD_EVENT_FLUSH_INTERVAL_MS);
}

function stopInterval(): void {
  if (!intervalTimer) return;
  clearInterval(intervalTimer);
  intervalTimer = null;
}

function sendable(entry: Entry): boolean {
  return entry.owner == null || entry.owner === account;
}

/** The watchdog: a send that never settled is given up on, and its batch goes back in front. */
function releaseStuckFlush(): void {
  buffer = [...inFlight, ...buffer];
  inFlight = [];
  flushing = false;
  flushSeq += 1; // its answer, if it ever comes, is ignored
  trim();
  schedulePersist();
}

/**
 * Send what the signed-in athlete has buffered, one batch at a time. Never
 * throws and never rejects. Exported for the bootstrap and the tests; the
 * upload path never awaits it.
 */
export async function flushUploadEvents(): Promise<void> {
  let seq = -1;
  try {
    if (flushing) {
      if (Date.now() - flushStartedAt < UPLOAD_EVENT_FLUSH_WATCHDOG_MS) return;
      releaseStuckFlush();
    }
    if (!account) return;
    if (Date.now() < rpcMissingUntil) return;
    await ensureLoaded();
    if (flushing || !account) return;
    const batch: Entry[] = [];
    const rest: Entry[] = [];
    for (const entry of buffer) {
      if (batch.length < UPLOAD_EVENTS_MAX_PER_CALL && sendable(entry)) batch.push(entry);
      else rest.push(entry);
    }
    if (batch.length === 0) return;
    buffer = rest;
    inFlight = batch;
    flushing = true;
    flushStartedAt = Date.now();
    seq = ++flushSeq;
    let outcome: LogUploadEventsOutcome = "rejected";
    try {
      const client = getClient();
      outcome = client ? await logUploadEvents(client, batch.map((x) => x.e)) : "network";
    } catch {
      outcome = "rejected";
    }
    // The watchdog gave up on this send and requeued its batch: whatever it
    // came to, the batch is already back in the buffer (at least once).
    if (seq !== flushSeq) return;
    flushing = false;
    inFlight = [];
    if (outcome === "network") {
      // No answer, a 5xx or a 429: put them back in front, still bounded.
      buffer = [...batch, ...buffer];
      trim();
    } else if (outcome === "missing") {
      // A backend without the function yet: keep them for when it has it.
      buffer = [...batch, ...buffer];
      trim();
      rpcMissingUntil = Date.now() + UPLOAD_EVENT_RPC_MISSING_BACKOFF_MS;
    } else if (outcome === "unauthorized") {
      // The token may have been mid-refresh: a few more flushes, then drop.
      const kept: Entry[] = [];
      for (const entry of batch) {
        const authFails = (entry.authFails ?? 0) + 1;
        if (authFails < UPLOAD_EVENT_AUTH_RETRIES) kept.push({ ...entry, authFails });
      }
      buffer = [...kept, ...buffer];
      trim();
    }
    schedulePersist();
    if (outcome === "ok" && buffer.some(sendable)) flushSoon();
  } catch {
    // Only this flush's own state; anything else stuck is the watchdog's.
    if (seq !== -1 && seq === flushSeq) {
      if (inFlight.length > 0) buffer = [...inFlight, ...buffer];
      inFlight = [];
      flushing = false;
    }
  }
}

// ---------------------------------------------------------------------------
// runs
// ---------------------------------------------------------------------------

function openRun(
  matchId: string,
  token: UploadRunToken,
  videoId: string | null,
  offset: number | null,
  total: number | null,
): RunCtx {
  const now = Date.now();
  const ctx: RunCtx = {
    token,
    videoId,
    attemptId: newId(),
    offset,
    total,
    transport: "tus",
    lastProgressAt: now,
    touchedAt: now,
    attemptIdUsed: false,
  };
  runs.delete(matchId); // re-insert at the end: Map order is the eviction order
  runs.set(matchId, ctx);
  pruneRuns(now);
  if (runs.size > 0) startInterval();
  return ctx;
}

/** The open run of `matchId` if it is `token`'s; null for any other runner (a superseded one). */
function ctxFor(matchId: string, token: UploadRunToken): RunCtx | null {
  const ctx = runs.get(matchId);
  return ctx && ctx.token === token ? ctx : null;
}

/**
 * `token`'s run, opened if the match has none (or only an older runner's).
 * Null when a newer runner owns the match: a superseded call records nothing.
 */
function ctxOrOpen(
  matchId: string,
  token: UploadRunToken,
  videoId: string | null,
  offset: number | null,
  total: number | null,
): RunCtx | null {
  const ctx = runs.get(matchId);
  if (ctx) {
    if (ctx.token === token) return ctx;
    if (token < ctx.token) return null;
  }
  return openRun(matchId, token, videoId, offset, total);
}

/** Ends `token`'s run (any run of the match when `token` is null). Never a newer runner's. */
function closeRun(matchId: string, token: UploadRunToken | null): void {
  const ctx = runs.get(matchId);
  if (!ctx) return;
  if (token != null && ctx.token !== token) return;
  runs.delete(matchId);
  if (runs.size === 0) {
    stopInterval();
    flushSoon();
  }
}

/**
 * A run started (fresh recording, automatic resume, manual retry). A resume
 * or retry is the `resumed` event; its id is the first attempt's id. `token`
 * is the runner's generation: every later hook for this run passes it.
 */
export function uploadRunStarted(info: {
  matchId: string;
  token: UploadRunToken;
  videoId: string | null;
  offsetBytes: number;
  totalBytes: number;
  trigger: "start" | "resume" | "retry";
}): void {
  guard(() => {
    const existing = runs.get(info.matchId);
    if (existing && existing.token > info.token) return; // a newer runner already owns the match
    const ctx = openRun(info.matchId, info.token, info.videoId, info.offsetBytes, info.totalBytes);
    if (info.trigger !== "start") record(ctx, "resumed", { detail: { trigger: info.trigger } });
  });
}

/** A byte attempt is about to start (one `uploadFileResumable` call). */
export function uploadAttemptStarted(info: {
  matchId: string;
  token: UploadRunToken;
  videoId: string | null;
  offsetBytes: number;
  totalBytes: number;
  attempt: number;
}): void {
  guard(() => {
    const had = ctxFor(info.matchId, info.token);
    const ctx = had ?? ctxOrOpen(info.matchId, info.token, info.videoId, info.offsetBytes, info.totalBytes);
    if (!ctx) return;
    if (had && ctx.attemptIdUsed) ctx.attemptId = newId();
    ctx.attemptIdUsed = true;
    ctx.videoId = info.videoId ?? ctx.videoId;
    ctx.offset = info.offsetBytes;
    ctx.total = info.totalBytes;
    ctx.lastProgressAt = Date.now();
    record(ctx, "attempt_started", { detail: { attempt: info.attempt } });
  });
}

/** Server-confirmed bytes moved. The hot path: a map read and a clock read unless a window has passed. */
export function uploadProgress(matchId: string, token: UploadRunToken, sentBytes: number, totalBytes: number): void {
  guard(() => {
    const ctx = ctxFor(matchId, token);
    if (!ctx) return;
    ctx.offset = sentBytes;
    ctx.total = totalBytes;
    const now = Date.now();
    if (now - ctx.lastProgressAt < UPLOAD_EVENT_PROGRESS_INTERVAL_MS) return;
    ctx.lastProgressAt = now;
    record(ctx, "progress");
  });
}

/**
 * The stall watchdog fired: quiet for `idleMs`; the attempt is being aborted.
 * `phase` and `limitMs` come from the two-phase watchdog (jits-oibe.3):
 * `sending` (no body bytes moving) or `awaiting_ack` (the body is out, the
 * server has not confirmed the chunk), and the limit that phase had.
 */
export function uploadStalled(info: {
  matchId: string;
  token: UploadRunToken;
  idleMs: number;
  attempt: number;
  phase?: "sending" | "awaiting_ack";
  limitMs?: number;
}): void {
  guard(() => {
    const ctx = ctxFor(info.matchId, info.token);
    if (!ctx) return;
    const detail: Record<string, DetailValue> = { idle_ms: info.idleMs, attempt: info.attempt };
    if (info.phase) detail.phase = info.phase;
    if (info.limitMs != null) detail.limit_ms = info.limitMs;
    record(ctx, "stalled", { detail });
  });
}

/**
 * A byte attempt failed. `errorCode` is a closed-set class, never message
 * text. `attemptClass` is the recovery budget that paid for it (closed set:
 * transient, auth, conflict, hard, fatal; jits-oibe.3) and `networkRestart`
 * is set when the manager aborted the attempt itself on a network change.
 */
export function uploadAttemptFailed(info: {
  matchId: string;
  token: UploadRunToken;
  httpStatus: number | null;
  errorCode: string;
  retryable: boolean;
  attempt: number;
  attemptClass?: "transient" | "auth" | "conflict" | "hard" | "fatal";
  networkRestart?: boolean;
}): void {
  guard(() => {
    const ctx = ctxFor(info.matchId, info.token);
    if (!ctx) return;
    const detail: Record<string, DetailValue> = { attempt: info.attempt, retryable: info.retryable };
    if (info.attemptClass) detail.attempt_class = info.attemptClass;
    if (info.networkRestart) detail.network_restart = true;
    record(ctx, "attempt_failed", {
      http_status: info.httpStatus,
      error_code: clip(info.errorCode),
      detail,
    });
  });
}

/** Every byte is in the bucket. */
export function uploadAttemptSucceeded(matchId: string, token: UploadRunToken): void {
  guard(() => {
    const ctx = ctxFor(matchId, token);
    if (!ctx) return;
    if (ctx.total != null) ctx.offset = ctx.total;
    record(ctx, "attempt_succeeded");
  });
}

/**
 * The run's byte transport changed (for example tus in the foreground to a
 * background transfer, slice 4C). Records `transport_switched` with the
 * transport it left; later events carry the new one. No-op when unchanged.
 */
export function uploadTransportChanged(matchId: string, token: UploadRunToken, transport: MatchVideoUploadTransport): void {
  guard(() => {
    const ctx = ctxFor(matchId, token);
    if (!ctx || ctx.transport === transport) return;
    const from = ctx.transport;
    ctx.transport = transport;
    record(ctx, "transport_switched", { detail: { from } });
  });
}

/** The run parked (paused, retries itself; or failed, needs the athlete). Ends the run. */
export function uploadParked(info: {
  matchId: string;
  token: UploadRunToken;
  videoId: string | null;
  offsetBytes: number;
  totalBytes: number;
  errorCode: string;
  httpStatus: number | null;
  phase: "reserve" | "bytes" | "row";
  disposition: "paused" | "failed";
}): void {
  guard(() => {
    const ctx = ctxOrOpen(info.matchId, info.token, info.videoId, info.offsetBytes, info.totalBytes);
    if (!ctx) return;
    ctx.videoId = ctx.videoId ?? info.videoId;
    ctx.offset = info.offsetBytes;
    ctx.total = info.totalBytes;
    record(ctx, "parked", {
      http_status: info.httpStatus,
      error_code: clip(info.errorCode),
      detail: { phase: info.phase, disposition: info.disposition },
    });
    closeRun(info.matchId, info.token);
  });
}

/**
 * The run ended without a `parked` event (landed, superseded, dropped,
 * signed out). Only `token`'s own run ends: a superseded runner's drop never
 * closes the newer runner's run. `null` ends whatever run the match has (a
 * drop with no runner, such as an expiry sweep or a Discard).
 */
export function uploadRunEnded(matchId: string, token: UploadRunToken | null): void {
  guard(() => closeRun(matchId, token));
}

// ---------------------------------------------------------------------------
// app state, network, account
// ---------------------------------------------------------------------------

function eachRun(fn: (ctx: RunCtx) => void): void {
  pruneRuns(Date.now());
  for (const ctx of runs.values()) fn(ctx);
}

function onAppState(next: AppStateStatus): void {
  guard(() => {
    const from = lastAppState;
    lastAppState = next;
    if (from !== next) {
      eachRun((ctx) => record(ctx, "app_state_changed", { app_state: next, detail: { from } }));
    }
    if (next === "background") {
      // Best effort before iOS suspends us: write the buffer now, and try to send.
      if (persistTimer) {
        clearTimeout(persistTimer);
        persistTimer = null;
      }
      void persistNow();
      void flushUploadEvents();
    } else if (next === "active") {
      void flushUploadEvents();
    }
  });
}

function snapshotOf(state: { type?: unknown; isConnected?: unknown; isInternetReachable?: unknown } | null): NetSnapshot {
  return {
    type: typeof state?.type === "string" ? state.type : null,
    connected: typeof state?.isConnected === "boolean" ? state.isConnected : null,
    reachable: typeof state?.isInternetReachable === "boolean" ? state.isInternetReachable : null,
  };
}

function onNet(state: { type?: unknown; isConnected?: unknown; isInternetReachable?: unknown } | null): void {
  guard(() => {
    const next = snapshotOf(state);
    const prev = lastNet;
    lastNet = next;
    // The first answer is the baseline, not a change.
    if (!prev) return;
    const changed =
      prev.type !== next.type ||
      prev.connected !== next.connected ||
      // `null` is "not probed yet", not a change.
      (prev.reachable != null && next.reachable != null && prev.reachable !== next.reachable);
    if (!changed) return;
    eachRun((ctx) =>
      record(ctx, "network_changed", {
        detail: { from_type: prev.type, connected: next.connected, reachable: next.reachable },
      }),
    );
    if (prev.connected === false && next.connected === true) void flushUploadEvents();
  });
}

/**
 * Bind the app state and network listeners. Idempotent; process lifetime
 * (the upload bootstrap calls it next to the keep-awake binding).
 */
export function bindUploadEventLog(): () => void {
  if (bound && unbindFn) return unbindFn;
  bound = true;
  let appSub: { remove?: () => void } | null | undefined = null;
  let netOff: (() => void) | null | undefined = null;
  guard(() => {
    lastAppState = AppState.currentState ?? null;
    appSub = AppState.addEventListener("change", onAppState) as { remove?: () => void } | null | undefined;
  });
  guard(() => {
    netOff = NetInfo.addEventListener((s) => onNet(s)) as (() => void) | null | undefined;
  });
  guard(() => {
    void Promise.resolve(NetInfo.fetch())
      .then((s) => {
        if (!lastNet) lastNet = snapshotOf(s);
      })
      .catch(() => undefined);
  });
  void ensureLoaded().catch(() => undefined);
  unbindFn = () => {
    guard(() => appSub?.remove?.());
    guard(() => netOff?.());
    bound = false;
    unbindFn = null;
  };
  return unbindFn;
}

/**
 * Who is signed in. Events are kept with the athlete who recorded them and
 * sent only under that athlete's session; signing in (or launching signed
 * in) flushes what was left from before.
 */
export function setUploadEventAccount(athleteId: string | null): void {
  guard(() => {
    account = athleteId;
    if (athleteId) void flushUploadEvents();
  });
}

/** Test-only reset. */
export function __resetUploadEventLogForTests(): void {
  unbindFn?.();
  bound = false;
  unbindFn = null;
  if (persistTimer) clearTimeout(persistTimer);
  if (flushSoonTimer) clearTimeout(flushSoonTimer);
  persistTimer = null;
  flushSoonTimer = null;
  stopInterval();
  buffer = [];
  inFlight = [];
  flushing = false;
  flushStartedAt = 0;
  flushSeq = 0;
  account = null;
  loaded = false;
  loading = null;
  rpcMissingUntil = 0;
  runs.clear();
  lastNet = null;
  lastAppState = null;
  staticFields = null;
}

/** Test-only view of the buffer (events only). */
export function __peekUploadEventsForTests(): UploadEventRecord[] {
  return [...inFlight, ...buffer].map((x) => x.e);
}
