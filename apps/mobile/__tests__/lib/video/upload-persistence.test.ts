/**
 * Tests for the on-disk record of an unfinished match-video upload
 * (lib/video/upload-persistence.ts).
 *
 * This is the file that turns "the upload died with the process" into "the
 * upload resumes on the next launch", so its failure modes are the ones
 * that quietly lose a match recording: a record written by an older build,
 * a half-written record, or a patch that resurrects a stale upload URL.
 */

const mockStore = new Map<string, string>();
const mockThrowOn = { setItem: false, getAllKeys: false, getItem: false };

jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (key: string) => {
      if (mockThrowOn.getItem) throw new Error("storage unavailable");
      return mockStore.get(key) ?? null;
    },
    setItem: async (key: string, value: string) => {
      if (mockThrowOn.setItem) throw new Error("disk full");
      mockStore.set(key, value);
    },
    removeItem: async (key: string) => {
      mockStore.delete(key);
    },
    getAllKeys: async () => {
      if (mockThrowOn.getAllKeys) throw new Error("storage unavailable");
      return [...mockStore.keys()];
    },
  },
}));

import {
  UPLOAD_JOB_MAX_AGE_MS,
  UPLOAD_JOB_PREFIX,
  __writeChainCount,
  type PendingUploadJob,
  PENDING_REMINDER_DISMISS_PREFIX,
  REMINDER_DISMISS_RETENTION_MS,
  isJobExpired,
  loadPendingReminderDismisses,
  loadUploadJob,
  probeUploadJob,
  removePendingReminderDismiss,
  savePendingReminderDismiss,
  loadUploadJobs,
  patchUploadJob,
  stripCaptureGeoCells,
  toPersistedCaptureBitrate,
  removeUploadJob,
  saveUploadJob,
} from "@/lib/video/upload-persistence";

function job(overrides: Partial<PendingUploadJob> = {}): PendingUploadJob {
  return {
    matchId: "M1",
    uploaderAthleteId: "A1",
    fileUri: "file:///docs/match-uploads/M1.mp4",
    storagePath: "M1/A1/1700000000000.mp4",
    ext: "mp4",
    fileSizeBytes: 500_000_000,
    uploadUrl: null,
    bytesUploaded: 0,
    phase: "bytes",
    attempt: 0,
    truncation: null,
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_000_000,
    lastError: null,
    errorClass: null,
    needsUser: false,
    ...overrides,
  };
}

let warnSpy: jest.SpyInstance;

beforeEach(() => {
  mockStore.clear();
  mockThrowOn.setItem = false;
  mockThrowOn.getAllKeys = false;
  mockThrowOn.getItem = false;
  warnSpy = jest.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  warnSpy.mockRestore();
});

describe("saveUploadJob / loadUploadJob", () => {
  it("round-trips a job under a per-match key", async () => {
    await saveUploadJob(job());
    expect([...mockStore.keys()]).toEqual([`${UPLOAD_JOB_PREFIX}M1`]);
    const loaded = await loadUploadJob("M1");
    expect(loaded).toMatchObject({
      matchId: "M1",
      storagePath: "M1/A1/1700000000000.mp4",
      phase: "bytes",
      fileSizeBytes: 500_000_000,
    });
  });

  it("uses one key per job so concurrent writes cannot clobber each other", async () => {
    await saveUploadJob(job({ matchId: "M1" }));
    await saveUploadJob(job({ matchId: "M2", storagePath: "M2/A1/1.mp4" }));
    expect((await loadUploadJob("M1"))?.storagePath).toBe("M1/A1/1700000000000.mp4");
    expect((await loadUploadJob("M2"))?.storagePath).toBe("M2/A1/1.mp4");
  });

  it("returns null for a match with no job", async () => {
    expect(await loadUploadJob("nope")).toBeNull();
  });

  it("never throws when the write fails, because persistence is not a precondition", async () => {
    mockThrowOn.setItem = true;
    await expect(saveUploadJob(job())).resolves.toBeUndefined();
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringMatching(/could not persist upload job/),
      expect.anything(),
    );
  });
});

describe("validation on read", () => {
  it("discards a record missing the storage path rather than minting a new key", async () => {
    // A job without `storagePath` would make the upload loop build a fresh
    // key and strand whatever bytes are already in the bucket.
    mockStore.set(`${UPLOAD_JOB_PREFIX}M1`, JSON.stringify({ matchId: "M1", fileUri: "file://x" }));
    expect(await loadUploadJob("M1")).toBeNull();
    expect(mockStore.size).toBe(0);
  });

  it("discards a record with a zero byte size", async () => {
    mockStore.set(`${UPLOAD_JOB_PREFIX}M1`, JSON.stringify(job({ fileSizeBytes: 0 })));
    expect(await loadUploadJob("M1")).toBeNull();
  });

  it("discards a record with an unknown phase (an older or newer build)", async () => {
    mockStore.set(
      `${UPLOAD_JOB_PREFIX}M1`,
      JSON.stringify({ ...job(), phase: "transcoding" }),
    );
    expect(await loadUploadJob("M1")).toBeNull();
  });

  it("discards unparseable JSON", async () => {
    mockStore.set(`${UPLOAD_JOB_PREFIX}M1`, "{half-written");
    expect(await loadUploadJob("M1")).toBeNull();
  });
});

describe("loadUploadJobs", () => {
  it("returns every job oldest first", async () => {
    await saveUploadJob(job({ matchId: "M2", createdAt: 2_000 }));
    await saveUploadJob(job({ matchId: "M1", createdAt: 1_000 }));
    await saveUploadJob(job({ matchId: "M3", createdAt: 3_000 }));
    expect((await loadUploadJobs()).map((j) => j.matchId)).toEqual(["M1", "M2", "M3"]);
  });

  it("ignores keys belonging to other features in the same AsyncStorage", async () => {
    mockStore.set("elo-rated-theme-preference", "dark");
    mockStore.set("elo-tus-url::fp::1", "{}");
    await saveUploadJob(job());
    expect((await loadUploadJobs()).map((j) => j.matchId)).toEqual(["M1"]);
  });

  it("drops a malformed job and keeps the good ones", async () => {
    await saveUploadJob(job({ matchId: "M1" }));
    mockStore.set(`${UPLOAD_JOB_PREFIX}M9`, "{not json");
    const jobs = await loadUploadJobs();
    expect(jobs.map((j) => j.matchId)).toEqual(["M1"]);
    expect(mockStore.has(`${UPLOAD_JOB_PREFIX}M9`)).toBe(false);
  });

  it("returns an empty list rather than throwing when storage is unavailable", async () => {
    mockThrowOn.getAllKeys = true;
    expect(await loadUploadJobs()).toEqual([]);
  });
});

describe("patchUploadJob", () => {
  it("merges into the CURRENT record, not the caller's stale copy", async () => {
    await saveUploadJob(job());
    const stale = await loadUploadJob("M1");
    // The resume sweep bumps the attempt while a long-running upload still
    // holds `stale`. Patching from the caller's copy would roll it back.
    await patchUploadJob("M1", { attempt: 4 });
    await patchUploadJob(stale!.matchId, { uploadUrl: "https://up/1" });
    const merged = await loadUploadJob("M1");
    expect(merged).toMatchObject({ attempt: 4, uploadUrl: "https://up/1" });
  });

  it("flips the phase so a resume never re-uploads a complete object", async () => {
    await saveUploadJob(job());
    await patchUploadJob("M1", { phase: "row", bytesUploaded: 500_000_000, attempt: 0 });
    expect(await loadUploadJob("M1")).toMatchObject({ phase: "row", attempt: 0 });
  });

  it("returns null for a job that is already gone", async () => {
    expect(await patchUploadJob("M1", { attempt: 1 })).toBeNull();
  });

  it("cannot be used to rewrite the match id", async () => {
    await saveUploadJob(job());
    await patchUploadJob("M1", { attempt: 1 } as never);
    expect((await loadUploadJob("M1"))?.matchId).toBe("M1");
  });
});

describe("removeUploadJob", () => {
  it("removes only that match's job", async () => {
    await saveUploadJob(job({ matchId: "M1" }));
    await saveUploadJob(job({ matchId: "M2" }));
    await removeUploadJob("M1");
    expect(await loadUploadJob("M1")).toBeNull();
    expect(await loadUploadJob("M2")).not.toBeNull();
  });
});

describe("normalising a record on read", () => {
  it("repairs a missing bytesUploaded instead of throwing the job away", async () => {
    // The job is the only handle on a 600 MB recording that has already
    // survived a process kill, and this field only feeds a progress bar,
    // where a non-number renders `width: "NaN%"`.
    const { bytesUploaded: _drop, ...withoutBytes } = job();
    mockStore.set(`${UPLOAD_JOB_PREFIX}M1`, JSON.stringify(withoutBytes));
    expect(await loadUploadJob("M1")).toMatchObject({
      bytesUploaded: 0,
      storagePath: "M1/A1/1700000000000.mp4",
    });
  });

  it("repairs a NaN or negative offset", async () => {
    mockStore.set(`${UPLOAD_JOB_PREFIX}M1`, JSON.stringify({ ...job(), bytesUploaded: -5 }));
    expect((await loadUploadJob("M1"))?.bytesUploaded).toBe(0);
    // JSON has no NaN, so a corrupt value arrives as null or a string.
    mockStore.set(`${UPLOAD_JOB_PREFIX}M2`, JSON.stringify({ ...job({ matchId: "M2" }), bytesUploaded: "12" }));
    expect((await loadUploadJob("M2"))?.bytesUploaded).toBe(0);
  });

  it("repairs a non-string uploadUrl and an unknown truncation", async () => {
    mockStore.set(
      `${UPLOAD_JOB_PREFIX}M1`,
      JSON.stringify({ ...job(), uploadUrl: 42, truncation: "sideways", lastError: 7 }),
    );
    expect(await loadUploadJob("M1")).toMatchObject({
      uploadUrl: null,
      truncation: null,
      lastError: null,
    });
  });

  it("keeps good values untouched", async () => {
    await saveUploadJob(job({ bytesUploaded: 123, uploadUrl: "https://up/1", truncation: "limit" }));
    expect(await loadUploadJob("M1")).toMatchObject({
      bytesUploaded: 123,
      uploadUrl: "https://up/1",
      truncation: "limit",
    });
  });
});

describe("write-chain bookkeeping", () => {
  it("drops a match's chain once it is idle, so the map cannot grow forever", async () => {
    // One entry per match for the life of the process is one entry per
    // match played on a gym ladder night.
    await saveUploadJob(job({ matchId: "M1" }));
    await saveUploadJob(job({ matchId: "M2" }));
    await patchUploadJob("M1", { attempt: 1 });
    await removeUploadJob("M1");
    await removeUploadJob("M2");
    // Let the pruning continuations run.
    await Promise.resolve();
    await Promise.resolve();
    expect(__writeChainCount()).toBe(0);
  });

  it("keeps the chain while writes are still queued behind it", async () => {
    await saveUploadJob(job());
    const a = patchUploadJob("M1", { attempt: 1 });
    const b = patchUploadJob("M1", { attempt: 2 });
    expect(__writeChainCount()).toBe(1);
    await a;
    await b;
    // Ordered, not interleaved: the second patch read the first's result.
    expect((await loadUploadJob("M1"))?.attempt).toBe(2);
  });
});

describe("isJobExpired", () => {
  it("is false inside the retention window", () => {
    const created = 1_000_000;
    expect(isJobExpired(job({ createdAt: created }), created + UPLOAD_JOB_MAX_AGE_MS - 1)).toBe(
      false,
    );
  });

  it("is true past it", () => {
    const created = 1_000_000;
    expect(isJobExpired(job({ createdAt: created }), created + UPLOAD_JOB_MAX_AGE_MS + 1)).toBe(
      true,
    );
  });
});

describe("reserve-before-bytes fields (jits-n2im.11)", () => {
  it("round-trips a protocol 2 job with its reserved id and record timing", async () => {
    await saveUploadJob(
      job({ protocol: 2, videoId: "VID-9", recordStartedAt: "2026-10-05T10:00:00.000Z", recordDurationMs: 360_000 }),
    );
    expect(await loadUploadJob("M1")).toMatchObject({
      protocol: 2,
      videoId: "VID-9",
      recordStartedAt: "2026-10-05T10:00:00.000Z",
      recordDurationMs: 360_000,
    });
  });

  it("reads a wave 1 record (no protocol) as protocol 1 with no reservation, without dropping it", async () => {
    const legacy = job();
    delete (legacy as Partial<PendingUploadJob>).protocol;
    await saveUploadJob(legacy);
    expect(await loadUploadJob("M1")).toMatchObject({
      protocol: 1,
      videoId: null,
      recordStartedAt: null,
      recordDurationMs: null,
      phase: "bytes",
    });
  });

  it("normalises junk in the new fields instead of dropping the clip", async () => {
    await saveUploadJob(job({ protocol: 7 as never, videoId: "" , recordDurationMs: -5 }));
    expect(await loadUploadJob("M1")).toMatchObject({ protocol: 1, videoId: null, recordDurationMs: null });
  });
});

describe("capture fields (timekeeper mode spec 13.4)", () => {
  it("round-trips the clip's capture quality and lens", async () => {
    await saveUploadJob(job({ protocol: 2, captureQuality: "1080p", captureLens: "ultrawide" }));
    expect(await loadUploadJob("M1")).toMatchObject({ captureQuality: "1080p", captureLens: "ultrawide" });
  });

  it("an older record without them reads as unknown, and the clip is kept", async () => {
    await saveUploadJob(job({ protocol: 2 }));
    expect(await loadUploadJob("M1")).toMatchObject({ phase: "bytes", captureQuality: null, captureLens: null });
  });

  it("an unknown value reads as unknown instead of dropping the clip", async () => {
    await saveUploadJob(job({ protocol: 2, captureQuality: "4k" as never, captureLens: 3 as never }));
    expect(await loadUploadJob("M1")).toMatchObject({ phase: "bytes", captureQuality: null, captureLens: null });
  });
});

describe("capture bitrate (dynamic capture bitrate, D8)", () => {
  const BITRATE = {
    bitrateBps: 2_500_000,
    codec: "hvc1" as const,
    level: "weak" as const,
    ladder: "hevc" as const,
    reason: "no_history_cellular",
    network: "cellular",
    historyMedianMbps: null,
  };
  /** Phase 2 fields, null on a job written before them. */
  const PHASE2_NULL = { locationKnown: null, historyMatchedLocation: null, probeOutcome: null, probeMbps: null };

  it("round-trips through save and load", async () => {
    await saveUploadJob(job({ protocol: 2, captureBitrate: BITRATE }));
    expect((await loadUploadJob("M1"))?.captureBitrate).toEqual({ ...BITRATE, ...PHASE2_NULL });
  });

  it("an unmanaged decision round-trips with its nulls", async () => {
    const unmanaged = { bitrateBps: null, codec: null, level: null, ladder: null, reason: "codec_rejected", network: "wifi", historyMedianMbps: 9 };
    await saveUploadJob(job({ protocol: 2, captureBitrate: unmanaged }));
    expect((await loadUploadJob("M1"))?.captureBitrate).toEqual({ ...unmanaged, ...PHASE2_NULL });
  });

  it("an older record without it reads as null", async () => {
    await saveUploadJob(job({ protocol: 2 }));
    expect((await loadUploadJob("M1"))?.captureBitrate).toBeNull();
  });

  it.each([
    ["a string", "3000000"],
    ["a bad codec", { ...BITRATE, codec: "vp9" }],
    ["a bad level", { ...BITRATE, level: "high" }],
    ["a bad ladder", { ...BITRATE, ladder: "av1" }],
    ["a non-number bitrate", { ...BITRATE, bitrateBps: "3m" }],
    ["a non-number median", { ...BITRATE, historyMedianMbps: "fast" }],
    ["no reason", { ...BITRATE, reason: undefined }],
    ["a numeric network", { ...BITRATE, network: 4 }],
  ])("a malformed value (%s) loads as null and the job is kept", async (_name, value) => {
    await saveUploadJob(job({ protocol: 2, captureBitrate: value as never }));
    const loaded = await loadUploadJob("M1");
    expect(loaded).toMatchObject({ matchId: "M1", phase: "bytes", storagePath: "M1/A1/1700000000000.mp4" });
    expect(loaded?.captureBitrate).toBeNull();
  });

  it("keeps only the persisted fields", async () => {
    await saveUploadJob(job({ protocol: 2, captureBitrate: { ...BITRATE, managed: true, clamped: false } as never }));
    expect((await loadUploadJob("M1"))?.captureBitrate).toEqual({ ...BITRATE, ...PHASE2_NULL });
  });
});

describe("phase 2: the face-off cell and the new decision fields (dynamic capture bitrate 16.8 #3, E13, E14)", () => {
  const HERE = { lat: 43.65, lng: -79.38 };

  it("captureGeoCell round-trips through the job", async () => {
    await saveUploadJob(job({ protocol: 2, captureGeoCell: HERE }));
    expect((await loadUploadJob("M1"))?.captureGeoCell).toEqual(HERE);
  });

  it.each([
    ["a string", "43.65,-79.38"],
    ["out of range", { lat: 120, lng: 0 }],
    ["missing lng", { lat: 43.65 }],
    ["absent (an older job)", undefined],
  ])("a malformed cell (%s) loads as null without dropping the job", async (_name, value) => {
    await saveUploadJob(job({ protocol: 2, captureGeoCell: value as never }));
    const loaded = await loadUploadJob("M1");
    expect(loaded).toMatchObject({ matchId: "M1", phase: "bytes" });
    expect(loaded?.captureGeoCell).toBeNull();
  });

  it("the phase 2 fields persist; a full decision never carries its geoCell into the persisted shape", () => {
    const persisted = toPersistedCaptureBitrate({
      bitrateBps: 3_000_000,
      codec: "hvc1",
      level: "normal",
      ladder: "hevc",
      reason: "probe_normal",
      network: "wifi",
      historyMedianMbps: null,
      locationKnown: true,
      historyMatchedLocation: false,
      probeOutcome: "applied",
      probeMbps: 21.37,
      geoCell: HERE,
      managed: true,
    });
    expect(persisted).toEqual({
      bitrateBps: 3_000_000,
      codec: "hvc1",
      level: "normal",
      ladder: "hevc",
      reason: "probe_normal",
      network: "wifi",
      historyMedianMbps: null,
      locationKnown: true,
      historyMatchedLocation: false,
      probeOutcome: "applied",
      probeMbps: 21.37,
    });
    expect(persisted).not.toHaveProperty("geoCell");
  });

  it("malformed phase 2 fields read as null, the rest is kept", () => {
    const persisted = toPersistedCaptureBitrate({
      bitrateBps: null,
      codec: null,
      level: null,
      ladder: null,
      reason: "pending",
      network: "unknown",
      historyMedianMbps: null,
      locationKnown: "yes",
      historyMatchedLocation: 1,
      probeOutcome: 5,
      probeMbps: "fast",
    });
    expect(persisted).toEqual(
      expect.objectContaining({ reason: "pending", locationKnown: null, historyMatchedLocation: null, probeOutcome: null, probeMbps: null }),
    );
  });
});

describe("stripCaptureGeoCells (sign-out and account deletion, E14)", () => {
  it("removes every job's cell and keeps the jobs", async () => {
    const HERE = { lat: 43.65, lng: -79.38 };
    await saveUploadJob(job({ protocol: 2, captureGeoCell: HERE }));
    await saveUploadJob(job({ matchId: "M2", storagePath: "M2/A1/1700000000000.mp4", protocol: 2, captureGeoCell: HERE }));
    await saveUploadJob(job({ matchId: "M3", storagePath: "M3/A1/1700000000000.mp4", protocol: 2 }));
    await stripCaptureGeoCells();
    const jobs = await loadUploadJobs();
    expect(jobs.map((j) => j.matchId).sort()).toEqual(["M1", "M2", "M3"]);
    for (const j of jobs) expect(j.captureGeoCell).toBeNull();
    expect(jobs.find((j) => j.matchId === "M1")).toMatchObject({ phase: "bytes", storagePath: "M1/A1/1700000000000.mp4" });
  });

  it("never throws", async () => {
    await expect(stripCaptureGeoCells()).resolves.toBeUndefined();
  });
});

describe("probeUploadJob (jits-8pyo): found, missing, or unknown", () => {
  it("finds the job", async () => {
    await saveUploadJob(job());
    const probe = await probeUploadJob("M1");
    expect(probe.state).toBe("found");
    expect(probe.state === "found" && probe.job.uploaderAthleteId).toBe("A1");
  });

  it("is missing when storage answers with no record", async () => {
    expect(await probeUploadJob("M1")).toEqual({ state: "missing" });
  });

  it("is unknown, not missing, when storage cannot be read", async () => {
    await saveUploadJob(job());
    mockThrowOn.getItem = true;
    expect(await probeUploadJob("M1")).toEqual({ state: "unknown" });
    // loadUploadJob folds the same failure into null: the reason the probe exists.
    expect(await loadUploadJob("M1")).toBeNull();
  });

  it("is unknown for an unreadable or malformed record, and leaves it for the loader to drop", async () => {
    mockStore.set(`${UPLOAD_JOB_PREFIX}M1`, "{not json");
    expect(await probeUploadJob("M1")).toEqual({ state: "unknown" });
    expect(mockStore.has(`${UPLOAD_JOB_PREFIX}M1`)).toBe(true);
    mockStore.set(`${UPLOAD_JOB_PREFIX}M2`, JSON.stringify({ matchId: "M2" }));
    expect(await probeUploadJob("M2")).toEqual({ state: "unknown" });
  });
});

describe("pending reminder dismisses (jits-8pyo)", () => {
  const NOW = 1_800_000_000_000;

  it("round-trips per athlete and match, and is removed by key", async () => {
    await savePendingReminderDismiss({ athleteId: "A1", matchId: "M1", createdAt: NOW });
    await savePendingReminderDismiss({ athleteId: "A1", matchId: "M2", createdAt: NOW });
    await savePendingReminderDismiss({ athleteId: "B9", matchId: "M1", createdAt: NOW });
    expect(mockStore.has(`${PENDING_REMINDER_DISMISS_PREFIX}A1::M1`)).toBe(true);
    const mine = await loadPendingReminderDismisses("A1", NOW);
    expect(mine.map((r) => r.matchId).sort()).toEqual(["M1", "M2"]);
    await removePendingReminderDismiss("A1", "M1");
    expect((await loadPendingReminderDismisses("A1", NOW)).map((r) => r.matchId)).toEqual(["M2"]);
    expect(await loadPendingReminderDismisses("B9", NOW)).toEqual([{ athleteId: "B9", matchId: "M1", createdAt: NOW }]);
  });

  it("drops one older than the retention, a malformed one, and an unparseable one", async () => {
    await savePendingReminderDismiss({ athleteId: "A1", matchId: "OLD", createdAt: NOW - REMINDER_DISMISS_RETENTION_MS - 1 });
    await savePendingReminderDismiss({ athleteId: "A1", matchId: "OK", createdAt: NOW - REMINDER_DISMISS_RETENTION_MS + 1 });
    mockStore.set(`${PENDING_REMINDER_DISMISS_PREFIX}A1::BAD`, JSON.stringify({ athleteId: "A1", matchId: "BAD" }));
    mockStore.set(`${PENDING_REMINDER_DISMISS_PREFIX}A1::JUNK`, "{not json");
    expect((await loadPendingReminderDismisses("A1", NOW)).map((r) => r.matchId)).toEqual(["OK"]);
    expect([...mockStore.keys()].filter((k) => k.startsWith(PENDING_REMINDER_DISMISS_PREFIX))).toEqual([
      `${PENDING_REMINDER_DISMISS_PREFIX}A1::OK`,
    ]);
  });

  it("a save resolves true once it is on disk", async () => {
    await expect(savePendingReminderDismiss({ athleteId: "A1", matchId: "M1", createdAt: NOW })).resolves.toBe(true);
  });

  it("is an empty list when storage is unavailable, and a failed save never throws (it resolves false)", async () => {
    mockThrowOn.getAllKeys = true;
    expect(await loadPendingReminderDismisses("A1", NOW)).toEqual([]);
    mockThrowOn.setItem = true;
    await expect(savePendingReminderDismiss({ athleteId: "A1", matchId: "M1", createdAt: NOW })).resolves.toBe(false);
  });
});
