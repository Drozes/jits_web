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
  /** Forget the measured pace (the network changed, so it no longer describes the link). */
  resetPace(): void;
  /** Which phase the attempt is in, and how long it may stay quiet. For logs. */
  describe(now: number): { phase: "sending" | "awaiting_ack"; quietMs: number; limitMs: number };
}

/**
 * Only samples covering at least this share of a chunk update the pace, so a
 * small final chunk (mostly request overhead) cannot inflate it.
 */
const PACE_MIN_CHUNK_SHARE = 0.5;

/**
 * The slow-link floor never waits longer than this many ack timeouts, nor
 * longer than SLOW_LINK_FLOOR_MIN_CAP_MS when that is larger: a pace measured
 * on a crawling chunk must not leave a dead attempt hanging for an hour.
 */
const SLOW_LINK_FLOOR_ACK_MULTIPLE = 4;
const SLOW_LINK_FLOOR_MIN_CAP_MS = 600_000;

/**
 * Watches one tus attempt in two phases.
 *
 *   sending       a chunk body is going out; every progress event is
 *                 activity, and `stallTimeoutMs` of silence is a stall.
 *   awaiting_ack  the whole chunk has been written to the socket and the
 *                 server is storing it; it may take `ackTimeoutMs` to answer.
 *
 * On a slow link the ack limit is never below twice the measured time per
 * chunk, so a connection that is merely slow is never mistaken for a dead one:
 * "fully sent" only means written to the socket, and the kernel buffer still
 * drains at the link's pace before the server can answer. The floor only
 * relaxes the ack limit, never tightens it, and is capped at
 * max(4 x ack, 10 min). The sending phase gets no floor: a live body raises
 * progress events however slow the link is, so silence there is a stall.
 */
export function createStallTracker(opts: StallTrackerOptions): StallTracker {
  let pace = opts.msPerChunk != null && opts.msPerChunk > 0 ? opts.msPerChunk : null;
  let lastActivityAt = opts.now;
  /** Server offset the chunk in flight started from; unknown until the first event. */
  let chunkStart: number | null = null;
  let chunkStartedAt = opts.now;
  let awaitingAckSince: number | null = null;

  const chunkEnd = (start: number) => Math.min(start + opts.chunkSize, opts.totalBytes);
  const ackFloor = () =>
    pace != null
      ? Math.min(2 * pace, Math.max(SLOW_LINK_FLOOR_ACK_MULTIPLE * opts.ackTimeoutMs, SLOW_LINK_FLOOR_MIN_CAP_MS))
      : 0;

  function limits(now: number): { phase: "sending" | "awaiting_ack"; quietMs: number; limitMs: number } {
    if (awaitingAckSince != null) {
      return { phase: "awaiting_ack", quietMs: now - awaitingAckSince, limitMs: Math.max(opts.ackTimeoutMs, ackFloor()) };
    }
    return { phase: "sending", quietMs: now - lastActivityAt, limitMs: opts.stallTimeoutMs };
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
    resetPace() {
      pace = null;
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
 *              (408/504), storage lock (423 or a lock message), and a 2xx
 *              reply without an Upload-Offset (tus's "invalid or missing
 *              offset value", usually a proxy or a cut-off reply): the
 *              transient budget, URL kept.
 *   auth       401: the access token expired; refresh the session and retry.
 *   conflict   409/412 only: keep the tus URL so the next attempt HEADs the
 *              server's offset and resumes (transient budget). Only these
 *              count toward MAX_CONSECUTIVE_CONFLICTS.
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
const MISSING_OFFSET_TEXT = /invalid or missing offset value/i;

/**
 * Split a tus `DetailedError` message into the parts worth matching. tus
 * appends ", caused by <err>" and ", originated from request (method: ...,
 * url: ..., response code: ..., response text: <body>, request id: ...)" to
 * its own summary, so matching the whole message would match the upload URL
 * and arbitrary response bodies too. `summary` is tus's own text (or the whole
 * message of any other error); `responseText` is the server's body, if any.
 */
export function tusMessageParts(message: string): { summary: string; responseText: string } {
  const cuts = [message.indexOf(", caused by "), message.indexOf(", originated from request")].filter((i) => i >= 0);
  const summary = cuts.length ? message.slice(0, Math.min(...cuts)) : message;
  const bodyAt = message.indexOf("response text: ");
  if (bodyAt < 0) return { summary, responseText: "" };
  const start = bodyAt + "response text: ".length;
  const end = message.lastIndexOf(", request id: ");
  return { summary, responseText: message.slice(start, end > start ? end : undefined) };
}

export function classifyByteAttempt(err: unknown): ByteAttemptClass {
  const shared = classifyUploadError(err);
  const { status } = shared;
  const { summary, responseText } = tusMessageParts(messageOf(err));

  if (status == null) {
    // Client-side throws before any request: retrying cannot change them.
    const klass = classifyByteFailure(err);
    if (klass === "auth" || klass === "too_large") return { kind: "fatal", status, resetUploadUrl: false };
    return { kind: "transient", status, resetUploadUrl: false };
  }
  if (status === 401) return { kind: "auth", status, resetUploadUrl: false };
  if (status === 409 || status === 412) return { kind: "conflict", status, resetUploadUrl: false };
  if (status === 408 || status === 504 || status === 423) return { kind: "transient", status, resetUploadUrl: false };
  // The lock text is matched on tus's summary and the server's body, never on the URL.
  if ((LOCK_TEXT.test(summary) || LOCK_TEXT.test(responseText)) && status !== 403 && status !== 413) {
    return { kind: "transient", status, resetUploadUrl: false };
  }
  // A 2xx without an Upload-Offset: the upload is fine, the reply was not.
  // Retry on the same URL; never a conflict, so it never resets the upload.
  if (status >= 200 && status < 300 && MISSING_OFFSET_TEXT.test(summary)) {
    return { kind: "transient", status, resetUploadUrl: false };
  }
  if (!shared.retryable) return { kind: "fatal", status, resetUploadUrl: false };
  return { kind: "hard", status, resetUploadUrl: shared.resetUploadUrl };
}

/** After this many 409/412 conflicts in a row the URL is dropped and a new upload created. */
export const MAX_CONSECUTIVE_CONFLICTS = 3;
