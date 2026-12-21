/**
 * The server-side upload event log (lib/video/upload-event-log.ts,
 * jits-oibe.2): buffering, the cap, persistence across a relaunch, the flush
 * triggers, the progress throttle, failure swallowing, and that a throwing
 * RPC never reaches an upload path call.
 *
 * The Supabase client is doubled; `logUploadEvents` (shared) runs for real.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import { AppState } from "react-native";

const mockRpc = jest.fn();
jest.mock("@/lib/supabase/client", () => ({
  supabase: { rpc: (...a: unknown[]) => mockRpc(...a) },
}));
let mockUuid = 0;
jest.mock("expo-crypto", () => ({ randomUUID: () => `uuid-${++mockUuid}` }));
jest.mock("expo-device", () => ({ modelId: "iPhone15,2", modelName: "iPhone 14 Pro", osVersion: "18.2" }));
jest.mock("@/lib/updates/app-version", () => ({
  readAppVersionInfo: () => ({ appVersion: "1.1.0", buildNumber: "45", updateId: "9287a1e5-ffff", isEmbeddedLaunch: false }),
}));

import {
  UPLOAD_EVENT_AUTH_RETRIES,
  UPLOAD_EVENT_BUFFER_MAX,
  UPLOAD_EVENT_FLUSH_AT,
  UPLOAD_EVENT_FLUSH_INTERVAL_MS,
  UPLOAD_EVENT_FLUSH_WATCHDOG_MS,
  UPLOAD_EVENT_PERSIST_DEBOUNCE_MS,
  UPLOAD_EVENT_PROGRESS_INTERVAL_MS,
  UPLOAD_EVENT_RPC_MISSING_BACKOFF_MS,
  UPLOAD_EVENT_RUN_IDLE_MS,
  UPLOAD_EVENT_STORAGE_KEY,
  __peekUploadEventsForTests,
  __resetUploadEventLogForTests,
  bindUploadEventLog,
  flatUploadEventDetail,
  flushUploadEvents,
  setUploadEventAccount,
  uploadAttemptFailed,
  uploadAttemptStarted,
  uploadAttemptSucceeded,
  uploadParked,
  uploadProgress,
  uploadRunEnded,
  uploadRunStarted,
  uploadStalled,
  uploadTransportChanged,
} from "@/lib/video/upload-event-log";
import { LOG_UPLOAD_EVENTS_TIMEOUT_MS } from "@jits/shared/api/match-video-upload";

const SIZE = 600_000_000;
const OK = { data: null, error: null, status: 204 };
const NETWORK = { data: null, error: { code: "", message: "TypeError: Network request failed", details: "", hint: "" }, status: 0 };
const MISSING = { data: null, error: { code: "PGRST202", message: "no fn", details: "", hint: "" }, status: 404 };
const REJECTED = { data: null, error: { code: "22023", message: "bad", details: "", hint: "" }, status: 400 };
const SERVER_ERROR = { data: null, error: { code: "XX000", message: "boom", details: "", hint: "" }, status: 500 };
const RATE_LIMITED = { data: null, error: { code: "", message: "slow down", details: "", hint: "" }, status: 429 };
const UNAUTHORIZED = { data: null, error: { code: "PGRST301", message: "JWT expired", details: "", hint: "" }, status: 401 };
const RLS_REFUSED = { data: null, error: { code: "42501", message: "denied", details: "", hint: "" }, status: 403 };

type AppListener = (s: string) => void;
let appListener: AppListener | null = null;
let netListener: ((s: unknown) => void) | null = null;

function sentBatches(): Array<Array<Record<string, unknown>>> {
  return mockRpc.mock.calls
    .filter(([fn]) => fn === "log_upload_events")
    .map(([, args]) => (args as { p_events: Array<Record<string, unknown>> }).p_events);
}
const sentEvents = () => sentBatches().flat();

/** Run due timers and let the async flush/persist chains settle. */
async function settle(ms = 0): Promise<void> {
  await jest.advanceTimersByTimeAsync(ms);
  for (let i = 0; i < 5; i++) await Promise.resolve();
  await jest.advanceTimersByTimeAsync(0);
}

/** The runner generation the manager passes as the run token. */
const T = 1;

function startAttempt(matchId = "M1", videoId: string | null = "V1", attempt = 1, token = T): void {
  uploadAttemptStarted({ matchId, token, videoId, offsetBytes: 0, totalBytes: SIZE, attempt });
}

beforeEach(async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date("2026-12-21T12:00:00Z"));
  __resetUploadEventLogForTests();
  await AsyncStorage.clear();
  mockRpc.mockReset().mockResolvedValue(OK);
  mockUuid = 0;
  appListener = null;
  netListener = null;
  jest.spyOn(AppState, "addEventListener").mockImplementation((_t, fn) => {
    appListener = fn as AppListener;
    return { remove: jest.fn() };
  });
  (NetInfo.addEventListener as jest.Mock).mockImplementation((fn: (s: unknown) => void) => {
    netListener = fn;
    return () => undefined;
  });
});

afterEach(() => {
  __resetUploadEventLogForTests();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe("buffering", () => {
  it("records an attempt's events with ids, offsets and the device facts only", () => {
    startAttempt();
    uploadAttemptFailed({ matchId: "M1", token: T, httpStatus: 503, errorCode: "server", retryable: true, attempt: 1 });
    const [started, failed] = __peekUploadEventsForTests();
    expect(started).toMatchObject({
      video_id: "V1",
      attempt_id: "uuid-1",
      event: "attempt_started",
      occurred_at: "2026-12-21T12:00:00.000Z",
      offset_bytes: 0,
      total_bytes: SIZE,
      transport: "tus",
      device_class: "iPhone15,2",
      os: expect.stringMatching(/ 18\.2$/),
      app_version: "1.1.0 (45) ota 9287a1e5",
      detail: { attempt: 1 },
    });
    expect(failed).toMatchObject({ event: "attempt_failed", http_status: 503, error_code: "server", attempt_id: "uuid-1" });
  });

  it("a resume shares its id with the first attempt; later attempts get their own", () => {
    uploadRunStarted({ matchId: "M1", token: T, videoId: "V1", offsetBytes: 10, totalBytes: SIZE, trigger: "resume" });
    startAttempt("M1", "V1", 1);
    startAttempt("M1", "V1", 2);
    const events = __peekUploadEventsForTests();
    expect(events.map((e) => [e.event, e.attempt_id])).toEqual([
      ["resumed", "uuid-1"],
      ["attempt_started", "uuid-1"],
      ["attempt_started", "uuid-2"],
    ]);
    expect(events[0]).toMatchObject({ offset_bytes: 10, detail: { trigger: "resume" } });
  });

  it("a fresh start records no resumed event", () => {
    uploadRunStarted({ matchId: "M1", token: T, videoId: null, offsetBytes: 0, totalBytes: SIZE, trigger: "start" });
    expect(__peekUploadEventsForTests()).toEqual([]);
  });

  it("records nothing without a video id (a legacy job before its row exists)", () => {
    startAttempt("M1", null);
    uploadStalled({ matchId: "M1", token: T, idleMs: 120_000, attempt: 1 });
    expect(__peekUploadEventsForTests()).toEqual([]);
  });

  it("stalled, succeeded and parked carry their codes; parked ends the run", () => {
    startAttempt();
    uploadProgress("M1", T, 1234, SIZE);
    uploadStalled({ matchId: "M1", token: T, idleMs: 120_000, attempt: 1 });
    uploadAttemptSucceeded("M1", T);
    uploadParked({
      matchId: "M1",
      token: T,
      videoId: "V1",
      offsetBytes: SIZE,
      totalBytes: SIZE,
      errorCode: "x".repeat(100),
      httpStatus: null,
      phase: "row",
      disposition: "paused",
    });
    const events = __peekUploadEventsForTests();
    expect(events.map((e) => e.event)).toEqual(["attempt_started", "stalled", "attempt_succeeded", "parked"]);
    expect(events[1]).toMatchObject({ offset_bytes: 1234, detail: { idle_ms: 120_000, attempt: 1 } });
    expect(events[2]).toMatchObject({ offset_bytes: SIZE });
    expect(events[3].error_code).toHaveLength(64);
    expect(events[3].detail).toEqual({ phase: "row", disposition: "paused" });
    // The run is over: a stall for it now records nothing.
    uploadStalled({ matchId: "M1", token: T, idleMs: 1, attempt: 1 });
    expect(__peekUploadEventsForTests()).toHaveLength(4);
  });

  it("stalled carries the watchdog phase and limit; attempt_failed the recovery class and a network restart (jits-oibe.3)", () => {
    startAttempt();
    uploadStalled({ matchId: "M1", token: T, idleMs: 91_000, attempt: 1, phase: "awaiting_ack", limitMs: 90_000 });
    uploadAttemptFailed({ matchId: "M1", token: T, httpStatus: null, errorCode: "server", retryable: true, attempt: 1, attemptClass: "transient", networkRestart: true });
    uploadAttemptFailed({ matchId: "M1", token: T, httpStatus: 401, errorCode: "auth", retryable: true, attempt: 2, attemptClass: "auth", networkRestart: false });
    const [, stalled, restarted, auth] = __peekUploadEventsForTests();
    expect(stalled.detail).toEqual({ idle_ms: 91_000, attempt: 1, phase: "awaiting_ack", limit_ms: 90_000 });
    expect(restarted.detail).toEqual({ attempt: 1, retryable: true, attempt_class: "transient", network_restart: true });
    // No restart: the key is left out, not written false.
    expect(auth.detail).toEqual({ attempt: 2, retryable: true, attempt_class: "auth" });
    expect(auth).toMatchObject({ http_status: 401, error_code: "auth" });
  });

  it("caps the buffer, dropping the oldest", () => {
    startAttempt();
    for (let i = 0; i < UPLOAD_EVENT_BUFFER_MAX + 50; i++) {
      uploadAttemptFailed({ matchId: "M1", token: T, httpStatus: i, errorCode: "server", retryable: true, attempt: i });
    }
    const events = __peekUploadEventsForTests();
    expect(events).toHaveLength(UPLOAD_EVENT_BUFFER_MAX);
    expect(events[0].http_status).toBe(50);
    expect(events[events.length - 1].http_status).toBe(UPLOAD_EVENT_BUFFER_MAX + 49);
  });
});

describe("progress throttle", () => {
  it("at most one progress event per attempt per window", async () => {
    startAttempt();
    uploadProgress("M1", T, 1, SIZE);
    jest.setSystemTime(Date.now() + UPLOAD_EVENT_PROGRESS_INTERVAL_MS - 1);
    uploadProgress("M1", T, 2, SIZE);
    jest.setSystemTime(Date.now() + 1);
    uploadProgress("M1", T, 3, SIZE);
    uploadProgress("M1", T, 4, SIZE);
    jest.setSystemTime(Date.now() + UPLOAD_EVENT_PROGRESS_INTERVAL_MS);
    uploadProgress("M1", T, 5, SIZE);
    const progress = __peekUploadEventsForTests().filter((e) => e.event === "progress");
    expect(progress.map((e) => e.offset_bytes)).toEqual([3, 5]);
  });

  it("a new attempt restarts the window", () => {
    startAttempt();
    jest.setSystemTime(Date.now() + UPLOAD_EVENT_PROGRESS_INTERVAL_MS - 10);
    startAttempt("M1", "V1", 2);
    jest.setSystemTime(Date.now() + 20);
    uploadProgress("M1", T, 7, SIZE);
    expect(__peekUploadEventsForTests().filter((e) => e.event === "progress")).toEqual([]);
  });
});

describe("flush triggers", () => {
  it("sends nothing while nobody is signed in", async () => {
    startAttempt();
    await flushUploadEvents();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("signing in flushes what is buffered", async () => {
    startAttempt();
    setUploadEventAccount("A1");
    await settle();
    expect(sentEvents().map((e) => e.event)).toEqual(["attempt_started"]);
    expect(__peekUploadEventsForTests()).toEqual([]);
  });

  it("flushes once the buffer reaches the threshold, in batches of at most 50", async () => {
    setUploadEventAccount("A1");
    await settle();
    mockRpc.mockClear();
    startAttempt();
    for (let i = 0; i < UPLOAD_EVENT_FLUSH_AT - 2; i++) {
      uploadAttemptFailed({ matchId: "M1", token: T, httpStatus: 500, errorCode: "server", retryable: true, attempt: i });
    }
    await settle();
    expect(mockRpc).not.toHaveBeenCalled();
    uploadAttemptFailed({ matchId: "M1", token: T, httpStatus: 500, errorCode: "server", retryable: true, attempt: 99 });
    await settle();
    expect(sentBatches()).toHaveLength(1);
    expect(sentBatches()[0]).toHaveLength(UPLOAD_EVENT_FLUSH_AT);
  });

  it("flushes every 30 s while a run is open, and stops when it ends", async () => {
    setUploadEventAccount("A1");
    startAttempt();
    await settle();
    mockRpc.mockClear();
    uploadStalled({ matchId: "M1", token: T, idleMs: 1, attempt: 1 });
    await settle(UPLOAD_EVENT_FLUSH_INTERVAL_MS);
    expect(sentEvents().map((e) => e.event)).toEqual(["stalled"]);
    uploadRunEnded("M1", T);
    await settle();
    mockRpc.mockClear();
    await settle(UPLOAD_EVENT_FLUSH_INTERVAL_MS * 3);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it("background writes the buffer at once and tries to send; foreground sends", async () => {
    bindUploadEventLog();
    setUploadEventAccount("A1");
    await settle();
    mockRpc.mockResolvedValue(NETWORK);
    startAttempt();
    appListener?.("background");
    await settle();
    // Not waiting out the debounce: the write happened on background.
    const stored = JSON.parse((await AsyncStorage.getItem(UPLOAD_EVENT_STORAGE_KEY)) ?? "[]");
    expect(stored.map((x: { e: { event: string } }) => x.e.event)).toEqual(["attempt_started", "app_state_changed"]);
    expect(mockRpc).toHaveBeenCalledTimes(1);
    mockRpc.mockResolvedValue(OK);
    appListener?.("active");
    await settle();
    expect(sentBatches().at(-1)?.map((e) => e.event)).toEqual(["attempt_started", "app_state_changed", "app_state_changed"]);
  });
});

describe("app state and network changes", () => {
  it("are recorded only while a run is open", async () => {
    bindUploadEventLog();
    netListener?.({ type: "wifi", isConnected: true, isInternetReachable: true });
    appListener?.("background");
    netListener?.({ type: "cellular", isConnected: true, isInternetReachable: true });
    expect(__peekUploadEventsForTests()).toEqual([]);

    startAttempt();
    appListener?.("active");
    netListener?.({ type: "wifi", isConnected: true, isInternetReachable: true });
    netListener?.({ type: "wifi", isConnected: true, isInternetReachable: null }); // not probed: no change
    netListener?.({ type: "wifi", isConnected: false, isInternetReachable: null });
    const events = __peekUploadEventsForTests();
    expect(events.map((e) => e.event)).toEqual(["attempt_started", "app_state_changed", "network_changed", "network_changed"]);
    expect(events[1]).toMatchObject({ app_state: "active", detail: { from: "background" } });
    expect(events[2]).toMatchObject({ network_type: "wifi", detail: { from_type: "cellular", connected: true, reachable: true } });
    expect(events[3]).toMatchObject({ detail: { from_type: "wifi", connected: false } });
  });

  it("a reconnect flushes", async () => {
    bindUploadEventLog();
    setUploadEventAccount("A1");
    netListener?.({ type: "none", isConnected: false, isInternetReachable: false });
    await settle();
    startAttempt();
    mockRpc.mockClear();
    netListener?.({ type: "wifi", isConnected: true, isInternetReachable: true });
    await settle();
    expect(sentEvents().map((e) => e.event)).toEqual(["attempt_started", "network_changed"]);
  });
});

describe("persistence", () => {
  it("a relaunch sends what the last launch recorded and never sent", async () => {
    setUploadEventAccount("A1");
    mockRpc.mockResolvedValue(NETWORK);
    await settle();
    startAttempt();
    uploadStalled({ matchId: "M1", token: T, idleMs: 120_000, attempt: 1 });
    await settle(UPLOAD_EVENT_PERSIST_DEBOUNCE_MS);
    expect(await AsyncStorage.getItem(UPLOAD_EVENT_STORAGE_KEY)).not.toBeNull();

    // The process dies: memory is gone, the disk is not.
    __resetUploadEventLogForTests();
    mockRpc.mockReset().mockResolvedValue(OK);
    // Recorded after launch, before the disk is read: sent after the stored ones.
    startAttempt("M2", "V2");
    bindUploadEventLog();
    setUploadEventAccount("A1");
    await settle(UPLOAD_EVENT_PERSIST_DEBOUNCE_MS);
    expect(sentEvents().map((e) => [e.video_id, e.event])).toEqual([
      ["V1", "attempt_started"],
      ["V1", "stalled"],
      ["V2", "attempt_started"],
    ]);
    expect(await AsyncStorage.getItem(UPLOAD_EVENT_STORAGE_KEY)).toBeNull();
  });

  it("ignores a corrupt stored buffer", async () => {
    await AsyncStorage.setItem(UPLOAD_EVENT_STORAGE_KEY, "{not json");
    setUploadEventAccount("A1");
    startAttempt();
    await settle();
    expect(sentEvents().map((e) => e.event)).toEqual(["attempt_started"]);
  });

  it("sends each athlete's events only under that athlete's session", async () => {
    setUploadEventAccount("A1");
    mockRpc.mockResolvedValue(NETWORK);
    startAttempt("M1", "V1");
    await settle();
    setUploadEventAccount("B2");
    mockRpc.mockReset().mockResolvedValue(OK);
    startAttempt("M2", "V2");
    await settle();
    expect(sentEvents().map((e) => e.video_id)).toEqual(["V2"]);
    setUploadEventAccount("A1");
    await settle();
    expect(sentEvents().map((e) => e.video_id)).toEqual(["V2", "V1"]);
  });
});

describe("failures are swallowed", () => {
  it("no answer (offline) keeps the batch for the next flush", async () => {
    setUploadEventAccount("A1");
    mockRpc.mockResolvedValue(NETWORK);
    startAttempt();
    await settle();
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(__peekUploadEventsForTests()).toHaveLength(1);
    mockRpc.mockResolvedValue(OK);
    await flushUploadEvents();
    expect(__peekUploadEventsForTests()).toHaveLength(0);
  });

  it("a server refusal drops the batch", async () => {
    setUploadEventAccount("A1");
    mockRpc.mockResolvedValue(REJECTED);
    startAttempt();
    await settle();
    expect(__peekUploadEventsForTests()).toHaveLength(0);
  });

  it("a backend without the function keeps the batch and backs off for 30 minutes", async () => {
    setUploadEventAccount("A1");
    mockRpc.mockResolvedValue(MISSING);
    startAttempt();
    await settle();
    // Kept, not dropped: the function may be deployed before the backoff ends.
    expect(__peekUploadEventsForTests().map((e) => e.event)).toEqual(["attempt_started"]);
    mockRpc.mockClear();
    uploadStalled({ matchId: "M1", token: T, idleMs: 1, attempt: 1 });
    await flushUploadEvents();
    expect(mockRpc).not.toHaveBeenCalled();
    jest.setSystemTime(Date.now() + UPLOAD_EVENT_RPC_MISSING_BACKOFF_MS + 1);
    mockRpc.mockResolvedValue(OK);
    await flushUploadEvents();
    expect(sentEvents().map((e) => e.event)).toEqual(["attempt_started", "stalled"]);
    expect(__peekUploadEventsForTests()).toEqual([]);
  });

  it("what is kept while the function is missing stays bounded by the buffer cap", async () => {
    setUploadEventAccount("A1");
    mockRpc.mockResolvedValue(MISSING);
    startAttempt();
    await settle();
    for (let i = 0; i < UPLOAD_EVENT_BUFFER_MAX + 30; i++) {
      uploadAttemptFailed({ matchId: "M1", token: T, httpStatus: 500, errorCode: "server", retryable: true, attempt: i });
    }
    await settle();
    expect(__peekUploadEventsForTests()).toHaveLength(UPLOAD_EVENT_BUFFER_MAX);
  });

  it.each([
    ["a server error (500)", SERVER_ERROR],
    ["a rate limit (429)", RATE_LIMITED],
  ])("%s keeps the batch for the next flush", async (_label, answer) => {
    setUploadEventAccount("A1");
    mockRpc.mockResolvedValue(answer);
    startAttempt();
    await settle();
    expect(__peekUploadEventsForTests()).toHaveLength(1);
    mockRpc.mockResolvedValue(OK);
    await flushUploadEvents();
    expect(__peekUploadEventsForTests()).toHaveLength(0);
    expect(sentBatches()).toHaveLength(2);
  });

  it.each([
    ["an expired session (401)", UNAUTHORIZED],
    ["an RLS refusal (42501)", RLS_REFUSED],
  ])("%s keeps the batch for 3 flushes in all, then drops it", async (_label, answer) => {
    setUploadEventAccount("A1");
    mockRpc.mockResolvedValue(answer);
    startAttempt();
    await settle();
    expect(sentBatches()).toHaveLength(1);
    expect(__peekUploadEventsForTests()).toHaveLength(1);
    await flushUploadEvents();
    expect(sentBatches()).toHaveLength(2);
    expect(__peekUploadEventsForTests()).toHaveLength(1);
    await flushUploadEvents();
    expect(sentBatches()).toHaveLength(UPLOAD_EVENT_AUTH_RETRIES);
    expect(__peekUploadEventsForTests()).toHaveLength(0);
  });

  it("a refreshed token in time sends the kept batch", async () => {
    setUploadEventAccount("A1");
    mockRpc.mockResolvedValue(UNAUTHORIZED);
    startAttempt();
    await settle();
    mockRpc.mockResolvedValue(OK);
    await flushUploadEvents();
    expect(sentBatches().map((b) => b.length)).toEqual([1, 1]);
    expect(__peekUploadEventsForTests()).toEqual([]);
  });

  it("a throwing RPC and a failing disk never reach an upload path call", async () => {
    setUploadEventAccount("A1");
    mockRpc.mockImplementation(() => {
      throw new Error("rpc exploded");
    });
    jest.spyOn(AsyncStorage, "setItem").mockRejectedValue(new Error("disk full"));
    jest.spyOn(AsyncStorage, "getItem").mockRejectedValue(new Error("disk gone"));
    const calls = [
      () => uploadRunStarted({ matchId: "M1", token: T, videoId: "V1", offsetBytes: 0, totalBytes: SIZE, trigger: "retry" }),
      () => startAttempt(),
      () => uploadProgress("M1", T, 5, SIZE),
      () => uploadStalled({ matchId: "M1", token: T, idleMs: 1, attempt: 1 }),
      () => uploadAttemptFailed({ matchId: "M1", token: T, httpStatus: 500, errorCode: "server", retryable: true, attempt: 1 }),
      () => uploadAttemptSucceeded("M1", T),
      () =>
        uploadParked({
          matchId: "M1",
          token: T,
          videoId: "V1",
          offsetBytes: 0,
          totalBytes: SIZE,
          errorCode: "server",
          httpStatus: 500,
          phase: "bytes",
          disposition: "paused",
        }),
      () => uploadRunEnded("M1", T),
    ];
    for (const call of calls) {
      // Synchronous, nothing returned (nothing for the upload path to await).
      expect(call()).toBeUndefined();
    }
    for (let i = 0; i < UPLOAD_EVENT_FLUSH_AT; i++) startAttempt("M1", "V1", i);
    await settle(UPLOAD_EVENT_FLUSH_INTERVAL_MS);
    await expect(flushUploadEvents()).resolves.toBeUndefined();
    // A send that threw is a bug, not a dropped socket: dropped, not retried forever.
    expect(mockRpc).toHaveBeenCalled();
  });

  it("an unknown match is a no-op", () => {
    expect(() => {
      uploadProgress("nope", T, 1, 2);
      uploadAttemptFailed({ matchId: "nope", token: T, httpStatus: null, errorCode: "x", retryable: false, attempt: 1 });
      uploadAttemptSucceeded("nope", T);
      uploadRunEnded("nope", T);
    }).not.toThrow();
    expect(__peekUploadEventsForTests()).toEqual([]);
  });
});

describe("the server's event shape (jr_be slice 1A clamps)", () => {
  it("every recorded detail is flat: snake_case keys of at most 32 chars, scalar values", () => {
    bindUploadEventLog();
    netListener?.({ type: "wifi", isConnected: true, isInternetReachable: true });
    uploadRunStarted({ matchId: "M1", token: T, videoId: "V1", offsetBytes: 0, totalBytes: SIZE, trigger: "resume" });
    startAttempt();
    jest.setSystemTime(Date.now() + UPLOAD_EVENT_PROGRESS_INTERVAL_MS);
    uploadProgress("M1", T, 1, SIZE);
    uploadStalled({ matchId: "M1", token: T, idleMs: 1, attempt: 1 });
    uploadAttemptFailed({ matchId: "M1", token: T, httpStatus: 500, errorCode: "server", retryable: true, attempt: 1 });
    appListener?.("background");
    netListener?.({ type: "cellular", isConnected: true, isInternetReachable: true });
    uploadAttemptSucceeded("M1", T);
    uploadParked({
      matchId: "M1",
      token: T,
      videoId: "V1",
      offsetBytes: 0,
      totalBytes: SIZE,
      errorCode: "server",
      httpStatus: 500,
      phase: "bytes",
      disposition: "paused",
    });
    const events = __peekUploadEventsForTests();
    expect(new Set(events.map((e) => e.event)).size).toBe(9);
    for (const e of events) {
      if (e.detail == null) continue;
      const entries = Object.entries(e.detail);
      expect(entries.length).toBeLessThanOrEqual(32);
      for (const [key, value] of entries) {
        expect(key).toMatch(/^[a-z][a-z0-9_]{0,31}$/);
        expect(value === null || ["string", "number", "boolean"].includes(typeof value)).toBe(true);
        if (typeof value === "string") expect(value.length).toBeLessThanOrEqual(128);
      }
      expect(JSON.stringify(e.detail).length).toBeLessThan(2048);
    }
    for (const e of events) {
      for (const field of ["app_state", "network_type", "os", "app_version"] as const) {
        expect((e[field] ?? "").length).toBeLessThanOrEqual(32);
      }
      for (const field of ["error_code", "device_class"] as const) {
        expect((e[field] ?? "").length).toBeLessThanOrEqual(64);
      }
    }
  });

  it("flattens anything else: nested values, bad keys and long strings never leave the device", () => {
    const keys = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`k_${i}`, i]));
    expect(
      flatUploadEventDetail({
        ok_key: "x".repeat(300),
        nested: { a: 1 },
        list: [1, 2],
        CamelCase: 1,
        ["a".repeat(33)]: 1,
        nan: Number.NaN,
        flag: false,
        none: null,
      }),
    ).toEqual({ ok_key: "x".repeat(128), flag: false, none: null });
    expect(Object.keys(flatUploadEventDetail(keys) ?? {})).toHaveLength(32);
    expect(flatUploadEventDetail([1])).toBeNull();
    expect(flatUploadEventDetail({ nested: {} })).toBeNull();
    expect(flatUploadEventDetail(null)).toBeNull();
  });

  it("events wait for the reserved row: none before the run has a video id", () => {
    uploadRunStarted({ matchId: "M1", token: T, videoId: null, offsetBytes: 0, totalBytes: SIZE, trigger: "retry" });
    uploadParked({
      matchId: "M1",
      token: T,
      videoId: null,
      offsetBytes: 0,
      totalBytes: SIZE,
      errorCode: "disabled",
      httpStatus: null,
      phase: "reserve",
      disposition: "failed",
    });
    expect(__peekUploadEventsForTests()).toEqual([]);
  });
});

describe("run tokens: a superseded runner never touches the newer run", () => {
  const GEN1 = 1;
  const GEN2 = 2;

  it("a superseded drop (older token) does not end the newer run", () => {
    uploadRunStarted({ matchId: "M1", token: GEN1, videoId: "V1", offsetBytes: 0, totalBytes: SIZE, trigger: "start" });
    startAttempt("M1", "V1", 1, GEN1);
    // A newer recording on the same match: gen 2 opens its own run.
    uploadRunStarted({ matchId: "M1", token: GEN2, videoId: "V2", offsetBytes: 0, totalBytes: SIZE, trigger: "start" });
    // Gen 1 wakes and drops as superseded.
    uploadRunEnded("M1", GEN1);
    startAttempt("M1", "V2", 1, GEN2);
    uploadAttemptSucceeded("M1", GEN2);
    expect(__peekUploadEventsForTests().map((e) => [e.video_id, e.event])).toEqual([
      ["V1", "attempt_started"],
      ["V2", "attempt_started"],
      ["V2", "attempt_succeeded"],
    ]);
  });

  it("an older runner's late hooks record nothing on the newer run", () => {
    uploadRunStarted({ matchId: "M1", token: GEN2, videoId: "V2", offsetBytes: 0, totalBytes: SIZE, trigger: "start" });
    jest.setSystemTime(Date.now() + UPLOAD_EVENT_PROGRESS_INTERVAL_MS);
    startAttempt("M1", "V1", 1, GEN1);
    uploadProgress("M1", GEN1, 5, SIZE);
    uploadStalled({ matchId: "M1", token: GEN1, idleMs: 1, attempt: 1 });
    uploadAttemptFailed({ matchId: "M1", token: GEN1, httpStatus: 500, errorCode: "server", retryable: true, attempt: 1 });
    uploadAttemptSucceeded("M1", GEN1);
    uploadTransportChanged("M1", GEN1, "background");
    uploadParked({
      matchId: "M1",
      token: GEN1,
      videoId: "V1",
      offsetBytes: 0,
      totalBytes: SIZE,
      errorCode: "server",
      httpStatus: 500,
      phase: "bytes",
      disposition: "paused",
    });
    // A late run start from the older runner does not replace the newer one either.
    uploadRunStarted({ matchId: "M1", token: GEN1, videoId: "V1", offsetBytes: 0, totalBytes: SIZE, trigger: "resume" });
    expect(__peekUploadEventsForTests()).toEqual([]);
    // Gen 2's run is still open and records.
    startAttempt("M1", "V2", 1, GEN2);
    expect(__peekUploadEventsForTests().map((e) => [e.video_id, e.event])).toEqual([["V2", "attempt_started"]]);
  });

  it("the matching token ends the run; null ends whatever the match has", () => {
    startAttempt("M1", "V1", 1, GEN2);
    uploadRunEnded("M1", GEN2);
    uploadStalled({ matchId: "M1", token: GEN2, idleMs: 1, attempt: 1 });
    startAttempt("M2", "V2", 1, 7);
    uploadRunEnded("M2", null);
    uploadStalled({ matchId: "M2", token: 7, idleMs: 1, attempt: 1 });
    expect(__peekUploadEventsForTests().map((e) => e.event)).toEqual(["attempt_started", "attempt_started"]);
  });
});

describe("transport changes (for slice 4C)", () => {
  it("records transport_switched with the transport it left; later events carry the new one", () => {
    startAttempt();
    uploadTransportChanged("M1", T, "background");
    uploadTransportChanged("M1", T, "background"); // unchanged: nothing
    uploadStalled({ matchId: "M1", token: T, idleMs: 1, attempt: 1 });
    const events = __peekUploadEventsForTests();
    expect(events.map((e) => [e.event, e.transport])).toEqual([
      ["attempt_started", "tus"],
      ["transport_switched", "background"],
      ["stalled", "background"],
    ]);
    expect(events[1].detail).toEqual({ from: "tus" });
  });

  it("a new run starts on tus again", () => {
    startAttempt();
    uploadTransportChanged("M1", T, "background");
    uploadRunEnded("M1", T);
    startAttempt("M1", "V1", 1, T + 1);
    expect(__peekUploadEventsForTests().at(-1)?.transport).toBe("tus");
  });
});

describe("a hung send never freezes delivery", () => {
  it("a never-resolving rpc times out, and a later flush still sends the batch", async () => {
    setUploadEventAccount("A1");
    await settle();
    mockRpc.mockReset().mockImplementation(() => new Promise(() => undefined));
    startAttempt();
    const hung = flushUploadEvents();
    await settle();
    expect(mockRpc).toHaveBeenCalledTimes(1);
    // The send's own timeout (shared `logUploadEvents`) settles it.
    await settle(LOG_UPLOAD_EVENTS_TIMEOUT_MS);
    await hung;
    // The timed-out batch went back in the buffer.
    expect(__peekUploadEventsForTests().map((e) => e.event)).toEqual(["attempt_started"]);
    mockRpc.mockReset().mockResolvedValue(OK);
    await flushUploadEvents();
    expect(sentEvents().map((e) => e.event)).toEqual(["attempt_started"]);
    expect(__peekUploadEventsForTests()).toEqual([]);
  });

  it("the watchdog gives up on a flush stuck past 30 s; its late answer is ignored", async () => {
    setUploadEventAccount("A1");
    await settle();
    let answerFirst: (v: unknown) => void = () => undefined;
    mockRpc.mockReset().mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          answerFirst = resolve;
        }),
    );
    startAttempt();
    void flushUploadEvents();
    await settle();
    expect(mockRpc).toHaveBeenCalledTimes(1);
    // Still in flight: a flush now stands down.
    await flushUploadEvents();
    expect(mockRpc).toHaveBeenCalledTimes(1);
    // The clock moves past the watchdog without the send's own timer firing
    // (a suspended JS thread, a timer that never ran).
    jest.setSystemTime(Date.now() + UPLOAD_EVENT_FLUSH_WATCHDOG_MS + 1);
    mockRpc.mockResolvedValue(OK);
    await flushUploadEvents();
    expect(mockRpc).toHaveBeenCalledTimes(2);
    expect(sentBatches()[1].map((e) => e.event)).toEqual(["attempt_started"]);
    expect(__peekUploadEventsForTests()).toEqual([]);
    // The stuck send finally answers "no answer": nothing is requeued twice.
    answerFirst(NETWORK);
    await settle();
    expect(__peekUploadEventsForTests()).toEqual([]);
    // And delivery carries on.
    uploadStalled({ matchId: "M1", token: T, idleMs: 1, attempt: 1 });
    await flushUploadEvents();
    expect(sentEvents().map((e) => e.event)).toEqual(["attempt_started", "attempt_started", "stalled"]);
  });
});

describe("the interval", () => {
  it("prunes runs whose end was missed, and stops once none is open", async () => {
    setUploadEventAccount("A1");
    startAttempt();
    await settle();
    mockRpc.mockClear();
    // The run's end is never reported; past the idle window the tick forgets it.
    await settle(UPLOAD_EVENT_RUN_IDLE_MS + UPLOAD_EVENT_FLUSH_INTERVAL_MS);
    uploadStalled({ matchId: "M1", token: T, idleMs: 1, attempt: 1 });
    expect(__peekUploadEventsForTests()).toEqual([]);
    expect(jest.getTimerCount()).toBe(0);
  });
});
