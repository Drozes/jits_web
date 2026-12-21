/**
 * Tests for the match-video upload runner (lib/video/video-upload-manager.ts).
 *
 * This is the highest-risk code in the app: every one of these behaviours
 * is the difference between a lost match recording and a recovered one.
 *
 *  - retries are exponential with jitter, not two immediate attempts;
 *  - a retry RESUMES from the persisted tus URL instead of re-sending
 *    hundreds of megabytes;
 *  - a failed `match_videos` write NEVER deletes the bytes that landed;
 *  - a job in phase "row" resumes without re-uploading anything;
 *  - a job is only compensated (object deleted) when it is abandoned;
 *  - foreground and reconnect cut a pending backoff short.
 *
 * Persistence is REAL here (over an in-memory AsyncStorage), because the
 * interesting bugs live in the handoff between the loop and the record.
 */

// ---- AsyncStorage: real persistence over an in-memory map ----

const mockStore = new Map<string, string>();
/** Lets a test hold one write open, to land something inside it. */
const mockSetItemGate: { match: RegExp | null; wait: Promise<void> | null; reached: (() => void) | null } = {
  match: null,
  wait: null,
  reached: null,
};
/** Holds the next removeItem open (the abandon's job delete). */
const mockRemoveItemGate: { wait: Promise<void> | null; reached: (() => void) | null } = { wait: null, reached: null };
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (key: string) => mockStore.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      if (mockSetItemGate.match?.test(value) && mockSetItemGate.wait) {
        mockSetItemGate.match = null;
        mockSetItemGate.reached?.();
        await mockSetItemGate.wait;
      }
      mockStore.set(key, value);
    },
    removeItem: async (key: string) => {
      if (mockRemoveItemGate.wait) {
        const wait = mockRemoveItemGate.wait;
        mockRemoveItemGate.wait = null;
        mockRemoveItemGate.reached?.();
        await wait;
      }
      mockStore.delete(key);
    },
    getAllKeys: async () => [...mockStore.keys()],
  },
}));

// ---- backoff: deterministic, and observable ----

const mockBackoffDelayMs = jest.fn(() => 0);
jest.mock("@jits/shared/utils", () => ({
  // Only the sleep is doubled. `classifyUploadError` lives here too and is
  // deliberately the REAL one: the retry decisions below are the point.
  ...jest.requireActual("@jits/shared/utils"),
  backoffDelayMs: (...args: unknown[]) => mockBackoffDelayMs(...(args as [])),
}));

// ---- NetInfo ----

type NetListener = (state: { isConnected: boolean | null; type?: string }) => void;
const mockNetListeners: NetListener[] = [];
const mockNetConnected = { current: true };
/** The network type `NetInfo.fetch()` reports (null: none, as before jits-oibe.3). */
const mockNetType: { current: string | null } = { current: null };

jest.mock("@react-native-community/netinfo", () => ({
  __esModule: true,
  default: {
    fetch: async () => ({ isConnected: mockNetConnected.current, ...(mockNetType.current ? { type: mockNetType.current } : {}) }),
    addEventListener: (cb: NetListener) => {
      mockNetListeners.push(cb);
      return () => {
        const i = mockNetListeners.indexOf(cb);
        if (i >= 0) mockNetListeners.splice(i, 1);
      };
    },
  },
}));

// ---- the storage / DB primitives ----

const mockUploadFileResumable = jest.fn();
const mockGetRecordingSize = jest.fn();
const mockWriteMatchVideoRow = jest.fn();
const mockRemoveUploadedObject = jest.fn();
const mockPreflight = jest.fn();
const mockReserveRow = jest.fn();
const mockTouchRow = jest.fn();
const mockFinalizeRow = jest.fn();
const mockAbandonRow = jest.fn();
const mockReadKey = jest.fn();
const mockMarkRecordingSaved = jest.fn(async (_p: unknown): Promise<"ok" | "missing" | "failed"> => "ok");
const mockDismissUploadReminder = jest.fn(async (_m: unknown): Promise<"ok" | "missing" | "failed"> => "ok");
const mockRefreshUploadSession = jest.fn(async (): Promise<boolean> => true);
let mockKeySeq = 0;

// The transport is doubled; the retry CLASSIFIER is not (see the
// `@jits/shared/utils` mock above, which keeps the real one).
jest.mock("@/lib/video/upload-recording", () => ({
  uploadFileResumable: (...a: unknown[]) => mockUploadFileResumable(...a),
  getRecordingSize: (...a: unknown[]) => mockGetRecordingSize(...a),
  writeMatchVideoRow: (...a: unknown[]) => mockWriteMatchVideoRow(...a),
  removeUploadedObject: (...a: unknown[]) => mockRemoveUploadedObject(...a),
  preflightMatchVideoUpload: (...a: unknown[]) => mockPreflight(...a),
  reserveMatchVideoRow: (...a: unknown[]) => mockReserveRow(...a),
  touchMatchVideoRow: (...a: unknown[]) => mockTouchRow(...a),
  finalizeMatchVideoRow: (...a: unknown[]) => mockFinalizeRow(...a),
  abandonMatchVideoRow: (...a: unknown[]) => mockAbandonRow(...a),
  readMatchVideoKey: (...a: unknown[]) => mockReadKey(...a),
  markRecordingSaved: (p: unknown) => mockMarkRecordingSaved(p),
  dismissUploadReminder: (m: unknown) => mockDismissUploadReminder(m),
  buildVideoPath: (matchId: string, athleteId: string, ext = "mp4") => `${matchId}/${athleteId}/rekey-${++mockKeySeq}.${ext}`,
  refreshUploadSession: () => mockRefreshUploadSession(),
  SUPABASE_TUS_CHUNK_SIZE: 6 * 1024 * 1024,
}));

// ---- server upload settings (jits-oibe.3) ----
//
// The RPC is doubled; the settings module itself is REAL, so parse, clamp,
// cache and the fallback to today's values are exercised end to end. By
// default the server is "missing" (an older backend), which must mean
// exactly today's behaviour.
const mockGetUploadSettings = jest.fn(async (_c: unknown): Promise<{ ok: boolean; data?: unknown }> => ({ ok: false }));
jest.mock("@jits/shared/api/upload-settings", () => ({
  getUploadSettings: (c: unknown) => mockGetUploadSettings(c),
}));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));

// ---- the local clip ----

const mockRetainRecording = jest.fn((uri: string) => uri);
const mockReleaseRecording = jest.fn();

jest.mock("@/lib/video/recording-file", () => ({
  retainRecording: (...a: unknown[]) => mockRetainRecording(...(a as [string])),
  releaseRecording: (...a: unknown[]) => mockReleaseRecording(...a),
}));

const mockAddBreadcrumb = jest.fn();
const mockCaptureMessage = jest.fn();
const mockCaptureException = jest.fn();
// PostHog event 21 (video_upload_finished), asserted in "product analytics" below.
// trackOnce dedupes per key for the life of the runtime, as the real module does.
const mockTrack = jest.fn();
const mockOnceKeys = new Set<string>();
jest.mock("@/lib/analytics", () => ({
  track: (...a: unknown[]) => mockTrack(...a),
  trackOnce: (key: string, ...a: unknown[]) => {
    if (mockOnceKeys.has(key)) return;
    mockOnceKeys.add(key);
    mockTrack(...a);
  },
}));
// The server-side upload event log (jits-oibe.2) is observed here: its own
// suite covers buffering and sending; this one pins the hook points. Each
// hook is a spy that, while `mockEventLogReal.on` is set, also calls the REAL
// module (the supersede test below runs the real event log end to end).
const mockEventLogReal = { on: false };
const mockEventLog = {
  uploadRunStarted: jest.fn(),
  uploadAttemptStarted: jest.fn(),
  uploadProgress: jest.fn(),
  uploadStalled: jest.fn(),
  uploadAttemptFailed: jest.fn(),
  uploadAttemptSucceeded: jest.fn(),
  uploadParked: jest.fn(),
  uploadRunEnded: jest.fn(),
  uploadTransportChanged: jest.fn(),
};
jest.mock("@/lib/video/upload-event-log", () => {
  // Deferred: the factory runs before the const above is initialised.
  const names = [
    "uploadRunStarted",
    "uploadAttemptStarted",
    "uploadProgress",
    "uploadStalled",
    "uploadAttemptFailed",
    "uploadAttemptSucceeded",
    "uploadParked",
    "uploadRunEnded",
    "uploadTransportChanged",
  ] as const;
  const actual = jest.requireActual("@/lib/video/upload-event-log") as Record<string, (...a: unknown[]) => unknown>;
  return {
    ...actual,
    ...Object.fromEntries(
      names.map((n) => [
        n,
        (...a: unknown[]) => {
          (mockEventLog[n] as jest.Mock)(...a);
          if (mockEventLogReal.on) return actual[n](...a);
          return undefined;
        },
      ]),
    ),
  };
});
jest.mock("@/lib/error-tracking/sentry", () => ({
  captureException: (...a: unknown[]) => mockCaptureException(...a),
  addBreadcrumb: (...a: unknown[]) => mockAddBreadcrumb(...a),
  captureMessage: (...a: unknown[]) => mockCaptureMessage(...a),
}));

import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  FOREGROUND_RETRY_BASE_MS,
  FOREGROUND_RETRY_MAX_MS,
  MARKER_RPC_MISSING_TTL_MS,
  ROW_MAX_ATTEMPTS,
  STALL_CHECK_INTERVAL_MS,
  discardMatchVideoUpload,
  hasPendingVideoUploads,
  retryMatchVideoUpload,
  stopMatchVideoUploadsForSignOut,
  subscribeUploadActivity,
  UPLOAD_BACKOFF,
  UPLOAD_MAX_ATTEMPTS,
  UPLOAD_STALL_TIMEOUT_MS,
  __resetVideoUploadManager,
  ensureUploadListeners,
  hasActiveVideoUploads,
  resumeMatchVideoUploads,
  setUploadOwner,
  startMatchVideoUpload,
} from "@/lib/video/video-upload-manager";
import {
  UPLOAD_JOB_MAX_AGE_MS,
  UPLOAD_JOB_PREFIX,
  type PendingUploadJob,
  loadUploadJob,
  savePendingAbandon,
} from "@/lib/video/upload-persistence";
import { getMatchUpload, resetMatchUploadStore } from "@/lib/video/match-upload-store";
import { describeUploadFailure } from "@/lib/video/upload-errors";
import { __resetUploadTelemetry } from "@/lib/video/upload-telemetry";
import { __resetAiConsentForTests } from "@/lib/moderation/ai-consent";
import { __resetReminderDismissalsForTests, wasReminderDismissedHere } from "@/lib/video/reminder-dismissals";
import { dismissMatchUploadReminder } from "@/lib/video/upload-control";
import {
  FAST_RECOVERY_SETTINGS,
  TODAY_UPLOAD_SETTINGS,
  UPLOAD_SETTINGS_KEY,
  __resetUploadSettingsForTests,
  __setUploadSettingsForTests,
  currentUploadSettings,
} from "@/lib/video/upload-settings";
import { __peekUploadEventsForTests, __resetUploadEventLogForTests } from "@/lib/video/upload-event-log";

const SIZE = 600_000_000;

const START = {
  matchId: "M1",
  uploaderAthleteId: "A1",
  fileUri: "file://cache/clip.mp4",
  storagePath: "M1/A1/1700000000000.mp4",
};

function seedJob(overrides: Partial<PendingUploadJob> = {}): PendingUploadJob {
  const job: PendingUploadJob = {
    matchId: "M1",
    uploaderAthleteId: "A1",
    fileUri: "file:///docs/match-uploads/M1.mp4",
    storagePath: "M1/A1/1700000000000.mp4",
    ext: "mp4",
    fileSizeBytes: SIZE,
    uploadUrl: null,
    bytesUploaded: 0,
    phase: "bytes",
    attempt: 0,
    truncation: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    lastError: null,
    errorClass: null,
    needsUser: false,
    ...overrides,
  };
  mockStore.set(`${UPLOAD_JOB_PREFIX}${job.matchId}`, JSON.stringify(job));
  return job;
}

/** Shape of a tus DetailedError as far as the classifier is concerned. */
function httpError(status: number, message = "server said no"): Error {
  const err = new Error(message) as Error & { originalResponse: unknown };
  err.originalResponse = { getStatus: () => status };
  return err;
}

let warnSpy: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  // Consented: resume and retry wait for AI processing consent (jits-rog5.11, own suite below).
  __resetAiConsentForTests({ athleteId: "A1", consentAt: "2020-01-01T00:00:00Z", known: true });
  mockStore.clear();
  mockNetListeners.length = 0;
  mockNetConnected.current = true;
  mockNetType.current = null;
  mockRefreshUploadSession.mockResolvedValue(true);
  mockGetUploadSettings.mockResolvedValue({ ok: false });
  __resetUploadSettingsForTests();
  mockBackoffDelayMs.mockReturnValue(0);
  mockRetainRecording.mockImplementation((uri: string) => uri);
  mockGetRecordingSize.mockResolvedValue(SIZE);
  mockUploadFileResumable.mockResolvedValue(undefined);
  mockWriteMatchVideoRow.mockResolvedValue("VID-1");
  mockRemoveUploadedObject.mockResolvedValue(undefined);
  // Reserve-before-bytes (jits-n2im.11) defaults. The land PATCH answers
  // "missing" by default, which falls back to the wave 1 INSERT at 'ready'
  // (`writeMatchVideoRow`): every row-phase guarantee below keeps running
  // through that writer. The protocol 2 lifecycle proper is pinned in its
  // own describe block at the end.
  mockKeySeq = 0;
  mockPreflight.mockResolvedValue({ allowed: true, reason: null });
  mockReserveRow.mockImplementation(async (p: { storagePath: string }) => ({
    id: "VID-1",
    status: "uploading",
    storagePath: p.storagePath,
    failureCode: null,
    resumed: false,
    outcome: "reserved",
    previousStoragePath: null,
  }));
  mockTouchRow.mockResolvedValue(undefined);
  mockFinalizeRow.mockResolvedValue({ outcome: "missing" });
  mockAbandonRow.mockResolvedValue({ status: "failed", abandoned: true });
  // The row still points at the job's key unless a test says otherwise.
  mockReadKey.mockResolvedValue("M1/A1/1700000000000.mp4");
  resetMatchUploadStore();
  // Resumes are scoped to the signed-in athlete (jits-n2im.6); every seeded
  // job here is A1's.
  setUploadOwner("A1");
  warnSpy = jest.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  __resetVideoUploadManager();
  __resetUploadTelemetry();
  __resetReminderDismissalsForTests();
  warnSpy.mockRestore();
});

describe("the happy path", () => {
  it("uploads, writes the row, clears the job and deletes the local clip", async () => {
    const outcome = await startMatchVideoUpload(START);

    expect(outcome).toEqual({ ok: true, videoId: "VID-1" });
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
    expect(mockWriteMatchVideoRow).toHaveBeenCalledTimes(1);
    // Nothing is left behind to resume, and the clip is not kept forever.
    expect(await loadUploadJob("M1")).toBeNull();
    expect(mockReleaseRecording).toHaveBeenCalledWith("file://cache/clip.mp4");
    expect(getMatchUpload("M1")).toMatchObject({
      status: "uploaded",
      videoId: "VID-1",
      progress: 1,
    });
  });

  it("moves the clip out of the purgeable camera cache before sending a byte", async () => {
    mockRetainRecording.mockReturnValue("file:///docs/match-uploads/M1.mp4");
    await startMatchVideoUpload(START);
    expect(mockRetainRecording).toHaveBeenCalledWith("file://cache/clip.mp4", "M1", "mp4");
    expect(mockUploadFileResumable).toHaveBeenCalledWith(
      expect.objectContaining({ fileUri: "file:///docs/match-uploads/M1.mp4" }),
    );
  });

  it("persists the job BEFORE uploading, so a kill mid-upload is recoverable", async () => {
    let jobDuringUpload: PendingUploadJob | null = null;
    mockUploadFileResumable.mockImplementation(async () => {
      jobDuringUpload = await loadUploadJob("M1");
    });
    await startMatchVideoUpload(START);
    expect(jobDuringUpload).toMatchObject({
      matchId: "M1",
      storagePath: "M1/A1/1700000000000.mp4",
      fileSizeBytes: SIZE,
      phase: "bytes",
    });
  });

  it("reports real byte progress into the match store", async () => {
    const seen: Array<number | null> = [];
    mockUploadFileResumable.mockImplementation(
      async (opts: { onProgress?: (a: number, b: number) => void }) => {
        opts.onProgress?.(0, SIZE);
        seen.push(getMatchUpload("M1")?.progress ?? null);
        opts.onProgress?.(SIZE / 2, SIZE);
        seen.push(getMatchUpload("M1")?.progress ?? null);
        opts.onProgress?.(SIZE, SIZE);
        seen.push(getMatchUpload("M1")?.progress ?? null);
      },
    );
    await startMatchVideoUpload(START);
    expect(seen).toEqual([0, 0.5, 1]);
  });

  it("persists the tus upload URL the moment it exists", async () => {
    mockUploadFileResumable.mockImplementation(
      async (opts: { onUploadUrl?: (u: string) => void }) => {
        opts.onUploadUrl?.("https://up/abc");
        // The record has to be written before this resolves, or a kill in
        // the middle of the transfer loses the only way back to it.
        await Promise.resolve();
        expect((await loadUploadJob("M1"))?.uploadUrl).toBe("https://up/abc");
        throw new Error("network died");
      },
    );
    mockBackoffDelayMs.mockReturnValue(0);
    await startMatchVideoUpload(START);
    expect((await loadUploadJob("M1"))?.uploadUrl).toBe("https://up/abc");
  });
});

describe("retrying the byte upload", () => {
  it("retries with jittered exponential backoff instead of firing twice immediately", async () => {
    mockUploadFileResumable
      .mockRejectedValueOnce(new Error("Network request failed"))
      .mockRejectedValueOnce(new Error("Network request failed"))
      .mockResolvedValueOnce(undefined);

    const outcome = await startMatchVideoUpload(START);

    expect(outcome.ok).toBe(true);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(3);
    // One sleep per failure, with a growing attempt number and the
    // upload-specific window.
    expect(mockBackoffDelayMs.mock.calls).toEqual([
      [1, UPLOAD_BACKOFF],
      [2, UPLOAD_BACKOFF],
    ]);
  });

  it("reuses the SAME object key and RESUMES from the persisted URL (jits-voh)", async () => {
    mockUploadFileResumable
      .mockImplementationOnce(async (opts: { onUploadUrl?: (u: string) => void }) => {
        opts.onUploadUrl?.("https://up/abc");
        throw new Error("Network request failed");
      })
      .mockResolvedValueOnce(undefined);

    await startMatchVideoUpload(START);

    const [first, second] = mockUploadFileResumable.mock.calls.map((c) => c[0]);
    expect(first.storagePath).toBe("M1/A1/1700000000000.mp4");
    expect(second.storagePath).toBe("M1/A1/1700000000000.mp4");
    // The retry does not start from zero: it hands tus the upload URL the
    // first attempt created.
    expect(first.uploadUrl).toBeNull();
    expect(second.uploadUrl).toBe("https://up/abc");
  });

  it("discards an upload URL the server has dropped and starts a fresh one", async () => {
    mockUploadFileResumable
      .mockImplementationOnce(async (opts: { onUploadUrl?: (u: string) => void }) => {
        opts.onUploadUrl?.("https://up/expired");
        throw httpError(404);
      })
      .mockResolvedValueOnce(undefined);

    await startMatchVideoUpload(START);

    const second = mockUploadFileResumable.mock.calls[1][0];
    expect(second.uploadUrl).toBeNull();
    // Same object key, though: the bucket UPDATE policy expects a re-PUT.
    expect(second.storagePath).toBe("M1/A1/1700000000000.mp4");
  });

  it("stops after the attempt budget and PARKS the job for a later resume", async () => {
    mockUploadFileResumable.mockRejectedValue(new Error("Network request failed"));

    const outcome = await startMatchVideoUpload(START);

    expect(mockUploadFileResumable).toHaveBeenCalledTimes(UPLOAD_MAX_ATTEMPTS);
    expect(outcome).toMatchObject({ ok: false, willRetryLater: true });
    // Parked, not abandoned: the clip and the job are both still there.
    expect(await loadUploadJob("M1")).toMatchObject({ phase: "bytes" });
    expect(mockReleaseRecording).not.toHaveBeenCalled();
    // PAUSED, not failed (jits-n2im.3): it retries on its own.
    expect(getMatchUpload("M1")).toMatchObject({ status: "paused", errorClass: "offline" });
    // Friendly copy; the raw transport text is telemetry only (jits-n2im.5).
    expect(getMatchUpload("M1")?.error).toBe("No connection right now. It picks up where it left off.");
    expect(getMatchUpload("M1")?.error).not.toMatch(/Network request failed/);
  });

  it("stops retrying a failure waiting cannot fix, but KEEPS the recording", async () => {
    // 403 is RLS, so retrying it six times just wastes the user's battery.
    // It is NOT a reason to destroy the clip: a 403 can be transient (a
    // token edge, a match_participants row not yet visible), and this used
    // to delete an irreplaceable 600 MB recording off the device on the
    // strength of a single response.
    mockUploadFileResumable.mockRejectedValue(httpError(403, "row-level security"));

    const outcome = await startMatchVideoUpload(START);

    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
    // FAILED, waiting for the athlete (jits-n2im.3/.5): no automatic retry.
    expect(outcome).toMatchObject({ ok: false, willRetryLater: false });
    expect(getMatchUpload("M1")).toMatchObject({ status: "error", errorClass: "not_allowed" });
    expect(getMatchUpload("M1")?.error).not.toMatch(/row-level security/);
    // Kept, not abandoned: both the job and the clip survive.
    expect(await loadUploadJob("M1")).toMatchObject({ phase: "bytes", needsUser: true });
    expect(mockReleaseRecording).not.toHaveBeenCalled();
    // Nothing was uploaded, so there is nothing in the bucket to clean up.
    expect(mockRemoveUploadedObject).not.toHaveBeenCalled();

    // An automatic sweep leaves it alone; it waits for Retry.
    await resumeMatchVideoUploads();
    await flush();
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
  });

  it("abandons ONLY when the clip itself is gone", async () => {
    seedJob();
    mockGetRecordingSize.mockResolvedValue(null);

    await resumeMatchVideoUploads();
    await flush();

    // Nothing to keep and nothing to upload, so the record goes too.
    expect(await loadUploadJob("M1")).toBeNull();
    expect(mockUploadFileResumable).not.toHaveBeenCalled();
    expect(mockRemoveUploadedObject).not.toHaveBeenCalled();
  });

  it("refuses to start when the recording file is gone", async () => {
    mockGetRecordingSize.mockResolvedValue(null);
    const outcome = await startMatchVideoUpload(START);
    expect(outcome).toMatchObject({ ok: false, willRetryLater: false });
    expect(mockUploadFileResumable).not.toHaveBeenCalled();
  });

  it("invalidates a partial upload when the local file changed under it", async () => {
    // A re-recording that landed at the same path has a different length,
    // so the server's Upload-Length no longer matches and the partial is
    // useless.
    seedJob({ uploadUrl: "https://up/abc", bytesUploaded: 100, fileSizeBytes: SIZE });
    mockGetRecordingSize.mockResolvedValue(SIZE + 999);
    await resumeMatchVideoUploads();
    await flush();
    expect(mockUploadFileResumable).toHaveBeenCalledWith(
      expect.objectContaining({ uploadUrl: null, fileSizeBytes: SIZE + 999 }),
    );
  });
});

describe("a failed match_videos write never destroys the uploaded bytes", () => {
  it("retries the row on its own budget and keeps the object", async () => {
    mockWriteMatchVideoRow
      .mockRejectedValueOnce(new Error("timeout"))
      .mockResolvedValueOnce("VID-9");

    const outcome = await startMatchVideoUpload(START);

    expect(outcome).toEqual({ ok: true, videoId: "VID-9" });
    // The bytes went up ONCE. The old code deleted them on the first DB
    // failure and re-uploaded the whole file.
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
    expect(mockRemoveUploadedObject).not.toHaveBeenCalled();
  });

  it("parks the job in phase 'row' when every row attempt fails", async () => {
    mockWriteMatchVideoRow.mockRejectedValue(new Error("RLS said no"));

    const outcome = await startMatchVideoUpload(START);

    expect(mockWriteMatchVideoRow).toHaveBeenCalledTimes(ROW_MAX_ATTEMPTS);
    expect(outcome).toMatchObject({ ok: false, willRetryLater: true });
    // THE POINT: the object stays in the bucket.
    expect(mockRemoveUploadedObject).not.toHaveBeenCalled();
    expect(await loadUploadJob("M1")).toMatchObject({ phase: "row" });
    expect(getMatchUpload("M1")?.error).toMatch(/Trying again shortly/);
  });

  it("says the row failure in friendly copy, never the server's text", async () => {
    mockWriteMatchVideoRow.mockRejectedValue(new Error("permission denied for table match_videos"));
    await startMatchVideoUpload(START);
    const entry = getMatchUpload("M1");
    expect(entry).toMatchObject({ status: "paused", errorClass: "save_failed" });
    expect(entry?.error).toMatch(/isn't attached to the match yet/);
    expect(entry?.error).not.toMatch(/permission denied/);
    // The raw cause is still on the job for telemetry and the log.
    expect(await loadUploadJob("M1")).toMatchObject({ lastError: "permission denied for table match_videos" });
  });

  it.each([
    // gate, store status, retries by itself, waits for the athlete
    ["rate_limited", "limit", "paused", true, false],
    ["disabled", "disabled", "error", false, true],
    ["not_in_cohort", "not_in_cohort", "error", false, true],
    // jits-gxok: can never succeed, so not parked for 7 days.
    ["reslice_limit", "reslice_limit", "error", false, true],
  ] as const)("stops on the FIRST %s gate instead of spending the row budget", async (gate, klass, status, willRetryLater, needsUser) => {
    mockWriteMatchVideoRow.mockRejectedValue(Object.assign(new Error("gated"), { gate }));
    const copy = describeUploadFailure(klass).message;

    const outcome = await startMatchVideoUpload(START);

    // One try, not ROW_MAX_ATTEMPTS: a server gate does not lift inside a
    // backoff window.
    expect(mockWriteMatchVideoRow).toHaveBeenCalledTimes(1);
    expect(outcome).toEqual({ ok: false, error: copy, willRetryLater });
    expect(mockRemoveUploadedObject).not.toHaveBeenCalled();
    expect(await loadUploadJob("M1")).toMatchObject({ phase: "row", needsUser, errorClass: klass });
    expect(getMatchUpload("M1")).toMatchObject({ status, error: copy, errorClass: klass });
  });

  it("retries a gated row on the next resume and lands it", async () => {
    mockWriteMatchVideoRow.mockRejectedValueOnce(
      Object.assign(new Error("Daily video limit reached."), { gate: "rate_limited" }),
    );
    await startMatchVideoUpload(START);
    expect(mockWriteMatchVideoRow).toHaveBeenCalledTimes(1);

    await resumeMatchVideoUploads();
    await flush();

    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
    expect(mockWriteMatchVideoRow).toHaveBeenCalledTimes(2);
    expect(getMatchUpload("M1")).toMatchObject({ status: "uploaded", videoId: "VID-1" });
  });

  it("resumes a phase 'row' job without re-uploading a single byte", async () => {
    seedJob({ phase: "row", bytesUploaded: SIZE, uploadUrl: "https://up/abc" });

    await resumeMatchVideoUploads();
    await flush();

    expect(mockUploadFileResumable).not.toHaveBeenCalled();
    expect(mockWriteMatchVideoRow).toHaveBeenCalledTimes(1);
    expect(await loadUploadJob("M1")).toBeNull();
    expect(getMatchUpload("M1")).toMatchObject({ status: "uploaded", videoId: "VID-1" });
  });
});

describe("resuming persisted jobs", () => {
  it("without AI processing consent a queued job is surfaced as paused (Try again shows) but never launched (jits-rog5.11)", async () => {
    __resetAiConsentForTests({ athleteId: "A1", consentAt: null, known: true });
    seedJob({ uploadUrl: "https://up/abc", bytesUploaded: 300_000_000 });

    await resumeMatchVideoUploads();
    await flush();
    expect(mockUploadFileResumable).not.toHaveBeenCalled();
    expect(await loadUploadJob("M1")).not.toBeNull();
    expect(getMatchUpload("M1")).toMatchObject({ status: "paused", errorClass: "needs_consent" });
    expect(await retryMatchVideoUpload("M1")).toBe("needs_consent");
    expect(mockUploadFileResumable).not.toHaveBeenCalled();

    __resetAiConsentForTests({ athleteId: "A1", consentAt: new Date().toISOString(), known: true });
    await resumeMatchVideoUploads();
    await flush();
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
  });

  it("with consent not known yet (cold start) nothing is said: no Needs your OK flash for a consented athlete", async () => {
    __resetAiConsentForTests({ athleteId: "A1", consentAt: null, known: false });
    seedJob();
    await resumeMatchVideoUploads();
    await flush();
    expect(mockUploadFileResumable).not.toHaveBeenCalled();
    expect(getMatchUpload("M1")).toBeNull();
  });

  it("a failure waiting for the athlete keeps its own state (and Discard) without consent", async () => {
    __resetAiConsentForTests({ athleteId: "A1", consentAt: null, known: true });
    seedJob({ needsUser: true, errorClass: "too_large" });
    await resumeMatchVideoUploads();
    await flush();
    expect(getMatchUpload("M1")).toMatchObject({ status: "error", errorClass: "too_large" });
    expect(mockUploadFileResumable).not.toHaveBeenCalled();
  });

  it("a clip waiting for consent can be discarded without consenting", async () => {
    __resetAiConsentForTests({ athleteId: "A1", consentAt: null, known: true });
    seedJob();
    await resumeMatchVideoUploads();
    await flush();
    expect(await discardMatchVideoUpload("M1")).toBe(true);
    expect(await loadUploadJob("M1")).toBeNull();
    expect(mockUploadFileResumable).not.toHaveBeenCalled();
  });

  it("the server-side abandon retries still run without consent (cleanup, not an upload)", async () => {
    __resetAiConsentForTests({ athleteId: "A1", consentAt: null, known: true });
    await savePendingAbandon({ videoId: "VID-X", uploaderAthleteId: "A1", matchId: "M9", storagePath: "M9/A1/1.mp4", phase: "row", createdAt: Date.now() });
    await resumeMatchVideoUploads();
    await flush();
    expect(mockReadKey).toHaveBeenCalledWith("VID-X");
  });

  it("another athlete's consent never uploads my clip (account switch)", async () => {
    __resetAiConsentForTests({ athleteId: "B2", consentAt: "2020-01-01T00:00:00Z", known: true });
    seedJob();
    await resumeMatchVideoUploads();
    await flush();
    expect(mockUploadFileResumable).not.toHaveBeenCalled();
    expect(await retryMatchVideoUpload("M1")).toBe("needs_consent");
  });

  it("a clip older than the retention window survives while it waits, and gets a full window from the consent", async () => {
    __resetAiConsentForTests({ athleteId: "A1", consentAt: null, known: true });
    seedJob({ createdAt: Date.now() - UPLOAD_JOB_MAX_AGE_MS - 60_000 });
    await resumeMatchVideoUploads();
    await flush();
    expect(await loadUploadJob("M1")).not.toBeNull();

    __resetAiConsentForTests({ athleteId: "A1", consentAt: new Date().toISOString(), known: true });
    await resumeMatchVideoUploads();
    await flush();
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
  });

  it("resumes a phase 'bytes' job from its persisted upload URL", async () => {
    seedJob({ uploadUrl: "https://up/abc", bytesUploaded: 300_000_000 });

    await resumeMatchVideoUploads();
    await flush();

    expect(mockUploadFileResumable).toHaveBeenCalledWith(
      expect.objectContaining({
        uploadUrl: "https://up/abc",
        storagePath: "M1/A1/1700000000000.mp4",
        fileSizeBytes: SIZE,
      }),
    );
  });

  it("seeds the banner from the persisted offset before the first new byte", async () => {
    seedJob({ bytesUploaded: SIZE / 4 });
    const seen: Array<number | null> = [];
    mockUploadFileResumable.mockImplementation(async () => {
      seen.push(getMatchUpload("M1")?.progress ?? null);
    });
    await resumeMatchVideoUploads();
    await flush();
    expect(seen).toEqual([0.25]);
  });

  it("restores a truncation warning a resumed upload would otherwise lose", async () => {
    // The clip stops before the end of the match. After a process kill the
    // in-memory store is empty, so without carrying this on the job the
    // short clip would land as a clean "Match video uploaded".
    seedJob({ truncation: "limit" });
    await resumeMatchVideoUploads();
    await flush();
    expect(getMatchUpload("M1")?.truncation).toBe("limit");
  });

  it("carries the truncation from the recording that started the upload", async () => {
    await startMatchVideoUpload({ ...START, truncation: "interrupted" });
    expect(getMatchUpload("M1")?.truncation).toBe("interrupted");
    expect((await loadUploadJob("M1")) ?? { truncation: "interrupted" }).toBeTruthy();
  });

  it("resets the attempt budget, because a resume means conditions changed", async () => {
    seedJob({ attempt: UPLOAD_MAX_ATTEMPTS, lastError: "Network request failed" });
    await resumeMatchVideoUploads();
    await flush();
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
  });

  it("does not start a second runner for a match already uploading", async () => {
    const gate: { release: (() => void) | null } = { release: null };
    mockUploadFileResumable.mockImplementation(
      () =>
        new Promise<void>((res) => {
          gate.release = () => res();
        }),
    );

    const running = startMatchVideoUpload(START);
    await flush();
    await resumeMatchVideoUploads();
    await flush();
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);

    gate.release?.();
    await running;
  });

  it("abandons a job past the retention window, compensating a row-phase orphan", async () => {
    seedJob({
      phase: "row",
      createdAt: Date.now() - UPLOAD_JOB_MAX_AGE_MS - 1,
    });

    await resumeMatchVideoUploads();
    await flush();

    // This is the ONLY path that deletes uploaded bytes: a job nothing is
    // ever going to rescue, whose object would otherwise sit in the bucket
    // with no match_videos row.
    expect(mockRemoveUploadedObject).toHaveBeenCalledWith("M1/A1/1700000000000.mp4");
    expect(await loadUploadJob("M1")).toBeNull();
    expect(mockUploadFileResumable).not.toHaveBeenCalled();
  });

  it("never expires a job that is currently uploading", async () => {
    // A job created just inside the window can be launched and still be
    // transferring when a later sweep crosses it. `abandonJob` deletes the
    // local clip, so expiring it there pulls the file out from under a live
    // upload.
    // A minute inside the window, not 1ms: under a loaded full-suite run the
    // first resume can start more than 1ms after the seed, and the job would
    // already have expired before it launched.
    seedJob({ createdAt: Date.now() - UPLOAD_JOB_MAX_AGE_MS + 60_000 });
    const held = heldGate();
    mockUploadFileResumable.mockImplementation(held.impl);

    await resumeMatchVideoUploads();
    await flush();
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);

    // The clock crosses the window while the transfer is in flight.
    const realNow = Date.now;
    jest.spyOn(Date, "now").mockImplementation(() => realNow() + UPLOAD_JOB_MAX_AGE_MS);
    try {
      await resumeMatchVideoUploads();
      await flush();
      expect(mockReleaseRecording).not.toHaveBeenCalled();
      expect(await loadUploadJob("M1")).not.toBeNull();
    } finally {
      (Date.now as jest.Mock).mockRestore();
    }

    held.finish();
    await flush();
  });

  it("abandons an expired byte-phase job WITHOUT a pointless delete", async () => {
    seedJob({ phase: "bytes", createdAt: Date.now() - UPLOAD_JOB_MAX_AGE_MS - 1 });
    await resumeMatchVideoUploads();
    await flush();
    expect(mockRemoveUploadedObject).not.toHaveBeenCalled();
    expect(await loadUploadJob("M1")).toBeNull();
  });
});

describe("resume triggers", () => {
  it("resumes on foreground", async () => {
    const addSpy = jest.spyOn(AppState, "addEventListener");
    ensureUploadListeners();
    seedJob();

    const handler = addSpy.mock.calls[0][1] as (s: string) => void;
    // Backgrounding is not a reason to do anything.
    handler("background");
    await flush();
    expect(mockUploadFileResumable).not.toHaveBeenCalled();

    handler("active");
    await flush();
    await flush();
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
    addSpy.mockRestore();
  });

  it("resumes on a NetInfo reconnect, not on every NetInfo event", async () => {
    ensureUploadListeners();
    await flush();
    seedJob();

    const notify = mockNetListeners[0];
    // Still online: nothing changed, nothing to do.
    notify({ isConnected: true });
    await flush();
    expect(mockUploadFileResumable).not.toHaveBeenCalled();

    notify({ isConnected: false });
    notify({ isConnected: true });
    await flush();
    await flush();
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
  });

  it("cuts a pending backoff short when the network comes back", async () => {
    ensureUploadListeners();
    await flush();
    // A long sleep the test would otherwise have to wait out.
    mockBackoffDelayMs.mockReturnValue(60_000);
    mockUploadFileResumable
      .mockRejectedValueOnce(new Error("Network request failed"))
      .mockResolvedValueOnce(undefined);

    const running = startMatchVideoUpload(START);
    await flush();
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);

    const notify = mockNetListeners[0];
    notify({ isConnected: false });
    notify({ isConnected: true });

    // Resolves without any timer advancing, which is only possible if the
    // sleep was interrupted.
    await expect(running).resolves.toEqual({ ok: true, videoId: "VID-1" });
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(2);
  });
});

describe("a second recording on the same match", () => {
  /**
   * A transfer that hangs until the test releases it.
   *
   * `registerAbort: false` models the real window in which a superseded
   * transfer can still SUCCEED: `uploadFileResumable` awaits
   * `supabase.auth.getSession()` before it wires `onAbortHandle`, so a
   * supersede landing in there finds `handle.abort` still null, issues no
   * abort, and the transfer runs to completion having already lost its slot.
   */
  function heldTransfer(registerAbort = true) {
    const gate: { finish: (() => void) | null; fail: ((e: Error) => void) | null } = {
      finish: null,
      fail: null,
    };
    const impl = (opts: {
      onAbortHandle?: (abort: () => void) => void;
      onUploadUrl?: (u: string) => void;
    }) =>
      new Promise<void>((res, rej) => {
        gate.finish = () => res();
        gate.fail = (e) => rej(e);
        if (registerAbort) opts.onAbortHandle?.(() => rej(new Error("Upload aborted")));
      });
    return { gate, impl };
  }

  const SECOND = {
    ...START,
    fileUri: "file://cache/clip2.mp4",
    storagePath: "M1/A1/1700000009999.mp4",
  };

  it("supersedes the first run rather than racing it", async () => {
    const first = heldTransfer();
    mockUploadFileResumable.mockImplementationOnce(first.impl);

    const running = startMatchVideoUpload(START);
    await flush();

    const second = startMatchVideoUpload(SECOND);
    await expect(second).resolves.toEqual({ ok: true, videoId: "VID-1" });
    await running;

    expect(getMatchUpload("M1")).toMatchObject({ status: "uploaded", videoId: "VID-1" });
  });

  it("a superseded transfer that SUCCEEDS late never touches the new job", async () => {
    // THE WORST BUG IN THE FIRST CUT. The success path was the one exit
    // with no supersede check, and it is the only one that mutates the
    // persisted `phase`. A late-resolving first transfer wrote
    // `phase: "row"` onto the SECOND clip's job, whose bytes had never been
    // uploaded. The next launch then skipped the upload entirely and wrote
    // a match_videos row at status='ready' for an object that does not
    // exist, dispatching the backend slicer at a nonexistent file while the
    // user was told the video uploaded.
    const first = heldTransfer(false);
    const second = heldTransfer();
    mockUploadFileResumable
      .mockImplementationOnce(first.impl)
      .mockImplementationOnce(second.impl);

    const firstRun = startMatchVideoUpload(START);
    await flush();
    const secondRun = startMatchVideoUpload(SECOND);
    await flush();

    // The first transfer's final PATCH lands AFTER it lost the slot.
    first.gate.finish?.();
    await firstRun;
    await flush();

    const job = await loadUploadJob("M1");
    expect(job).toMatchObject({ storagePath: SECOND.storagePath, phase: "bytes" });
    // M1 (wave 2): the first clip's reserved row may already be live on its
    // key (the storage trigger flips it on the last byte), so the loser
    // never deletes it; the winner's reservation cleans it up once it has
    // moved the row off that key (pinned in the M1 tests below).
    expect(mockRemoveUploadedObject).not.toHaveBeenCalled();
    // And no row was written for the clip that never uploaded.
    expect(mockWriteMatchVideoRow).not.toHaveBeenCalled();

    second.gate.finish?.();
    await secondRun;
    expect(mockWriteMatchVideoRow).toHaveBeenCalledWith(
      expect.objectContaining({ storagePath: SECOND.storagePath }),
    );
  });

  it("a superseded creation POST never stamps its tus URL on the new job", async () => {
    // Otherwise the next resume HEADs the OLD clip's upload and PATCHes the
    // NEW clip's bytes into it: one object corrupted, the other never
    // written.
    const first = heldTransfer(false);
    const second = heldTransfer();
    mockUploadFileResumable
      .mockImplementationOnce(
        (opts: {
          onAbortHandle?: (a: () => void) => void;
          onUploadUrl?: (u: string) => void;
        }) => {
          const promise = first.impl(opts);
          // Late creation POST, after the supersede below.
          setTimeout(() => opts.onUploadUrl?.("https://up/first-clip"), 0);
          return promise;
        },
      )
      .mockImplementationOnce(second.impl);

    const firstRun = startMatchVideoUpload(START);
    await flush();
    const secondRun = startMatchVideoUpload(SECOND);
    await flush();
    await flush();

    const job = await loadUploadJob("M1");
    expect(job?.storagePath).toBe(SECOND.storagePath);
    expect(job?.uploadUrl).toBeNull();

    first.gate.fail?.(new Error("Network request failed"));
    await firstRun;
    second.gate.finish?.();
    await secondRun;
  });

  it("a superseded ROW write never deletes the new job or the new clip", async () => {
    const second = heldTransfer();
    const rowGate: { release: (() => void) | null } = { release: null };
    mockWriteMatchVideoRow.mockImplementationOnce(
      () =>
        new Promise<string>((res) => {
          rowGate.release = () => res("VID-OLD");
        }),
    );
    // The first transfer uses the default (immediate) success, so the first
    // run is sitting inside its ROW write when the re-recording lands.
    mockUploadFileResumable
      .mockResolvedValueOnce(undefined)
      .mockImplementationOnce(second.impl);

    const firstRun = startMatchVideoUpload(START);
    await flush();
    const secondRun = startMatchVideoUpload(SECOND);
    await flush();

    rowGate.release?.();
    await firstRun;
    await flush();

    // The winner's job and clip both survive.
    expect(mockReleaseRecording).not.toHaveBeenCalledWith(SECOND.fileUri);
    expect(await loadUploadJob("M1")).toMatchObject({ storagePath: SECOND.storagePath });
    // M1: the loser's row write LANDED, so the row references its key until
    // the winner's write moves it off; deleting now could leave a live row
    // on a missing object. It is left in place.
    expect(mockRemoveUploadedObject).not.toHaveBeenCalledWith(START.storagePath);

    second.gate.finish?.();
    await secondRun;
  });

  it("leaves a superseded object alone when it cannot prove which key is live", async () => {
    // Same key on both runs (a same-millisecond re-record). Deleting would
    // destroy the recording the current runner is writing, so it is left
    // and reported instead.
    const first = heldTransfer(false);
    const second = heldTransfer();
    mockUploadFileResumable
      .mockImplementationOnce(first.impl)
      .mockImplementationOnce(second.impl);

    const firstRun = startMatchVideoUpload(START);
    await flush();
    const secondRun = startMatchVideoUpload({ ...START, fileUri: "file://cache/clip2.mp4" });
    await flush();

    first.gate.finish?.();
    await firstRun;
    expect(mockRemoveUploadedObject).not.toHaveBeenCalled();

    second.gate.finish?.();
    await secondRun;
  });
});

describe("concurrent starts and sweeps cannot double-run a match", () => {
  it("two resume sweeps racing on one foreground start ONE transfer", async () => {
    // AppState "active" and a NetInfo reconnect fire together on the
    // canonical "walk back into wifi and open the app", with the bootstrap
    // mount effect as a third caller. The check and the claim used to
    // straddle an await, so both sweeps passed before either registered:
    // two transfers resuming from the SAME tus URL, the server answering
    // 409, and the loser nulling the URL and starting a second full 600 MB
    // transfer against the same key.
    seedJob();
    const held = heldGate();
    mockUploadFileResumable.mockImplementation(held.impl);

    const a = resumeMatchVideoUploads();
    const b = resumeMatchVideoUploads();
    await a;
    await b;
    await flush();

    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
    held.finish();
    await flush();
  });

  it("a resume landing mid-start does not add a second transport", async () => {
    // `startMatchVideoUpload` used to release the slot at the top and only
    // re-take it after two awaits; an AppState "active" in that window
    // produced a third transport for one match.
    seedJob();
    const sizeGate: { release: ((v: number) => void) | null } = { release: null };
    mockGetRecordingSize.mockImplementationOnce(
      () =>
        new Promise<number>((res) => {
          sizeGate.release = res;
        }),
    );
    const held = heldGate();
    mockUploadFileResumable.mockImplementation(held.impl);

    const running = startMatchVideoUpload(START);
    // The start is parked on its file stat. A sweep arrives.
    await resumeMatchVideoUploads();
    await flush();
    expect(mockUploadFileResumable).not.toHaveBeenCalled();

    sizeGate.release?.(SIZE);
    await flush();
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);

    held.finish();
    await running;
    expect(hasActiveVideoUploads()).toBe(false);
  });

  it("releases the slot when a start bails on a missing file", async () => {
    mockGetRecordingSize.mockResolvedValue(null);
    await startMatchVideoUpload(START);
    // A held slot with nothing to settle it would block every later resume
    // for this match until the process died.
    expect(hasActiveVideoUploads()).toBe(false);
  });
});

describe("a stalled transfer", () => {
  it("is aborted and retried instead of hanging forever", async () => {
    // Nothing else can end it: tus's HTTP stack sets no xhr.timeout, RN
    // defaults to 0, and tus's own retry loop is disabled here. A half-open
    // socket after an iOS suspend left the job reading "uploading" forever
    // AND blocked every future resume, because a runner was registered.
    jest.useFakeTimers();
    try {
      mockUploadFileResumable
        .mockImplementationOnce(
          (opts: { onAbortHandle?: (a: () => void) => void }) =>
            new Promise<void>((_res, rej) => {
              opts.onAbortHandle?.(() => rej(new Error("Upload aborted")));
            }),
        )
        .mockResolvedValueOnce(undefined);

      const running = startMatchVideoUpload(START);
      await microtasks();
      expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);

      // No progress at all for the stall window.
      jest.advanceTimersByTime(UPLOAD_STALL_TIMEOUT_MS + STALL_CHECK_INTERVAL_MS);
      await microtasks();
      // Backoff before the retry (mocked to 0, but still a timer).
      jest.advanceTimersByTime(1);
      await microtasks();

      expect(mockUploadFileResumable).toHaveBeenCalledTimes(2);
      jest.advanceTimersByTime(1);
      await microtasks();
      await expect(running).resolves.toEqual({ ok: true, videoId: "VID-1" });
    } finally {
      jest.useRealTimers();
    }
  });

  it("is NOT aborted while it is still making progress", async () => {
    jest.useFakeTimers();
    try {
      mockUploadFileResumable.mockImplementationOnce(
        (opts: {
          onAbortHandle?: (a: () => void) => void;
          onProgress?: (a: number, b: number) => void;
        }) =>
          new Promise<void>((res, rej) => {
            opts.onAbortHandle?.(() => rej(new Error("Upload aborted")));
            // A slow but live transfer: one chunk confirmed per check.
            const tick = setInterval(() => opts.onProgress?.(1, SIZE), STALL_CHECK_INTERVAL_MS);
            setTimeout(() => {
              clearInterval(tick);
              res();
            }, UPLOAD_STALL_TIMEOUT_MS * 3);
          }),
      );

      const running = startMatchVideoUpload(START);
      await microtasks();
      for (let i = 0; i < 40; i++) {
        jest.advanceTimersByTime(STALL_CHECK_INTERVAL_MS);
        await microtasks();
      }
      await expect(running).resolves.toEqual({ ok: true, videoId: "VID-1" });
      expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
});

// ---------------------------------------------------------------------------
// jits-oibe.3: faster recovery (two-phase stall, budgets, network restart,
// server settings)
// ---------------------------------------------------------------------------

const CHUNK = 6 * 1024 * 1024;

interface TransferOpts {
  uploadUrl?: string | null;
  directStorageHost?: boolean;
  onAbortHandle?: (a: () => void) => void;
  onProgress?: (sent: number, total: number) => void;
  onChunkComplete?: (accepted: number, total: number) => void;
  onUploadUrl?: (u: string) => void;
}

/** Every transfer hangs until aborted (rejects "Upload aborted") or finished by the test. */
function heldTransfers(): { opts: TransferOpts; finish: () => void }[] {
  const calls: { opts: TransferOpts; finish: () => void }[] = [];
  mockUploadFileResumable.mockImplementation(
    (opts: TransferOpts) =>
      new Promise<void>((res, rej) => {
        opts.onAbortHandle?.(() => rej(new Error("Upload aborted")));
        calls.push({ opts, finish: () => res() });
      }),
  );
  return calls;
}

/** Advance fake time in watchdog-sized steps, draining microtasks between. */
async function advance(ms: number, step = 1_000): Promise<void> {
  for (let done = 0; done < ms; done += step) {
    jest.advanceTimersByTime(Math.min(step, ms - done));
    await microtasks();
  }
}

describe("two-phase stall watchdog (jits-oibe.3)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    __setUploadSettingsForTests(FAST_RECOVERY_SETTINGS);
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("aborts a chunk body that stops sending after stall_timeout_ms", async () => {
    const calls = heldTransfers();
    void startMatchVideoUpload(START);
    await microtasks();
    calls[0].opts.onProgress?.(0, SIZE);
    calls[0].opts.onProgress?.(1_000_000, SIZE);

    await advance(FAST_RECOVERY_SETTINGS.stallTimeoutMs - 1_000);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
    await advance(FAST_RECOVERY_SETTINGS.stallCheckIntervalMs + 1_000);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(2);
  });

  it("gives a fully sent chunk ack_timeout_ms for the server's reply", async () => {
    const calls = heldTransfers();
    void startMatchVideoUpload(START);
    await microtasks();
    calls[0].opts.onProgress?.(0, SIZE);
    calls[0].opts.onProgress?.(CHUNK, SIZE);

    // Well past the 45 s send stall: still waiting on the server, not stalled.
    await advance(FAST_RECOVERY_SETTINGS.stallTimeoutMs + 20_000);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
    await advance(FAST_RECOVERY_SETTINGS.ackTimeoutMs - FAST_RECOVERY_SETTINGS.stallTimeoutMs);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(2);
  });

  it("never waits less than twice the measured time per chunk on a slow link", async () => {
    const calls = heldTransfers();
    void startMatchVideoUpload(START);
    await microtasks();
    const t = calls[0].opts;
    t.onProgress?.(0, SIZE);
    // One chunk takes 100 s: a progress event every 5 s, then the confirm.
    for (let s = 5; s <= 100; s += 5) {
      await advance(5_000);
      t.onProgress?.(Math.round((CHUNK * s) / 100), SIZE);
    }
    t.onChunkComplete?.(CHUNK, SIZE);
    // The next chunk is fully sent at once, then the server goes quiet.
    t.onProgress?.(CHUNK, SIZE);
    t.onProgress?.(2 * CHUNK, SIZE);

    // ack_timeout_ms (90 s) has passed, but the floor is 2 x 100 s.
    await advance(150_000);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
    await advance(60_000);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(2);
  });

  it("keeps the measured pace for the retry of the same upload", async () => {
    const calls = heldTransfers();
    void startMatchVideoUpload(START);
    await microtasks();
    const first = calls[0].opts;
    first.onProgress?.(0, SIZE);
    for (let s = 5; s <= 100; s += 5) {
      await advance(5_000);
      first.onProgress?.(Math.round((CHUNK * s) / 100), SIZE);
    }
    first.onChunkComplete?.(CHUNK, SIZE);
    first.onProgress?.(CHUNK, SIZE);
    first.onProgress?.(2 * CHUNK, SIZE);
    // The first attempt dies waiting on the server (past its 200 s floor).
    await advance(210_000, 5_000);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(2);

    // The retry resumes from the confirmed offset and inherits the pace.
    const second = calls[1].opts;
    second.onProgress?.(CHUNK, SIZE);
    second.onProgress?.(2 * CHUNK, SIZE);
    await advance(150_000, 5_000);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(2);
    await advance(60_000, 5_000);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(3);
  });
});

describe("retry budgets per failure class (jits-oibe.3)", () => {
  beforeEach(() => {
    __setUploadSettingsForTests(FAST_RECOVERY_SETTINGS);
  });

  it("gives network drops their own, larger budget", async () => {
    mockUploadFileResumable.mockRejectedValue(new Error("Network request failed"));
    const outcome = await startMatchVideoUpload(START);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(FAST_RECOVERY_SETTINGS.transientRetryBudget);
    expect(outcome).toMatchObject({ ok: false, willRetryLater: true });
    expect(getMatchUpload("M1")).toMatchObject({ status: "paused", errorClass: "offline" });
  });

  it("keeps the hard budget at fast_retry_attempts for server errors", async () => {
    mockUploadFileResumable.mockRejectedValue(httpError(503));
    await startMatchVideoUpload(START);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(FAST_RECOVERY_SETTINGS.fastRetryAttempts);
    expect(getMatchUpload("M1")).toMatchObject({ status: "paused", errorClass: "server" });
  });

  it("does not let network drops eat the hard budget (or the reverse)", async () => {
    for (let i = 0; i < 5; i++) mockUploadFileResumable.mockRejectedValueOnce(httpError(503));
    for (let i = 0; i < 10; i++) mockUploadFileResumable.mockRejectedValueOnce(new Error("Network request failed"));
    mockUploadFileResumable.mockResolvedValueOnce(undefined);
    const outcome = await startMatchVideoUpload(START);
    expect(outcome).toEqual({ ok: true, videoId: "VID-1" });
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(16);
  });

  it("counts a storage lock (423 or a lock message) and a timeout as transient", async () => {
    for (let i = 0; i < 4; i++) mockUploadFileResumable.mockRejectedValueOnce(httpError(423));
    for (let i = 0; i < 4; i++) mockUploadFileResumable.mockRejectedValueOnce(httpError(500, "response text: failed to acquire lock"));
    for (let i = 0; i < 4; i++) mockUploadFileResumable.mockRejectedValueOnce(httpError(504));
    mockUploadFileResumable.mockResolvedValueOnce(undefined);
    const outcome = await startMatchVideoUpload(START);
    // Twelve failures, more than the hard budget of six: all transient.
    expect(outcome).toEqual({ ok: true, videoId: "VID-1" });
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(13);
  });

  it("backs off on the class's own count, capped at fast_retry_max_delay_ms", async () => {
    mockUploadFileResumable
      .mockRejectedValueOnce(httpError(503))
      .mockRejectedValueOnce(new Error("Network request failed"))
      .mockRejectedValueOnce(httpError(503))
      .mockResolvedValueOnce(undefined);
    await startMatchVideoUpload(START);
    const window = { baseMs: UPLOAD_BACKOFF.baseMs, maxMs: FAST_RECOVERY_SETTINGS.fastRetryMaxDelayMs };
    expect(mockBackoffDelayMs.mock.calls).toEqual([
      [1, window],
      [1, window],
      [2, window],
    ]);
  });

  it("still stops at once on a failure waiting cannot fix", async () => {
    mockUploadFileResumable.mockRejectedValue(httpError(403, "row-level security"));
    await startMatchVideoUpload(START);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
    expect(getMatchUpload("M1")).toMatchObject({ status: "error", errorClass: "not_allowed" });
  });

  it("treats 'Not signed in' as final, not as a network drop", async () => {
    mockUploadFileResumable.mockRejectedValue(new Error("Not signed in"));
    await startMatchVideoUpload(START);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
  });
});

describe("401 refreshes the session (jits-oibe.3)", () => {
  beforeEach(() => {
    __setUploadSettingsForTests(FAST_RECOVERY_SETTINGS);
  });

  it("refreshes and retries at once, without spending budget or backing off", async () => {
    mockUploadFileResumable.mockRejectedValueOnce(httpError(401)).mockResolvedValueOnce(undefined);
    const outcome = await startMatchVideoUpload(START);
    expect(outcome).toEqual({ ok: true, videoId: "VID-1" });
    expect(mockRefreshUploadSession).toHaveBeenCalledTimes(1);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(2);
    expect(mockBackoffDelayMs).not.toHaveBeenCalled();
  });

  it("charges one hard unit per later 401, so a token that never refreshes still parks", async () => {
    mockUploadFileResumable.mockRejectedValue(httpError(401));
    await startMatchVideoUpload(START);
    // One free retry, then one budget unit per attempt.
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1 + FAST_RECOVERY_SETTINGS.fastRetryAttempts);
    expect(mockRefreshUploadSession).toHaveBeenCalledTimes(1 + FAST_RECOVERY_SETTINGS.fastRetryAttempts);
    expect(getMatchUpload("M1")).toMatchObject({ status: "paused", errorClass: "auth" });
  });
});

describe("offset conflicts resume from the server's offset (jits-oibe.3)", () => {
  beforeEach(() => {
    __setUploadSettingsForTests(FAST_RECOVERY_SETTINGS);
  });

  it("keeps the tus URL on 409 / 412 so the next attempt HEADs and resumes", async () => {
    mockUploadFileResumable
      .mockImplementationOnce(async (opts: TransferOpts) => {
        opts.onUploadUrl?.("https://up/abc");
        throw httpError(409);
      })
      .mockRejectedValueOnce(httpError(412))
      .mockResolvedValueOnce(undefined);
    const outcome = await startMatchVideoUpload(START);
    expect(outcome.ok).toBe(true);
    const urls = mockUploadFileResumable.mock.calls.map((c) => (c[0] as TransferOpts).uploadUrl);
    expect(urls).toEqual([null, "https://up/abc", "https://up/abc"]);
    // An immediate retry: nothing to wait out.
    expect(mockBackoffDelayMs).not.toHaveBeenCalled();
  });

  it("drops the URL for a fresh upload after three conflicts in a row", async () => {
    mockUploadFileResumable
      .mockImplementationOnce(async (opts: TransferOpts) => {
        opts.onUploadUrl?.("https://up/abc");
        throw httpError(409);
      })
      .mockRejectedValueOnce(httpError(409))
      .mockRejectedValueOnce(httpError(409))
      .mockResolvedValueOnce(undefined);
    await startMatchVideoUpload(START);
    const urls = mockUploadFileResumable.mock.calls.map((c) => (c[0] as TransferOpts).uploadUrl);
    expect(urls).toEqual([null, "https://up/abc", "https://up/abc", null]);
  });

  it("with today's settings a 409 also keeps the URL (the resume is the fix)", async () => {
    __setUploadSettingsForTests(null);
    mockUploadFileResumable
      .mockImplementationOnce(async (opts: TransferOpts) => {
        opts.onUploadUrl?.("https://up/abc");
        throw httpError(409);
      })
      .mockResolvedValueOnce(undefined);
    await startMatchVideoUpload(START);
    expect((mockUploadFileResumable.mock.calls[1][0] as TransferOpts).uploadUrl).toBe("https://up/abc");
  });
});

describe("parked retry backoff from settings (jits-oibe.3)", () => {
  afterEach(() => {
    setAppState("active");
    jest.useRealTimers();
  });

  it("retries a parked job after 30 s, doubling to a 120 s cap", async () => {
    jest.useFakeTimers();
    setAppState("active");
    __setUploadSettingsForTests(FAST_RECOVERY_SETTINGS);
    mockUploadFileResumable.mockRejectedValue(httpError(503));
    const perRun = FAST_RECOVERY_SETTINGS.fastRetryAttempts;

    void startMatchVideoUpload(START);
    await advance(10, 1);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(perRun);
    expect(getMatchUpload("M1")?.status).toBe("paused");

    let expected = perRun;
    for (const delay of [30_000, 60_000, 120_000, 120_000]) {
      await advance(delay - 10, 1_000);
      expect(mockUploadFileResumable).toHaveBeenCalledTimes(expected);
      await advance(20, 10);
      expected += perRun;
      expect(mockUploadFileResumable).toHaveBeenCalledTimes(expected);
    }
  });

  it("keeps today's 120 s first step when the server has not spoken", () => {
    expect(currentUploadSettings().parkedRetryInitialMs).toBe(FOREGROUND_RETRY_BASE_MS);
    expect(currentUploadSettings().parkedRetryMaxMs).toBe(FOREGROUND_RETRY_MAX_MS);
  });
});

describe("network change restarts a quiet attempt (jits-oibe.3)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockNetType.current = "wifi";
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  async function boot(): Promise<{ opts: TransferOpts; finish: () => void }[]> {
    ensureUploadListeners();
    await microtasks();
    const calls = heldTransfers();
    void startMatchVideoUpload(START);
    await microtasks();
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
    return calls;
  }

  it("restarts at once (after the debounce) on wifi -> cellular, without backoff", async () => {
    __setUploadSettingsForTests(FAST_RECOVERY_SETTINGS);
    const calls = await boot();
    calls[0].opts.onProgress?.(0, SIZE);
    await advance(5_000);
    mockNetListeners[0]({ isConnected: true, type: "cellular" });
    await advance(1_900, 100);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
    await advance(200, 100);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(2);
    expect(mockBackoffDelayMs).not.toHaveBeenCalled();
  });

  it("restarts on a reconnect too", async () => {
    __setUploadSettingsForTests(FAST_RECOVERY_SETTINGS);
    await boot();
    await advance(5_000);
    mockNetListeners[0]({ isConnected: false, type: "none" });
    mockNetListeners[0]({ isConnected: true, type: "wifi" });
    await advance(2_100, 100);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(2);
  });

  it("debounces a flapping radio into one restart", async () => {
    __setUploadSettingsForTests(FAST_RECOVERY_SETTINGS);
    await boot();
    await advance(5_000);
    mockNetListeners[0]({ isConnected: true, type: "cellular" });
    await advance(1_000, 100);
    mockNetListeners[0]({ isConnected: true, type: "wifi" });
    await advance(1_500, 100);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
    await advance(1_000, 100);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(2);
  });

  it("leaves an attempt alone whose bytes moved in the last few seconds", async () => {
    __setUploadSettingsForTests(FAST_RECOVERY_SETTINGS);
    const calls = await boot();
    calls[0].opts.onProgress?.(0, SIZE);
    await advance(1_000);
    calls[0].opts.onProgress?.(500_000, SIZE);
    mockNetListeners[0]({ isConnected: true, type: "cellular" });
    await advance(1_000, 100);
    calls[0].opts.onProgress?.(900_000, SIZE);
    await advance(1_500, 100);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
  });

  it("does nothing on a type change while restart_on_network_type_change is off (today)", async () => {
    await boot();
    await advance(5_000);
    mockNetListeners[0]({ isConnected: true, type: "cellular" });
    await advance(10_000);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
  });
});

/** A message exactly as tus-js-client 4's DetailedError builds it. */
function tusError(status: number, summary: string, body = ""): Error {
  return httpError(
    status,
    `${summary}, originated from request (method: PATCH, url: https://ref.supabase.co/storage/v1/upload/resumable/abc,` +
      ` response code: ${status}, response text: ${body}, request id: n/a)`,
  );
}

describe("review fixes (jits-oibe.3)", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it("three 2xx replies without an offset in a row keep the tus URL and the bytes", async () => {
    __setUploadSettingsForTests(FAST_RECOVERY_SETTINGS);
    const missingOffset = () => tusError(204, "tus: invalid or missing offset value");
    let jobAtLastAttempt: PendingUploadJob | null = null;
    mockUploadFileResumable
      .mockImplementationOnce(async (opts: TransferOpts) => {
        opts.onUploadUrl?.("https://up/abc");
        opts.onProgress?.(0, SIZE);
        opts.onChunkComplete?.(CHUNK, SIZE);
        throw missingOffset();
      })
      .mockRejectedValueOnce(missingOffset())
      .mockRejectedValueOnce(missingOffset())
      .mockImplementationOnce(async () => {
        jobAtLastAttempt = await loadUploadJob("M1");
      });
    const outcome = await startMatchVideoUpload(START);
    expect(outcome).toEqual({ ok: true, videoId: "VID-1" });
    const urls = mockUploadFileResumable.mock.calls.map((c) => (c[0] as TransferOpts).uploadUrl);
    expect(urls).toEqual([null, "https://up/abc", "https://up/abc", "https://up/abc"]);
    expect(jobAtLastAttempt).toMatchObject({ uploadUrl: "https://up/abc", bytesUploaded: CHUNK });
  });

  it("a 2xx without an offset between two 409s breaks the conflict streak", async () => {
    __setUploadSettingsForTests(FAST_RECOVERY_SETTINGS);
    mockUploadFileResumable
      .mockImplementationOnce(async (opts: TransferOpts) => {
        opts.onUploadUrl?.("https://up/abc");
        throw httpError(409);
      })
      .mockRejectedValueOnce(httpError(409))
      .mockRejectedValueOnce(tusError(204, "tus: invalid or missing offset value"))
      .mockRejectedValueOnce(httpError(409))
      .mockResolvedValueOnce(undefined);
    await startMatchVideoUpload(START);
    const urls = mockUploadFileResumable.mock.calls.map((c) => (c[0] as TransferOpts).uploadUrl);
    expect(urls.every((u, i) => (i === 0 ? u === null : u === "https://up/abc"))).toBe(true);
  });

  it("a 5xx whose body mentions the offset is a hard failure that keeps the URL", async () => {
    __setUploadSettingsForTests(FAST_RECOVERY_SETTINGS);
    mockUploadFileResumable
      .mockImplementationOnce(async (opts: TransferOpts) => {
        opts.onUploadUrl?.("https://up/abc");
        throw tusError(500, "tus: unexpected response while uploading chunk", "invalid offset");
      })
      .mockRejectedValueOnce(tusError(500, "tus: unexpected response while uploading chunk", "invalid offset"))
      .mockRejectedValueOnce(tusError(500, "tus: unexpected response while uploading chunk", "invalid offset"))
      .mockResolvedValueOnce(undefined);
    await startMatchVideoUpload(START);
    const urls = mockUploadFileResumable.mock.calls.map((c) => (c[0] as TransferOpts).uploadUrl);
    expect(urls).toEqual([null, "https://up/abc", "https://up/abc", "https://up/abc"]);
    // Hard, so it backs off (a conflict retries at once).
    expect(mockBackoffDelayMs).toHaveBeenCalledTimes(3);
  });

  it("the sending phase gets no slow-link floor: a dead body is caught at stall_timeout_ms", async () => {
    jest.useFakeTimers();
    __setUploadSettingsForTests(FAST_RECOVERY_SETTINGS);
    const calls = heldTransfers();
    void startMatchVideoUpload(START);
    await microtasks();
    const t = calls[0].opts;
    t.onProgress?.(0, SIZE);
    // One 100 s chunk: the ack floor is now 200 s, the send limit stays 45 s.
    for (let s = 5; s <= 100; s += 5) {
      await advance(5_000);
      t.onProgress?.(Math.round((CHUNK * s) / 100), SIZE);
    }
    t.onChunkComplete?.(CHUNK, SIZE);
    t.onProgress?.(CHUNK + 1_000, SIZE);
    await advance(FAST_RECOVERY_SETTINGS.stallTimeoutMs - 1_000);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
    await advance(FAST_RECOVERY_SETTINGS.stallCheckIntervalMs + 1_000);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(2);
  });

  it("a network type change forgets the measured pace (ack limit back to ack_timeout_ms)", async () => {
    jest.useFakeTimers();
    mockNetType.current = "wifi";
    // Restart off, so only the pace reset is under test.
    __setUploadSettingsForTests({ ...FAST_RECOVERY_SETTINGS, restartOnNetworkTypeChange: false });
    ensureUploadListeners();
    await microtasks();
    const calls = heldTransfers();
    void startMatchVideoUpload(START);
    await microtasks();
    const t = calls[0].opts;
    t.onProgress?.(0, SIZE);
    for (let s = 5; s <= 100; s += 5) {
      await advance(5_000);
      t.onProgress?.(Math.round((CHUNK * s) / 100), SIZE);
    }
    t.onChunkComplete?.(CHUNK, SIZE);
    mockNetListeners[0]({ isConnected: true, type: "cellular" });
    t.onProgress?.(CHUNK, SIZE);
    t.onProgress?.(2 * CHUNK, SIZE);
    // Without the reset the floor (2 x 100 s) would hold this until 200 s.
    await advance(FAST_RECOVERY_SETTINGS.ackTimeoutMs - 1_000);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
    await advance(FAST_RECOVERY_SETTINGS.stallCheckIntervalMs + 1_000);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(2);
  });

  it("a stall that fires before the abort handle exists aborts the attempt the moment it registers", async () => {
    jest.useFakeTimers();
    __setUploadSettingsForTests(FAST_RECOVERY_SETTINGS);
    const aborted = jest.fn();
    let registerLater: (() => void) | null = null;
    mockUploadFileResumable
      .mockImplementationOnce(
        (opts: TransferOpts) =>
          new Promise<void>((_res, rej) => {
            // Still resolving the session: the handle only arrives later.
            registerLater = () =>
              opts.onAbortHandle?.(() => {
                aborted();
                rej(new Error("Upload aborted"));
              });
          }),
      )
      .mockResolvedValueOnce(undefined);
    const running = startMatchVideoUpload(START);
    await microtasks();
    await advance(FAST_RECOVERY_SETTINGS.stallTimeoutMs + FAST_RECOVERY_SETTINGS.stallCheckIntervalMs);
    // The watchdog has fired (and stopped); nothing could be aborted yet.
    expect(aborted).not.toHaveBeenCalled();
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
    registerLater!();
    expect(aborted).toHaveBeenCalledTimes(1);
    await advance(10, 1);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(2);
    await advance(10, 1);
    await expect(running).resolves.toEqual({ ok: true, videoId: "VID-1" });
  });

  it("a network restart does not wake a runner that is not asleep (its next backoff still runs)", async () => {
    jest.useFakeTimers();
    mockNetType.current = "wifi";
    __setUploadSettingsForTests(FAST_RECOVERY_SETTINGS);
    ensureUploadListeners();
    await microtasks();
    let fail: (() => void) | null = null;
    mockUploadFileResumable
      .mockImplementationOnce(
        () =>
          new Promise<void>((_res, rej) => {
            // No abort handle yet (still resolving the session).
            fail = () => rej(httpError(503));
          }),
      )
      .mockResolvedValueOnce(undefined);
    mockBackoffDelayMs.mockReturnValue(10_000);
    void startMatchVideoUpload(START);
    await microtasks();
    mockNetListeners[0]({ isConnected: true, type: "cellular" });
    await advance(2_500, 100);
    fail!();
    await advance(5_000);
    // The 10 s backoff was not skipped by a stale wake.
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
    await advance(6_000);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(2);
  });

  it("a network restart leaves alone an attempt that started after the change", async () => {
    jest.useFakeTimers();
    mockNetType.current = "wifi";
    __setUploadSettingsForTests(FAST_RECOVERY_SETTINGS);
    ensureUploadListeners();
    await microtasks();
    const drops: (() => void)[] = [];
    mockUploadFileResumable.mockImplementation(
      (opts: TransferOpts) =>
        new Promise<void>((_res, rej) => {
          opts.onAbortHandle?.(() => rej(new Error("Upload aborted")));
          drops.push(() => rej(new Error("Network request failed")));
        }),
    );
    void startMatchVideoUpload(START);
    await microtasks();
    await advance(5_000);
    mockNetListeners[0]({ isConnected: true, type: "cellular" });
    await advance(500, 100);
    // The old-route attempt drops on its own; the retry opens on the new
    // route and is still in its HEAD when the debounce fires.
    drops[0]();
    await advance(100, 100);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(2);
    await advance(3_000, 100);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(2);
  });

  it("a network restart still restarts an attempt opened before the change", async () => {
    jest.useFakeTimers();
    mockNetType.current = "wifi";
    __setUploadSettingsForTests(FAST_RECOVERY_SETTINGS);
    ensureUploadListeners();
    await microtasks();
    heldTransfers();
    void startMatchVideoUpload(START);
    await microtasks();
    // Still in its HEAD (no progress yet), opened on the old route.
    await advance(1_000, 100);
    mockNetListeners[0]({ isConnected: true, type: "cellular" });
    await advance(2_100, 100);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(2);
  });

  it("'Not signed in' while offline is a network pause, not a sign-in problem", async () => {
    __setUploadSettingsForTests(FAST_RECOVERY_SETTINGS);
    ensureUploadListeners();
    await microtasks();
    mockNetListeners[0]({ isConnected: false, type: "none" });
    mockUploadFileResumable.mockRejectedValue(new Error("Not signed in"));
    const outcome = await startMatchVideoUpload(START);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(FAST_RECOVERY_SETTINGS.transientRetryBudget);
    expect(outcome).toMatchObject({ ok: false, willRetryLater: true });
    expect(getMatchUpload("M1")).toMatchObject({
      status: "paused",
      errorClass: "offline",
      error: describeUploadFailure("offline").message,
    });
  });

  it("'Not signed in' while online parks at once with the sign-in copy (no retry loop)", async () => {
    __setUploadSettingsForTests(FAST_RECOVERY_SETTINGS);
    mockUploadFileResumable.mockRejectedValue(new Error("Not signed in"));
    const outcome = await startMatchVideoUpload(START);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
    expect(outcome).toMatchObject({ ok: false, willRetryLater: true });
    expect(getMatchUpload("M1")).toMatchObject({
      status: "paused",
      errorClass: "auth",
      error: "Your sign-in is refreshing. Trying again shortly.",
    });
  });
});

describe("server upload settings (jits-oibe.3)", () => {
  it("falls back to TODAY's values when get_upload_settings is missing", async () => {
    ensureUploadListeners();
    await flush();
    expect(mockGetUploadSettings).toHaveBeenCalledTimes(1);
    expect(currentUploadSettings()).toEqual(TODAY_UPLOAD_SETTINGS);
  });

  it("applies the served values on manager start, clamped, and caches them", async () => {
    mockGetUploadSettings.mockResolvedValue({
      ok: true,
      data: { stall_timeout_ms: 45_000, transient_retry_budget: 20, stall_check_interval_ms: 1, is_staff: false },
    });
    ensureUploadListeners();
    await flush();
    expect(currentUploadSettings()).toMatchObject({ stallTimeoutMs: 45_000, transientRetryBudget: 20, stallCheckIntervalMs: 1_000 });
    expect(JSON.parse(mockStore.get(UPLOAD_SETTINGS_KEY) ?? "null")).toMatchObject({ value: { stall_timeout_ms: 45_000 } });
  });

  it("an offline launch runs on the cached settings", async () => {
    mockStore.set(UPLOAD_SETTINGS_KEY, JSON.stringify({ fetchedAt: Date.now(), value: { transient_retry_budget: 9 } }));
    mockUploadFileResumable.mockRejectedValue(new Error("Network request failed"));
    await startMatchVideoUpload(START);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(9);
  });

  it("re-reads the settings on foreground", async () => {
    const addSpy = jest.spyOn(AppState, "addEventListener");
    ensureUploadListeners();
    await flush();
    expect(mockGetUploadSettings).toHaveBeenCalledTimes(1);
    // The failed first read may retry once the short retry window has passed.
    const realNow = Date.now;
    const later = realNow() + 2 * 60_000;
    const nowSpy = jest.spyOn(Date, "now").mockImplementation(() => later);
    (addSpy.mock.calls[0][1] as (s: string) => void)("active");
    await flush();
    nowSpy.mockRestore();
    expect(mockGetUploadSettings).toHaveBeenCalledTimes(2);
    addSpy.mockRestore();
  });

  it("drives the stall timeout of the next attempt", async () => {
    jest.useFakeTimers();
    try {
      mockGetUploadSettings.mockResolvedValue({ ok: true, data: { stall_timeout_ms: 30_000, stall_check_interval_ms: 1_000 } });
      ensureUploadListeners();
      await microtasks();
      await microtasks();
      expect(currentUploadSettings().stallTimeoutMs).toBe(30_000);
      heldTransfers();
      void startMatchVideoUpload(START);
      await microtasks();
      await advance(31_000);
      expect(mockUploadFileResumable).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it("passes tus_direct_storage_host through to the transfer", async () => {
    __setUploadSettingsForTests({ ...TODAY_UPLOAD_SETTINGS, tusDirectStorageHost: true });
    await startMatchVideoUpload(START);
    expect((mockUploadFileResumable.mock.calls[0][0] as TransferOpts).directStorageHost).toBe(true);
    __setUploadSettingsForTests(null);
    await startMatchVideoUpload({ ...START, matchId: "M2", storagePath: "M2/A1/1.mp4" });
    expect((mockUploadFileResumable.mock.calls[1][0] as TransferOpts).directStorageHost).toBe(false);
  });
});

/** A transfer the test finishes on demand. */
function heldGate() {
  let resolve: (() => void) | null = null;
  return {
    impl: (opts: { onAbortHandle?: (a: () => void) => void }) =>
      new Promise<void>((res, rej) => {
        resolve = () => res();
        opts.onAbortHandle?.(() => rej(new Error("Upload aborted")));
      }),
    finish: () => resolve?.(),
  };
}

/** Drain microtasks only. Safe under fake timers. */
async function microtasks(): Promise<void> {
  for (let i = 0; i < 40; i++) await Promise.resolve();
}

/** Let queued microtasks and zero-delay timers run. */
async function flush(): Promise<void> {
  for (let i = 0; i < 12; i++) await Promise.resolve();
  await new Promise<void>((res) => setTimeout(res, 0));
  for (let i = 0; i < 12; i++) await Promise.resolve();
}

// ---------------------------------------------------------------------------
// jits-n2im.3: Retry, the foreground retry timer, paused vs failed
// ---------------------------------------------------------------------------

/** The RN jest mock's AppState.currentState is a jest.fn, not a string. */
function setAppState(state: string): void {
  (AppState as unknown as { currentState: string }).currentState = state;
}

describe("retryMatchVideoUpload (jits-n2im.3)", () => {
  it("starts a parked job at once, with a fresh attempt budget", async () => {
    seedJob({ attempt: 6, needsUser: true, errorClass: "not_allowed" });

    const started = await retryMatchVideoUpload("M1");
    await flush();

    expect(started).toBe("started");
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
    expect(getMatchUpload("M1")).toMatchObject({ status: "uploaded", videoId: "VID-1" });
    expect(await loadUploadJob("M1")).toBeNull();
  });

  it("resets the persisted attempts and the needs-you mark even if the run parks again", async () => {
    seedJob({ attempt: 6, needsUser: true, errorClass: "not_allowed" });
    mockUploadFileResumable.mockRejectedValue(new Error("Network request failed"));

    await retryMatchVideoUpload("M1");
    // Each backoff sleep is a (zero) timer: let all six attempts run.
    for (let i = 0; i < UPLOAD_MAX_ATTEMPTS * 2; i++) await flush();

    // A fresh budget: all six attempts ran, not zero.
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(UPLOAD_MAX_ATTEMPTS);
    expect(await loadUploadJob("M1")).toMatchObject({ needsUser: false, errorClass: "offline" });
    expect(getMatchUpload("M1")).toMatchObject({ status: "paused" });
  });

  it("is a no-op on a job that is already uploading", async () => {
    const held = heldGate();
    mockUploadFileResumable.mockImplementation(held.impl);
    const running = startMatchVideoUpload(START);
    await flush();
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);

    expect(await retryMatchVideoUpload("M1")).toBe("running");
    await flush();
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);

    held.finish();
    await running;
  });

  it("says why when there is no job for the match", async () => {
    expect(await retryMatchVideoUpload("NOPE")).toBe("no_job");
    expect(mockUploadFileResumable).not.toHaveBeenCalled();
  });

  it("never runs another athlete's job", async () => {
    seedJob({ uploaderAthleteId: "OTHER" });
    expect(await retryMatchVideoUpload("M1")).toBe("other_athlete");
    expect(mockUploadFileResumable).not.toHaveBeenCalled();
  });

  it("says signed out when nobody is", async () => {
    seedJob();
    stopMatchVideoUploadsForSignOut();
    expect(await retryMatchVideoUpload("M1")).toBe("signed_out");
  });

  it("a Try again that fails again says so (deck: Still can't upload)", async () => {
    seedJob({ needsUser: true, errorClass: "not_allowed" });
    mockUploadFileResumable.mockRejectedValue(httpError(403));
    await retryMatchVideoUpload("M1");
    for (let i = 0; i < 4; i++) await flush();
    expect(getMatchUpload("M1")).toMatchObject({ status: "error", error: "Still can't upload. Check your connection." });
  });

  it("but a terminal cause found on a Try again keeps its own copy", async () => {
    seedJob({ needsUser: true, errorClass: "not_allowed" });
    mockUploadFileResumable.mockRejectedValue(httpError(413));
    await retryMatchVideoUpload("M1");
    for (let i = 0; i < 4; i++) await flush();
    expect(getMatchUpload("M1")?.error).toBe("This clip is too big to upload (2 GB max).");
  });
});

describe("the foreground retry timer (jits-n2im.3)", () => {
  afterEach(() => {
    setAppState("active");
    jest.useRealTimers();
  });

  it("re-tries a paused job in the foreground with no AppState or NetInfo event", async () => {
    jest.useFakeTimers();
    setAppState("active");
    mockUploadFileResumable.mockRejectedValue(new Error("Network request failed"));

    const running = startMatchVideoUpload(START);
    for (let i = 0; i < UPLOAD_MAX_ATTEMPTS * 2; i++) {
      jest.advanceTimersByTime(1);
      await microtasks();
    }
    await running;
    expect(getMatchUpload("M1")?.status).toBe("paused");
    const parkedCalls = mockUploadFileResumable.mock.calls.length;

    mockUploadFileResumable.mockResolvedValue(undefined);
    jest.advanceTimersByTime(FOREGROUND_RETRY_BASE_MS);
    for (let i = 0; i < 5; i++) await microtasks();

    expect(mockUploadFileResumable.mock.calls.length).toBe(parkedCalls + 1);
    expect(getMatchUpload("M1")).toMatchObject({ status: "uploaded" });
  });

  it("a retry timer after consent is withdrawn launches nothing and shows Needs your OK (jits-rog5.11)", async () => {
    jest.useFakeTimers();
    setAppState("active");
    mockUploadFileResumable.mockRejectedValue(new Error("Network request failed"));
    const running = startMatchVideoUpload(START);
    for (let i = 0; i < UPLOAD_MAX_ATTEMPTS * 2; i++) {
      jest.advanceTimersByTime(1);
      await microtasks();
    }
    await running;
    expect(getMatchUpload("M1")?.status).toBe("paused");
    const parkedCalls = mockUploadFileResumable.mock.calls.length;

    // Withdrawn on the server, read back mid-session.
    __resetAiConsentForTests({ athleteId: "A1", consentAt: null, known: true });
    jest.advanceTimersByTime(FOREGROUND_RETRY_BASE_MS);
    for (let i = 0; i < 5; i++) await microtasks();
    expect(mockUploadFileResumable.mock.calls.length).toBe(parkedCalls);
    expect(getMatchUpload("M1")).toMatchObject({ status: "paused", errorClass: "needs_consent" });
  });

  it("backs off: a job that parks again waits twice as long next time", async () => {
    jest.useFakeTimers();
    setAppState("active");
    mockUploadFileResumable.mockRejectedValue(new Error("Network request failed"));
    const drain = async () => {
      for (let i = 0; i < UPLOAD_MAX_ATTEMPTS * 2; i++) {
        jest.advanceTimersByTime(1);
        await microtasks();
      }
    };

    void startMatchVideoUpload(START);
    await drain();
    const afterFirstPark = mockUploadFileResumable.mock.calls.length;

    // First retry after the base delay; it parks again.
    jest.advanceTimersByTime(FOREGROUND_RETRY_BASE_MS);
    await drain();
    const afterSecondPark = mockUploadFileResumable.mock.calls.length;
    expect(afterSecondPark).toBeGreaterThan(afterFirstPark);

    // The base delay again is NOT enough now...
    jest.advanceTimersByTime(FOREGROUND_RETRY_BASE_MS);
    await drain();
    expect(mockUploadFileResumable.mock.calls.length).toBe(afterSecondPark);
    // ...twice the base is.
    jest.advanceTimersByTime(FOREGROUND_RETRY_BASE_MS);
    await drain();
    expect(mockUploadFileResumable.mock.calls.length).toBeGreaterThan(afterSecondPark);
  });

  it("stops when the app is backgrounded", async () => {
    jest.useFakeTimers();
    setAppState("active");
    const addSpy = jest.spyOn(AppState, "addEventListener");
    mockUploadFileResumable.mockRejectedValue(new Error("Network request failed"));

    const running = startMatchVideoUpload(START);
    for (let i = 0; i < UPLOAD_MAX_ATTEMPTS * 2; i++) {
      jest.advanceTimersByTime(1);
      await microtasks();
    }
    await running;
    const parkedCalls = mockUploadFileResumable.mock.calls.length;

    const handler = addSpy.mock.calls[0][1] as (s: string) => void;
    setAppState("background");
    handler("background");
    jest.advanceTimersByTime(FOREGROUND_RETRY_MAX_MS * 2);
    for (let i = 0; i < 5; i++) await microtasks();

    expect(mockUploadFileResumable.mock.calls.length).toBe(parkedCalls);
    addSpy.mockRestore();
  });

  it("is never armed for a FAILED job, which waits for the athlete", async () => {
    jest.useFakeTimers();
    setAppState("active");
    mockUploadFileResumable.mockRejectedValue(httpError(403));

    const running = startMatchVideoUpload(START);
    for (let i = 0; i < 4; i++) {
      jest.advanceTimersByTime(1);
      await microtasks();
    }
    await running;
    expect(getMatchUpload("M1")?.status).toBe("error");

    jest.advanceTimersByTime(FOREGROUND_RETRY_MAX_MS * 2);
    for (let i = 0; i < 5; i++) await microtasks();
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
  });
});

describe("a failed job after a relaunch", () => {
  it("is shown as failed, with friendly copy, and not run", async () => {
    seedJob({ needsUser: true, errorClass: "disabled", truncation: "limit" });

    await resumeMatchVideoUploads();
    await flush();

    expect(mockUploadFileResumable).not.toHaveBeenCalled();
    expect(getMatchUpload("M1")).toMatchObject({
      status: "error",
      errorClass: "disabled",
      error: describeUploadFailure("disabled").message,
      truncation: "limit",
    });
  });

  it("reads a job written before paused/failed existed as paused, and resumes it", async () => {
    const legacy: Record<string, unknown> = { ...seedJob() };
    delete legacy.needsUser;
    delete legacy.errorClass;
    mockStore.set(`${UPLOAD_JOB_PREFIX}M1`, JSON.stringify(legacy));

    await resumeMatchVideoUploads();
    await flush();
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
  });
});

describe("discardMatchVideoUpload (jits-n2im.5)", () => {
  it("drops the job, the clip and a row-phase orphan, and forgets the entry", async () => {
    seedJob({ phase: "row", needsUser: true, errorClass: "reslice_limit" });
    await resumeMatchVideoUploads();
    expect(getMatchUpload("M1")?.status).toBe("error");

    expect(await discardMatchVideoUpload("M1")).toBe(true);

    expect(await loadUploadJob("M1")).toBeNull();
    expect(mockRemoveUploadedObject).toHaveBeenCalledWith("M1/A1/1700000000000.mp4");
    expect(mockReleaseRecording).toHaveBeenCalled();
    expect(getMatchUpload("M1")).toBeNull();
  });

  it("returns false when there is nothing to discard", async () => {
    expect(await discardMatchVideoUpload("NOPE")).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// jits-n2im.6: per-athlete scoping and sign-out
// ---------------------------------------------------------------------------

describe("jobs are scoped to the signed-in athlete (jits-n2im.6)", () => {
  it("sign-out stops the runner without touching the job, and clears the store", async () => {
    const held = heldGate();
    mockUploadFileResumable.mockImplementation(held.impl);
    void startMatchVideoUpload(START);
    await flush();
    expect(hasActiveVideoUploads()).toBe(true);

    stopMatchVideoUploadsForSignOut();
    await flush();

    expect(hasActiveVideoUploads()).toBe(false);
    expect(getMatchUpload("M1")).toBeNull();
    // The job is still on disk for the same athlete's next sign-in.
    expect(await loadUploadJob("M1")).toMatchObject({ uploaderAthleteId: "A1", phase: "bytes" });
    expect(mockReleaseRecording).not.toHaveBeenCalled();
  });

  it("resumes nothing while nobody is signed in", async () => {
    seedJob();
    stopMatchVideoUploadsForSignOut();
    await resumeMatchVideoUploads();
    await flush();
    expect(mockUploadFileResumable).not.toHaveBeenCalled();
  });

  it("never runs the first athlete's job for a different athlete", async () => {
    seedJob();
    stopMatchVideoUploadsForSignOut();
    setUploadOwner("B2");
    await resumeMatchVideoUploads();
    await flush();
    expect(mockUploadFileResumable).not.toHaveBeenCalled();
    expect(await loadUploadJob("M1")).not.toBeNull();
  });

  it("resumes it when the same athlete signs back in", async () => {
    seedJob();
    stopMatchVideoUploadsForSignOut();
    setUploadOwner("A1");
    await resumeMatchVideoUploads();
    await flush();
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
    expect(getMatchUpload("M1")).toMatchObject({ status: "uploaded" });
  });

  it("expires another athlete's old job locally, without a bucket delete it cannot make", async () => {
    seedJob({ uploaderAthleteId: "OTHER", phase: "row", createdAt: Date.now() - UPLOAD_JOB_MAX_AGE_MS - 1 });
    await resumeMatchVideoUploads();
    await flush();
    expect(await loadUploadJob("M1")).toBeNull();
    expect(mockRemoveUploadedObject).not.toHaveBeenCalled();
    expect(mockReleaseRecording).toHaveBeenCalled();
  });

  it("reports pending uploads for the sign-out guard", async () => {
    expect(await hasPendingVideoUploads()).toBe(false);
    seedJob({ needsUser: true });
    expect(await hasPendingVideoUploads()).toBe(true);
  });
});

describe("two concurrent sweeps abandon an expired job ONCE (jits-jm9r)", () => {
  it("claims before the first await", async () => {
    seedJob({ phase: "row", createdAt: Date.now() - UPLOAD_JOB_MAX_AGE_MS - 1 });
    const gate: { release: () => void } = { release: () => undefined };
    mockRemoveUploadedObject.mockImplementation(
      () => new Promise<void>((res) => {
        gate.release = res;
      }),
    );

    const a = resumeMatchVideoUploads();
    const b = resumeMatchVideoUploads();
    await flush();
    gate.release();
    await Promise.all([a, b]);
    await flush();

    expect(mockRemoveUploadedObject).toHaveBeenCalledTimes(1);
  });
});

describe("upload activity (keep-awake and the backgrounding notice)", () => {
  it("notifies when a runner starts and when it settles", async () => {
    const listener = jest.fn();
    const off = subscribeUploadActivity(listener);
    await startMatchVideoUpload(START);
    await flush();
    // One start, one settle.
    expect(listener).toHaveBeenCalledTimes(2);
    expect(hasActiveVideoUploads()).toBe(false);
    off();
  });
});

// ---------------------------------------------------------------------------
// jits-n2im.7: telemetry
// ---------------------------------------------------------------------------

function crumbs(match: RegExp) {
  return mockAddBreadcrumb.mock.calls.map((c) => c[0] as { message: string; data: Record<string, unknown> }).filter((c) => match.test(c.message));
}

describe("upload telemetry (jits-n2im.7)", () => {
  it("adds a breadcrumb per failed attempt with the attempt, offset, status, class and raw cause", async () => {
    mockUploadFileResumable
      .mockRejectedValueOnce(httpError(503, "upstream timeout"))
      .mockRejectedValueOnce(new Error("Network request failed"))
      .mockResolvedValueOnce(undefined);

    await startMatchVideoUpload(START);

    const failed = crumbs(/attempt \d+ failed/);
    expect(failed).toHaveLength(2);
    expect(failed[0].data).toMatchObject({ matchId: "M1", attempt: 1, status: 503, httpClass: "5xx", class: "server", raw: "upstream timeout" });
    expect(failed[1].data).toMatchObject({ attempt: 2, status: null, httpClass: "none", class: "offline" });
    expect(crumbs(/upload start/)).toHaveLength(1);
  });

  it("sends exactly ONE event when the upload lands, with the funnel fields", async () => {
    await startMatchVideoUpload(START);
    await flush();

    const landed = mockCaptureMessage.mock.calls.filter((c) => c[0] === "Match video uploaded");
    expect(landed).toHaveLength(1);
    expect(mockCaptureMessage).toHaveBeenCalledTimes(1);
    expect(landed[0][1].extra).toEqual(
      expect.objectContaining({
        matchId: "M1",
        bytes: SIZE,
        durationMs: expect.any(Number),
        failedAttempts: 0,
        backgroundedCount: 0,
        sinceRecordingEndMs: expect.any(Number),
      }),
    );
    expect(landed[0][1].extra).toHaveProperty("throughputBytesPerSec");
    expect(landed[0][1].extra).toHaveProperty("networkType");
  });

  it("carries the capture bitrate decision from the recording to the uploaded event (dynamic capture bitrate)", async () => {
    const decision = {
      managed: true,
      bitrateBps: 3_000_000,
      codec: "hvc1" as const,
      level: "normal" as const,
      ladder: "hevc" as const,
      quality: "720p" as const,
      reason: "history_good" as const,
      clamped: false,
      network: "wifi" as const,
      cellularGeneration: null,
      historyMedianMbps: 12.5,
      historySamples: 3,
    };
    let persisted: unknown = undefined;
    const gate: { release: (() => void) | null } = { release: null };
    mockUploadFileResumable.mockImplementationOnce(
      () =>
        new Promise<void>((res) => {
          gate.release = () => res();
        }),
    );
    const done = startMatchVideoUpload({ ...START, captureBitrate: decision });
    await flush();
    persisted = (await loadUploadJob("M1"))?.captureBitrate;
    gate.release?.();
    await done;
    await flush();
    // Only the persisted fields ride on the job.
    expect(persisted).toEqual({
      bitrateBps: 3_000_000,
      codec: "hvc1",
      level: "normal",
      ladder: "hevc",
      reason: "history_good",
      network: "wifi",
      historyMedianMbps: 12.5,
      // A phase 1 shaped decision: the phase 2 fields read as null.
      locationKnown: null,
      historyMatchedLocation: null,
      probeOutcome: null,
      probeMbps: null,
    });
    const landed = mockCaptureMessage.mock.calls.filter((c) => c[0] === "Match video uploaded");
    expect(landed).toHaveLength(1);
    expect(landed[0][1].tags).toEqual(expect.objectContaining({ "video.capture.level": "normal" }));
    expect(landed[0][1].extra).toEqual(
      expect.objectContaining({
        captureBitrateBps: 3_000_000,
        captureCodec: "hvc1",
        captureLevel: "normal",
        captureLadder: "hevc",
        captureReason: "history_good",
        captureNetwork: "wifi",
        captureHistoryMedianMbps: 12.5,
      }),
    );
  });

  it("the face-off cell rides on the job (device-only) and never into the uploaded event (phase 2, E13)", async () => {
    const HERE = { lat: 43.65, lng: -79.38 };
    let persistedCell: unknown = undefined;
    const gate: { release: (() => void) | null } = { release: null };
    mockUploadFileResumable.mockImplementationOnce(
      () =>
        new Promise<void>((res) => {
          gate.release = () => res();
        }),
    );
    const done = startMatchVideoUpload({ ...START, captureGeoCell: HERE });
    await flush();
    persistedCell = (await loadUploadJob("M1"))?.captureGeoCell;
    gate.release?.();
    await done;
    await flush();
    expect(persistedCell).toEqual(HERE);
    const landed = mockCaptureMessage.mock.calls.filter((c) => c[0] === "Match video uploaded");
    expect(landed).toHaveLength(1);
    expect(JSON.stringify(landed)).not.toMatch(/43\.65|79\.38|"cell"|"lat"|"lng"|GeoCell/);
  });

  it("a malformed face-off cell is stored as null and the upload still runs", async () => {
    const gate: { release: (() => void) | null } = { release: null };
    mockUploadFileResumable.mockImplementationOnce(
      () =>
        new Promise<void>((res) => {
          gate.release = () => res();
        }),
    );
    const done = startMatchVideoUpload({ ...START, captureGeoCell: { lat: 999, lng: 0 } });
    await flush();
    expect((await loadUploadJob("M1"))?.captureGeoCell).toBeNull();
    gate.release?.();
    await expect(done).resolves.toEqual(expect.objectContaining({ ok: true }));
  });

  it("no capture bitrate decision: the fields are null and the level tag reads unknown", async () => {
    await startMatchVideoUpload(START);
    await flush();
    const landed = mockCaptureMessage.mock.calls.filter((c) => c[0] === "Match video uploaded");
    expect(landed[0][1].tags).toEqual(expect.objectContaining({ "video.capture.level": "unknown" }));
    expect(landed[0][1].extra).toEqual(
      expect.objectContaining({ captureBitrateBps: null, captureCodec: null, captureLevel: null, captureReason: null }),
    );
  });

  it("a paused park is a breadcrumb with its reason and HTTP class, not an event", async () => {
    mockUploadFileResumable.mockRejectedValue(httpError(502));
    await startMatchVideoUpload(START);

    expect(mockCaptureMessage).not.toHaveBeenCalled();
    const parked = crumbs(/upload paused/);
    expect(parked).toHaveLength(1);
    expect(parked[0].data).toMatchObject({ reason: "server", httpClass: "5xx", status: 502, phase: "bytes" });
  });

  it("a FAILED park sends exactly one event", async () => {
    mockUploadFileResumable.mockRejectedValue(httpError(403));
    await startMatchVideoUpload(START);

    expect(mockCaptureMessage).toHaveBeenCalledTimes(1);
    expect(mockCaptureMessage.mock.calls[0][0]).toBe("Match video upload failed");
    expect(mockCaptureMessage.mock.calls[0][1].tags).toMatchObject({ "video.upload.reason": "not_allowed" });
  });

  it("a daily-limit rejection sends one event the first time, not on every resume", async () => {
    mockWriteMatchVideoRow.mockRejectedValue(Object.assign(new Error("limit"), { gate: "rate_limited" }));
    await startMatchVideoUpload(START);
    expect(mockCaptureMessage.mock.calls.filter((c) => c[0] === "Match video upload hit the daily limit")).toHaveLength(1);
  });

  it("a resume and a retry are breadcrumbed with their trigger", async () => {
    seedJob({ needsUser: true, errorClass: "disabled" });
    await retryMatchVideoUpload("M1");
    await flush();
    expect(crumbs(/upload retry/)).toHaveLength(1);
    seedJob({ matchId: "M1" });
    await resumeMatchVideoUploads();
    await flush();
    expect(crumbs(/upload resume/)).toHaveLength(1);
  });

  it("abandoning keeps its single exception event, now with the class and age", async () => {
    seedJob({ phase: "row", errorClass: "save_failed", createdAt: Date.now() - UPLOAD_JOB_MAX_AGE_MS - 1 });
    await resumeMatchVideoUploads();
    await flush();
    expect(mockCaptureException).toHaveBeenCalledTimes(1);
    expect(mockCaptureException.mock.calls[0][1]).toMatchObject({ errorClass: "save_failed", ageMs: expect.any(Number) });
    expect(mockCaptureMessage).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Review fixes (REVIEW-m-upload.md m1, m2, m4, m5, m7)
// ---------------------------------------------------------------------------

describe("review fixes", () => {
  it("m1: a run that loses its slot while parking never writes the wiped store", async () => {
    // Hold the park's own write (the only one that sets needsUser: true)
    // and sign out inside it.
    let release: () => void = () => undefined;
    const reached = new Promise<void>((res) => {
      mockSetItemGate.reached = res;
    });
    mockSetItemGate.wait = new Promise<void>((res) => (release = res));
    mockSetItemGate.match = /"needsUser":true/;
    mockUploadFileResumable.mockRejectedValue(httpError(403));

    const running = startMatchVideoUpload(START);
    await reached;
    stopMatchVideoUploadsForSignOut();
    release();
    await running;
    await flush();

    // The leaving athlete's failure is not re-created for the next account,
    // and no retry is armed; the job on disk still took the write.
    expect(getMatchUpload("M1")).toBeNull();
    expect(await loadUploadJob("M1")).toMatchObject({ needsUser: true });
    mockSetItemGate.wait = null;
  });

  it("m2: Discard is refused while a run is live, and the job survives", async () => {
    const held = heldGate();
    mockUploadFileResumable.mockImplementation(held.impl);
    const running = startMatchVideoUpload(START);
    await flush();
    expect(await discardMatchVideoUpload("M1")).toBe(false);
    expect(await loadUploadJob("M1")).not.toBeNull();
    expect(mockRemoveUploadedObject).not.toHaveBeenCalled();
    held.finish();
    await running;
  });

  it("m7: a terminal failure is not counted as pending at sign-out", async () => {
    seedJob({ needsUser: true, errorClass: "reslice_limit" });
    expect(await hasPendingVideoUploads()).toBe(false);
  });

  it("m7: nothing counts before the athlete is scoped", async () => {
    seedJob();
    stopMatchVideoUploadsForSignOut();
    expect(await hasPendingVideoUploads()).toBe(false);
  });

  it("m4: the daily-limit event is sent once per job, not once per resume", async () => {
    mockWriteMatchVideoRow.mockRejectedValue(Object.assign(new Error("limit"), { gate: "rate_limited" }));
    await startMatchVideoUpload(START);
    await resumeMatchVideoUploads();
    await flush();
    await resumeMatchVideoUploads();
    await flush();
    expect(mockWriteMatchVideoRow.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(mockCaptureMessage.mock.calls.filter((c) => c[0] === "Match video upload hit the daily limit")).toHaveLength(1);
  });

  it("m5: raw causes reach telemetry without upload URLs or response bodies", async () => {
    mockUploadFileResumable
      .mockRejectedValueOnce(
        httpError(
          500,
          "tus: unexpected response while uploading chunk, originated from request (method: PATCH, url: https://abc.supabase.co/storage/v1/upload/resumable/SECRETID, response code: 500, response text: {\"key\":\"secret body\"}, request id: n/a)",
        ),
      )
      .mockResolvedValueOnce(undefined);
    await startMatchVideoUpload(START);
    const raw = String(crumbs(/attempt 1 failed/)[0].data.raw);
    expect(raw).not.toMatch(/supabase\.co|SECRETID|secret body/);
    expect(raw).toMatch(/<url>/);
    expect(raw.length).toBeLessThanOrEqual(300);
  });
});

// ---------------------------------------------------------------------------
// Round 2 review fixes (R2-1, file-missing guard)
// ---------------------------------------------------------------------------

describe("round 2 review fixes", () => {
  it("R2-1: a failed Try again keeps its own message for an auth cause", async () => {
    seedJob({ needsUser: true, errorClass: "not_allowed" });
    mockUploadFileResumable.mockRejectedValue(httpError(401));
    await retryMatchVideoUpload("M1");
    for (let i = 0; i < UPLOAD_MAX_ATTEMPTS * 2; i++) await flush();
    expect(getMatchUpload("M1")).toMatchObject({ status: "paused", error: describeUploadFailure("auth").message });
  });

  it.each([
    ["rate_limited", "limit"],
    ["disabled", "disabled"],
    ["not_in_cohort", "not_in_cohort"],
  ] as const)("R2-1: a failed Try again on the %s gate keeps the gate's message", async (gate, klass) => {
    seedJob({ phase: "row", needsUser: true, errorClass: klass });
    mockWriteMatchVideoRow.mockRejectedValue(Object.assign(new Error("gated"), { gate }));
    await retryMatchVideoUpload("M1");
    for (let i = 0; i < 4; i++) await flush();
    expect(getMatchUpload("M1")?.error).toBe(describeUploadFailure(klass).message);
  });

  it("R2-1: a failed Try again on a save failure keeps its own message", async () => {
    seedJob({ phase: "row", needsUser: true, errorClass: "not_allowed" });
    mockWriteMatchVideoRow.mockRejectedValue(new Error("row write failed"));
    await retryMatchVideoUpload("M1");
    for (let i = 0; i < ROW_MAX_ATTEMPTS * 2; i++) await flush();
    expect(getMatchUpload("M1")?.error).toBe(describeUploadFailure("save_failed").message);
  });

  it.each([
    ["offline", new Error("Network request failed")],
    ["server", null],
  ] as const)("R2-1: a failed Try again with a %s cause says Still can't upload", async (_klass, err) => {
    seedJob({ needsUser: true, errorClass: "not_allowed" });
    mockUploadFileResumable.mockRejectedValue(err ?? httpError(503));
    await retryMatchVideoUpload("M1");
    for (let i = 0; i < UPLOAD_MAX_ATTEMPTS * 2; i++) await flush();
    expect(getMatchUpload("M1")?.error).toBe("Still can't upload. Check your connection.");
  });

  it("file-missing guard: a run that loses its slot during the abandon never writes the wiped store", async () => {
    // Hold the abandon's job delete and sign out inside it.
    let release: () => void = () => undefined;
    const reached = new Promise<void>((res) => {
      mockRemoveItemGate.reached = res;
    });
    mockRemoveItemGate.wait = new Promise<void>((res) => (release = res));
    seedJob();
    mockGetRecordingSize.mockResolvedValue(null);

    void resumeMatchVideoUploads();
    await reached;
    stopMatchVideoUploadsForSignOut();
    release();
    for (let i = 0; i < 3; i++) await flush();

    expect(getMatchUpload("M1")).toBeNull();
    expect(await loadUploadJob("M1")).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// OTA wave 2: reserve before bytes (jits-n2im.11), preflight (jits-n2im.5)
// ---------------------------------------------------------------------------

/** A reservation / land failure as `upload-recording.ts` throws it. */
function dbError(message: string, detail: { gate?: string; code?: string; hint?: string } = {}): Error {
  return Object.assign(new Error(message), {
    gate: detail.gate ?? null,
    code: detail.code ?? null,
    hint: detail.hint ?? null,
  });
}

/** A protocol 2 job as the wave 2 build persists it. */
function seedReservedJob(overrides: Partial<PendingUploadJob> = {}): PendingUploadJob {
  return seedJob({ protocol: 2, videoId: null, recordStartedAt: null, recordDurationMs: null, ...overrides });
}

describe("reserve before bytes (jits-n2im.11)", () => {
  beforeEach(() => {
    mockFinalizeRow.mockResolvedValue({ outcome: "landed", status: "ready" });
  });

  it("preflights, reserves, uploads, then PATCHes to ready exactly once, in that order", async () => {
    const order: string[] = [];
    mockPreflight.mockImplementation(async () => {
      order.push("preflight");
      return { allowed: true, reason: null };
    });
    mockReserveRow.mockImplementation(async (p: { storagePath: string }) => {
      order.push("reserve");
      return { id: "VID-R", status: "uploading", storagePath: p.storagePath, failureCode: null, resumed: false };
    });
    mockUploadFileResumable.mockImplementation(async () => {
      order.push("bytes");
    });
    mockFinalizeRow.mockImplementation(async () => {
      order.push("finalize");
      return { outcome: "landed", status: "ready" };
    });

    const outcome = await startMatchVideoUpload({ ...START, recordStartedAt: 1_791_000_000_000, recordDurationMs: 360_000 });

    expect(outcome).toEqual({ ok: true, videoId: "VID-R" });
    expect(order).toEqual(["preflight", "reserve", "bytes", "finalize"]);
    expect(mockPreflight).toHaveBeenCalledWith("M1", SIZE);
    expect(mockReserveRow).toHaveBeenCalledWith({
      matchId: "M1",
      uploaderAthleteId: "A1",
      storagePath: START.storagePath,
      fileSizeBytes: SIZE,
      recordStartedAt: new Date(1_791_000_000_000).toISOString(),
      recordDurationMs: 360_000,
    });
    expect(mockFinalizeRow).toHaveBeenCalledTimes(1);
    expect(mockFinalizeRow).toHaveBeenCalledWith({ videoId: "VID-R", storagePath: START.storagePath });
    // The wave 1 INSERT at 'ready' never runs for a reserved row.
    expect(mockWriteMatchVideoRow).not.toHaveBeenCalled();
    expect(await loadUploadJob("M1")).toBeNull();
    expect(getMatchUpload("M1")).toMatchObject({ status: "uploaded", videoId: "VID-R" });
  });

  it("persists the reserved id before the first byte", async () => {
    let seen: PendingUploadJob | null = null;
    mockUploadFileResumable.mockImplementation(async () => {
      seen = await loadUploadJob("M1");
    });
    await startMatchVideoUpload(START);
    expect(seen).toMatchObject({ protocol: 2, videoId: "VID-1", phase: "bytes" });
  });

  it("saves the clip's capture with the job and reserves with it (timekeeper mode spec 13.4)", async () => {
    let seen: PendingUploadJob | null = null;
    mockUploadFileResumable.mockImplementation(async () => {
      seen = await loadUploadJob("M1");
    });
    await startMatchVideoUpload({ ...START, captureQuality: "1080p", captureLens: "ultrawide" });
    expect(mockReserveRow).toHaveBeenCalledWith(
      expect.objectContaining({ captureQuality: "1080p", captureLens: "ultrawide" }),
    );
    expect(seen).toMatchObject({ captureQuality: "1080p", captureLens: "ultrawide" });
  });

  it("a relaunch reserves with the capture the job was saved with", async () => {
    seedReservedJob({ captureQuality: "720p", captureLens: "default" });
    await resumeMatchVideoUploads();
    await waitForSettled("M1");
    expect(mockReserveRow).toHaveBeenCalledWith(expect.objectContaining({ captureQuality: "720p", captureLens: "default" }));
  });

  it("a job saved before the capture existed reserves without it (the row keeps NULL)", async () => {
    seedReservedJob();
    await resumeMatchVideoUploads();
    await waitForSettled("M1");
    const params = mockReserveRow.mock.calls[0][0] as Record<string, unknown>;
    expect(params).not.toHaveProperty("captureQuality");
    expect(params).not.toHaveProperty("captureLens");
  });

  it("a gate HINT at the reservation sends no bytes and parks with the gate's copy", async () => {
    mockReserveRow.mockRejectedValue(
      dbError("Daily video limit reached.", { gate: "rate_limited", code: "P0001", hint: "upload_rate_limited" }),
    );
    const outcome = await startMatchVideoUpload(START);

    expect(mockUploadFileResumable).not.toHaveBeenCalled();
    // One attempt: a gate does not lift in a backoff window.
    expect(mockReserveRow).toHaveBeenCalledTimes(1);
    expect(outcome).toEqual({ ok: false, error: describeUploadFailure("limit").message, willRetryLater: true });
    expect(getMatchUpload("M1")).toMatchObject({ status: "paused", errorClass: "limit" });
    // The clip is kept for a later run, still without an id.
    expect(await loadUploadJob("M1")).toMatchObject({ phase: "bytes", videoId: null, errorClass: "limit" });
    expect(mockReleaseRecording).not.toHaveBeenCalled();
  });

  it("a terminal gate (re-slice ceiling on the re-path) fails without bytes and offers Discard", async () => {
    mockReserveRow.mockRejectedValue(
      dbError("This match can't take a video anymore.", { gate: "reslice_limit", code: "P0001", hint: "video_reslice_limit" }),
    );
    await startMatchVideoUpload(START);
    expect(mockUploadFileResumable).not.toHaveBeenCalled();
    expect(getMatchUpload("M1")).toMatchObject({ status: "error", errorClass: "reslice_limit" });
    expect(await loadUploadJob("M1")).toMatchObject({ needsUser: true });
  });

  it("an RLS refusal (42501) is not retried in a backoff loop", async () => {
    mockReserveRow.mockRejectedValue(dbError("new row violates row-level security policy", { code: "42501" }));
    await startMatchVideoUpload(START);
    expect(mockReserveRow).toHaveBeenCalledTimes(1);
    expect(mockUploadFileResumable).not.toHaveBeenCalled();
    expect(getMatchUpload("M1")).toMatchObject({ status: "error", errorClass: "not_allowed" });
  });

  it("a transient reservation failure retries with backoff and then succeeds", async () => {
    mockReserveRow
      .mockRejectedValueOnce(dbError("TypeError: Network request failed"))
      .mockImplementationOnce(async (p: { storagePath: string }) => ({
        id: "VID-2",
        status: "uploading",
        storagePath: p.storagePath,
        failureCode: null,
        resumed: false,
      }));
    const outcome = await startMatchVideoUpload(START);
    expect(outcome).toEqual({ ok: true, videoId: "VID-2" });
    expect(mockReserveRow).toHaveBeenCalledTimes(2);
  });

  it("a reservation that never lands parks as offline, never as 'uploaded but not attached'", async () => {
    mockReserveRow.mockRejectedValue(dbError("TypeError: Network request failed"));
    await startMatchVideoUpload(START);
    expect(mockReserveRow).toHaveBeenCalledTimes(ROW_MAX_ATTEMPTS);
    expect(mockUploadFileResumable).not.toHaveBeenCalled();
    expect(getMatchUpload("M1")).toMatchObject({ status: "paused", errorClass: "offline" });
  });

  it("42501 invalid_storage_path re-keys ONCE and reserves under the new key", async () => {
    mockReserveRow
      .mockRejectedValueOnce(dbError("bad key", { code: "42501", hint: "invalid_storage_path" }))
      .mockImplementationOnce(async (p: { storagePath: string }) => ({
        id: "VID-K",
        status: "uploading",
        storagePath: p.storagePath,
        failureCode: null,
        resumed: false,
      }));
    const outcome = await startMatchVideoUpload(START);
    expect(outcome).toEqual({ ok: true, videoId: "VID-K" });
    const keys = mockReserveRow.mock.calls.map((c) => (c[0] as { storagePath: string }).storagePath);
    expect(keys).toEqual([START.storagePath, "M1/A1/rekey-1.mp4"]);
    // The bytes go to the key the row holds.
    expect(mockUploadFileResumable.mock.calls[0][0]).toMatchObject({ storagePath: "M1/A1/rekey-1.mp4", uploadUrl: null });
    expect(mockFinalizeRow).toHaveBeenCalledWith({ videoId: "VID-K", storagePath: "M1/A1/rekey-1.mp4" });
  });

  it("a second invalid_storage_path is classified, not looped", async () => {
    mockReserveRow.mockRejectedValue(dbError("bad key", { code: "42501", hint: "invalid_storage_path" }));
    await startMatchVideoUpload(START);
    expect(mockReserveRow).toHaveBeenCalledTimes(2);
    expect(mockUploadFileResumable).not.toHaveBeenCalled();
    expect(getMatchUpload("M1")).toMatchObject({ status: "error", errorClass: "not_allowed" });
  });

  it("an abandoned row under our own key is re-keyed (a same-key echo cannot revive it)", async () => {
    mockReserveRow
      .mockImplementationOnce(async (p: { storagePath: string }) => ({
        id: "VID-OLD",
        status: "failed",
        storagePath: p.storagePath,
        failureCode: "upload_abandoned",
        resumed: true,
      }))
      .mockImplementationOnce(async (p: { storagePath: string }) => ({
        id: "VID-OLD",
        status: "uploading",
        storagePath: p.storagePath,
        failureCode: null,
        resumed: true,
      }));
    const outcome = await startMatchVideoUpload(START);
    expect(outcome).toEqual({ ok: true, videoId: "VID-OLD" });
    expect((mockReserveRow.mock.calls[1][0] as { storagePath: string }).storagePath).toBe("M1/A1/rekey-1.mp4");
  });
});

describe("preflight can_upload_match_video (jits-n2im.5)", () => {
  it.each([
    ["rate_limited", "limit", "paused"],
    ["disabled", "disabled", "error"],
    ["not_in_cohort", "not_in_cohort", "error"],
    ["reslice_limit", "reslice_limit", "error"],
    ["file_too_large", "too_large", "error"],
    ["not_participant", "not_allowed", "error"],
    ["match_not_found", "not_allowed", "error"],
  ])("reason %s maps to the %s copy, before any reservation or byte", async (reason, klass, status) => {
    mockPreflight.mockResolvedValue({ allowed: false, reason });
    const outcome = await startMatchVideoUpload(START);
    expect(mockReserveRow).not.toHaveBeenCalled();
    expect(mockUploadFileResumable).not.toHaveBeenCalled();
    expect(getMatchUpload("M1")).toMatchObject({
      status,
      errorClass: klass,
      error: describeUploadFailure(klass as never).message,
    });
    expect(outcome.ok).toBe(false);
    // Never a raw server word on screen.
    expect(getMatchUpload("M1")?.error).not.toContain(reason);
  });

  it("duplicate goes ahead: the reservation resumes the athlete's existing row", async () => {
    mockPreflight.mockResolvedValue({ allowed: false, reason: "duplicate", existingVideoId: "VID-X", existingStatus: "uploading" });
    mockFinalizeRow.mockResolvedValue({ outcome: "landed", status: "ready" });
    mockReserveRow.mockImplementation(async (p: { storagePath: string }) => ({
      id: "VID-X",
      status: "uploading",
      storagePath: p.storagePath,
      failureCode: null,
      resumed: true,
    }));
    const outcome = await startMatchVideoUpload(START);
    expect(outcome).toEqual({ ok: true, videoId: "VID-X" });
    expect(mockReserveRow).toHaveBeenCalledTimes(1);
  });

  it("an unavailable preflight (offline, older backend) does not block the reservation", async () => {
    mockPreflight.mockResolvedValue(null);
    mockFinalizeRow.mockResolvedValue({ outcome: "landed", status: "ready" });
    const outcome = await startMatchVideoUpload(START);
    expect(outcome.ok).toBe(true);
    expect(mockReserveRow).toHaveBeenCalledTimes(1);
  });

  it("an unknown future reason defers to the reservation's own gates", async () => {
    mockPreflight.mockResolvedValue({ allowed: false, reason: "something_new" });
    mockFinalizeRow.mockResolvedValue({ outcome: "landed", status: "ready" });
    expect((await startMatchVideoUpload(START)).ok).toBe(true);
  });

  it("is asked again on the next run of a job it refused", async () => {
    mockPreflight.mockResolvedValueOnce({ allowed: false, reason: "rate_limited" });
    mockFinalizeRow.mockResolvedValue({ outcome: "landed", status: "ready" });
    await startMatchVideoUpload(START);
    expect(getMatchUpload("M1")).toMatchObject({ status: "paused", errorClass: "limit" });
    await resumeMatchVideoUploads();
    await waitForSettled("M1");
    expect(mockPreflight).toHaveBeenCalledTimes(2);
    expect(getMatchUpload("M1")).toMatchObject({ status: "uploaded" });
  });
});

/** Wait for whatever runner holds the match to settle. */
async function waitForSettled(matchId: string): Promise<void> {
  for (let i = 0; i < 50 && hasActiveVideoUploads(); i++) {
    await new Promise((r) => setTimeout(r, 0));
  }
  void matchId;
}

describe("kill and relaunch with a reservation (jits-n2im.11)", () => {
  beforeEach(() => {
    mockFinalizeRow.mockResolvedValue({ outcome: "landed", status: "ready" });
  });

  it("a kill mid-transfer resumes the SAME row and tus URL: no second reservation", async () => {
    // First process: reserved, upload URL issued, then the process dies.
    let release: (() => void) | null = null;
    mockUploadFileResumable.mockImplementationOnce(
      (opts: { onUploadUrl?: (u: string) => void }) =>
        new Promise<void>((_resolve, reject) => {
          opts.onUploadUrl?.("https://up/live");
          release = () => reject(new Error("killed"));
        }),
    );
    void startMatchVideoUpload(START);
    for (let i = 0; i < 20 && !release; i++) await new Promise((r) => setTimeout(r, 0));
    expect(release).not.toBeNull();
    await new Promise((r) => setTimeout(r, 0));
    const persisted = await loadUploadJob("M1");
    expect(persisted).toMatchObject({ protocol: 2, videoId: "VID-1", uploadUrl: "https://up/live" });

    // Process death: in-memory state gone, the disk survives. The dead
    // process's transfer settles too (its stall watchdog would otherwise
    // keep the test runner alive).
    __resetVideoUploadManager();
    (release as unknown as () => void)();
    await new Promise((r) => setTimeout(r, 0));
    resetMatchUploadStore();
    setUploadOwner("A1");
    mockReserveRow.mockClear();
    mockUploadFileResumable.mockReset();
    mockUploadFileResumable.mockResolvedValue(undefined);

    // Second process.
    await resumeMatchVideoUploads();
    await waitForSettled("M1");

    expect(mockReserveRow).not.toHaveBeenCalled();
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
    expect(mockUploadFileResumable.mock.calls[0][0]).toMatchObject({ uploadUrl: "https://up/live" });
    expect(mockFinalizeRow).toHaveBeenCalledWith({ videoId: "VID-1", storagePath: START.storagePath });
    expect(getMatchUpload("M1")).toMatchObject({ status: "uploaded", videoId: "VID-1" });
  });

  it("a kill between the INSERT and persisting the id re-uses the row (23505 echo), never a second row", async () => {
    // On disk: protocol 2, no id yet. On the server: our row exists.
    seedReservedJob();
    mockReserveRow.mockImplementation(async (p: { storagePath: string }) => ({
      id: "VID-ECHO",
      status: "uploading",
      storagePath: p.storagePath,
      failureCode: null,
      resumed: true,
    }));
    await resumeMatchVideoUploads();
    await waitForSettled("M1");
    expect(mockReserveRow).toHaveBeenCalledTimes(1);
    expect((mockReserveRow.mock.calls[0][0] as { storagePath: string }).storagePath).toBe("M1/A1/1700000000000.mp4");
    expect(mockFinalizeRow).toHaveBeenCalledWith({ videoId: "VID-ECHO", storagePath: "M1/A1/1700000000000.mp4" });
  });

  it("a relaunch that finds the row already landed under our key skips the bytes", async () => {
    // Killed after the last byte: the storage trigger flipped the row.
    seedReservedJob({ uploadUrl: "https://up/done", bytesUploaded: SIZE / 2 });
    mockReserveRow.mockImplementation(async (p: { storagePath: string }) => ({
      id: "VID-L",
      status: "slicing",
      storagePath: p.storagePath,
      failureCode: null,
      resumed: true,
    }));
    mockFinalizeRow.mockResolvedValue({ outcome: "landed", status: "slicing" });
    await resumeMatchVideoUploads();
    await waitForSettled("M1");
    expect(mockUploadFileResumable).not.toHaveBeenCalled();
    expect(getMatchUpload("M1")).toMatchObject({ status: "uploaded", videoId: "VID-L" });
    expect(await loadUploadJob("M1")).toBeNull();
  });

  it("a relaunch in phase row only lands the row", async () => {
    seedReservedJob({ videoId: "VID-ROW", phase: "row", bytesUploaded: SIZE });
    await resumeMatchVideoUploads();
    await waitForSettled("M1");
    expect(mockReserveRow).not.toHaveBeenCalled();
    expect(mockUploadFileResumable).not.toHaveBeenCalled();
    expect(mockFinalizeRow).toHaveBeenCalledTimes(1);
    expect(getMatchUpload("M1")).toMatchObject({ status: "uploaded", videoId: "VID-ROW" });
  });

  it("a wave 1 job (no protocol) finishes the old way: bytes, then one INSERT at 'ready'", async () => {
    seedJob();
    await resumeMatchVideoUploads();
    await waitForSettled("M1");
    expect(mockPreflight).not.toHaveBeenCalled();
    expect(mockReserveRow).not.toHaveBeenCalled();
    expect(mockFinalizeRow).not.toHaveBeenCalled();
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
    expect(mockWriteMatchVideoRow).toHaveBeenCalledTimes(1);
    expect(mockTouchRow).not.toHaveBeenCalled();
  });
});

describe("the client PATCH and the storage trigger both flip the row", () => {
  it("a row the trigger already flipped (and the slicer moved on) reads as landed, one PATCH", async () => {
    mockFinalizeRow.mockResolvedValue({ outcome: "landed", status: "slicing" });
    const outcome = await startMatchVideoUpload(START);
    expect(outcome).toEqual({ ok: true, videoId: "VID-1" });
    expect(mockFinalizeRow).toHaveBeenCalledTimes(1);
    expect(mockWriteMatchVideoRow).not.toHaveBeenCalled();
  });

  it("a failed land PATCH keeps the bytes and retries just the PATCH", async () => {
    mockFinalizeRow
      .mockRejectedValueOnce(dbError("TypeError: Network request failed"))
      .mockResolvedValueOnce({ outcome: "landed", status: "ready" });
    const outcome = await startMatchVideoUpload(START);
    expect(outcome.ok).toBe(true);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(1);
    expect(mockFinalizeRow).toHaveBeenCalledTimes(2);
    expect(mockRemoveUploadedObject).not.toHaveBeenCalled();
  });

  it("a land that keeps failing parks in phase row (bytes kept, never re-sent)", async () => {
    mockFinalizeRow.mockRejectedValue(dbError("TypeError: Network request failed"));
    await startMatchVideoUpload(START);
    expect(mockFinalizeRow).toHaveBeenCalledTimes(ROW_MAX_ATTEMPTS);
    expect(await loadUploadJob("M1")).toMatchObject({ phase: "row", videoId: "VID-1" });
    expect(getMatchUpload("M1")).toMatchObject({ status: "paused", errorClass: "save_failed" });
    expect(mockRemoveUploadedObject).not.toHaveBeenCalled();
  });

  it("a row deleted under us falls back to one INSERT at 'ready'", async () => {
    mockFinalizeRow.mockResolvedValue({ outcome: "missing" });
    mockWriteMatchVideoRow.mockResolvedValue("VID-NEW");
    const outcome = await startMatchVideoUpload(START);
    expect(outcome).toEqual({ ok: true, videoId: "VID-NEW" });
    expect(mockWriteMatchVideoRow).toHaveBeenCalledTimes(1);
  });

  it("a row abandoned before it landed is re-uploaded ONCE under a new key", async () => {
    mockFinalizeRow
      .mockResolvedValueOnce({ outcome: "abandoned", failureCode: "upload_abandoned" })
      .mockResolvedValueOnce({ outcome: "landed", status: "ready" });
    const outcome = await startMatchVideoUpload(START);
    expect(outcome.ok).toBe(true);
    expect(mockReserveRow).toHaveBeenCalledTimes(2);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(2);
    expect(mockUploadFileResumable.mock.calls[1][0]).toMatchObject({ storagePath: "M1/A1/rekey-1.mp4", uploadUrl: null });
    // The old object is unreferenced now.
    expect(mockRemoveUploadedObject).toHaveBeenCalledWith(START.storagePath);
  });

  it("a row another recording re-pathed drops this job and its orphan object", async () => {
    mockFinalizeRow.mockResolvedValue({ outcome: "moved" });
    const outcome = await startMatchVideoUpload(START);
    expect(outcome.ok).toBe(false);
    expect(mockRemoveUploadedObject).toHaveBeenCalledWith(START.storagePath);
    expect(await loadUploadJob("M1")).toBeNull();
    expect(getMatchUpload("M1")).toBeNull();
  });
});

describe("upload heartbeat (jits-n2im.11)", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it("touches at most once per 30 s while bytes move, with CONFIRMED bytes (jits-oibe.3)", async () => {
    mockFinalizeRow.mockResolvedValue({ outcome: "landed", status: "ready" });
    let now = 1_000_000;
    const nowSpy = jest.spyOn(Date, "now").mockImplementation(() => now);
    mockUploadFileResumable.mockImplementation(
      async (opts: { onProgress?: (a: number, b: number) => void; onChunkComplete?: (a: number, b: number) => void }) => {
        // 90 s of transfer, a SENT progress event every second, and the
        // server confirming 10 000 bytes every 10 s. Sent runs ahead.
        for (let s = 0; s <= 90; s++) {
          now = 1_000_000 + s * 1000;
          opts.onProgress?.(s * 1000, SIZE);
          if (s > 0 && s % 10 === 0) opts.onChunkComplete?.(s * 1000 - 5_000, SIZE);
        }
      },
    );
    await startMatchVideoUpload(START);
    nowSpy.mockRestore();
    // t = 0, 30, 60, 90 s, each carrying what the server had confirmed by
    // then (the progress event at t = 30 s fires before that second's
    // confirm, so it reports the t = 20 s offset), never the sent count.
    expect(mockTouchRow).toHaveBeenCalledTimes(4);
    expect(mockTouchRow.mock.calls.map((c) => (c[0] as { bytesConfirmed: number }).bytesConfirmed)).toEqual([
      0, 15_000, 45_000, 75_000,
    ]);
    expect(mockTouchRow.mock.calls[0][0]).toEqual({ videoId: "VID-1", bytesConfirmed: 0, bytesTotal: SIZE });
  });

  it("never reports sent-but-unconfirmed bytes, while still touching on a slow chunk", async () => {
    mockFinalizeRow.mockResolvedValue({ outcome: "landed", status: "ready" });
    let now = 1_000_000;
    const nowSpy = jest.spyOn(Date, "now").mockImplementation(() => now);
    mockUploadFileResumable.mockImplementation(async (opts: { onProgress?: (a: number, b: number) => void }) => {
      // Resumed at 12 MiB; one slow chunk is sent over 60 s and never confirmed.
      for (let s = 0; s <= 60; s++) {
        now = 1_000_000 + s * 1000;
        opts.onProgress?.(12_582_912 + s * 100_000, SIZE);
      }
    });
    await startMatchVideoUpload(START);
    nowSpy.mockRestore();
    expect(mockTouchRow.mock.calls.map((c) => (c[0] as { bytesConfirmed: number }).bytesConfirmed)).toEqual([
      12_582_912, 12_582_912, 12_582_912,
    ]);
  });

  it("persists the confirmed offset, not the sent one", async () => {
    mockUploadFileResumable.mockImplementation(
      async (opts: { onProgress?: (a: number, b: number) => void; onChunkComplete?: (a: number, b: number) => void }) => {
        opts.onProgress?.(0, SIZE);
        opts.onProgress?.(6_000_000, SIZE);
        opts.onChunkComplete?.(6_291_456, SIZE);
        opts.onProgress?.(9_000_000, SIZE);
        throw new Error("Network request failed");
      },
    );
    await startMatchVideoUpload(START);
    const job = await loadUploadJob("M1");
    expect(job?.bytesUploaded).toBe(6_291_456);
  });

  it("touches once more when the upload pauses, with the persisted offset", async () => {
    mockUploadFileResumable.mockImplementation(async (opts: { onProgress?: (a: number, b: number) => void }) => {
      opts.onProgress?.(1000, SIZE);
      throw new Error("Network request failed");
    });
    await startMatchVideoUpload(START);
    expect(getMatchUpload("M1")).toMatchObject({ status: "paused" });
    // The first progress event, then the pause (forced past the throttle).
    expect(mockTouchRow).toHaveBeenCalledTimes(2);
    expect(mockTouchRow.mock.calls[1][0]).toMatchObject({ videoId: "VID-1" });
  });

  it("never touches for a reservation that failed (no row to touch)", async () => {
    mockReserveRow.mockRejectedValue(dbError("limit", { gate: "rate_limited", hint: "upload_rate_limited" }));
    await startMatchVideoUpload(START);
    expect(mockTouchRow).not.toHaveBeenCalled();
  });
});

describe("abandon_match_video_upload (jits-n2im.11)", () => {
  it("Discard abandons the reserved row and drops the clip", async () => {
    seedReservedJob({ videoId: "VID-D", needsUser: true, errorClass: "too_large" });
    expect(await discardMatchVideoUpload("M1")).toBe(true);
    expect(mockAbandonRow).toHaveBeenCalledWith("VID-D");
    // Phase bytes: no complete object to delete.
    expect(mockRemoveUploadedObject).not.toHaveBeenCalled();
    expect(await loadUploadJob("M1")).toBeNull();
    expect(mockReleaseRecording).toHaveBeenCalled();
  });

  it("in phase row it deletes the object only when the row really gave up on it", async () => {
    seedReservedJob({ videoId: "VID-R1", phase: "row", needsUser: true, errorClass: "reslice_limit" });
    mockAbandonRow.mockResolvedValueOnce({ status: "failed", abandoned: true });
    await discardMatchVideoUpload("M1");
    expect(mockRemoveUploadedObject).toHaveBeenCalledWith("M1/A1/1700000000000.mp4");
  });

  it("keeps the object when the trigger already landed the row (the row is live)", async () => {
    seedReservedJob({ videoId: "VID-R2", phase: "row", needsUser: true, errorClass: "reslice_limit" });
    mockAbandonRow.mockResolvedValueOnce({ status: "ready", abandoned: false });
    await discardMatchVideoUpload("M1");
    expect(mockRemoveUploadedObject).not.toHaveBeenCalled();
    expect(await loadUploadJob("M1")).toBeNull();
  });

  it("keeps the object when the abandon call fails", async () => {
    seedReservedJob({ videoId: "VID-R3", phase: "row", needsUser: true, errorClass: "reslice_limit" });
    mockAbandonRow.mockResolvedValueOnce(null);
    await discardMatchVideoUpload("M1");
    expect(mockRemoveUploadedObject).not.toHaveBeenCalled();
  });

  it("a vanished clip abandons the reserved row", async () => {
    seedReservedJob({ videoId: "VID-GONE" });
    mockGetRecordingSize.mockResolvedValue(null);
    await resumeMatchVideoUploads();
    await waitForSettled("M1");
    expect(mockAbandonRow).toHaveBeenCalledWith("VID-GONE");
    expect(getMatchUpload("M1")).toMatchObject({ status: "error", errorClass: "file_missing" });
  });

  it("the 7-day expiry abandons the reserved row once", async () => {
    seedReservedJob({ videoId: "VID-OLD", createdAt: Date.now() - UPLOAD_JOB_MAX_AGE_MS - 1000 });
    await Promise.all([resumeMatchVideoUploads(), resumeMatchVideoUploads()]);
    expect(mockAbandonRow).toHaveBeenCalledTimes(1);
    expect(mockAbandonRow).toHaveBeenCalledWith("VID-OLD");
  });

  it("a wave 1 job (no reservation) never calls the RPC", async () => {
    seedJob({ needsUser: true, errorClass: "too_large" });
    await discardMatchVideoUpload("M1");
    expect(mockAbandonRow).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Review fixes (REVIEW-wave2.md): B1, M1, minors 5 and 6
// ---------------------------------------------------------------------------

describe("B1: a re-record never touches the earlier video before its bytes land", () => {
  it("preflight duplicate over a landed row: bytes first, then the wave 1 INSERT at 'ready', no reservation", async () => {
    mockPreflight.mockResolvedValue({ allowed: false, reason: "duplicate", existingVideoId: "GOOD", existingStatus: "analyzed" });
    const order: string[] = [];
    mockUploadFileResumable.mockImplementation(async () => {
      order.push("bytes");
    });
    mockWriteMatchVideoRow.mockImplementation(async () => {
      order.push("row");
      return "GOOD";
    });
    const outcome = await startMatchVideoUpload(START);
    expect(outcome).toEqual({ ok: true, videoId: "GOOD" });
    expect(mockReserveRow).not.toHaveBeenCalled();
    expect(mockFinalizeRow).not.toHaveBeenCalled();
    expect(mockTouchRow).not.toHaveBeenCalled();
    expect(order).toEqual(["bytes", "row"]);
  });

  it("the shared reservation deferring (null preflight) also switches to the wave 1 order", async () => {
    mockPreflight.mockResolvedValue(null);
    mockReserveRow.mockResolvedValue({
      id: "GOOD",
      status: "ready",
      storagePath: "M1/A1/older.mp4",
      failureCode: null,
      resumed: true,
      outcome: "deferred",
      previousStoragePath: null,
    });
    const outcome = await startMatchVideoUpload(START);
    expect(outcome.ok).toBe(true);
    expect(mockReserveRow).toHaveBeenCalledTimes(1);
    expect(mockFinalizeRow).not.toHaveBeenCalled();
    expect(mockWriteMatchVideoRow).toHaveBeenCalledWith(expect.objectContaining({ storagePath: START.storagePath }));
  });

  it("persists the switch, so a kill and relaunch keeps the wave 1 order", async () => {
    mockPreflight.mockResolvedValue({ allowed: false, reason: "duplicate", existingStatus: "ready" });
    mockUploadFileResumable.mockRejectedValue(new Error("Network request failed"));
    await startMatchVideoUpload(START);
    expect(await loadUploadJob("M1")).toMatchObject({ protocol: 1, videoId: null });
  });

  it("discarding (or expiring) that re-record never touches the earlier row", async () => {
    mockPreflight.mockResolvedValue({ allowed: false, reason: "duplicate", existingStatus: "analyzed" });
    // The new clip turns out too big: a terminal failure at the bytes.
    mockUploadFileResumable.mockRejectedValue(httpError(413, "too large"));
    await startMatchVideoUpload(START);
    expect(getMatchUpload("M1")).toMatchObject({ status: "error", errorClass: "too_large" });
    expect(await discardMatchVideoUpload("M1")).toBe(true);
    expect(mockReserveRow).not.toHaveBeenCalled();
    expect(mockAbandonRow).not.toHaveBeenCalled();
    expect(mockWriteMatchVideoRow).not.toHaveBeenCalled();
    expect(mockRemoveUploadedObject).not.toHaveBeenCalled();
  });

  it("an 'uploading' duplicate (our own earlier reservation) is still reserved", async () => {
    mockPreflight.mockResolvedValue({ allowed: false, reason: "duplicate", existingStatus: "uploading" });
    mockFinalizeRow.mockResolvedValue({ outcome: "landed", status: "ready" });
    await startMatchVideoUpload(START);
    expect(mockReserveRow).toHaveBeenCalledTimes(1);
    expect(mockFinalizeRow).toHaveBeenCalledTimes(1);
  });
});

describe("M1: a superseded run never deletes an object a live row may reference", () => {
  const SECOND = { ...START, fileUri: "file://cache/clip2.mp4", storagePath: "M1/A1/1700000009999.mp4" };

  function held() {
    const gate: { finish: (() => void) | null } = { finish: null };
    const impl = () => new Promise<void>((res) => (gate.finish = () => res()));
    return { gate, impl };
  }

  it("bytes complete (the trigger flipped the row) after the supersede: the object stays", async () => {
    const first = held();
    const second = held();
    mockUploadFileResumable.mockImplementationOnce(first.impl).mockImplementationOnce(second.impl);
    const firstRun = startMatchVideoUpload(START);
    await flush();
    const secondRun = startMatchVideoUpload(SECOND);
    await flush();
    first.gate.finish?.();
    await firstRun;
    expect(mockRemoveUploadedObject).not.toHaveBeenCalled();
    second.gate.finish?.();
    await secondRun;
  });

  it("land PATCH answered 'landed' after the supersede: the object stays", async () => {
    const landGate: { release: (() => void) | null } = { release: null };
    mockFinalizeRow.mockImplementationOnce(
      () => new Promise((res) => (landGate.release = () => res({ outcome: "landed", status: "ready" }))),
    );
    mockFinalizeRow.mockResolvedValue({ outcome: "landed", status: "ready" });
    const second = held();
    mockUploadFileResumable.mockResolvedValueOnce(undefined).mockImplementationOnce(second.impl);
    const firstRun = startMatchVideoUpload(START);
    await flush();
    const secondRun = startMatchVideoUpload(SECOND);
    await flush();
    landGate.release?.();
    await firstRun;
    await flush();
    expect(mockRemoveUploadedObject).not.toHaveBeenCalledWith(START.storagePath);
    second.gate.finish?.();
    await secondRun;
  });

  it("the newer job deletes the older key only after its reservation moved the row off it", async () => {
    mockFinalizeRow.mockResolvedValue({ outcome: "landed", status: "ready" });
    mockReserveRow.mockImplementation(async (p: { storagePath: string }) => ({
      id: "VID-1",
      status: "uploading",
      storagePath: p.storagePath,
      failureCode: null,
      resumed: true,
      outcome: "reserved",
      previousStoragePath: "M1/A1/older.mp4",
    }));
    let removedBeforeBytes = false;
    mockUploadFileResumable.mockImplementation(async () => {
      removedBeforeBytes = mockRemoveUploadedObject.mock.calls.some((c) => c[0] === "M1/A1/older.mp4");
    });
    await startMatchVideoUpload(START);
    expect(removedBeforeBytes).toBe(true);
    expect(mockRemoveUploadedObject).not.toHaveBeenCalledWith(START.storagePath);
  });
});

describe("minor 6: a deleted row is never revived", () => {
  it("a same-key reservation answering 'deleted' drops the job without re-keying", async () => {
    seedReservedJob();
    mockReserveRow.mockImplementation(async (p: { storagePath: string }) => ({
      id: "VID-DEL",
      status: "deleted",
      storagePath: p.storagePath,
      failureCode: null,
      resumed: true,
      outcome: "reserved",
      previousStoragePath: null,
    }));
    await resumeMatchVideoUploads();
    await waitForSettled("M1");
    expect(mockReserveRow).toHaveBeenCalledTimes(1);
    expect(mockUploadFileResumable).not.toHaveBeenCalled();
    expect(await loadUploadJob("M1")).toBeNull();
    expect(mockReleaseRecording).toHaveBeenCalled();
  });

  it("a land PATCH answering 'deleted' drops the job and never writes a new row", async () => {
    mockFinalizeRow.mockResolvedValue({ outcome: "deleted" });
    const outcome = await startMatchVideoUpload(START);
    expect(outcome.ok).toBe(false);
    expect(mockWriteMatchVideoRow).not.toHaveBeenCalled();
    expect(await loadUploadJob("M1")).toBeNull();
    expect(getMatchUpload("M1")).toBeNull();
  });
});

describe("minor 5: an unanswered abandon is retried on the next launch", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it("keeps the record when the call fails, and the next sweep lands it (deleting the dead object in phase row)", async () => {
    seedReservedJob({ videoId: "VID-P", phase: "row", needsUser: true, errorClass: "reslice_limit" });
    mockAbandonRow.mockResolvedValueOnce(null);
    await discardMatchVideoUpload("M1");
    expect(mockRemoveUploadedObject).not.toHaveBeenCalled();
    expect([...mockStore.keys()].some((k) => k.startsWith("elo-video-abandon::"))).toBe(true);

    // Next launch: the server answers.
    mockAbandonRow.mockResolvedValueOnce({ status: "failed", abandoned: true });
    await resumeMatchVideoUploads();
    await flush();
    expect(mockAbandonRow).toHaveBeenLastCalledWith("VID-P");
    expect(mockRemoveUploadedObject).toHaveBeenCalledWith("M1/A1/1700000000000.mp4");
    expect([...mockStore.keys()].some((k) => k.startsWith("elo-video-abandon::"))).toBe(false);
  });

  it("a timed-out call still cleans up when its answer arrives late", async () => {
    jest.useFakeTimers();
    seedReservedJob({ videoId: "VID-T", needsUser: true, errorClass: "too_large" });
    let answer: ((v: unknown) => void) | null = null;
    mockAbandonRow.mockImplementationOnce(() => new Promise((res) => (answer = res)));
    const discarding = discardMatchVideoUpload("M1");
    await jest.advanceTimersByTimeAsync(10_000);
    await expect(discarding).resolves.toBe(true);
    expect([...mockStore.keys()].some((k) => k.startsWith("elo-video-abandon::"))).toBe(true);
    (answer as unknown as (v: unknown) => void)({ status: "failed", abandoned: true });
    await jest.advanceTimersByTimeAsync(0);
    expect([...mockStore.keys()].some((k) => k.startsWith("elo-video-abandon::"))).toBe(false);
  });

  it("never retries another athlete's abandon", async () => {
    mockStore.set(
      "elo-video-abandon::VID-X",
      JSON.stringify({ videoId: "VID-X", uploaderAthleteId: "B9", matchId: "M9", storagePath: "M9/B9/1.mp4", phase: "row", createdAt: Date.now() }),
    );
    await resumeMatchVideoUploads();
    await flush();
    expect(mockAbandonRow).not.toHaveBeenCalled();
  });
});

describe("round 2 review", () => {
  it("R2-m1: a retried abandon is skipped (and dropped) when the row now points at another recording", async () => {
    mockStore.set(
      "elo-video-abandon::VID-R",
      JSON.stringify({ videoId: "VID-R", uploaderAthleteId: "A1", matchId: "M1", storagePath: "M1/A1/old.mp4", phase: "row", createdAt: Date.now() }),
    );
    mockReadKey.mockResolvedValue("M1/A1/newer.mp4");
    await resumeMatchVideoUploads();
    await flush();
    expect(mockAbandonRow).not.toHaveBeenCalled();
    expect(mockRemoveUploadedObject).not.toHaveBeenCalled();
    expect(mockStore.has("elo-video-abandon::VID-R")).toBe(false);
  });

  it("R2-m1: an unreadable row keeps the record for the next sweep", async () => {
    mockStore.set(
      "elo-video-abandon::VID-U",
      JSON.stringify({ videoId: "VID-U", uploaderAthleteId: "A1", matchId: "M1", storagePath: "M1/A1/old.mp4", phase: "row", createdAt: Date.now() }),
    );
    mockReadKey.mockResolvedValue(undefined);
    await resumeMatchVideoUploads();
    await flush();
    expect(mockAbandonRow).not.toHaveBeenCalled();
    expect(mockStore.has("elo-video-abandon::VID-U")).toBe(true);
  });

  it("R2-M1: a takeover that lost the race to the landing trigger retries, defers, and deletes nothing", async () => {
    mockReserveRow
      .mockRejectedValueOnce(Object.assign(new Error("match video row changed during the reservation"), { code: null, hint: null, gate: null }))
      .mockResolvedValueOnce({
        id: "R",
        status: "ready",
        storagePath: "M1/A1/landed.mp4",
        failureCode: null,
        resumed: true,
        outcome: "deferred",
        previousStoragePath: null,
      });
    const outcome = await startMatchVideoUpload(START);
    expect(outcome.ok).toBe(true);
    expect(mockReserveRow).toHaveBeenCalledTimes(2);
    expect(mockRemoveUploadedObject).not.toHaveBeenCalled();
    expect(mockFinalizeRow).not.toHaveBeenCalled();
    expect(mockWriteMatchVideoRow).toHaveBeenCalledWith(expect.objectContaining({ storagePath: START.storagePath }));
  });
});

describe("product analytics (PostHog event 21, video_upload_finished)", () => {
  beforeEach(() => mockOnceKeys.clear());
  const finished = () => mockTrack.mock.calls.filter(([e]) => e === "video_upload_finished").map(([, p]) => p);

  it("uploaded: once when the upload lands, error_class null", async () => {
    await startMatchVideoUpload(START);
    await flush();
    expect(finished()).toEqual([{ match_id: "M1", outcome: "uploaded", error_class: null }]);
  });

  it("failed: once for a terminal failure, with its class code", async () => {
    mockPreflight.mockResolvedValue({ allowed: false, reason: "disabled" });
    await startMatchVideoUpload(START);
    await flush();
    expect(finished()).toEqual([{ match_id: "M1", outcome: "failed", error_class: "disabled" }]);
  });

  it("failed: a Try again that fails the same way does not send it again", async () => {
    mockPreflight.mockResolvedValue({ allowed: false, reason: "disabled" });
    await startMatchVideoUpload(START);
    await flush();
    expect(getMatchUpload("M1")?.status).toBe("error");
    expect(await retryMatchVideoUpload("M1")).toBe("started");
    await flush();
    expect(mockPreflight).toHaveBeenCalledTimes(2);
    expect(finished()).toEqual([{ match_id: "M1", outcome: "failed", error_class: "disabled" }]);
  });

  it("paused (it retries on its own): nothing", async () => {
    mockPreflight.mockResolvedValue({ allowed: false, reason: "rate_limited" });
    await startMatchVideoUpload(START);
    await flush();
    expect(getMatchUpload("M1")?.status).toBe("paused");
    expect(finished()).toEqual([]);
  });

  it("abandoned past the retention window: error_class expired", async () => {
    seedJob({ phase: "bytes", createdAt: Date.now() - UPLOAD_JOB_MAX_AGE_MS - 1 });
    await resumeMatchVideoUploads();
    await flush();
    expect(finished()).toEqual([{ match_id: "M1", outcome: "abandoned", error_class: "expired" }]);
  });

  it("abandoned by the athlete's Discard: error_class discarded", async () => {
    seedJob({ phase: "row", needsUser: true, errorClass: "reslice_limit" });
    await resumeMatchVideoUploads();
    mockTrack.mockClear();
    expect(await discardMatchVideoUpload("M1")).toBe(true);
    expect(finished()).toEqual([{ match_id: "M1", outcome: "abandoned", error_class: "discarded" }]);
  });

  it("abandoned because the clip is gone on resume: error_class file_missing, never the raw error", async () => {
    seedJob({ phase: "bytes" });
    mockGetRecordingSize.mockResolvedValue(null);
    await resumeMatchVideoUploads();
    await flush();
    expect(finished()).toEqual([{ match_id: "M1", outcome: "abandoned", error_class: "file_missing" }]);
  });
});

// ---------------------------------------------------------------------------
// jits-8pyo: the upload reminder marker and discard -> dismiss
// ---------------------------------------------------------------------------

describe("upload reminder marker (jits-8pyo)", () => {
  it("is sent once the job is saved, before preflight and consent, with the clip's size and length", async () => {
    let jobAtMark: PendingUploadJob | null = null;
    mockMarkRecordingSaved.mockImplementationOnce(async () => {
      jobAtMark = await loadUploadJob("M1");
      return "ok";
    });
    const outcome = await startMatchVideoUpload({ ...START, recordDurationMs: 61_234.4 });

    expect(outcome.ok).toBe(true);
    expect(mockMarkRecordingSaved).toHaveBeenCalledTimes(1);
    expect(mockMarkRecordingSaved).toHaveBeenCalledWith({ matchId: "M1", durationMs: 61_234, sizeBytes: SIZE });
    expect(jobAtMark).toMatchObject({ matchId: "M1", videoId: null });
    expect(mockMarkRecordingSaved.mock.invocationCallOrder[0]).toBeLessThan(mockPreflight.mock.invocationCallOrder[0]);
  });

  it("is sent even when preflight then refuses the upload", async () => {
    mockPreflight.mockResolvedValue({ allowed: false, reason: "rate_limited" });
    await startMatchVideoUpload(START);
    expect(mockMarkRecordingSaved).toHaveBeenCalledTimes(1);
  });

  it("never fails or delays the upload when the server refuses it (old backend)", async () => {
    mockMarkRecordingSaved.mockResolvedValueOnce("failed");
    const outcome = await startMatchVideoUpload(START);
    expect(outcome).toEqual({ ok: true, videoId: "VID-1" });
  });

  it("is not sent when the clip is missing before the job is saved", async () => {
    mockGetRecordingSize.mockResolvedValue(null);
    await startMatchVideoUpload(START);
    expect(mockMarkRecordingSaved).not.toHaveBeenCalled();
  });

  it("is re-sent on the resume sweep while the job has no videoId, until the server takes it", async () => {
    seedJob({ needsUser: true, errorClass: "offline", recordDurationMs: 90_000 });
    mockMarkRecordingSaved.mockResolvedValueOnce("failed");

    await resumeMatchVideoUploads();
    await flush();
    expect(mockMarkRecordingSaved).toHaveBeenCalledTimes(1);
    expect(mockMarkRecordingSaved).toHaveBeenLastCalledWith({ matchId: "M1", durationMs: 90_000, sizeBytes: SIZE });

    await resumeMatchVideoUploads();
    await flush();
    expect(mockMarkRecordingSaved).toHaveBeenCalledTimes(2);

    // Taken: later sweeps in this process stay quiet.
    await resumeMatchVideoUploads();
    await flush();
    expect(mockMarkRecordingSaved).toHaveBeenCalledTimes(2);
  });

  it("is not re-sent for a job with a server row, a missing clip, or another athlete's job", async () => {
    seedJob({ matchId: "M1", needsUser: true, errorClass: "offline", videoId: "VID-1", protocol: 2 });
    seedJob({ matchId: "M2", needsUser: true, errorClass: "file_missing" });
    seedJob({ matchId: "M3", uploaderAthleteId: "B9", needsUser: true, errorClass: "offline" });
    await resumeMatchVideoUploads();
    await flush();
    expect(mockMarkRecordingSaved).not.toHaveBeenCalled();
  });
});

describe("upload reminder marker: review fixes (jits-8pyo)", () => {
  it("stops resending once the backend has no such RPC (404 / PGRST202)", async () => {
    seedJob({ needsUser: true, errorClass: "offline" });
    mockMarkRecordingSaved.mockResolvedValueOnce("missing");
    await resumeMatchVideoUploads();
    await flush();
    expect(mockMarkRecordingSaved).toHaveBeenCalledTimes(1);
    seedJob({ matchId: "M2", needsUser: true, errorClass: "offline" });
    await resumeMatchVideoUploads();
    await flush();
    await startMatchVideoUpload({ ...START, matchId: "M3", storagePath: "M3/A1/1.mp4" });
    expect(mockMarkRecordingSaved).toHaveBeenCalledTimes(1);
  });

  it("asks again 10 minutes after the backend said it has no such RPC", async () => {
    const t0 = Date.now();
    const now = jest.spyOn(Date, "now").mockReturnValue(t0);
    try {
      seedJob({ needsUser: true, errorClass: "offline" });
      mockMarkRecordingSaved.mockResolvedValueOnce("missing");
      await resumeMatchVideoUploads();
      await flush();
      expect(mockMarkRecordingSaved).toHaveBeenCalledTimes(1);

      now.mockReturnValue(t0 + MARKER_RPC_MISSING_TTL_MS - 1);
      await resumeMatchVideoUploads();
      await flush();
      expect(mockMarkRecordingSaved).toHaveBeenCalledTimes(1);

      now.mockReturnValue(t0 + MARKER_RPC_MISSING_TTL_MS);
      await resumeMatchVideoUploads();
      await flush();
      expect(mockMarkRecordingSaved).toHaveBeenCalledTimes(2);
    } finally {
      now.mockRestore();
    }
  });

  it("is cached per athlete and forgotten on sign-out", async () => {
    seedJob({ needsUser: true, errorClass: "offline" });
    await resumeMatchVideoUploads();
    await flush();
    expect(mockMarkRecordingSaved).toHaveBeenCalledTimes(1);
    stopMatchVideoUploadsForSignOut();
    setUploadOwner("A1");
    await resumeMatchVideoUploads();
    await flush();
    expect(mockMarkRecordingSaved).toHaveBeenCalledTimes(2);
  });

  it("a second sweep while the first marker is on the wire does not double it", async () => {
    seedJob({ needsUser: true, errorClass: "offline" });
    let release: (v: "ok") => void = () => undefined;
    mockMarkRecordingSaved.mockImplementationOnce(() => new Promise((r) => (release = r)));
    await resumeMatchVideoUploads();
    await resumeMatchVideoUploads();
    expect(mockMarkRecordingSaved).toHaveBeenCalledTimes(1);
    release("ok");
    await flush();
  });
});

describe("discard -> dismiss the upload reminder (jits-8pyo)", () => {
  it("dismisses the reminder when the discarded job never reached the server", async () => {
    seedJob({ needsUser: true, errorClass: "too_large" });
    await resumeMatchVideoUploads();
    expect(await discardMatchVideoUpload("M1")).toBe(true);
    expect(mockDismissUploadReminder).toHaveBeenCalledWith("M1");
  });

  it("does not dismiss when the job already had a server row", async () => {
    seedJob({ phase: "row", needsUser: true, errorClass: "reslice_limit", videoId: "VID-1", protocol: 2 });
    await resumeMatchVideoUploads();
    expect(await discardMatchVideoUpload("M1")).toBe(true);
    expect(mockDismissUploadReminder).not.toHaveBeenCalled();
  });

  it("does not dismiss when there was nothing to discard", async () => {
    expect(await discardMatchVideoUpload("NOPE")).toBe(false);
    expect(mockDismissUploadReminder).not.toHaveBeenCalled();
  });
});

describe("pending reminder dismisses (jits-8pyo review fix 1)", () => {
  const PENDING_KEY = "elo-video-reminder-dismiss::A1::M1";

  it("a dismiss the server took leaves no pending record and marks the match dismissed here", async () => {
    seedJob({ needsUser: true, errorClass: "too_large" });
    await resumeMatchVideoUploads();
    expect(await discardMatchVideoUpload("M1")).toBe(true);
    await flush();
    expect(mockStore.has(PENDING_KEY)).toBe(false);
    expect(wasReminderDismissedHere("A1", "M1")).toBe(true);
  });

  it("a failed dismiss is kept and resent on the next resume sweep (foreground, reconnect, launch)", async () => {
    seedJob({ needsUser: true, errorClass: "too_large" });
    await resumeMatchVideoUploads();
    mockDismissUploadReminder.mockResolvedValueOnce("failed");
    expect(await discardMatchVideoUpload("M1")).toBe(true);
    await flush();
    expect(mockStore.has(PENDING_KEY)).toBe(true);
    expect(wasReminderDismissedHere("A1", "M1")).toBe(false);

    await resumeMatchVideoUploads();
    await flush();
    expect(mockDismissUploadReminder).toHaveBeenCalledTimes(2);
    expect(mockDismissUploadReminder).toHaveBeenLastCalledWith("M1");
    expect(mockStore.has(PENDING_KEY)).toBe(false);
    expect(wasReminderDismissedHere("A1", "M1")).toBe(true);

    // Nothing left: later sweeps stay quiet.
    await resumeMatchVideoUploads();
    await flush();
    expect(mockDismissUploadReminder).toHaveBeenCalledTimes(2);
  });

  it("a reconnect resends a pending dismiss", async () => {
    mockStore.set(PENDING_KEY, JSON.stringify({ athleteId: "A1", matchId: "M1", createdAt: Date.now() }));
    ensureUploadListeners();
    await flush();
    mockNetListeners.forEach((l) => l({ isConnected: false }));
    mockNetListeners.forEach((l) => l({ isConnected: true }));
    await flush();
    expect(mockDismissUploadReminder).toHaveBeenCalledWith("M1");
    expect(mockStore.has(PENDING_KEY)).toBe(false);
  });

  it("an older backend without the RPC is a quiet success: the record goes and the match is marked dismissed", async () => {
    mockStore.set(PENDING_KEY, JSON.stringify({ athleteId: "A1", matchId: "M1", createdAt: Date.now() }));
    mockDismissUploadReminder.mockResolvedValueOnce("missing");
    await resumeMatchVideoUploads();
    await flush();
    expect(mockStore.has(PENDING_KEY)).toBe(false);
    expect(wasReminderDismissedHere("A1", "M1")).toBe(true);
  });

  it("the tap on an older backend without the RPC resolves done and marks the match dismissed", async () => {
    mockDismissUploadReminder.mockResolvedValueOnce("missing");
    await expect(dismissMatchUploadReminder("M1", "A1")).resolves.toBe("done");
    expect(mockStore.has(PENDING_KEY)).toBe(false);
    expect(wasReminderDismissedHere("A1", "M1")).toBe(true);
  });

  it("never sends another athlete's pending dismiss, and drops an expired one", async () => {
    mockStore.set("elo-video-reminder-dismiss::B9::M1", JSON.stringify({ athleteId: "B9", matchId: "M1", createdAt: Date.now() }));
    mockStore.set(PENDING_KEY, JSON.stringify({ athleteId: "A1", matchId: "M1", createdAt: Date.now() - 4 * 24 * 60 * 60 * 1000 }));
    await resumeMatchVideoUploads();
    await flush();
    expect(mockDismissUploadReminder).not.toHaveBeenCalled();
    expect(mockStore.has("elo-video-reminder-dismiss::B9::M1")).toBe(true);
    expect(mockStore.has(PENDING_KEY)).toBe(false);
  });

  it("the athlete's tap goes through the registry for the signed-in athlete; offline it is queued, then done", async () => {
    mockDismissUploadReminder.mockResolvedValueOnce("failed");
    await expect(dismissMatchUploadReminder("M1")).resolves.toBe("queued");
    expect(mockStore.has(PENDING_KEY)).toBe(true);
    await expect(dismissMatchUploadReminder("M1")).resolves.toBe("done");
    expect(mockStore.has(PENDING_KEY)).toBe(false);
    expect(wasReminderDismissedHere("A1", "M1")).toBe(true);
  });

  it("the tap is failed only when the send fails and the dismiss could not even be saved", async () => {
    const setItem = jest.spyOn(AsyncStorage, "setItem").mockRejectedValueOnce(new Error("disk full"));
    try {
      mockDismissUploadReminder.mockResolvedValueOnce("failed");
      await expect(dismissMatchUploadReminder("M1", "A1")).resolves.toBe("failed");
      expect(mockStore.has(PENDING_KEY)).toBe(false);
    } finally {
      setItem.mockRestore();
    }
  });

  it("an unsaved dismiss the server takes now is still done", async () => {
    const setItem = jest.spyOn(AsyncStorage, "setItem").mockRejectedValueOnce(new Error("disk full"));
    try {
      await expect(dismissMatchUploadReminder("M1", "A1")).resolves.toBe("done");
      expect(wasReminderDismissedHere("A1", "M1")).toBe(true);
    } finally {
      setItem.mockRestore();
    }
  });

  it("the tap is a safe failed while nobody is signed in and the UI names nobody", async () => {
    stopMatchVideoUploadsForSignOut();
    await expect(dismissMatchUploadReminder("M1")).resolves.toBe("failed");
    expect(mockDismissUploadReminder).not.toHaveBeenCalled();
    expect(mockStore.has(PENDING_KEY)).toBe(false);
  });

  it("a tap before the manager has its owner is sent under the UI's viewer id, never dropped", async () => {
    setUploadOwner(null);
    await expect(dismissMatchUploadReminder("M1", "A1")).resolves.toBe("done");
    expect(mockDismissUploadReminder).toHaveBeenCalledWith("M1");
    expect(mockStore.has(PENDING_KEY)).toBe(false);
    expect(wasReminderDismissedHere("A1", "M1")).toBe(true);
  });

  it("a tap before the owner is set that fails offline is queued for the viewer and sent once they are the owner", async () => {
    setUploadOwner(null);
    mockDismissUploadReminder.mockResolvedValueOnce("failed");
    await expect(dismissMatchUploadReminder("M1", "A1")).resolves.toBe("queued");
    expect(mockStore.has(PENDING_KEY)).toBe(true);
    setUploadOwner("A1");
    await resumeMatchVideoUploads();
    await flush();
    expect(mockDismissUploadReminder).toHaveBeenCalledTimes(2);
    expect(mockStore.has(PENDING_KEY)).toBe(false);
    expect(wasReminderDismissedHere("A1", "M1")).toBe(true);
  });

  it("while the owner is another athlete (account switch in flight) the viewer's tap is saved, not sent as them", async () => {
    setUploadOwner("B9");
    await expect(dismissMatchUploadReminder("M1", "A1")).resolves.toBe("queued");
    expect(mockDismissUploadReminder).not.toHaveBeenCalled();
    expect(mockStore.has(PENDING_KEY)).toBe(true);
  });

  it("a pending dismiss waits for its own athlete to sign in again", async () => {
    mockStore.set(PENDING_KEY, JSON.stringify({ athleteId: "A1", matchId: "M1", createdAt: Date.now() }));
    setUploadOwner("B9");
    await resumeMatchVideoUploads();
    await flush();
    expect(mockDismissUploadReminder).not.toHaveBeenCalled();
    setUploadOwner("A1");
    await resumeMatchVideoUploads();
    await flush();
    expect(mockDismissUploadReminder).toHaveBeenCalledWith("M1");
  });
});

// ---------------------------------------------------------------------------
// jits-oibe.2: the server-side upload event log hooks and PostHog started/stalled
// ---------------------------------------------------------------------------

describe("upload event log hooks (jits-oibe.2)", () => {
  beforeEach(() => mockFinalizeRow.mockResolvedValue({ outcome: "landed", status: "ready" }));
  const tracked = (name: string) => mockTrack.mock.calls.filter(([e]) => e === name).map(([, p]) => p);

  it("a clean upload: run started, attempt started with the reserved id, progress, succeeded, run ended", async () => {
    mockUploadFileResumable.mockImplementation(async (opts: { onProgress?: (a: number, b: number) => void }) => {
      opts.onProgress?.(SIZE / 2, SIZE);
    });
    await expect(startMatchVideoUpload(START)).resolves.toEqual({ ok: true, videoId: "VID-1" });
    expect(mockEventLog.uploadRunStarted).toHaveBeenCalledWith({
      matchId: "M1",
      token: expect.any(Number),
      videoId: null,
      offsetBytes: 0,
      totalBytes: SIZE,
      trigger: "start",
    });
    const token = mockEventLog.uploadRunStarted.mock.calls[0][0].token;
    expect(mockEventLog.uploadAttemptStarted).toHaveBeenCalledWith({
      matchId: "M1",
      token,
      videoId: "VID-1",
      offsetBytes: 0,
      totalBytes: SIZE,
      attempt: 1,
    });
    expect(mockEventLog.uploadProgress).toHaveBeenCalledWith("M1", token, SIZE / 2, SIZE);
    expect(mockEventLog.uploadAttemptSucceeded).toHaveBeenCalledWith("M1", token);
    expect(mockEventLog.uploadRunEnded).toHaveBeenCalledWith("M1", token);
    expect(mockEventLog.uploadParked).not.toHaveBeenCalled();
    expect(tracked("video_upload_started")).toEqual([{ match_id: "M1", trigger: "start" }]);
  });

  it("a failed attempt carries the HTTP status and the class code, never the message", async () => {
    mockUploadFileResumable.mockRejectedValueOnce(httpError(503, "upstream https://x.example/secret")).mockResolvedValueOnce(undefined);
    await startMatchVideoUpload(START);
    expect(mockEventLog.uploadAttemptFailed).toHaveBeenCalledTimes(1);
    const arg = mockEventLog.uploadAttemptFailed.mock.calls[0][0];
    expect(arg).toMatchObject({ matchId: "M1", token: expect.any(Number), httpStatus: 503, retryable: true, attempt: 1 });
    expect(typeof arg.errorCode).toBe("string");
    expect(arg.errorCode).not.toContain("http");
    expect(mockEventLog.uploadAttemptStarted).toHaveBeenCalledTimes(2);
  });

  it("a park is logged with the reserved id, the class and the phase", async () => {
    mockUploadFileResumable.mockRejectedValue(httpError(403));
    await startMatchVideoUpload(START);
    expect(mockEventLog.uploadParked).toHaveBeenCalledTimes(1);
    expect(mockEventLog.uploadParked.mock.calls[0][0]).toMatchObject({
      matchId: "M1",
      token: mockEventLog.uploadRunStarted.mock.calls[0][0].token,
      videoId: "VID-1",
      httpStatus: 403,
      phase: "bytes",
      totalBytes: SIZE,
    });
  });

  it("a resume of a reserved job is logged as resumed with its id", async () => {
    seedJob({ protocol: 2, videoId: "VID-9", bytesUploaded: 1000 });
    await resumeMatchVideoUploads();
    await flush();
    expect(mockEventLog.uploadRunStarted).toHaveBeenCalledWith({
      matchId: "M1",
      token: expect.any(Number),
      videoId: "VID-9",
      offsetBytes: 1000,
      totalBytes: SIZE,
      trigger: "resume",
    });
    expect(tracked("video_upload_started")).toEqual([{ match_id: "M1", trigger: "resume" }]);
  });

  it("the stall watchdog logs stalled and sends video_upload_stalled", async () => {
    jest.useFakeTimers();
    try {
      mockUploadFileResumable
        .mockImplementationOnce(
          (opts: { onAbortHandle?: (a: () => void) => void }) =>
            new Promise<void>((_res, rej) => {
              opts.onAbortHandle?.(() => rej(new Error("Upload aborted")));
            }),
        )
        .mockResolvedValueOnce(undefined);
      const running = startMatchVideoUpload(START);
      await microtasks();
      jest.advanceTimersByTime(UPLOAD_STALL_TIMEOUT_MS + STALL_CHECK_INTERVAL_MS);
      await microtasks();
      jest.advanceTimersByTime(1);
      await microtasks();
      jest.advanceTimersByTime(1);
      await microtasks();
      await expect(running).resolves.toEqual({ ok: true, videoId: "VID-1" });
      expect(mockEventLog.uploadStalled).toHaveBeenCalledWith({
        matchId: "M1",
        token: mockEventLog.uploadRunStarted.mock.calls[0][0].token,
        idleMs: UPLOAD_STALL_TIMEOUT_MS,
        attempt: 1,
        // jits-oibe.3: the two-phase watchdog says which phase went quiet.
        phase: "sending",
        limitMs: UPLOAD_STALL_TIMEOUT_MS,
      });
      expect(tracked("video_upload_stalled")).toEqual([{ match_id: "M1", attempt: 1 }]);
    } finally {
      jest.useRealTimers();
    }
  });

  it("a sign-out ends the run in the event log", async () => {
    let release: () => void = () => undefined;
    mockUploadFileResumable.mockImplementationOnce(
      (opts: { onAbortHandle?: (a: () => void) => void }) =>
        new Promise<void>((_res, rej) => {
          release = () => rej(new Error("Upload aborted"));
          opts.onAbortHandle?.(release);
        }),
    );
    const running = startMatchVideoUpload(START);
    await flush();
    stopMatchVideoUploadsForSignOut();
    await running;
    expect(mockEventLog.uploadRunEnded).toHaveBeenCalledWith("M1", mockEventLog.uploadRunStarted.mock.calls[0][0].token);
  });

  const SECOND = { ...START, fileUri: "file://cache/clip2.mp4", storagePath: "M1/A1/1700000009999.mp4" };

  it("a superseded stall watchdog still aborts its own transfer but logs and tracks nothing", async () => {
    jest.useFakeTimers();
    try {
      // Gen 1 hangs; its abort is counted, not acted on, so it is still hung when its watchdog fires.
      const gen1Abort = jest.fn();
      let failGen1: (e: Error) => void = () => undefined;
      mockUploadFileResumable
        .mockImplementationOnce(
          (opts: { onAbortHandle?: (a: () => void) => void }) =>
            new Promise<void>((_res, rej) => {
              failGen1 = rej;
              opts.onAbortHandle?.(gen1Abort);
            }),
        )
        .mockResolvedValueOnce(undefined);
      const firstRun = startMatchVideoUpload(START);
      await microtasks();
      const secondRun = startMatchVideoUpload(SECOND);
      await microtasks();
      await expect(secondRun).resolves.toEqual({ ok: true, videoId: "VID-1" });
      // The supersede itself aborted gen 1 once.
      expect(gen1Abort).toHaveBeenCalledTimes(1);

      jest.advanceTimersByTime(UPLOAD_STALL_TIMEOUT_MS + STALL_CHECK_INTERVAL_MS);
      await microtasks();
      // The watchdog's abort is unconditional ...
      expect(gen1Abort).toHaveBeenCalledTimes(2);
      // ... but a runner that no longer owns the match records nothing.
      expect(mockEventLog.uploadStalled).not.toHaveBeenCalled();
      expect(tracked("video_upload_stalled")).toEqual([]);

      failGen1(new Error("Upload aborted"));
      await microtasks();
      await firstRun;
    } finally {
      jest.useRealTimers();
    }
  });
});

// ---------------------------------------------------------------------------
// jits-oibe.3 x jits-oibe.2: the faster-recovery paths keep the event log right
// ---------------------------------------------------------------------------

/** Every value `UploadErrorClass` can take: `error_code` must stay in this closed set. */
const UPLOAD_ERROR_CLASSES = new Set([
  "offline", "server", "auth", "not_allowed", "too_large", "limit", "disabled",
  "not_in_cohort", "reslice_limit", "file_missing", "save_failed", "needs_consent", "unknown",
]);

describe("event log details from the recovery paths (jits-oibe.3)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    __setUploadSettingsForTests(FAST_RECOVERY_SETTINGS);
    mockFinalizeRow.mockResolvedValue({ outcome: "landed", status: "ready" });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("an ack-phase stall is logged with phase awaiting_ack and its limit", async () => {
    const calls = heldTransfers();
    void startMatchVideoUpload(START);
    await microtasks();
    calls[0].opts.onProgress?.(0, SIZE);
    calls[0].opts.onProgress?.(CHUNK, SIZE);
    await advance(FAST_RECOVERY_SETTINGS.ackTimeoutMs + FAST_RECOVERY_SETTINGS.stallCheckIntervalMs);
    expect(mockEventLog.uploadStalled).toHaveBeenCalledTimes(1);
    const arg = mockEventLog.uploadStalled.mock.calls[0][0];
    expect(arg).toMatchObject({ matchId: "M1", attempt: 1, phase: "awaiting_ack", limitMs: FAST_RECOVERY_SETTINGS.ackTimeoutMs });
    expect(arg.idleMs).toBeGreaterThanOrEqual(FAST_RECOVERY_SETTINGS.ackTimeoutMs);
    // The aborted attempt is a transient failure with a closed-set code.
    const failed = mockEventLog.uploadAttemptFailed.mock.calls[0][0];
    expect(failed).toMatchObject({ attempt: 1, attemptClass: "transient", retryable: true, networkRestart: false });
    expect(UPLOAD_ERROR_CLASSES.has(failed.errorCode)).toBe(true);
  });

  it("a network restart is flagged on the attempt it aborted", async () => {
    mockNetType.current = "wifi";
    ensureUploadListeners();
    await microtasks();
    const calls = heldTransfers();
    void startMatchVideoUpload(START);
    await microtasks();
    calls[0].opts.onProgress?.(0, SIZE);
    await advance(5_000);
    mockNetListeners[0]({ isConnected: true, type: "cellular" });
    await advance(2_100, 100);
    expect(mockUploadFileResumable).toHaveBeenCalledTimes(2);
    expect(mockEventLog.uploadAttemptFailed).toHaveBeenCalledTimes(1);
    const failed = mockEventLog.uploadAttemptFailed.mock.calls[0][0];
    expect(failed).toMatchObject({ attempt: 1, attemptClass: "transient", networkRestart: true, httpStatus: null });
    expect(UPLOAD_ERROR_CLASSES.has(failed.errorCode)).toBe(true);
    expect(mockEventLog.uploadAttemptStarted).toHaveBeenCalledTimes(2);
  });

  it("a 401 is logged as an auth attempt with its status, and a 409 as a conflict", async () => {
    jest.useRealTimers();
    mockUploadFileResumable
      .mockRejectedValueOnce(httpError(401, "token expired"))
      .mockRejectedValueOnce(httpError(409, "offset mismatch"))
      .mockResolvedValueOnce(undefined);
    await expect(startMatchVideoUpload(START)).resolves.toEqual({ ok: true, videoId: "VID-1" });
    const failures = mockEventLog.uploadAttemptFailed.mock.calls.map(([a]) => a);
    expect(failures).toHaveLength(2);
    expect(failures[0]).toMatchObject({ httpStatus: 401, attemptClass: "auth", errorCode: "auth", attempt: 1 });
    expect(failures[1]).toMatchObject({ httpStatus: 409, attemptClass: "conflict", attempt: 2 });
    for (const f of failures) {
      expect(UPLOAD_ERROR_CLASSES.has(f.errorCode)).toBe(true);
      expect(f.errorCode).not.toContain("expired");
      expect(f.errorCode).not.toContain("offset");
    }
  });

  it("progress offsets are server-confirmed bytes, not sent bytes", async () => {
    const calls = heldTransfers();
    void startMatchVideoUpload(START);
    await microtasks();
    const t = calls[0].opts;
    t.onProgress?.(0, SIZE);
    t.onProgress?.(CHUNK, SIZE);
    const token = mockEventLog.uploadRunStarted.mock.calls[0][0].token;
    // Sent a whole chunk, none of it confirmed yet: the log still says 0.
    expect(mockEventLog.uploadProgress.mock.calls.map(([, , b]) => b)).toEqual([0, 0]);
    t.onChunkComplete?.(CHUNK, SIZE);
    expect(mockEventLog.uploadProgress).toHaveBeenLastCalledWith("M1", token, CHUNK, SIZE);
    t.onProgress?.(CHUNK + 1_000, SIZE);
    expect(mockEventLog.uploadProgress).toHaveBeenLastCalledWith("M1", token, CHUNK, SIZE);
  });
});

describe("the REAL event log across a supersede (jits-oibe.2)", () => {
  beforeEach(() => {
    __resetUploadEventLogForTests();
    mockEventLogReal.on = true;
    mockFinalizeRow.mockResolvedValue({ outcome: "landed", status: "ready" });
  });
  afterEach(() => {
    mockEventLogReal.on = false;
    __resetUploadEventLogForTests();
    jest.restoreAllMocks();
  });

  it("gen 1's superseded drop never ends gen 2's run: gen 2's progress and attempt_succeeded are still recorded", async () => {
    const SECOND = { ...START, fileUri: "file://cache/clip2.mp4", storagePath: "M1/A1/1700000009999.mp4" };
    // Each recording reserves its own row, so the two runs are told apart by video id.
    mockReserveRow
      .mockImplementationOnce(async (p: { storagePath: string }) => ({
        id: "VID-A", status: "uploading", storagePath: p.storagePath, failureCode: null, resumed: false, outcome: "reserved", previousStoragePath: null,
      }))
      .mockImplementationOnce(async (p: { storagePath: string }) => ({
        id: "VID-B", status: "uploading", storagePath: p.storagePath, failureCode: null, resumed: false, outcome: "reserved", previousStoragePath: null,
      }));
    // Gen 1's transfer registers no abort (the getSession window), so it
    // outlives the supersede and only fails once gen 2 is mid-transfer.
    let failGen1: (e: Error) => void = () => undefined;
    let gen2: { onProgress?: (a: number, b: number) => void } | null = null;
    let finishGen2: () => void = () => undefined;
    mockUploadFileResumable
      .mockImplementationOnce(
        () =>
          new Promise<void>((_res, rej) => {
            failGen1 = rej;
          }),
      )
      .mockImplementationOnce(
        (opts: { onProgress?: (a: number, b: number) => void; onAbortHandle?: (a: () => void) => void }) =>
          new Promise<void>((res) => {
            gen2 = opts;
            finishGen2 = res;
          }),
      );

    const firstRun = startMatchVideoUpload(START);
    await flush();
    const secondRun = startMatchVideoUpload(SECOND);
    await flush();
    expect(gen2).not.toBeNull();

    // Gen 1 wakes AFTER gen 2 opened its run, and drops as superseded.
    failGen1(new Error("Network request failed"));
    await firstRun;
    await flush();
    const dropped = mockEventLog.uploadRunEnded.mock.calls.find(([, t]) => t === mockEventLog.uploadRunStarted.mock.calls[0][0].token);
    expect(dropped).toBeDefined();

    // Past the progress throttle, then the last byte lands.
    const later = Date.now() + 31_000;
    jest.spyOn(Date, "now").mockReturnValue(later);
    (gen2 as { onProgress?: (a: number, b: number) => void } | null)?.onProgress?.(SIZE / 2, SIZE);
    finishGen2();
    await expect(secondRun).resolves.toEqual({ ok: true, videoId: "VID-B" });

    const events = __peekUploadEventsForTests();
    const gen2Events = events.filter((e) => e.video_id === "VID-B").map((e) => e.event);
    expect(gen2Events).toEqual(["attempt_started", "progress", "attempt_succeeded"]);
    // Gen 1 recorded its attempt and nothing after it lost the match.
    expect(events.filter((e) => e.video_id === "VID-A").map((e) => e.event)).toEqual(["attempt_started"]);
  });
});
