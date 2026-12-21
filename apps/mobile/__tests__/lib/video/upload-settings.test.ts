/**
 * Server-tunable upload recovery settings (lib/video/upload-settings.ts,
 * jits-oibe.3): parse and clamp, the rollout fallback to today's values, the
 * persisted last good read, and the refresh throttle.
 */

const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (key: string) => mockStore.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      mockStore.set(key, value);
    },
    removeItem: async (key: string) => {
      mockStore.delete(key);
    },
  },
}));

const mockGetUploadSettings = jest.fn();
jest.mock("@jits/shared/api/upload-settings", () => ({
  getUploadSettings: (c: unknown) => mockGetUploadSettings(c),
}));
jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));

import {
  FAST_RECOVERY_SETTINGS,
  TODAY_UPLOAD_SETTINGS,
  UPLOAD_SETTINGS_CACHE_MAX_AGE_MS,
  UPLOAD_SETTINGS_FETCH_TIMEOUT_MS,
  UPLOAD_SETTINGS_KEY,
  UPLOAD_SETTINGS_REFRESH_MS,
  UPLOAD_SETTINGS_RETRY_MS,
  __resetUploadSettingsForTests,
  currentUploadSettings,
  hydrateUploadSettings,
  parseUploadSettings,
  refreshUploadSettings,
  resolveUploadSettings,
} from "@/lib/video/upload-settings";
import {
  FOREGROUND_RETRY_BASE_MS,
  FOREGROUND_RETRY_MAX_MS,
  STALL_CHECK_INTERVAL_MS,
  UPLOAD_BACKOFF,
  UPLOAD_MAX_ATTEMPTS,
  UPLOAD_STALL_TIMEOUT_MS,
} from "@/lib/video/video-upload-manager";

/**
 * The body jr_be's get_upload_settings() returns with no override
 * (jr_be-yut8.1): a literal copy of `_upload_settings_defaults()`, in its key
 * order, plus `is_staff`. Keep it in step with the backend.
 */
const SERVER_DEFAULTS = {
  stall_timeout_ms: 120000,
  stall_check_interval_ms: 15000,
  fast_retry_attempts: 6,
  fast_retry_max_delay_ms: 120000,
  parked_retry_initial_ms: 120000,
  parked_retry_max_ms: 600000,
  transient_retry_budget: 6,
  ack_timeout_ms: 120000,
  restart_on_network_type_change: false,
  background_upload_enabled: false,
  background_upload_staff_only: true,
  background_upload_allow_cellular: true,
  tus_direct_storage_host: false,
  is_staff: false,
};

/** The faster set, as the server would serve it. */
const SERVER_FAST = {
  stall_timeout_ms: 45000,
  stall_check_interval_ms: 5000,
  ack_timeout_ms: 90000,
  fast_retry_attempts: 6,
  fast_retry_max_delay_ms: 30000,
  parked_retry_initial_ms: 30000,
  parked_retry_max_ms: 120000,
  transient_retry_budget: 20,
  restart_on_network_type_change: true,
  tus_direct_storage_host: false,
};

beforeEach(() => {
  jest.clearAllMocks();
  mockStore.clear();
  __resetUploadSettingsForTests();
  mockGetUploadSettings.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "missing" } });
});

describe("the built-in sets", () => {
  it("TODAY is exactly what shipped before (the rollout fallback)", () => {
    expect(TODAY_UPLOAD_SETTINGS).toEqual({
      stallTimeoutMs: UPLOAD_STALL_TIMEOUT_MS,
      stallCheckIntervalMs: STALL_CHECK_INTERVAL_MS,
      ackTimeoutMs: UPLOAD_STALL_TIMEOUT_MS,
      fastRetryAttempts: UPLOAD_MAX_ATTEMPTS,
      fastRetryMaxDelayMs: UPLOAD_BACKOFF.maxMs,
      parkedRetryInitialMs: FOREGROUND_RETRY_BASE_MS,
      parkedRetryMaxMs: FOREGROUND_RETRY_MAX_MS,
      transientRetryBudget: UPLOAD_MAX_ATTEMPTS,
      restartOnNetworkTypeChange: false,
      tusDirectStorageHost: false,
    });
    expect(TODAY_UPLOAD_SETTINGS).toEqual({
      stallTimeoutMs: 120_000,
      stallCheckIntervalMs: 15_000,
      ackTimeoutMs: 120_000,
      fastRetryAttempts: 6,
      fastRetryMaxDelayMs: 120_000,
      parkedRetryInitialMs: 120_000,
      parkedRetryMaxMs: 600_000,
      transientRetryBudget: 6,
      restartOnNetworkTypeChange: false,
      tusDirectStorageHost: false,
    });
  });

  it("FAST_RECOVERY is the reviewed faster set", () => {
    expect(FAST_RECOVERY_SETTINGS).toEqual({
      stallTimeoutMs: 45_000,
      stallCheckIntervalMs: 5_000,
      ackTimeoutMs: 90_000,
      fastRetryAttempts: 6,
      fastRetryMaxDelayMs: 30_000,
      parkedRetryInitialMs: 30_000,
      parkedRetryMaxMs: 120_000,
      transientRetryBudget: 20,
      restartOnNetworkTypeChange: true,
      tusDirectStorageHost: false,
    });
  });

  it("the server's FAST body parses to FAST_RECOVERY, and its defaults to TODAY", () => {
    expect(parseUploadSettings(SERVER_FAST)).toEqual(FAST_RECOVERY_SETTINGS);
    expect(parseUploadSettings(SERVER_DEFAULTS)).toEqual(TODAY_UPLOAD_SETTINGS);
  });

  it("the sets are frozen", () => {
    expect(Object.isFrozen(TODAY_UPLOAD_SETTINGS)).toBe(true);
    expect(Object.isFrozen(FAST_RECOVERY_SETTINGS)).toBe(true);
  });
});

describe("parseUploadSettings", () => {
  it.each([null, undefined, "x", 42, [], true])("reads a non-object body (%p) as today's values", (raw) => {
    expect(parseUploadSettings(raw)).toEqual(TODAY_UPLOAD_SETTINGS);
  });

  it("accepts the wrapped { settings } shape too", () => {
    expect(parseUploadSettings({ settings: SERVER_FAST })).toEqual(FAST_RECOVERY_SETTINGS);
  });

  it("keeps today's value for a missing or mistyped key", () => {
    const s = parseUploadSettings({
      stall_timeout_ms: "45000",
      transient_retry_budget: Number.NaN,
      fast_retry_attempts: Infinity,
      restart_on_network_type_change: "true",
      ack_timeout_ms: null,
    });
    expect(s).toEqual(TODAY_UPLOAD_SETTINGS);
  });

  it.each([
    ["stall_timeout_ms", "stallTimeoutMs", 1, 15_000],
    ["stall_timeout_ms", "stallTimeoutMs", 99_999_999, 1_800_000],
    ["stall_check_interval_ms", "stallCheckIntervalMs", 0, 1_000],
    ["stall_check_interval_ms", "stallCheckIntervalMs", 10_000_000, 300_000],
    // The server's own range (jr_be get_upload_settings: 5000..600000).
    ["ack_timeout_ms", "ackTimeoutMs", -5, 5_000],
    ["ack_timeout_ms", "ackTimeoutMs", 1e12, 600_000],
    ["ack_timeout_ms", "ackTimeoutMs", 5_000, 5_000],
    ["ack_timeout_ms", "ackTimeoutMs", 600_000, 600_000],
    ["fast_retry_attempts", "fastRetryAttempts", 0, 1],
    ["fast_retry_attempts", "fastRetryAttempts", 500, 50],
    ["fast_retry_max_delay_ms", "fastRetryMaxDelayMs", 10, 1_000],
    ["fast_retry_max_delay_ms", "fastRetryMaxDelayMs", 1e10, 3_600_000],
    ["parked_retry_initial_ms", "parkedRetryInitialMs", 1, 5_000],
    ["parked_retry_initial_ms", "parkedRetryInitialMs", 1e10, 3_600_000],
    ["transient_retry_budget", "transientRetryBudget", -1, 0],
    ["transient_retry_budget", "transientRetryBudget", 1_000, 100],
  ] as const)("clamps %s=%p to %p", (serverKey, key, raw, expected) => {
    expect(parseUploadSettings({ [serverKey]: raw })[key]).toBe(expected);
  });

  it("clamps parked_retry_max_ms, and never below the first step", () => {
    expect(parseUploadSettings({ parked_retry_max_ms: 1e12 }).parkedRetryMaxMs).toBe(86_400_000);
    expect(parseUploadSettings({ parked_retry_initial_ms: 300_000, parked_retry_max_ms: 60_000 })).toMatchObject({
      parkedRetryInitialMs: 300_000,
      parkedRetryMaxMs: 300_000,
    });
  });

  it("rounds fractional numbers", () => {
    expect(parseUploadSettings({ fast_retry_attempts: 4.6 }).fastRetryAttempts).toBe(5);
  });

  it("ignores unknown keys (is_staff, the background flags)", () => {
    expect(Object.keys(parseUploadSettings(SERVER_DEFAULTS)).sort()).toEqual(Object.keys(TODAY_UPLOAD_SETTINGS).sort());
  });
});

describe("resolve, hydrate and refresh", () => {
  it("is today's values before anything has been read", () => {
    expect(resolveUploadSettings()).toEqual({ settings: TODAY_UPLOAD_SETTINGS, source: "builtin" });
  });

  it("a failed or missing RPC keeps today's values and caches nothing", async () => {
    await refreshUploadSettings();
    expect(mockGetUploadSettings).toHaveBeenCalledWith({ tag: "client" });
    expect(resolveUploadSettings().source).toBe("builtin");
    expect(mockStore.has(UPLOAD_SETTINGS_KEY)).toBe(false);
  });

  it("a malformed success body is not trusted or cached", async () => {
    mockGetUploadSettings.mockResolvedValue({ ok: true, data: "nope" });
    await refreshUploadSettings();
    expect(resolveUploadSettings().source).toBe("builtin");
    expect(mockStore.has(UPLOAD_SETTINGS_KEY)).toBe(false);
  });

  it("a good read applies at once and is persisted for an offline launch", async () => {
    mockGetUploadSettings.mockResolvedValue({ ok: true, data: SERVER_FAST });
    await refreshUploadSettings();
    expect(resolveUploadSettings()).toEqual({ settings: FAST_RECOVERY_SETTINGS, source: "server" });

    // A new process, offline.
    __resetUploadSettingsForTests();
    mockGetUploadSettings.mockResolvedValue({ ok: false });
    await hydrateUploadSettings();
    await refreshUploadSettings();
    expect(resolveUploadSettings()).toEqual({ settings: FAST_RECOVERY_SETTINGS, source: "cache" });
  });

  it("a later server read replaces the cache", async () => {
    mockStore.set(UPLOAD_SETTINGS_KEY, JSON.stringify({ fetchedAt: Date.now(), value: SERVER_FAST }));
    await hydrateUploadSettings();
    expect(currentUploadSettings()).toEqual(FAST_RECOVERY_SETTINGS);
    mockGetUploadSettings.mockResolvedValue({ ok: true, data: SERVER_DEFAULTS });
    await refreshUploadSettings();
    expect(currentUploadSettings()).toEqual(TODAY_UPLOAD_SETTINGS);
    expect(JSON.parse(mockStore.get(UPLOAD_SETTINGS_KEY) ?? "{}").value).toEqual(SERVER_DEFAULTS);
  });

  it("ignores a cache older than the max age, and a corrupt one", async () => {
    mockStore.set(
      UPLOAD_SETTINGS_KEY,
      JSON.stringify({ fetchedAt: Date.now() - UPLOAD_SETTINGS_CACHE_MAX_AGE_MS - 1, value: SERVER_FAST }),
    );
    await hydrateUploadSettings();
    expect(resolveUploadSettings().source).toBe("builtin");

    __resetUploadSettingsForTests();
    mockStore.set(UPLOAD_SETTINGS_KEY, "{not json");
    await expect(hydrateUploadSettings()).resolves.toBeUndefined();
    expect(resolveUploadSettings().source).toBe("builtin");
  });

  it("throttles: a success is reused, a failure retries after the short window", async () => {
    mockGetUploadSettings.mockResolvedValue({ ok: true, data: SERVER_FAST });
    const t0 = 1_000_000;
    await refreshUploadSettings(t0);
    await refreshUploadSettings(t0 + UPLOAD_SETTINGS_REFRESH_MS - 1);
    expect(mockGetUploadSettings).toHaveBeenCalledTimes(1);
    await refreshUploadSettings(t0 + UPLOAD_SETTINGS_REFRESH_MS);
    expect(mockGetUploadSettings).toHaveBeenCalledTimes(2);

    __resetUploadSettingsForTests();
    mockGetUploadSettings.mockResolvedValue({ ok: false });
    await refreshUploadSettings(t0);
    await refreshUploadSettings(t0 + UPLOAD_SETTINGS_RETRY_MS - 1);
    expect(mockGetUploadSettings).toHaveBeenCalledTimes(3);
    await refreshUploadSettings(t0 + UPLOAD_SETTINGS_RETRY_MS);
    expect(mockGetUploadSettings).toHaveBeenCalledTimes(4);
  });

  it("coalesces concurrent refreshes into one read", async () => {
    mockGetUploadSettings.mockResolvedValue({ ok: true, data: SERVER_FAST });
    await Promise.all([refreshUploadSettings(), refreshUploadSettings(), refreshUploadSettings()]);
    expect(mockGetUploadSettings).toHaveBeenCalledTimes(1);
  });

  it("gives up on a read that never answers, keeping what was in force", async () => {
    jest.useFakeTimers();
    try {
      mockGetUploadSettings.mockReturnValue(new Promise(() => undefined));
      const p = refreshUploadSettings();
      jest.advanceTimersByTime(UPLOAD_SETTINGS_FETCH_TIMEOUT_MS);
      await p;
      expect(resolveUploadSettings().source).toBe("builtin");
    } finally {
      jest.useRealTimers();
    }
  });

  it("never rejects when the wrapper throws", async () => {
    mockGetUploadSettings.mockImplementation(() => {
      throw new Error("boom");
    });
    await expect(refreshUploadSettings()).resolves.toBeUndefined();
    expect(resolveUploadSettings().source).toBe("builtin");
  });
});
