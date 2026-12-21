/**
 * Pure recovery policy (lib/video/upload-recovery.ts, jits-oibe.3): the
 * two-phase stall tracker and the failure kinds that pick a retry budget.
 */
import { classifyByteAttempt, createStallTracker } from "@/lib/video/upload-recovery";

const CHUNK = 6 * 1024 * 1024;
const TOTAL = 100 * CHUNK;

function tracker(msPerChunk: number | null = null) {
  return createStallTracker({ stallTimeoutMs: 45_000, ackTimeoutMs: 90_000, chunkSize: CHUNK, totalBytes: TOTAL, msPerChunk, now: 0 });
}

function httpError(status: number, message = "boom"): Error {
  const err = new Error(message) as Error & { originalResponse: unknown };
  err.originalResponse = { getStatus: () => status };
  return err;
}

describe("createStallTracker", () => {
  it("before any event (creation POST / HEAD in flight) uses the send stall", () => {
    const t = tracker();
    expect(t.isStalled(44_999)).toBe(false);
    expect(t.isStalled(45_000)).toBe(true);
  });

  it("any progress event is activity while sending, even an unchanged count", () => {
    const t = tracker();
    t.onSent(0, 0);
    t.onSent(10, 40_000);
    t.onSent(10, 80_000);
    expect(t.isStalled(124_999)).toBe(false);
    expect(t.describe(125_000)).toEqual({ phase: "sending", quietMs: 45_000, limitMs: 45_000 });
    expect(t.isStalled(125_000)).toBe(true);
  });

  it("switches to the ack phase once the chunk body is fully sent", () => {
    const t = tracker();
    t.onSent(0, 0);
    t.onSent(CHUNK, 10_000);
    expect(t.describe(60_000)).toEqual({ phase: "awaiting_ack", quietMs: 50_000, limitMs: 90_000 });
    expect(t.isStalled(99_999)).toBe(false);
    expect(t.isStalled(100_000)).toBe(true);
  });

  it("resumes mid-file: the first event is the server offset the chunk starts from", () => {
    const t = tracker();
    t.onSent(10 * CHUNK, 0);
    t.onSent(10 * CHUNK + 1_000, 1_000);
    expect(t.describe(2_000).phase).toBe("sending");
    t.onSent(11 * CHUNK, 3_000);
    expect(t.describe(4_000).phase).toBe("awaiting_ack");
  });

  it("a short final chunk ends at the total", () => {
    const t = createStallTracker({ stallTimeoutMs: 45_000, ackTimeoutMs: 90_000, chunkSize: CHUNK, totalBytes: CHUNK + 100, msPerChunk: null, now: 0 });
    t.onSent(0, 0);
    t.onConfirmed(CHUNK, 1_000);
    t.onSent(CHUNK + 100, 2_000);
    expect(t.describe(3_000).phase).toBe("awaiting_ack");
  });

  it("a confirm starts the next chunk in the sending phase and measures the pace", () => {
    const t = tracker();
    t.onSent(0, 0);
    t.onSent(CHUNK, 50_000);
    t.onConfirmed(CHUNK, 80_000);
    expect(t.msPerChunk()).toBe(80_000);
    expect(t.describe(80_000)).toEqual({ phase: "sending", quietMs: 0, limitMs: 160_000 });
  });

  it("scales a partial-chunk sample, but ignores one under half a chunk", () => {
    const t = tracker();
    t.onSent(0, 0);
    t.onConfirmed(CHUNK / 2, 30_000);
    expect(t.msPerChunk()).toBe(60_000);
    t.onConfirmed(CHUNK / 2 + 1_000, 90_000);
    expect(t.msPerChunk()).toBe(60_000);
  });

  it("the slow-link floor only ever relaxes a limit", () => {
    const fast = tracker(1_000);
    expect(fast.describe(0).limitMs).toBe(45_000);
    const slow = tracker(100_000);
    expect(slow.describe(0).limitMs).toBe(200_000);
    slow.onSent(0, 0);
    slow.onSent(CHUNK, 0);
    expect(slow.describe(0).limitMs).toBe(200_000);
  });

  it("ping keeps the sending phase alive", () => {
    const t = tracker();
    t.ping(40_000);
    expect(t.isStalled(84_999)).toBe(false);
  });
});

describe("classifyByteAttempt", () => {
  it.each([
    [new Error("Network request failed"), "transient"],
    [new Error("Upload aborted"), "transient"],
    [httpError(408), "transient"],
    [httpError(504), "transient"],
    [httpError(423), "transient"],
    [httpError(500, "response code: 500, response text: failed to acquire lock"), "transient"],
    [httpError(400, "response text: the object is locked"), "transient"],
    [httpError(401), "auth"],
    [httpError(409), "conflict"],
    [httpError(412), "conflict"],
    [httpError(204, "tus: invalid or missing offset value"), "conflict"],
    [httpError(400, "response text: Upload-Offset mismatch"), "conflict"],
    [httpError(500), "hard"],
    [httpError(503), "hard"],
    [httpError(429), "hard"],
    [httpError(404), "hard"],
    [httpError(403), "fatal"],
    [httpError(403, "locked out"), "fatal"],
    [httpError(413), "fatal"],
    [httpError(400), "fatal"],
    [new Error("Not signed in"), "fatal"],
    [new Error("Videos must be under 2 GB."), "fatal"],
  ] as const)("%s -> %s", (err, kind) => {
    expect(classifyByteAttempt(err).kind).toBe(kind);
  });

  it("only a gone upload (404 / 410) resets the URL", () => {
    expect(classifyByteAttempt(httpError(404)).resetUploadUrl).toBe(true);
    expect(classifyByteAttempt(httpError(410)).resetUploadUrl).toBe(true);
    expect(classifyByteAttempt(httpError(409)).resetUploadUrl).toBe(false);
    expect(classifyByteAttempt(httpError(503)).resetUploadUrl).toBe(false);
  });

  it("does not mistake 'block' for a lock", () => {
    expect(classifyByteAttempt(httpError(400, "response text: blocked by policy")).kind).toBe("fatal");
  });
});
