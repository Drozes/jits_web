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
/** The identify inputs last sent, so a re-render with the same values sends nothing. */
let lastIdentity: string | null = null;
/**
 * Identity work (identify / reset) needs the SDK's persisted ids, which load
 * asynchronously with file persistence; it runs in order on this chain after
 * the client is ready, so the public functions stay synchronous.
 */
let identityChain: Promise<void> = Promise.resolve();

const dropDisabledEvents: BeforeSend = (event) => {
  if (!LIFECYCLE_BACKGROUNDED_ENABLED && event.event === "Application Backgrounded") return null;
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
      sendFeatureFlagEvent: false,
      disableSurveys: true,
      personProfiles: "identified_only",
      errorTracking: { autocapture: false },
      // Both need @posthog/react-native-plugin (not installed); off anyway so
      // a push token never reaches PostHog if the plugin ever lands.
      capturePushNotificationSubscriptions: false,
      capturePushNotificationOpened: false,
      before_send: dropDisabledEvents,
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

function enqueueIdentity(op: (c: PostHog) => void): void {
  const c = client;
  if (!c) return;
  identityChain = identityChain
    .then(() => (typeof c.ready === "function" ? c.ready() : undefined))
    .then(() => {
      if (client === c) op(c);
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
  if (key === lastIdentity) return;
  lastIdentity = key;
  enqueueIdentity((c) => {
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
  });
}

/** Forget the identified athlete (sign-out). Re-registers super properties afterwards. */
export function resetAnalytics(): void {
  lastIdentity = null;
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
  identityChain = Promise.resolve();
}
