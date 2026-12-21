import { classifyUploadError } from "@jits/shared/utils";
import { classifyByteFailure } from "./upload-errors";

/**
 * Pure pieces of the byte-upload recovery policy (jits-oibe.3), kept out of
 * `video-upload-manager.ts` so they can be tested without a runner.
 */

// ---------------------------------------------------------------------------
// Two-phase stall detection
// ---------------------------------------------------------------------------

export interface StallTrackerOptions {
  /** No sent-byte progress for this long while a chunk body is being sent. */
  stallTimeoutMs: number;
  /** A fully sent chunk may wait this long for the server's reply. */
  ackTimeoutMs: number;
  /** tus chunk size (6 MiB on Supabase). */
  chunkSize: number;
  /** Total bytes of the upload. */
  totalBytes: number;
  /** Observed wall-clock per full chunk from earlier chunks of this upload, if any. */
  msPerChunk: number | null;
  now: number;
}

export interface StallTracker {
  /** Any sign of life that is not bytes (the creation POST answering). */
  ping(now: number): void;
  /** A tus progress event: bytes SENT so far (server offset + bytes written to the socket). */
  onSent(sent: number, now: number): void;
  /** The server confirmed a chunk: its new offset. */
  onConfirmed(accepted: number, now: number): void;
  /** True once the attempt has gone quiet for longer than its phase allows. */
  isStalled(now: number): boolean;
  /** The current wall-clock per full chunk, for the next attempt. */
  msPerChunk(): number | null;
  /** Which phase the attempt is in, and how long it may stay quiet. For logs. */
  describe(now: number): { phase: "sending" | "awaiting_ack"; quietMs: number; limitMs: number };
}

/**
 * Only samples covering at least this share of a chunk update the pace, so a
 * small final chunk (mostly request overhead) cannot inflate it.
 */
const PACE_MIN_CHUNK_SHARE = 0.5;

/**
 * Watches one tus attempt in two phases.
 *
 *   sending       a chunk body is going out; every progress event is
 *                 activity, and `stallTimeoutMs` of silence is a stall.
 *   awaiting_ack  the whole chunk has been written to the socket and the
 *                 server is storing it; it may take `ackTimeoutMs` to answer.
 *
 * On a slow link neither limit is ever below twice the measured time per
 * chunk, so a connection that is merely slow is never mistaken for a dead one.
 * The floor only relaxes a limit, never tightens it.
 */
export function createStallTracker(opts: StallTrackerOptions): StallTracker {
  let pace = opts.msPerChunk != null && opts.msPerChunk > 0 ? opts.msPerChunk : null;
  let lastActivityAt = opts.now;
  /** Server offset the chunk in flight started from; unknown until the first event. */
  let chunkStart: number | null = null;
  let chunkStartedAt = opts.now;
  let awaitingAckSince: number | null = null;

  const chunkEnd = (start: number) => Math.min(start + opts.chunkSize, opts.totalBytes);
  const floor = () => (pace != null ? 2 * pace : 0);

  function limits(now: number): { phase: "sending" | "awaiting_ack"; quietMs: number; limitMs: number } {
    if (awaitingAckSince != null) {
      return { phase: "awaiting_ack", quietMs: now - awaitingAckSince, limitMs: Math.max(opts.ackTimeoutMs, floor()) };
    }
    return { phase: "sending", quietMs: now - lastActivityAt, limitMs: Math.max(opts.stallTimeoutMs, floor()) };
  }

  return {
    ping(now) {
      lastActivityAt = now;
    },
    onSent(sent, now) {
      lastActivityAt = now;
      if (chunkStart == null || sent < chunkStart) {
        // tus reports the server offset right before each chunk goes out.
        chunkStart = sent;
        chunkStartedAt = now;
        awaitingAckSince = null;
      }
      const end = chunkEnd(chunkStart);
      if (sent >= end && end > chunkStart) {
        if (awaitingAckSince == null) awaitingAckSince = now;
      } else {
        awaitingAckSince = null;
      }
    },
    onConfirmed(accepted, now) {
      if (chunkStart != null && accepted > chunkStart) {
        const bytes = accepted - chunkStart;
        if (bytes >= opts.chunkSize * PACE_MIN_CHUNK_SHARE) {
          pace = Math.round(((now - chunkStartedAt) * opts.chunkSize) / bytes);
        }
      }
      chunkStart = accepted;
      chunkStartedAt = now;
      awaitingAckSince = null;
      lastActivityAt = now;
    },
    isStalled(now) {
      const { quietMs, limitMs } = limits(now);
      return quietMs >= limitMs;
    },
    msPerChunk() {
      return pace;
    },
    describe: limits,
  };
}

// ---------------------------------------------------------------------------
// Failure kinds and their budgets
// ---------------------------------------------------------------------------

/**
 * How a failed byte attempt is retried.
 *
 *   transient  network drop, abort (stall watchdog, network restart), timeout
 *              (408/504), storage lock (423 or a lock message), offset
 *              conflict: the transient budget.
 *   auth       401: the access token expired; refresh the session and retry.
 *   conflict   409/412 or an offset mismatch: keep the tus URL so the next
 *              attempt HEADs the server's offset and resumes (transient budget).
 *   hard       anything else retryable (5xx, 429, 404/410): the hard budget.
 *   fatal      not retryable (403, 413, other 4xx, not signed in, > 2 GB).
 */
export type ByteAttemptKind = "transient" | "auth" | "conflict" | "hard" | "fatal";

export interface ByteAttemptClass {
  kind: ByteAttemptKind;
  status: number | null;
  /** Start a NEW tus upload (the URL's upload is gone). */
  resetUploadUrl: boolean;
}

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err ?? "");
}

const LOCK_TEXT = /\block(ed)?\b|acquire.*lock/i;
const OFFSET_TEXT = /offset/i;

export function classifyByteAttempt(err: unknown): ByteAttemptClass {
  const shared = classifyUploadError(err);
  const { status } = shared;
  const message = messageOf(err);

  if (status == null) {
    // Client-side throws before any request: retrying cannot change them.
    const klass = classifyByteFailure(err);
    if (klass === "auth" || klass === "too_large") return { kind: "fatal", status, resetUploadUrl: false };
    return { kind: "transient", status, resetUploadUrl: false };
  }
  if (status === 401) return { kind: "auth", status, resetUploadUrl: false };
  if (status === 409 || status === 412) return { kind: "conflict", status, resetUploadUrl: false };
  if (status === 408 || status === 504 || status === 423) return { kind: "transient", status, resetUploadUrl: false };
  if (LOCK_TEXT.test(message) && status !== 403 && status !== 413) {
    return { kind: "transient", status, resetUploadUrl: false };
  }
  // A 4xx naming the offset, or tus's own "invalid or missing offset value" on a 2xx.
  if (OFFSET_TEXT.test(message) && status !== 403 && status !== 413) {
    return { kind: "conflict", status, resetUploadUrl: false };
  }
  if (!shared.retryable) return { kind: "fatal", status, resetUploadUrl: false };
  return { kind: "hard", status, resetUploadUrl: shared.resetUploadUrl };
}

/** After this many offset conflicts in a row the URL is dropped and a new upload created. */
export const MAX_CONSECUTIVE_CONFLICTS = 3;
