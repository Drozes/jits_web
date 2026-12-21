/**
 * Pure recovery policy (lib/video/upload-recovery.ts, jits-oibe.3): the
 * two-phase stall tracker and the failure kinds that pick a retry budget.
 */
import { classifyByteAttempt, createStallTracker, tusMessageParts } from "@/lib/video/upload-recovery";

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

/** A message exactly as tus-js-client 4's DetailedError builds it. */
function tusError(status: number, summary: string, opts: { url?: string; body?: string; method?: string } = {}): Error {
  const url = opts.url ?? "https://ref.supabase.co/storage/v1/upload/resumable/abc123";
  return httpError(
    status,
    `${summary}, originated from request (method: ${opts.method ?? "PATCH"}, url: ${url}, response code: ${status},` +
      ` response text: ${opts.body ?? ""}, request id: n/a)`,
  );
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
    // Sending: no floor. The next chunk's ack wait gets 2 x 80 s.
    expect(t.describe(80_000)).toEqual({ phase: "sending", quietMs: 0, limitMs: 45_000 });
    t.onSent(2 * CHUNK, 81_000);
    expect(t.describe(81_000)).toEqual({ phase: "awaiting_ack", quietMs: 0, limitMs: 160_000 });
  });

  it("scales a partial-chunk sample, but ignores one under half a chunk", () => {
    const t = tracker();
    t.onSent(0, 0);
    t.onConfirmed(CHUNK / 2, 30_000);
    expect(t.msPerChunk()).toBe(60_000);
    t.onConfirmed(CHUNK / 2 + 1_000, 90_000);
    expect(t.msPerChunk()).toBe(60_000);
  });

  it("the slow-link floor only ever relaxes the ack limit", () => {
    const fast = tracker(1_000);
    fast.onSent(0, 0);
    fast.onSent(CHUNK, 0);
    expect(fast.describe(0)).toMatchObject({ phase: "awaiting_ack", limitMs: 90_000 });
    const slow = tracker(100_000);
    slow.onSent(0, 0);
    slow.onSent(CHUNK, 0);
    expect(slow.describe(0)).toMatchObject({ phase: "awaiting_ack", limitMs: 200_000 });
  });

  it("the sending phase gets no floor: live progress events are the signal there", () => {
    const slow = tracker(100_000);
    expect(slow.describe(0)).toMatchObject({ phase: "sending", limitMs: 45_000 });
    slow.onSent(0, 0);
    slow.onSent(1_000, 1_000);
    expect(slow.describe(1_000)).toMatchObject({ phase: "sending", limitMs: 45_000 });
    expect(slow.isStalled(46_000)).toBe(true);
  });

  it("caps the floor at max(4 x ack, 10 min)", () => {
    // A crawling 1 000 s chunk would otherwise mean a 2 000 s wait.
    const crawl = tracker(1_000_000);
    crawl.onSent(0, 0);
    crawl.onSent(CHUNK, 0);
    expect(crawl.describe(0).limitMs).toBe(600_000);
    expect(crawl.isStalled(599_999)).toBe(false);
    expect(crawl.isStalled(600_000)).toBe(true);
    // A larger ack timeout raises the cap to four of them.
    const longAck = createStallTracker({ stallTimeoutMs: 45_000, ackTimeoutMs: 200_000, chunkSize: CHUNK, totalBytes: TOTAL, msPerChunk: 1_000_000, now: 0 });
    longAck.onSent(0, 0);
    longAck.onSent(CHUNK, 0);
    expect(longAck.describe(0).limitMs).toBe(800_000);
  });

  it("resetPace forgets the measured pace (network changed)", () => {
    const t = tracker(100_000);
    t.onSent(0, 0);
    t.onSent(CHUNK, 0);
    expect(t.describe(0).limitMs).toBe(200_000);
    t.resetPace();
    expect(t.msPerChunk()).toBeNull();
    expect(t.describe(0).limitMs).toBe(90_000);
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
    [tusError(204, "tus: invalid or missing offset value"), "transient"],
    [tusError(200, "tus: invalid or missing offset value", { method: "HEAD" }), "transient"],
    // Only a real 409 / 412 is a conflict, whatever the body says.
    [httpError(400, "response text: Upload-Offset mismatch"), "fatal"],
    [tusError(400, "tus: unexpected response while uploading chunk", { body: "Upload-Offset mismatch" }), "fatal"],
    [tusError(500, "tus: unexpected response while uploading chunk", { body: "invalid offset" }), "hard"],
    [tusError(503, "tus: unexpected response while uploading chunk", { url: "https://x/upload/resumable/offset-1" }), "hard"],
    [tusError(409, "tus: unexpected response while uploading chunk", { body: "Upload-Offset conflict" }), "conflict"],
    [tusError(423, "tus: upload is currently locked; retry later", { method: "HEAD" }), "transient"],
    [tusError(500, "tus: unexpected response while uploading chunk", { body: "failed to acquire lock" }), "transient"],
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

  it("never reads 'offset' or 'lock' out of the upload URL", () => {
    const url = "https://ref.supabase.co/storage/v1/upload/resumable/a-lock-offset-b";
    expect(classifyByteAttempt(tusError(503, "tus: unexpected response while uploading chunk", { url })).kind).toBe("hard");
    expect(classifyByteAttempt(tusError(404, "tus: unexpected response while uploading chunk", { url }))).toEqual({
      kind: "hard",
      status: 404,
      resetUploadUrl: true,
    });
  });

  it("a 2xx without an offset keeps the URL", () => {
    expect(classifyByteAttempt(tusError(204, "tus: invalid or missing offset value")).resetUploadUrl).toBe(false);
  });
});

describe("tusMessageParts", () => {
  it("splits tus's summary from the request details", () => {
    const err = tusError(500, "tus: unexpected response while uploading chunk", { body: "a, b, c" });
    expect(tusMessageParts(err.message)).toEqual({
      summary: "tus: unexpected response while uploading chunk",
      responseText: "a, b, c",
    });
  });

  it("drops a causing error from the summary", () => {
    const message =
      "tus: failed to upload chunk at offset 0, caused by Error: Network request failed, originated from request" +
      " (method: PATCH, url: https://x, response code: n/a, response text: n/a, request id: n/a)";
    expect(tusMessageParts(message)).toEqual({ summary: "tus: failed to upload chunk at offset 0", responseText: "n/a" });
  });

  it("keeps any other error's message whole", () => {
    expect(tusMessageParts("Network request failed")).toEqual({ summary: "Network request failed", responseText: "" });
  });
});
