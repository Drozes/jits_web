/**
 * The single PostHog client (specs/posthog-analytics sections 5.2 and 6).
 *
 * Every function here is a safe no-op when analytics is disabled (no key, or
 * a dev bundle without EXPO_PUBLIC_POSTHOG_DEV=1) and never throws: SDK
 * errors are caught and dropped, because analytics must never break a flow.
 * Call sites import from `@/lib/analytics`, never from this file or the SDK.
 */
import PostHog, { type PostHogOptions } from "posthog-react-native";
import type { AnalyticsEventName, AnalyticsEventProps } from "@jits/shared/analytics";
import { LIFECYCLE_BACKGROUNDED_ENABLED, SCREEN_VIEWS_ENABLED, readAnalyticsConfig } from "./config";
import { buildSuperProperties } from "./super-properties";

type BeforeSend = NonNullable<PostHogOptions["before_send"]>;
type EventProperties = NonNullable<Parameters<PostHog["capture"]>[1]>;

let client: PostHog | null = null;
let initialized = false;
/** Dedupe keys already sent by trackOnce this JS runtime (a cold start resets it). */
const onceKeys = new Set<string>();
let lastScreen: string | null = null;
/** The identify inputs last sent successfully, so a re-render with the same values sends nothing. */
let lastIdentity: string | null = null;
/** The identify inputs queued (or sent), so a burst of identical calls queues one op. */
let queuedIdentity: string | null = null;
/**
 * Bumped by every reset: an identify queued before a reset must not record
 * itself as the last sent identity when it runs after it, or a later failed
 * identify would fall back to that stale value and suppress its own retry.
 */
let identityGeneration = 0;
/** How long identity work waits for the SDK's storage before going ahead anyway. */
const READY_TIMEOUT_MS = 5_000;
/**
 * Identity work (identify / reset) needs the SDK's persisted ids, which load
 * asynchronously with file persistence; it runs in order on this chain after
 * the client is ready, so the public functions stay synchronous.
 */
let identityChain: Promise<void> = Promise.resolve();

/**
 * Property keys that can carry a URL or deep link. The SDK adds `url`
 * (Linking.getInitialURL()) to the cold-start `Application Opened`, which can
 * hold a password-reset or email-confirm token (`#access_token=...`), an
 * invite token (`/c/<token>`) or an athlete id (`/athlete/<id>`). The `$`
 * keys are web-style URL properties, stripped defensively.
 */
const URL_PROPERTY_KEYS = [
  "url",
  "$current_url",
  "$pathname",
  "$host",
  "$referrer",
  "$referring_domain",
  "$initial_current_url",
  "$initial_pathname",
  "$initial_referrer",
  "$initial_referring_domain",
];
/** Any string value that is a URL (scheme://...) is dropped, whatever its key. */
const URL_VALUE = /^[a-z][a-z0-9+.-]*:\/\//i;

function stripUrls(props: Record<string, unknown> | undefined): void {
  if (!props) return;
  for (const key of URL_PROPERTY_KEYS) delete props[key];
  for (const [key, value] of Object.entries(props)) {
    if (typeof value === "string" && URL_VALUE.test(value.trim())) delete props[key];
  }
}

/**
 * Runs on every event before it is queued: drops disabled lifecycle events
 * (spec 9) and strips every URL-carrying property (never a path, query or
 * fragment reaches PostHog).
 */
const beforeSendAnalytics: BeforeSend = (event) => {
  if (!LIFECYCLE_BACKGROUNDED_ENABLED && event.event === "Application Backgrounded") return null;
  stripUrls(event.properties as Record<string, unknown> | undefined);
  stripUrls(event.$set as Record<string, unknown> | undefined);
  stripUrls(event.$set_once as Record<string, unknown> | undefined);
  return event;
};

function safely(fn: () => void): void {
  try {
    fn();
  } catch {
    // Analytics never breaks a flow.
  }
}

function registerSuperProperties(c: PostHog): void {
  safely(() => {
    void c.register(buildSuperProperties()).catch(() => undefined);
  });
}

/** Create the PostHog client if enabled. Idempotent. Call once at module scope in app/_layout.tsx. */
export function initAnalytics(): void {
  if (initialized) return;
  initialized = true;
  const config = readAnalyticsConfig();
  if (!config.enabled || !config.key) return;
  try {
    const options: PostHogOptions = {
      host: config.host,
      captureAppLifecycleEvents: true,
      enableSessionReplay: false,
      persistence: "file",
      flushAt: 20,
      flushInterval: 30_000,
      maxBatchSize: 50,
      maxQueueSize: 1000,
      preloadFeatureFlags: false,
      // identify / reset would otherwise reload flags from /flags with the
      // distinct id; the app uses no PostHog flags (spec PM9).
      disableRemoteFeatureFlags: true,
      sendFeatureFlagEvent: false,
      disableSurveys: true,
      personProfiles: "identified_only",
      errorTracking: { autocapture: false },
      // Both need @posthog/react-native-plugin (not installed); off anyway so
      // a push token never reaches PostHog if the plugin ever lands.
      capturePushNotificationSubscriptions: false,
      capturePushNotificationOpened: false,
      before_send: beforeSendAnalytics,
      // disableGeoip left at default (false): PostHog derives country/city from
      // the request IP; the owner enables "Discard client IP data".
    };
    client = new PostHog(config.key, options);
  } catch {
    client = null;
    return;
  }
  registerSuperProperties(client);
}

/** True when a client exists (key present, and not __DEV__ unless EXPO_PUBLIC_POSTHOG_DEV=1). */
export function isAnalyticsEnabled(): boolean {
  return client !== null;
}

/** Send one event. No-op when disabled. Never throws (catches and drops SDK errors). */
export function track<E extends AnalyticsEventName>(event: E, props: AnalyticsEventProps<E>): void {
  const c = client;
  if (!c) return;
  safely(() => c.capture(event, props as unknown as EventProperties));
}

/**
 * Send an event at most once per dedupeKey for the life of the JS runtime
 * (in-memory Set; a cold start resets it). Use for per-match events that can be
 * reached on several paths, e.g. trackOnce(`match_completed:${matchId}`, ...).
 */
export function trackOnce<E extends AnalyticsEventName>(
  dedupeKey: string,
  event: E,
  props: AnalyticsEventProps<E>,
): void {
  if (!client || onceKeys.has(dedupeKey)) return;
  onceKeys.add(dedupeKey);
  track(event, props);
}

/** Send a $screen event. No-op when disabled or when name equals the last screen sent. */
export function trackScreen(name: string): void {
  const c = client;
  if (!c || !SCREEN_VIEWS_ENABLED || name === lastScreen) return;
  lastScreen = name;
  safely(() => {
    void c.screen(name).catch(() => undefined);
  });
}

/**
 * Wait for the SDK's persisted ids, but never longer than READY_TIMEOUT_MS
 * and never on a rejection: a hung or failed ready() must not stall later
 * identify / reset calls or keep flushAnalytics() from resolving.
 */
function readyOrTimeout(c: PostHog): Promise<void> {
  if (typeof c.ready !== "function") return Promise.resolve();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, READY_TIMEOUT_MS);
  });
  let ready: Promise<void>;
  try {
    ready = Promise.resolve(c.ready()).catch(() => undefined);
  } catch {
    ready = Promise.resolve();
  }
  return Promise.race([ready, timeout]).finally(() => clearTimeout(timer));
}

function enqueueIdentity(op: (c: PostHog) => void, onFailure?: () => void): void {
  const c = client;
  if (!c) return;
  identityChain = identityChain
    .then(() => readyOrTimeout(c))
    .then(() => {
      if (client !== c) return;
      try {
        op(c);
      } catch {
        onFailure?.();
      }
    })
    .catch(() => undefined);
}

function isIdentified(c: PostHog): boolean {
  const distinctId = c.getDistinctId();
  return Boolean(distinctId) && distinctId !== c.getAnonymousId();
}

/** Identify the signed-in athlete. Safe to call repeatedly; only re-sends when an input changed. */
export function identifyAthlete(input: {
  athleteId: string;
  status: string; // athletes.status: pending | active | inactive
  platformRole: string | null;
  isBot: boolean;
}): void {
  if (!client || !input.athleteId) return;
  const key = JSON.stringify([input.athleteId, input.status, input.platformRole, input.isBot]);
  // queuedIdentity is the latest intended state (it falls back to the last
  // sent one when an identify fails), so A, B, A in a burst still ends on A.
  if (key === queuedIdentity) return;
  queuedIdentity = key;
  const generation = identityGeneration;
  enqueueIdentity(
    (c) => {
      // Shared device: a different athlete is still identified, start clean.
      if (isIdentified(c) && c.getDistinctId() !== input.athleteId) {
        c.reset();
        registerSuperProperties(c);
      }
      // Only these three person properties, ever (spec PM4): no email, name,
      // username, date of birth, gender, weight, gym, city or handle.
      c.identify(input.athleteId, {
        athlete_status: input.status,
        platform_role: input.platformRole,
        is_bot: input.isBot,
      });
      if (generation === identityGeneration) lastIdentity = key;
    },
    // A failed identify is retried by the next identical call.
    () => {
      if (queuedIdentity === key) queuedIdentity = lastIdentity;
    },
  );
}

/** Forget the identified athlete (sign-out). Re-registers super properties afterwards. */
export function resetAnalytics(): void {
  lastIdentity = null;
  queuedIdentity = null;
  identityGeneration += 1;
  enqueueIdentity((c) => {
    c.reset();
    registerSuperProperties(c);
  });
}

/**
 * Reset only when a person is identified (used by AnalyticsBootstrap when the
 * user becomes null). An anonymous client is left alone: resetting on every
 * signed-out cold start would mint a new anonymous id per launch and break the
 * signup funnel.
 */
export function resetAnalyticsIfIdentified(): void {
  lastIdentity = null;
  queuedIdentity = null;
  identityGeneration += 1;
  enqueueIdentity((c) => {
    if (!isIdentified(c)) return;
    c.reset();
    registerSuperProperties(c);
  });
}

/** Flush the queue (used by tests and, optionally, before sign-out). Resolves even when disabled. */
export async function flushAnalytics(): Promise<void> {
  const c = client;
  if (!c) return;
  try {
    await identityChain;
    await c.flush();
  } catch {
    // Never rejects.
  }
}

/** Test-only: drop the client and all in-memory state. */
export function __resetAnalyticsForTests(): void {
  client = null;
  initialized = false;
  onceKeys.clear();
  lastScreen = null;
  lastIdentity = null;
  queuedIdentity = null;
  identityGeneration = 0;
  identityChain = Promise.resolve();
}
