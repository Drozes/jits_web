import AsyncStorage from "@react-native-async-storage/async-storage";
import type { MatchVideoCaptureLens, MatchVideoCaptureQuality } from "@jits/shared/api/match-video-upload";
import type { RecordingTruncation } from "./use-video-recorder";
import type { UploadErrorClass } from "./upload-errors";
import { coarseGeoCell, type CaptureGeoCell } from "./capture-bitrate";

/**
 * Disk-backed record of a match-video upload that has not finished yet
 * (jits-341p).
 *
 * WHY THIS EXISTS AT ALL. Everything about the upload used to live in the JS
 * context: the file URI in a local variable inside `useVideoRecorder`, the
 * outcome in an in-memory Map. Backgrounding the app suspends the upload and
 * iOS eventually kills the process; the next launch had no way to find the
 * clip on disk, so a 10-minute match recording was simply gone. At the sizes
 * this product is moving to (up to 10 minutes, 300-600 MB) a single subway
 * ride is enough to lose a match permanently.
 *
 * ONE RECORD PER MATCH. `match_videos` has a `uq_match_video_uploader`
 * unique constraint, so one athlete has at most one video per match; keying
 * on `matchId` therefore cannot collide, and a second recording attempt on
 * the same match legitimately REPLACES the first (see
 * `beginMatchUploadAttempt` in ./match-upload-store).
 *
 * ONE KEY PER RECORD, not one JSON blob for all of them: progress writes and
 * the resume sweep can interleave, and a read-modify-write over a shared blob
 * would let one of them clobber the other's job.
 */

/** AsyncStorage key namespace. Exported for the tests and the sweep. */
export const UPLOAD_JOB_PREFIX = "elo-video-upload::";

/**
 * How far the job has got. The split matters because the two halves have
 * completely different costs: re-uploading bytes is minutes and hundreds of
 * megabytes, re-writing the row is one INSERT.
 *
 *   bytes : the storage object is not fully written yet.
 *   row   : every byte is in the bucket; only the `match_videos` write is
 *           left. A job in this phase must NEVER re-upload.
 */
export type UploadJobPhase = "bytes" | "row";

export interface PendingUploadJob {
  matchId: string;
  uploaderAthleteId: string;
  /** Local `file://` URI of the clip. See `retainRecording` for its lifetime. */
  fileUri: string;
  /** Canonical storage key. Stable across attempts by contract (jits-voh). */
  storagePath: string;
  /** Extension driving the content type (`mp4` on native). */
  ext: string;
  /** Byte size at enqueue time. tus needs an exact `uploadSize`. */
  fileSizeBytes: number;
  /** tus upload URL once the creation POST has returned one. */
  uploadUrl: string | null;
  /** Server-confirmed offset, for reporting progress before the first PATCH. */
  bytesUploaded: number;
  phase: UploadJobPhase;
  /** Failed attempts so far. Drives the backoff exponent across restarts. */
  attempt: number;
  /** Carried so a resumed upload can still warn about a short clip. */
  truncation: RecordingTruncation | null;
  createdAt: number;
  updatedAt: number;
  /** Raw cause of the last failure. Telemetry and logs only, never shown. */
  lastError: string | null;
  /**
   * Class of the last failure (jits-n2im.5), so a relaunch can still say
   * the right thing about a job that is not running.
   */
  errorClass: UploadErrorClass | null;
  /**
   * The job FAILED and waits for the athlete (jits-n2im.3): automatic
   * resumes (foreground, reconnect, launch, the retry timer) skip it, and
   * only `retryMatchVideoUpload` runs it again. Distinct from a parked
   * (paused) job, which every trigger resumes.
   */
  needsUser: boolean;
  /**
   * Upload lifecycle (jits-n2im.11). 2 = reserve before bytes: the
   * `match_videos` row is INSERTed at 'uploading' before the first byte and
   * PATCHed to 'ready' after the last. 1 (or absent: a record written by the
   * wave 1 build) = the old order, bytes first and one INSERT at 'ready'.
   *
   * Phases stay "bytes" | "row" for both on purpose: an OTA rollback to the
   * wave 1 bundle validates `phase` strictly and DROPS a record it does not
   * recognise, which would lose the clip. Wave 1 code finishing a v2 job
   * still works: its INSERT hits 23505 and its fallback UPDATE to 'ready' is
   * exactly the 'uploading' -> 'ready' transition the server guard allows.
   */
  protocol?: 1 | 2;
  /**
   * The reserved `match_videos.id` (v2 only). Null in phase "bytes" until the
   * reservation lands; persisted the moment it does, so a kill and relaunch
   * resumes the same row instead of reserving a second one.
   */
  videoId?: string | null;
  /** Wall-clock the recorder started (ISO), sent once with the reservation. */
  recordStartedAt?: string | null;
  /** Recorder-measured clip length, sent once with the reservation. */
  recordDurationMs?: number | null;
  /** The clip's capture quality, sent with the reservation (timekeeper mode spec 13.4). */
  captureQuality?: MatchVideoCaptureQuality | null;
  /** The lens the clip was recorded on, sent with the reservation. */
  captureLens?: MatchVideoCaptureLens | null;
  /**
   * The bitrate decision the clip was recorded with (dynamic capture
   * bitrate, D8), for the uploaded event only. Older bundles spread `...job`
   * and ignore it, so an OTA rollback is safe.
   */
  captureBitrate?: PersistedCaptureBitrate | null;
  /**
   * The face-off's coarse cell (dynamic capture bitrate phase 2, E13), for
   * this upload's throughput sample only. DEVICE-ONLY: never sent with the
   * reservation, never in telemetry.
   */
  captureGeoCell?: CaptureGeoCell | null;
}

/** The capture bitrate fields kept on a job (`CaptureBitrateDecision` minus the derivable ones). */
export interface PersistedCaptureBitrate {
  bitrateBps: number | null;
  codec: "hvc1" | "avc1" | null;
  level: "normal" | "weak" | null;
  ladder: "hevc" | "h264" | null;
  reason: string;
  network: string;
  historyMedianMbps: number | null;
  /** Phase 2 (16.10); absent or null on jobs written before it. */
  locationKnown?: boolean | null;
  historyMatchedLocation?: boolean | null;
  probeOutcome?: string | null;
  probeMbps?: number | null;
}

function isBoolOrNull(v: unknown): v is boolean | null | undefined {
  return v === undefined || v === null || typeof v === "boolean";
}

/** A stored cell, re-validated (E13); anything malformed is null and the job is kept. */
export function toCaptureGeoCell(value: unknown): CaptureGeoCell | null {
  if (typeof value !== "object" || value === null) return null;
  const c = value as Record<string, unknown>;
  return typeof c.lat === "number" && typeof c.lng === "number" ? coarseGeoCell(c.lat, c.lng) : null;
}

function isNumberOrNull(v: unknown): v is number | null {
  return v === null || (typeof v === "number" && Number.isFinite(v));
}

/**
 * The persisted shape of a decision, or null when the value is not one. Picks
 * only the persisted fields, so a full `CaptureBitrateDecision` can be passed.
 * Never throws: a bad value only loses telemetry, never the job.
 */
export function toPersistedCaptureBitrate(value: unknown): PersistedCaptureBitrate | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  if (
    !isNumberOrNull(v.bitrateBps) ||
    !(v.codec === null || v.codec === "hvc1" || v.codec === "avc1") ||
    !(v.level === null || v.level === "normal" || v.level === "weak") ||
    !(v.ladder === null || v.ladder === "hevc" || v.ladder === "h264") ||
    typeof v.reason !== "string" ||
    typeof v.network !== "string" ||
    !isNumberOrNull(v.historyMedianMbps)
  ) {
    return null;
  }
  // Phase 2 fields: absent on older jobs (null); never `geoCell` (E14).
  return {
    bitrateBps: v.bitrateBps,
    codec: v.codec,
    level: v.level,
    ladder: v.ladder,
    reason: v.reason,
    network: v.network,
    historyMedianMbps: v.historyMedianMbps,
    locationKnown: isBoolOrNull(v.locationKnown) ? (v.locationKnown ?? null) : null,
    historyMatchedLocation: isBoolOrNull(v.historyMatchedLocation) ? (v.historyMatchedLocation ?? null) : null,
    probeOutcome: typeof v.probeOutcome === "string" ? v.probeOutcome : null,
    probeMbps: typeof v.probeMbps === "number" && Number.isFinite(v.probeMbps) ? v.probeMbps : null,
  };
}

/**
 * Jobs older than this are abandoned by the sweep. A week is far longer than
 * any plausible "I was on a plane" gap, and the recording file would have to
 * survive that long too.
 */
export const UPLOAD_JOB_RETENTION_DAYS = 7;
export const UPLOAD_JOB_MAX_AGE_MS = UPLOAD_JOB_RETENTION_DAYS * 24 * 60 * 60 * 1000;

/**
 * Per-match write serialisation.
 *
 * Several writers touch one job concurrently: the progress callback (fire
 * and forget, every few seconds), the upload-URL callback (fire and forget,
 * once), and the attempt/phase writes in the retry loop. `patchUploadJob`
 * is a read-modify-write, so two of them interleaving means the later read
 * sees the earlier writer's PRE-state and its write silently reverts it.
 *
 * That is not theoretical: it dropped the tus upload URL. The URL callback
 * and the failure handler fired in the same tick, the failure handler read
 * first, and the retry resumed with `uploadUrl: null`, re-uploading the
 * whole clip from zero. Chaining every write for a match behind the
 * previous one makes each read-modify-write atomic with respect to the
 * others.
 */
const writeChains = new Map<string, Promise<unknown>>();
/**
 * Outstanding links per match, so the chain can be dropped once it is idle.
 * Without this the map grows one entry per match for the life of the
 * process, which on a gym ladder night is one entry per match played.
 */
const chainDepth = new Map<string, number>();

function serialize<T>(matchId: string, fn: () => Promise<T>): Promise<T> {
  const previous = writeChains.get(matchId) ?? Promise.resolve();
  chainDepth.set(matchId, (chainDepth.get(matchId) ?? 0) + 1);
  const next = previous.then(fn, fn);
  // The stored link must never reject, or every later write on this match
  // would inherit the rejection.
  const settled = next.then(
    () => undefined,
    () => undefined,
  );
  writeChains.set(
    matchId,
    settled.then(() => {
      const remaining = (chainDepth.get(matchId) ?? 1) - 1;
      if (remaining > 0) {
        chainDepth.set(matchId, remaining);
        return;
      }
      // Nothing queued behind us, so the chain is idle and safe to drop.
      // A write that arrives later simply starts a fresh chain.
      chainDepth.delete(matchId);
      writeChains.delete(matchId);
    }),
  );
  return next;
}

/** Test-only: how many match chains are still held. */
export function __writeChainCount(): number {
  return writeChains.size;
}

function keyFor(matchId: string): string {
  return `${UPLOAD_JOB_PREFIX}${matchId}`;
}

/**
 * Structural validation on read. A record written by an older build (or a
 * half-written one) must be discarded rather than fed to the upload loop,
 * where a missing `storagePath` would mint a fresh key and strand the bytes
 * already in the bucket.
 */
function isValidJob(value: unknown): value is PendingUploadJob {
  if (typeof value !== "object" || value === null) return false;
  const j = value as Record<string, unknown>;
  return (
    typeof j.matchId === "string" &&
    typeof j.uploaderAthleteId === "string" &&
    typeof j.fileUri === "string" &&
    typeof j.storagePath === "string" &&
    typeof j.ext === "string" &&
    typeof j.fileSizeBytes === "number" &&
    j.fileSizeBytes > 0 &&
    (j.phase === "bytes" || j.phase === "row") &&
    typeof j.attempt === "number" &&
    typeof j.createdAt === "number"
  );
}

/**
 * Repair the fields a job can survive without.
 *
 * Deliberately NORMALISE rather than reject: a record that has already
 * survived a process kill is the only handle on a 600 MB recording, so a
 * missing `bytesUploaded` must not throw the whole job away. It only ever
 * fed a progress bar, where a non-number renders `width: "NaN%"`. The
 * load-bearing fields (`storagePath`, `fileSizeBytes`, `phase`) are still
 * validated by `isValidJob`, because guessing those would be worse than
 * dropping the record.
 */
function normaliseJob(job: PendingUploadJob): PendingUploadJob {
  const bytesUploaded =
    typeof job.bytesUploaded === "number" &&
    Number.isFinite(job.bytesUploaded) &&
    job.bytesUploaded >= 0
      ? job.bytesUploaded
      : 0;
  return {
    ...job,
    bytesUploaded,
    uploadUrl: typeof job.uploadUrl === "string" ? job.uploadUrl : null,
    truncation:
      job.truncation === "limit" || job.truncation === "interrupted" ? job.truncation : null,
    lastError: typeof job.lastError === "string" ? job.lastError : null,
    // Both absent on records written before jits-n2im.3/.5: such a job was
    // always auto-resumed, so it reads as paused.
    errorClass: typeof job.errorClass === "string" ? job.errorClass : null,
    needsUser: job.needsUser === true,
    protocol: job.protocol === 2 ? 2 : 1,
    videoId: typeof job.videoId === "string" && job.videoId.length > 0 ? job.videoId : null,
    recordStartedAt: typeof job.recordStartedAt === "string" ? job.recordStartedAt : null,
    recordDurationMs:
      typeof job.recordDurationMs === "number" && Number.isFinite(job.recordDurationMs) && job.recordDurationMs > 0
        ? job.recordDurationMs
        : null,
    captureQuality: job.captureQuality === "720p" || job.captureQuality === "1080p" ? job.captureQuality : null,
    captureLens: job.captureLens === "ultrawide" || job.captureLens === "default" ? job.captureLens : null,
    captureBitrate: toPersistedCaptureBitrate(job.captureBitrate),
    captureGeoCell: toCaptureGeoCell(job.captureGeoCell),
    updatedAt:
      typeof job.updatedAt === "number" && Number.isFinite(job.updatedAt)
        ? job.updatedAt
        : job.createdAt,
  };
}

/** Read a record with no serialisation. Callers hold the chain already. */
async function readRaw(matchId: string): Promise<PendingUploadJob | null> {
  try {
    const raw = await AsyncStorage.getItem(keyFor(matchId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (isValidJob(parsed)) return normaliseJob(parsed);
    await AsyncStorage.removeItem(keyFor(matchId));
    return null;
  } catch {
    // Unparseable: drop it rather than re-scanning it on every resume for
    // the rest of the retention window.
    try {
      await AsyncStorage.removeItem(keyFor(matchId));
    } catch {
      /* nothing else to try */
    }
    return null;
  }
}

/** Write a record with no serialisation. Callers hold the chain already. */
async function writeRaw(job: PendingUploadJob): Promise<void> {
  try {
    await AsyncStorage.setItem(
      keyFor(job.matchId),
      JSON.stringify({ ...job, updatedAt: Date.now() }),
    );
  } catch (err) {
    // Persistence is a resilience feature, not a precondition: an upload
    // that cannot be recorded still runs, it just cannot survive a kill.
    console.warn(`[video] could not persist upload job for ${job.matchId}:`, err);
  }
}

export async function saveUploadJob(job: PendingUploadJob): Promise<void> {
  await serialize(job.matchId, () => writeRaw(job));
}

export async function loadUploadJob(matchId: string): Promise<PendingUploadJob | null> {
  return serialize(matchId, () => readRaw(matchId));
}

/**
 * What this phone knows about a match's job (jits-8pyo): "found", "missing"
 * (storage answered and holds no record), or "unknown" (storage could not be
 * read, or the record is unreadable). `loadUploadJob` folds a failed read
 * into null; a caller that must not claim "this phone has no clip" on a
 * storage error reads this instead.
 */
export type UploadJobProbe = { state: "found"; job: PendingUploadJob } | { state: "missing" } | { state: "unknown" };

export async function probeUploadJob(matchId: string): Promise<UploadJobProbe> {
  return serialize(matchId, async (): Promise<UploadJobProbe> => {
    let raw: string | null;
    try {
      raw = await AsyncStorage.getItem(keyFor(matchId));
    } catch {
      return { state: "unknown" };
    }
    if (!raw) return { state: "missing" };
    try {
      const parsed: unknown = JSON.parse(raw);
      // A malformed record is left for `readRaw` to drop; until then it is unknown.
      return isValidJob(parsed) ? { state: "found", job: normaliseJob(parsed) } : { state: "unknown" };
    } catch {
      return { state: "unknown" };
    }
  });
}

/** Every persisted job, oldest first, with malformed records dropped. */
export async function loadUploadJobs(): Promise<PendingUploadJob[]> {
  let keys: readonly string[];
  try {
    keys = await AsyncStorage.getAllKeys();
  } catch {
    return [];
  }
  const matchIds = keys
    .filter((k) => k.startsWith(UPLOAD_JOB_PREFIX))
    .map((k) => k.slice(UPLOAD_JOB_PREFIX.length));
  const jobs: PendingUploadJob[] = [];
  for (const matchId of matchIds) {
    const job = await loadUploadJob(matchId);
    if (job) jobs.push(job);
  }
  return jobs.sort((a, b) => a.createdAt - b.createdAt);
}

/**
 * Drop the face-off cell from every persisted job, keeping the jobs (sign-out
 * and account deletion, dynamic capture bitrate E14): the clip still uploads,
 * its throughput sample simply carries no place. Never throws.
 */
export async function stripCaptureGeoCells(): Promise<void> {
  try {
    const jobs = await loadUploadJobs();
    await Promise.all(
      jobs.filter((j) => j.captureGeoCell != null).map((j) => patchUploadJob(j.matchId, { captureGeoCell: null })),
    );
  } catch {
    /* the cell is only a sample's place; the session clear drops samples anyway */
  }
}

export async function removeUploadJob(matchId: string): Promise<void> {
  await serialize(matchId, async () => {
    try {
      await AsyncStorage.removeItem(keyFor(matchId));
    } catch {
      // A stale record is swept by age; failing to remove one is not worth
      // surfacing over the upload's own outcome.
    }
  });
}

/**
 * Merge `patch` into the stored job, as one atomic read-modify-write.
 *
 * Reads the CURRENT record rather than patching the caller's copy, so a
 * progress write issued from a long-running attempt cannot resurrect fields
 * (a stale `uploadUrl`, a lower `attempt`) that a later writer has changed.
 * The read AND the write are inside the serialisation chain, so two patches
 * landing in the same tick apply in order instead of one reverting the
 * other; see `serialize` for the bug that caused.
 */
export async function patchUploadJob(
  matchId: string,
  patch: Partial<Omit<PendingUploadJob, "matchId">>,
): Promise<PendingUploadJob | null> {
  return serialize(matchId, async () => {
    const current = await readRaw(matchId);
    if (!current) return null;
    const next: PendingUploadJob = { ...current, ...patch, matchId, updatedAt: Date.now() };
    await writeRaw(next);
    return next;
  });
}

/** True when the job is old enough that nothing is going to rescue it. */
export function isJobExpired(job: PendingUploadJob, now = Date.now()): boolean {
  return now - job.createdAt > UPLOAD_JOB_MAX_AGE_MS;
}

// ---------------------------------------------------------------------------
// Pending abandons (review minor 5)
// ---------------------------------------------------------------------------

/**
 * An `abandon_match_video_upload` the server has not answered yet. Written
 * BEFORE the call, removed once it answers, and retried on the next resume
 * sweep, so a Discard or an expiry made offline still reaches the server
 * instead of leaving the row 'uploading' for the 7-day reaper (or, in phase
 * "row", for the 5-minute landing cron to flip live).
 */
export interface PendingAbandon {
  videoId: string;
  uploaderAthleteId: string;
  matchId: string;
  storagePath: string;
  /** "row": the bytes are in the bucket; delete them once the row gave up on them. */
  phase: UploadJobPhase;
  createdAt: number;
}

export const PENDING_ABANDON_PREFIX = "elo-video-abandon::";

export async function savePendingAbandon(rec: PendingAbandon): Promise<void> {
  try {
    await AsyncStorage.setItem(`${PENDING_ABANDON_PREFIX}${rec.videoId}`, JSON.stringify(rec));
  } catch (err) {
    console.warn(`[video] could not persist the pending abandon of ${rec.videoId}:`, err);
  }
}

export async function removePendingAbandon(videoId: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(`${PENDING_ABANDON_PREFIX}${videoId}`);
  } catch {
    /* retried harmlessly next sweep: the RPC is idempotent */
  }
}

export async function loadPendingAbandons(): Promise<PendingAbandon[]> {
  let keys: readonly string[];
  try {
    keys = await AsyncStorage.getAllKeys();
  } catch {
    return [];
  }
  const out: PendingAbandon[] = [];
  for (const key of keys) {
    if (!key.startsWith(PENDING_ABANDON_PREFIX)) continue;
    try {
      const raw = await AsyncStorage.getItem(key);
      const rec = raw ? (JSON.parse(raw) as Partial<PendingAbandon>) : null;
      if (
        rec &&
        typeof rec.videoId === "string" &&
        typeof rec.uploaderAthleteId === "string" &&
        typeof rec.storagePath === "string" &&
        (rec.phase === "bytes" || rec.phase === "row") &&
        typeof rec.createdAt === "number"
      ) {
        out.push({ matchId: "", ...rec } as PendingAbandon);
      } else {
        await AsyncStorage.removeItem(key);
      }
    } catch {
      /* skip */
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Pending upload reminder dismissals (jits-8pyo)
// ---------------------------------------------------------------------------

/**
 * A `dismiss_match_upload_reminder` ("I didn't film this", or a Discard of a
 * clip that never reached the server) the server has not taken yet. Written
 * BEFORE the call, removed once the server takes it, and retried on the
 * resume sweep (foreground, reconnect, launch), so a dismiss made offline
 * still stops the reminders. Keyed by athlete: the RPC acts as the signed-in
 * athlete, so only their own records are ever sent.
 */
export interface PendingReminderDismiss {
  athleteId: string;
  matchId: string;
  createdAt: number;
}

export const PENDING_REMINDER_DISMISS_PREFIX = "elo-video-reminder-dismiss::";

/**
 * Reminders stop on their own after the next-day slot (upload reminders
 * PLAN 8.1), so a dismiss still unsent after 3 days is dropped.
 */
export const REMINDER_DISMISS_RETENTION_MS = 3 * 24 * 60 * 60 * 1000;

const pendingDismissKey = (athleteId: string, matchId: string) =>
  `${PENDING_REMINDER_DISMISS_PREFIX}${athleteId}::${matchId}`;

/** Save an unsent dismiss. Resolves false when it could not be persisted; never throws. */
export async function savePendingReminderDismiss(rec: PendingReminderDismiss): Promise<boolean> {
  try {
    await AsyncStorage.setItem(pendingDismissKey(rec.athleteId, rec.matchId), JSON.stringify(rec));
    return true;
  } catch (err) {
    console.warn(`[video] could not persist the pending reminder dismiss of ${rec.matchId}:`, err);
    return false;
  }
}

export async function removePendingReminderDismiss(athleteId: string, matchId: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(pendingDismissKey(athleteId, matchId));
  } catch {
    /* resent harmlessly next sweep: the RPC is idempotent */
  }
}

/** This athlete's unsent dismisses, dropping expired and malformed records. */
export async function loadPendingReminderDismisses(athleteId: string, now = Date.now()): Promise<PendingReminderDismiss[]> {
  const prefix = `${PENDING_REMINDER_DISMISS_PREFIX}${athleteId}::`;
  let keys: readonly string[];
  try {
    keys = await AsyncStorage.getAllKeys();
  } catch {
    return [];
  }
  const out: PendingReminderDismiss[] = [];
  for (const key of keys) {
    if (!key.startsWith(prefix)) continue;
    try {
      const raw = await AsyncStorage.getItem(key);
      const rec = raw ? (JSON.parse(raw) as Partial<PendingReminderDismiss>) : null;
      const valid =
        rec &&
        rec.athleteId === athleteId &&
        typeof rec.matchId === "string" &&
        key === pendingDismissKey(athleteId, rec.matchId) &&
        typeof rec.createdAt === "number" &&
        Number.isFinite(rec.createdAt);
      if (!valid || now - (rec.createdAt as number) > REMINDER_DISMISS_RETENTION_MS) {
        await AsyncStorage.removeItem(key);
        continue;
      }
      out.push({ athleteId, matchId: rec.matchId as string, createdAt: rec.createdAt as number });
    } catch {
      // Unparseable: drop it rather than re-reading it on every sweep.
      try {
        await AsyncStorage.removeItem(key);
      } catch {
        /* nothing else to try */
      }
    }
  }
  return out;
}
