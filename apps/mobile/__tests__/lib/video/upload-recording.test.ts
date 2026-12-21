/**
 * Tests for the mobile video upload primitives (lib/video/upload-recording.ts).
 *
 * The single-shot `FileSystem.uploadAsync(BINARY_CONTENT)` POST is gone;
 * this now covers the resumable (tus) transfer that replaced it, plus the
 * two pieces of policy that surround it:
 *
 * - jits-81l / jits-voh: the object key is caller-supplied and stable, and
 *   `x-upsert: true` is preserved so a retry re-PUTs the same key against
 *   the storage UPDATE policy the backend keeps for exactly that.
 * - Supabase's resumable endpoint mandates a 6 MiB chunk size.
 * - `classifyUploadError` decides retry vs give up vs start a new upload,
 *   which is what stops a dead upload URL from burning every attempt.
 * - `removeUploadedObject` still detects a silently RLS-denied DELETE.
 */

const mockGetInfoAsync = jest.fn();

jest.mock("expo-file-system/legacy", () => ({
  getInfoAsync: (...args: unknown[]) => mockGetInfoAsync(...args),
}));

jest.mock("expo-file-system", () => ({ File: class {} }));

jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async () => undefined,
    removeItem: async () => undefined,
    getAllKeys: async () => [],
  },
}));

// ---- tus-js-client double ----
//
// Captures the options the real `Upload` would receive and lets each test
// drive the callbacks. The wire protocol itself is tus-js-client's problem;
// what matters here is that we hand it the right endpoint, chunk size,
// metadata, headers and resume URL.

interface CapturedUpload {
  file: { uri: string; size: number };
  options: Record<string, unknown>;
  start: jest.Mock;
  abort: jest.Mock;
  url: string | null;
}

const mockUploads: CapturedUpload[] = [];
const mockOnStart = { current: null as ((upload: CapturedUpload) => void) | null };

jest.mock("tus-js-client/lib.es5/browser/index.js", () => ({
  Upload: class {
    url: string | null = null;
    constructor(file: unknown, options: Record<string, unknown>) {
      const captured = {
        file: file as { uri: string; size: number },
        options,
        start: jest.fn(),
        abort: jest.fn(async () => undefined),
        url: null as string | null,
      };
      captured.start.mockImplementation(() => mockOnStart.current?.(captured));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (this as any).options = options;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (this as any).start = captured.start;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (this as any).abort = captured.abort;
      Object.defineProperty(this, "url", {
        get: () => captured.url,
        set: (v: string | null) => {
          captured.url = v;
        },
      });
      mockUploads.push(captured);
    }
  },
}));

const mockGetSession = jest.fn();
const mockRefreshSession = jest.fn();
const mockRemove = jest.fn();
const mockStorageFrom = jest.fn((..._args: unknown[]) => ({ remove: mockRemove }));

jest.mock("@/lib/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: (...args: unknown[]) => mockGetSession(...args),
      refreshSession: (...args: unknown[]) => mockRefreshSession(...args),
    },
    storage: { from: (...args: unknown[]) => mockStorageFrom(...args) },
  },
}));

jest.mock("@/lib/env", () => ({
  env: {
    supabaseUrl: "https://example.supabase.co",
    supabaseAnonKey: "anon-key",
  },
}));

const mockCaptureException = jest.fn();

jest.mock("@/lib/error-tracking/sentry", () => ({
  captureException: (...args: unknown[]) => mockCaptureException(...args),
}));

const mockUpsertMatchVideo = jest.fn();

jest.mock("@jits/shared/api/mutations", () => ({
  buildMatchVideoStoragePath: (matchId: string, uploader: string, ext = "mp4") =>
    `${matchId}/${uploader}/1700000000000.${ext.replace(/^\./, "").toLowerCase() || "mp4"}`,
  upsertMatchVideo: (...args: unknown[]) => mockUpsertMatchVideo(...args),
}));

const mockReserve = jest.fn();
const mockTouch = jest.fn();
const mockFinalize = jest.fn();
const mockAbandon = jest.fn();
const mockCanUpload = jest.fn();
const mockLifecycle = jest.fn();
const mockMarkSaved = jest.fn();
const mockDismissReminder = jest.fn();

jest.mock("@jits/shared/api/match-video-upload", () => ({
  reserveMatchVideoUpload: (...args: unknown[]) => mockReserve(...args),
  touchMatchVideoUpload: (...args: unknown[]) => mockTouch(...args),
  finalizeMatchVideoUpload: (...args: unknown[]) => mockFinalize(...args),
  abandonMatchVideoUpload: (...args: unknown[]) => mockAbandon(...args),
  canUploadMatchVideo: (...args: unknown[]) => mockCanUpload(...args),
  getMatchVideoLifecycle: (...args: unknown[]) => mockLifecycle(...args),
  markMatchRecordingSaved: (...args: unknown[]) => mockMarkSaved(...args),
  dismissMatchUploadReminder: (...args: unknown[]) => mockDismissReminder(...args),
}));

import {
  abandonMatchVideoRow,
  dismissUploadReminder,
  markRecordingSaved,
  finalizeMatchVideoRow,
  preflightMatchVideoUpload,
  readMatchVideoKey,
  reserveMatchVideoRow,
  touchMatchVideoRow,
  MAX_UPLOAD_BYTES,
  MatchVideoDbError,
  SUPABASE_TUS_CHUNK_SIZE,
  buildVideoPath,
  classifyUploadError,
  getRecordingSize,
  matchVideoGateFor,
  refreshUploadSession,
  removeUploadedObject,
  statusOfUploadError,
  tusEndpointFor,
  uploadFileResumable,
  writeMatchVideoRow,
} from "@/lib/video/upload-recording";
import { ExpoFileSource } from "@/lib/video/tus-rn-shims";

const BASE = {
  fileUri: "file://clip.mp4",
  fileSizeBytes: 12_345,
  storagePath: "M/A/42.mp4",
  ext: "mp4",
};

/** Shape of a tus DetailedError as far as our classifier is concerned. */
function httpError(status: number, message = "boom"): Error {
  const err = new Error(message) as Error & { originalResponse: unknown };
  err.originalResponse = { getStatus: () => status };
  return err;
}

let warnSpy: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  mockUploads.length = 0;
  mockOnStart.current = null;
  warnSpy = jest.spyOn(console, "warn").mockImplementation(() => undefined);
  mockGetSession.mockResolvedValue({ data: { session: { access_token: "tok" } } });
  mockGetInfoAsync.mockResolvedValue({ exists: true, size: 12_345 });
  mockUpsertMatchVideo.mockResolvedValue({ ok: true, data: { id: "VID-1" } });
  mockRemove.mockResolvedValue({ data: [{ name: "M/A/42.mp4" }], error: null });
});

afterEach(() => {
  warnSpy.mockRestore();
});

describe("uploadFileResumable", () => {
  it("targets Supabase's resumable endpoint with a 6 MiB chunk size", async () => {
    mockOnStart.current = (u) => (u.options.onSuccess as () => void)();
    await uploadFileResumable(BASE);

    const { options, file } = mockUploads[0];
    expect(options.endpoint).toBe("https://example.supabase.co/storage/v1/upload/resumable");
    // Not a tuning knob: Supabase rejects any other chunk size.
    expect(options.chunkSize).toBe(SUPABASE_TUS_CHUNK_SIZE);
    expect(SUPABASE_TUS_CHUNK_SIZE).toBe(6 * 1024 * 1024);
    expect(options.uploadSize).toBe(12_345);
    expect(file).toEqual({ uri: "file://clip.mp4", size: 12_345 });
  });

  it("keeps the x-upsert retry semantics the backend expects (jits-81l)", async () => {
    mockOnStart.current = (u) => (u.options.onSuccess as () => void)();
    await uploadFileResumable(BASE);
    expect(mockUploads[0].options.headers).toMatchObject({
      authorization: "Bearer tok",
      apikey: "anon-key",
      "x-upsert": "true",
    });
  });

  it("sends the caller's object key verbatim as tus metadata (jits-voh)", async () => {
    mockOnStart.current = (u) => (u.options.onSuccess as () => void)();
    await uploadFileResumable({ ...BASE, storagePath: "M/A/99.webm", ext: "webm" });
    expect(mockUploads[0].options.metadata).toMatchObject({
      bucketName: "match-videos",
      objectName: "M/A/99.webm",
      contentType: "application/octet-stream",
    });
  });

  it("resumes from a previously persisted upload URL instead of starting over", async () => {
    mockOnStart.current = (u) => (u.options.onSuccess as () => void)();
    await uploadFileResumable({ ...BASE, uploadUrl: "https://up/abc" });
    expect(mockUploads[0].options.uploadUrl).toBe("https://up/abc");
  });

  it("leaves tus's own retry loop disabled so there is one retry authority", async () => {
    mockOnStart.current = (u) => (u.options.onSuccess as () => void)();
    await uploadFileResumable(BASE);
    expect(mockUploads[0].options.retryDelays).toBeNull();
    expect((mockUploads[0].options.onShouldRetry as () => boolean)()).toBe(false);
  });

  it("fingerprints deterministically from the object key, so a restart matches", async () => {
    mockOnStart.current = (u) => (u.options.onSuccess as () => void)();
    await uploadFileResumable(BASE);
    const fingerprint = mockUploads[0].options.fingerprint as () => Promise<string>;
    await expect(fingerprint()).resolves.toBe("elo-match-video::M/A/42.mp4");
  });

  it("reports the upload URL as soon as the creation POST returns one", async () => {
    const seen: string[] = [];
    mockOnStart.current = (u) => {
      u.url = "https://up/created";
      (u.options.onUploadUrlAvailable as () => void)();
      (u.options.onSuccess as () => void)();
    };
    await uploadFileResumable({ ...BASE, onUploadUrl: (url) => seen.push(url) });
    expect(seen).toEqual(["https://up/created"]);
    // The URL must be knowable BEFORE any bytes go out, or a kill during
    // the first chunk leaves nothing to resume.
    expect(mockUploads[0].options.uploadDataDuringCreation).toBe(false);
  });

  it("forwards byte-level progress", async () => {
    const seen: Array<[number, number]> = [];
    mockOnStart.current = (u) => {
      const onProgress = u.options.onProgress as (a: number, b: number) => void;
      onProgress(6 * 1024 * 1024, 12_345);
      (u.options.onSuccess as () => void)();
    };
    await uploadFileResumable({ ...BASE, onProgress: (a, b) => seen.push([a, b]) });
    expect(seen).toEqual([[6 * 1024 * 1024, 12_345]]);
  });

  it("forwards server-CONFIRMED bytes separately from sent progress (jits-oibe.3)", async () => {
    const sent: number[] = [];
    const confirmed: Array<[number, number]> = [];
    mockOnStart.current = (u) => {
      (u.options.onProgress as (a: number, b: number) => void)(4_000, 12_345);
      // tus: onChunkComplete(chunkSize, bytesAccepted, bytesTotal).
      (u.options.onChunkComplete as (c: number, a: number, b: number) => void)(6_000, 6_000, 12_345);
      (u.options.onSuccess as () => void)();
    };
    await uploadFileResumable({ ...BASE, onProgress: (a) => sent.push(a), onChunkComplete: (a, b) => confirmed.push([a, b]) });
    expect(sent).toEqual([4_000]);
    expect(confirmed).toEqual([[6_000, 12_345]]);
  });

  it("uses the direct storage host only when asked (jits-oibe.3)", async () => {
    mockOnStart.current = (u) => (u.options.onSuccess as () => void)();
    await uploadFileResumable({ ...BASE, directStorageHost: false });
    await uploadFileResumable({ ...BASE, directStorageHost: true });
    // The test env URL is not a hosted <20-char ref>.supabase.co, so it stays on the gateway.
    expect(mockUploads.map((u) => u.options.endpoint)).toEqual([
      "https://example.supabase.co/storage/v1/upload/resumable",
      "https://example.supabase.co/storage/v1/upload/resumable",
    ]);
  });

  it("rejects with the tus error so the caller can classify it", async () => {
    mockOnStart.current = (u) => (u.options.onError as (e: Error) => void)(httpError(503));
    await expect(uploadFileResumable(BASE)).rejects.toThrow("boom");
  });

  it("hands back an abort that KEEPS the server-side partial and SETTLES", async () => {
    const handle: { abort: (() => void) | null } = { abort: null };
    mockOnStart.current = () => {
      // A transfer that never resolves on its own, which is what an aborted
      // one does: tus leaves the promise pending forever.
      handle.abort?.();
    };
    await expect(
      uploadFileResumable({
        ...BASE,
        onAbortHandle: (a) => {
          handle.abort = a;
        },
      }),
    ).rejects.toThrow(/aborted/i);
    // `abort(false)` rather than `abort(true)`: terminating would delete
    // real bytes the next attempt could have resumed from.
    expect(mockUploads[0].abort).toHaveBeenCalledWith(false);
  });

  it("an abort before (or between) requests stops every later request", async () => {
    // tus's own abort() only stops an open request, and start() clears its
    // aborted flag once the file is open: without this guard an abort that
    // lands while the session is resolving (stall watchdog) or between
    // requests lets the upload run on with nobody driving it.
    let abort: (() => void) | null = null;
    const settled = uploadFileResumable({
      ...BASE,
      onAbortHandle: (a) => {
        abort = a;
        // Synchronously, before start(): the earliest an abort can land.
        a();
      },
    });
    await expect(settled).rejects.toThrow(/aborted/i);
    expect(abort).not.toBeNull();
    const beforeRequest = mockUploads[0].options.onBeforeRequest as () => void;
    expect(() => beforeRequest()).toThrow(/aborted/i);
  });

  it("lets every request through while not aborted", async () => {
    mockOnStart.current = (u) => {
      (u.options.onBeforeRequest as () => void)();
      (u.options.onSuccess as () => void)();
    };
    await expect(uploadFileResumable(BASE)).resolves.toBeUndefined();
  });

  it("closes a file source that opens only after an abort settled the call", async () => {
    // start() opens the file asynchronously; an abort can settle the call
    // first, after its own close already ran, so the late source is closed
    // as it opens instead of leaking a native handle.
    const closeSpy = jest.spyOn(ExpoFileSource.prototype, "close").mockImplementation(() => undefined);
    try {
      let abort: (() => void) | null = null;
      mockOnStart.current = () => abort?.();
      await expect(uploadFileResumable({ ...BASE, onAbortHandle: (a) => (abort = a) })).rejects.toThrow(/aborted/i);
      expect(closeSpy).not.toHaveBeenCalled();
      const reader = mockUploads[0].options.fileReader as {
        openFile: (input: unknown, chunk: number) => Promise<unknown>;
      };
      await reader.openFile({ uri: "file://clip.mp4", size: 10 }, 1);
      expect(closeSpy).toHaveBeenCalledTimes(1);
    } finally {
      closeSpy.mockRestore();
    }
  });

  it("closes the file source even when the upload fails", async () => {
    // tus closes the source only on its SUCCESS paths and `abort()` never
    // does, so without this a failed attempt leaks a native file handle for
    // the life of the process.
    const closes = jest.fn();
    mockOnStart.current = (u) => {
      const reader = u.options.fileReader as {
        openFile: (input: unknown, chunk: number) => Promise<{ close: () => void }>;
      };
      // Opening is what registers the source with `uploadFileResumable`,
      // exactly as tus does during `start()`.
      void reader.openFile({ uri: "file://clip.mp4", size: 10 }, 1).then((source) => {
        jest.spyOn(source, "close").mockImplementation(closes);
        (u.options.onError as (e: Error) => void)(new Error("Network request failed"));
      });
    };
    await expect(uploadFileResumable(BASE)).rejects.toThrow("Network request failed");
    expect(closes).toHaveBeenCalledTimes(1);
  });

  it("refuses a file over the 2 GiB contract cap without touching the network", async () => {
    await expect(
      uploadFileResumable({ ...BASE, fileSizeBytes: MAX_UPLOAD_BYTES + 1 }),
    ).rejects.toThrow(/under 2 GB/);
    expect(mockUploads).toHaveLength(0);
  });

  it("refuses to upload without a session rather than sending an anonymous PUT", async () => {
    mockGetSession.mockResolvedValue({ data: { session: null } });
    await expect(uploadFileResumable(BASE)).rejects.toThrow(/Not signed in/);
    expect(mockUploads).toHaveLength(0);
  });

  it("resolves the access token per call, so a clip resumed hours later is authorised", async () => {
    mockOnStart.current = (u) => (u.options.onSuccess as () => void)();
    await uploadFileResumable(BASE);
    mockGetSession.mockResolvedValue({ data: { session: { access_token: "fresher" } } });
    await uploadFileResumable(BASE);
    expect((mockUploads[1].options.headers as Record<string, string>).authorization).toBe(
      "Bearer fresher",
    );
  });
});

describe("tusEndpointFor (jits-oibe.3)", () => {
  const REF = "abcdefghijklmnopqrst";
  it("defaults to the API gateway", () => {
    expect(tusEndpointFor(`https://${REF}.supabase.co`, false)).toBe(`https://${REF}.supabase.co/storage/v1/upload/resumable`);
    expect(tusEndpointFor(`https://${REF}.supabase.co/`, false)).toBe(`https://${REF}.supabase.co/storage/v1/upload/resumable`);
  });

  it("derives the direct storage host from a hosted project URL", () => {
    expect(tusEndpointFor(`https://${REF}.supabase.co`, true)).toBe(
      `https://${REF}.storage.supabase.co/storage/v1/upload/resumable`,
    );
    expect(tusEndpointFor(`https://${REF}.supabase.co/`, true)).toBe(
      `https://${REF}.storage.supabase.co/storage/v1/upload/resumable`,
    );
  });

  it.each([
    "http://127.0.0.1:54321",
    "https://api.elorated.com",
    `http://${REF}.supabase.co`,
    `https://${REF}.supabase.co.evil.com`,
    `https://${REF}.supabase.co/rest`,
    "https://short.supabase.co",
    `https://${REF.toUpperCase()}.supabase.co`,
  ])("keeps the gateway for anything that is not a plain hosted URL: %s", (url) => {
    expect(tusEndpointFor(url, true)).toBe(`${url.replace(/\/+$/, "")}/storage/v1/upload/resumable`);
  });
});

describe("refreshUploadSession (jits-oibe.3)", () => {
  it("is true when a fresh session comes back", async () => {
    mockRefreshSession.mockResolvedValue({ data: { session: { access_token: "new" } }, error: null });
    await expect(refreshUploadSession()).resolves.toBe(true);
  });

  it("is false on an error or no session, and never throws", async () => {
    mockRefreshSession.mockResolvedValueOnce({ data: { session: null }, error: { message: "invalid refresh token" } });
    await expect(refreshUploadSession()).resolves.toBe(false);
    mockRefreshSession.mockRejectedValueOnce(new Error("offline"));
    await expect(refreshUploadSession()).resolves.toBe(false);
  });
});

describe("classifyUploadError", () => {
  it("treats a transport failure with no status as retryable", () => {
    expect(classifyUploadError(new Error("Network request failed"))).toEqual({
      retryable: true,
      resetUploadUrl: false,
      status: null,
    });
  });

  it("starts a NEW upload when the server has dropped the old one", () => {
    // Supabase expires an unfinished resumable upload; PATCH/HEAD then
    // answer 404. Retrying that URL would burn every remaining attempt.
    for (const status of [404, 410]) {
      expect(classifyUploadError(httpError(status))).toMatchObject({
        retryable: true,
        resetUploadUrl: true,
      });
    }
  });

  it("retries a 401, because the next attempt fetches a fresh token", () => {
    expect(classifyUploadError(httpError(401))).toMatchObject({ retryable: true });
  });

  it("gives up on RLS and oversize, which no amount of waiting fixes", () => {
    expect(classifyUploadError(httpError(403))).toMatchObject({ retryable: false });
    expect(classifyUploadError(httpError(413))).toMatchObject({ retryable: false });
    expect(classifyUploadError(httpError(400))).toMatchObject({ retryable: false });
  });

  it("retries 5xx and rate limiting", () => {
    for (const status of [429, 500, 502, 503, 504]) {
      expect(classifyUploadError(httpError(status))).toMatchObject({ retryable: true });
    }
  });

  it("rebuilds the upload on an offset conflict", () => {
    expect(classifyUploadError(httpError(409))).toMatchObject({
      retryable: true,
      resetUploadUrl: true,
    });
  });

  it("reads a status only from a real tus response object", () => {
    expect(statusOfUploadError(new Error("plain"))).toBeNull();
    expect(statusOfUploadError(null)).toBeNull();
    expect(statusOfUploadError({ originalResponse: {} })).toBeNull();
    expect(statusOfUploadError(httpError(418))).toBe(418);
  });
});

describe("writeMatchVideoRow", () => {
  it("returns the row id on success", async () => {
    await expect(
      writeMatchVideoRow({ matchId: "M", uploaderAthleteId: "A", storagePath: "M/A/42.mp4" }),
    ).resolves.toBe("VID-1");
    expect(mockUpsertMatchVideo).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ storagePath: "M/A/42.mp4", recordingType: "self" }),
    );
  });

  it("throws WITHOUT deleting the uploaded object", async () => {
    // The old path deleted a 600 MB object on the first transient DB
    // failure. Compensation is now the caller's decision, taken only when
    // the job is abandoned.
    mockUpsertMatchVideo.mockResolvedValue({
      ok: false,
      error: { code: "UNKNOWN", message: "boom" },
    });
    let thrown: unknown;
    try {
      await writeMatchVideoRow({
        matchId: "M",
        uploaderAthleteId: "A",
        storagePath: "M/A/42.mp4",
      });
    } catch (err) {
      thrown = err;
    }
    expect(thrown).toBeInstanceOf(MatchVideoDbError);
    expect((thrown as MatchVideoDbError).storageObjectPersisted).toBe(true);
    expect((thrown as MatchVideoDbError).path).toBe("M/A/42.mp4");
    expect(mockRemove).not.toHaveBeenCalled();
  });
});

describe("writeMatchVideoRow upload-gate copy", () => {
  async function thrownFor(hint: string | undefined, message = "raw db message") {
    mockUpsertMatchVideo.mockResolvedValue({
      ok: false,
      error: { code: "UNKNOWN", message, raw: { code: "P0001", hint, message } },
    });
    try {
      await writeMatchVideoRow({ matchId: "M", uploaderAthleteId: "A", storagePath: "M/A/42.mp4" });
    } catch (err) {
      return err as MatchVideoDbError;
    }
    throw new Error("expected writeMatchVideoRow to throw");
  }

  it.each([
    // The limit lifts as the 24 h window rolls, within the 7-day retention.
    ["upload_rate_limited", "rate_limited", /^Daily video limit reached\. It uploads once your limit resets, as long as you open the app within 7 days\.$/],
    // jits-w2h7 item 5: never "saved on this device" with no end date.
    ["video_upload_disabled", "disabled", /^Video uploads are turned off right now\. .*stays on this phone for 7 days\.$/],
    ["upload_not_in_cohort", "not_in_cohort", /^Video uploads aren't turned on for your account yet\. .*stays on this phone for 7 days\.$/],
    // jits-gxok: a terminal gate, said plainly.
    ["video_reslice_limit", "reslice_limit", /^This match can't take a video anymore\.$/],
  ])("maps HINT %s to clear copy and a gate", async (hint, gate, copy) => {
    const err = await thrownFor(hint);
    expect(err).toBeInstanceOf(MatchVideoDbError);
    expect(err.gate).toBe(gate);
    expect(err.message).toMatch(copy);
    expect(err.message).not.toMatch(/saving the record failed|raw db message/i);
    expect(err.message).not.toMatch(/saved on this device/i);
    expect(err.storageObjectPersisted).toBe(true);
  });

  it("leaves any other failure ungated and unprefixed, so the caller frames it once", async () => {
    const err = await thrownFor(undefined, "permission denied");
    expect(err.gate).toBeNull();
    expect(err.message).toBe("permission denied");
  });

  it("exposes the hint lookup", () => {
    expect(matchVideoGateFor("upload_rate_limited")?.gate).toBe("rate_limited");
    expect(matchVideoGateFor("something_else")).toBeNull();
    expect(matchVideoGateFor(null)).toBeNull();
  });
});

describe("removeUploadedObject", () => {
  it("is quiet on a clean removal", async () => {
    await removeUploadedObject("M/A/42.mp4");
    expect(mockStorageFrom).toHaveBeenCalledWith("match-videos");
    expect(mockRemove).toHaveBeenCalledWith(["M/A/42.mp4"]);
    expect(mockCaptureException).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("reports a silent RLS denial (200 with an empty data array)", async () => {
    mockRemove.mockResolvedValue({ data: [], error: null });
    await removeUploadedObject("M/A/42.mp4");
    expect(mockCaptureException).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledWith(expect.stringMatching(/removed 0 objects/));
  });

  it("reports a resolved error and never throws", async () => {
    mockRemove.mockResolvedValue({ data: null, error: { message: "delete denied" } });
    await expect(removeUploadedObject("M/A/42.mp4")).resolves.toBeUndefined();
    expect(mockCaptureException).toHaveBeenCalledTimes(1);
  });

  it("reports a rejected call and never throws", async () => {
    mockRemove.mockRejectedValue(new Error("network down"));
    await expect(removeUploadedObject("M/A/42.mp4")).resolves.toBeUndefined();
    expect(mockCaptureException).toHaveBeenCalledTimes(1);
  });
});

describe("buildVideoPath / getRecordingSize", () => {
  it("delegates the path convention to the shared helper", () => {
    expect(buildVideoPath("M", "A")).toBe("M/A/1700000000000.mp4");
  });

  it("returns null when the clip cannot be read, rather than guessing a size", async () => {
    mockGetInfoAsync.mockResolvedValue({ exists: false });
    expect(await getRecordingSize("file://gone.mp4")).toBeNull();
    mockGetInfoAsync.mockRejectedValue(new Error("nope"));
    expect(await getRecordingSize("file://gone.mp4")).toBeNull();
  });
});

describe("reserve-before-bytes wrappers (jits-n2im.11)", () => {
  const pgError = (code: string, hint: string, message = "server said no") => ({
    ok: false,
    error: { code: "UNKNOWN", message, raw: { code, hint, message, details: "" } },
  });

  beforeEach(() => {
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => {
    (console.warn as jest.Mock).mockRestore?.();
  });

  it("reserve declares the tus transport and returns the row", async () => {
    mockReserve.mockResolvedValueOnce({ ok: true, data: { id: "V", status: "uploading", storagePath: "M/A/1.mp4" } });
    const row = await reserveMatchVideoRow({
      matchId: "M",
      uploaderAthleteId: "A",
      storagePath: "M/A/1.mp4",
      fileSizeBytes: 9,
      recordStartedAt: null,
      recordDurationMs: null,
    });
    expect(row.id).toBe("V");
    expect(mockReserve.mock.calls[0][1]).toMatchObject({ transport: "tus", storagePath: "M/A/1.mp4" });
  });

  it("reserve passes the clip's capture quality and lens through (timekeeper mode spec 13.4)", async () => {
    mockReserve.mockResolvedValueOnce({ ok: true, data: { id: "V", status: "uploading", storagePath: "M/A/1.mp4" } });
    await reserveMatchVideoRow({
      matchId: "M",
      uploaderAthleteId: "A",
      storagePath: "M/A/1.mp4",
      fileSizeBytes: 9,
      recordStartedAt: null,
      recordDurationMs: null,
      captureQuality: "1080p",
      captureLens: "ultrawide",
    });
    expect(mockReserve.mock.calls[0][1]).toMatchObject({ captureQuality: "1080p", captureLens: "ultrawide" });
  });

  it("reserve throws a MatchVideoDbError carrying the gate (final copy), code and HINT", async () => {
    mockReserve.mockResolvedValueOnce(pgError("P0001", "upload_rate_limited", "Upload limit reached: at most 10"));
    const err = (await reserveMatchVideoRow({
      matchId: "M",
      uploaderAthleteId: "A",
      storagePath: "M/A/1.mp4",
      fileSizeBytes: 9,
      recordStartedAt: null,
      recordDurationMs: null,
    }).catch((e) => e)) as MatchVideoDbError;
    expect(err).toBeInstanceOf(MatchVideoDbError);
    expect(err.gate).toBe("rate_limited");
    expect(err.code).toBe("P0001");
    expect(err.hint).toBe("upload_rate_limited");
    expect(err.storageObjectPersisted).toBe(false);
    // The athlete's copy, not the server's sentence.
    expect(err.message).not.toContain("at most 10");
  });

  it("reserve keeps 42501 invalid_storage_path machine-readable", async () => {
    mockReserve.mockResolvedValueOnce(pgError("42501", "invalid_storage_path"));
    const err = (await reserveMatchVideoRow({
      matchId: "M",
      uploaderAthleteId: "A",
      storagePath: "bad",
      fileSizeBytes: 9,
      recordStartedAt: null,
      recordDurationMs: null,
    }).catch((e) => e)) as MatchVideoDbError;
    expect(err.code).toBe("42501");
    expect(err.hint).toBe("invalid_storage_path");
    expect(err.gate).toBeNull();
  });

  it("touch never throws, even when the RPC fails or throws", async () => {
    mockTouch.mockResolvedValueOnce(pgError("42501", "not_uploader"));
    await expect(touchMatchVideoRow({ videoId: "V", bytesConfirmed: 1, bytesTotal: 2 })).resolves.toBeUndefined();
    mockTouch.mockRejectedValueOnce(new Error("socket"));
    await expect(touchMatchVideoRow({ videoId: "V", bytesConfirmed: 1, bytesTotal: 2 })).resolves.toBeUndefined();
    expect(mockTouch.mock.calls[0][1]).toEqual({ videoId: "V", bytesConfirmed: 1, bytesTotal: 2, transport: "tus" });
  });

  it("finalize returns the outcome or throws with storageObjectPersisted", async () => {
    mockFinalize.mockResolvedValueOnce({ ok: true, data: { outcome: "landed", status: "ready" } });
    await expect(finalizeMatchVideoRow({ videoId: "V", storagePath: "M/A/1.mp4" })).resolves.toEqual({
      outcome: "landed",
      status: "ready",
    });
    mockFinalize.mockResolvedValueOnce(pgError("", "", "TypeError: Network request failed"));
    const err = (await finalizeMatchVideoRow({ videoId: "V", storagePath: "M/A/1.mp4" }).catch((e) => e)) as MatchVideoDbError;
    expect(err.storageObjectPersisted).toBe(true);
  });

  it("abandon and preflight answer null on failure (advisory)", async () => {
    mockAbandon.mockResolvedValueOnce(pgError("42501", "not_uploader"));
    expect(await abandonMatchVideoRow("V")).toBeNull();
    mockAbandon.mockResolvedValueOnce({ ok: true, data: { status: "failed", abandoned: true } });
    expect(await abandonMatchVideoRow("V")).toEqual({ status: "failed", abandoned: true });
    mockCanUpload.mockResolvedValueOnce(pgError("PGRST202", ""));
    expect(await preflightMatchVideoUpload("M", 10)).toBeNull();
    mockCanUpload.mockResolvedValueOnce({ ok: true, data: { allowed: true, reason: null } });
    expect(await preflightMatchVideoUpload("M", 10)).toEqual({ allowed: true, reason: null });
  });
});

describe("readMatchVideoKey (review R2-m1)", () => {
  it("returns the key, null for a gone row, undefined when unknown", async () => {
    mockLifecycle.mockResolvedValueOnce({ ok: true, data: { status: "uploading", storagePath: "M/A/1.mp4", failureCode: null } });
    expect(await readMatchVideoKey("V")).toBe("M/A/1.mp4");
    mockLifecycle.mockResolvedValueOnce({ ok: true, data: null });
    expect(await readMatchVideoKey("V")).toBeNull();
    mockLifecycle.mockResolvedValueOnce({ ok: false, error: { code: "UNKNOWN", message: "offline" } });
    expect(await readMatchVideoKey("V")).toBeUndefined();
    mockLifecycle.mockRejectedValueOnce(new Error("boom"));
    expect(await readMatchVideoKey("V")).toBeUndefined();
  });
});

describe("upload reminder RPC outcomes (jits-8pyo)", () => {
  const PARAMS = { matchId: "M", durationMs: 1000, sizeBytes: 10 };

  it.each([
    ["ok", { ok: true, data: undefined }],
    ["missing", { ok: false, error: { code: "RPC_MISSING", message: "no such function" } }],
    ["failed", { ok: false, error: { code: "UNKNOWN", message: "offline" } }],
  ])("reads %s", async (want, res) => {
    mockMarkSaved.mockResolvedValue(res);
    mockDismissReminder.mockResolvedValue(res);
    await expect(markRecordingSaved(PARAMS)).resolves.toBe(want);
    await expect(dismissUploadReminder("M")).resolves.toBe(want);
  });

  it("a throw is a plain failure, never a throw", async () => {
    mockMarkSaved.mockRejectedValue(new Error("boom"));
    mockDismissReminder.mockRejectedValue(new Error("boom"));
    await expect(markRecordingSaved(PARAMS)).resolves.toBe("failed");
    await expect(dismissUploadReminder("M")).resolves.toBe("failed");
  });
});
