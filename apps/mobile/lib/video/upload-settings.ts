import AsyncStorage from "@react-native-async-storage/async-storage";
import { getUploadSettings } from "@jits/shared/api/upload-settings";

/**
 * The Supabase client, resolved on first fetch rather than at import: the
 * upload manager imports this module, and loading the client eagerly would
 * pull env reads and the auth stack into every module (and test) that
 * imports the manager. Same pattern as `lib/moderation/client.ts`.
 */
function client(): typeof import("@/lib/supabase/client").supabase {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require("@/lib/supabase/client") as typeof import("@/lib/supabase/client")).supabase;
}

/**
 * Server-tunable upload recovery settings (jits-oibe.3).
 *
 * The match-video upload manager reads every recovery timing from here, so
 * the team can tune stalls, retries and parked backoff from the backend
 * (`get_upload_settings()`, jr_be-yut8.1, values in `client_settings[upload]`)
 * without an OTA.
 *
 * Rollout rule: when the RPC is missing or fails and nothing is cached, the
 * app runs on {@link TODAY_UPLOAD_SETTINGS}, exactly the behaviour shipped
 * before this module. The faster values are {@link FAST_RECOVERY_SETTINGS}; the
 * server turns them on by serving them. A server value is never trusted as is:
 * each one is clamped into a safe range, and a missing or mistyped key falls
 * back to today's value for that key.
 *
 * Precedence: the last good server read in this process, then the last good
 * read persisted on the device (so an offline launch keeps the tuning), then
 * today's values. Reads never throw and never block an upload.
 */

export interface UploadSettings {
  /** No sent-byte progress for this long while a chunk body is being sent is a stall. */
  stallTimeoutMs: number;
  /** How often the stall watchdog looks. */
  stallCheckIntervalMs: number;
  /** A chunk fully sent may wait this long for the server's reply before it is a stall. */
  ackTimeoutMs: number;
  /** Retries for hard failures (5xx, other 4xx) in one run before the job parks. */
  fastRetryAttempts: number;
  /** Ceiling of the in-run backoff between attempts. */
  fastRetryMaxDelayMs: number;
  /** First foreground retry after a job parks. */
  parkedRetryInitialMs: number;
  /** Ceiling of the doubling parked retry. */
  parkedRetryMaxMs: number;
  /** Retries for transient failures (network, timeout, abort, lock, offset conflict) in one run. */
  transientRetryBudget: number;
  /** Restart a quiet attempt when the network type changes or comes back. */
  restartOnNetworkTypeChange: boolean;
  /** Send tus traffic straight to `<ref>.storage.supabase.co` instead of the API gateway. */
  tusDirectStorageHost: boolean;
}

/** What the app did before this slice. The fallback whenever the server has not spoken. */
export const TODAY_UPLOAD_SETTINGS: Readonly<UploadSettings> = Object.freeze({
  stallTimeoutMs: 120_000,
  stallCheckIntervalMs: 15_000,
  // Before the two-phase watchdog there was one timeout for both phases.
  ackTimeoutMs: 120_000,
  fastRetryAttempts: 6,
  fastRetryMaxDelayMs: 120_000,
  parkedRetryInitialMs: 120_000,
  parkedRetryMaxMs: 600_000,
  transientRetryBudget: 6,
  restartOnNetworkTypeChange: false,
  tusDirectStorageHost: false,
});

/** The faster recovery the server is expected to serve once it is turned on. */
export const FAST_RECOVERY_SETTINGS: Readonly<UploadSettings> = Object.freeze({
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

type NumberKey = {
  [K in keyof UploadSettings]: UploadSettings[K] extends number ? K : never;
}[keyof UploadSettings];
type BooleanKey = Exclude<keyof UploadSettings, NumberKey>;

/**
 * Server key, client key, and the clamp range. Each range is the server's own
 * (jr_be `get_upload_settings()`), so any value the server can serve is used
 * as served; the clamp only guards a body from some other source. The one
 * exception is `fast_retry_attempts`, whose floor is 1 here (0 on the server).
 */
const NUMBER_KEYS: readonly (readonly [string, NumberKey, number, number])[] = [
  ["stall_timeout_ms", "stallTimeoutMs", 15_000, 1_800_000],
  ["stall_check_interval_ms", "stallCheckIntervalMs", 1_000, 300_000],
  ["ack_timeout_ms", "ackTimeoutMs", 5_000, 600_000],
  // At least one attempt, or a run would park without trying.
  ["fast_retry_attempts", "fastRetryAttempts", 1, 50],
  ["fast_retry_max_delay_ms", "fastRetryMaxDelayMs", 1_000, 3_600_000],
  ["parked_retry_initial_ms", "parkedRetryInitialMs", 5_000, 3_600_000],
  ["parked_retry_max_ms", "parkedRetryMaxMs", 5_000, 86_400_000],
  ["transient_retry_budget", "transientRetryBudget", 0, 100],
];

const BOOLEAN_KEYS: readonly (readonly [string, BooleanKey])[] = [
  ["restart_on_network_type_change", "restartOnNetworkTypeChange"],
  ["tus_direct_storage_host", "tusDirectStorageHost"],
];

function asRecord(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  // Tolerate a wrapped shape ({ settings: {...} }) as well as the flat one.
  const inner = obj.settings;
  if (inner && typeof inner === "object" && !Array.isArray(inner)) return inner as Record<string, unknown>;
  return obj;
}

/**
 * Parse and clamp a server body. Never throws. A key that is missing, not a
 * finite number (or a boolean, for the flags) reads as `fallback`'s value; a
 * number outside its range is clamped to the nearest end. The parked ceiling
 * is raised to the first step when lower, as the server does.
 */
export function parseUploadSettings(raw: unknown, fallback: Readonly<UploadSettings> = TODAY_UPLOAD_SETTINGS): UploadSettings {
  const out: UploadSettings = { ...fallback };
  const obj = asRecord(raw);
  if (!obj) return out;
  for (const [serverKey, key, lo, hi] of NUMBER_KEYS) {
    const v = obj[serverKey];
    if (typeof v !== "number" || !Number.isFinite(v)) continue;
    out[key] = Math.min(hi, Math.max(lo, Math.round(v)));
  }
  for (const [serverKey, key] of BOOLEAN_KEYS) {
    const v = obj[serverKey];
    if (typeof v === "boolean") out[key] = v;
  }
  if (out.parkedRetryMaxMs < out.parkedRetryInitialMs) out.parkedRetryMaxMs = out.parkedRetryInitialMs;
  return out;
}

/** A body worth caching: an object the server actually answered with. */
function isUsableBody(raw: unknown): boolean {
  return asRecord(raw) !== null;
}

export const UPLOAD_SETTINGS_KEY = "video-upload:settings:v1";
/** A cached read older than this is ignored (back to today's values). */
export const UPLOAD_SETTINGS_CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
/** A successful read is reused for this long before the next foreground fetches again. */
export const UPLOAD_SETTINGS_REFRESH_MS = 5 * 60 * 1000;
/** After a failed read, the next trigger may retry once this has passed. */
export const UPLOAD_SETTINGS_RETRY_MS = 60 * 1000;
/** A read that has not answered after this is given up. */
export const UPLOAD_SETTINGS_FETCH_TIMEOUT_MS = 5_000;

export type UploadSettingsSource = "server" | "cache" | "builtin" | "test";

interface Cached {
  fetchedAt: number;
  value: unknown;
}

let server: unknown = undefined;
let cache: Cached | null = null;
let override: UploadSettings | null = null;
let hydrated = false;
let hydrating: Promise<void> | null = null;
let lastFetchAt: number | null = null;
let fetching: Promise<void> | null = null;

function isCached(v: unknown): v is Cached {
  return !!v && typeof v === "object" && typeof (v as Cached).fetchedAt === "number" && "value" in (v as object);
}

/** Read the persisted last good settings once per app run. Never rejects. */
export function hydrateUploadSettings(): Promise<void> {
  if (hydrated) return Promise.resolve();
  if (!hydrating) {
    hydrating = AsyncStorage.getItem(UPLOAD_SETTINGS_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed: unknown = JSON.parse(raw);
        if (isCached(parsed) && cache === null) cache = parsed;
      })
      .catch(() => undefined)
      .finally(() => {
        hydrated = true;
      });
  }
  return hydrating;
}

/** The settings an attempt starting now should use, and where they came from. */
export function resolveUploadSettings(now = Date.now()): { settings: UploadSettings; source: UploadSettingsSource } {
  if (override) return { settings: { ...override }, source: "test" };
  if (server !== undefined) return { settings: parseUploadSettings(server), source: "server" };
  if (cache && now - cache.fetchedAt < UPLOAD_SETTINGS_CACHE_MAX_AGE_MS) {
    return { settings: parseUploadSettings(cache.value), source: "cache" };
  }
  return { settings: { ...TODAY_UPLOAD_SETTINGS }, source: "builtin" };
}

/** Shorthand for {@link resolveUploadSettings}`().settings`. */
export function currentUploadSettings(now = Date.now()): UploadSettings {
  return resolveUploadSettings(now).settings;
}

/**
 * Fetch the server's settings (manager start and every foreground). Throttled:
 * a success is reused for {@link UPLOAD_SETTINGS_REFRESH_MS}, a failure retries
 * after {@link UPLOAD_SETTINGS_RETRY_MS}. A failure keeps whatever was already
 * in force. Never rejects.
 */
export function refreshUploadSettings(now = Date.now()): Promise<void> {
  if (fetching) return fetching;
  if (lastFetchAt !== null && now - lastFetchAt < UPLOAD_SETTINGS_REFRESH_MS) return Promise.resolve();
  lastFetchAt = now;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeout = new Promise<{ ok: false }>((resolve) => {
    timer = setTimeout(() => resolve({ ok: false }), UPLOAD_SETTINGS_FETCH_TIMEOUT_MS);
  });
  const failed = () => {
    lastFetchAt = now - UPLOAD_SETTINGS_REFRESH_MS + UPLOAD_SETTINGS_RETRY_MS;
  };
  fetching = Promise.race([Promise.resolve().then(() => getUploadSettings(client())), timeout])
    .then((result) => {
      if (!result.ok || !isUsableBody(result.data)) {
        failed();
        return;
      }
      server = result.data;
      cache = { fetchedAt: Date.now(), value: result.data };
      void AsyncStorage.setItem(UPLOAD_SETTINGS_KEY, JSON.stringify(cache)).catch(() => undefined);
    })
    .catch(() => failed())
    .finally(() => {
      if (timer) clearTimeout(timer);
      fetching = null;
    });
  return fetching;
}

/** Tests only: pin the settings every read returns (null clears the pin). */
export function __setUploadSettingsForTests(settings: UploadSettings | null): void {
  override = settings ? { ...settings } : null;
}

/** Tests only. */
export function __resetUploadSettingsForTests(): void {
  server = undefined;
  cache = null;
  override = null;
  hydrated = false;
  hydrating = null;
  lastFetchAt = null;
  fetching = null;
}
