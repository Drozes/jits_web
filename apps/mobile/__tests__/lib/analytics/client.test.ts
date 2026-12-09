/**
 * lib/analytics client (specs/posthog-analytics 5.2, 6.1 to 6.3, 6.6): off
 * without a key and in dev unless opted in, the exact SDK options, super
 * properties, trackOnce / trackScreen dedupe, and SDK errors swallowed.
 */
import { posthogMock } from "../../support/posthog-mock";

jest.mock("posthog-react-native", () => require("../../support/posthog-mock").posthogModule());

const mockExtra: Record<string, unknown> = {};
jest.mock("expo-constants", () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return { extra: mockExtra };
    },
  },
}));

jest.mock("expo-updates", () => ({
  __esModule: true,
  channel: "production",
  runtimeVersion: "1.1",
  updateId: "01a25bee-3b31-78a0-8357-1b1eb53872c8",
  isEmbeddedLaunch: false,
}));

import {
  __resetAnalyticsForTests,
  flushAnalytics,
  identifyAthlete,
  initAnalytics,
  isAnalyticsEnabled,
  resetAnalytics,
  track,
  trackOnce,
  trackScreen,
} from "@/lib/analytics";

const g = globalThis as { __DEV__?: boolean };
const ORIGINAL_DEV = g.__DEV__;
const ORIGINAL_ENV = { ...process.env };

function instances() {
  return posthogMock().__instances;
}

function only() {
  expect(instances()).toHaveLength(1);
  return instances()[0];
}

function enableRelease(key = "phc_test_key") {
  g.__DEV__ = false;
  mockExtra.POSTHOG_KEY = key;
  initAnalytics();
}

beforeEach(() => {
  __resetAnalyticsForTests();
  instances().length = 0;
  posthogMock().__behaviour.throwOnConstruct = false;
  for (const k of Object.keys(mockExtra)) delete mockExtra[k];
  delete process.env.EXPO_PUBLIC_POSTHOG_KEY;
  delete process.env.EXPO_PUBLIC_POSTHOG_HOST;
  delete process.env.EXPO_PUBLIC_POSTHOG_DEV;
});

afterAll(() => {
  g.__DEV__ = ORIGINAL_DEV;
  process.env = ORIGINAL_ENV;
  __resetAnalyticsForTests();
});

function exerciseEverything() {
  track("went_live", { attempt: "tap" });
  trackOnce("k", "went_live", { attempt: "tap" });
  trackScreen("/home");
  identifyAthlete({ athleteId: "a1", status: "active", platformRole: null, isBot: false });
  resetAnalytics();
}

describe("disabled", () => {
  it("is off without a key and every function is a silent no-op", async () => {
    g.__DEV__ = false;
    initAnalytics();
    expect(isAnalyticsEnabled()).toBe(false);
    expect(() => exerciseEverything()).not.toThrow();
    await expect(flushAnalytics()).resolves.toBeUndefined();
    expect(instances()).toHaveLength(0);
  });

  it.each(["your-posthog-key-here", "   ", "phc_xxx", "<key>"])("treats placeholder key %j as missing", (key) => {
    enableRelease(key);
    expect(isAnalyticsEnabled()).toBe(false);
    expect(instances()).toHaveLength(0);
  });

  it("is off in a dev bundle without the opt-in", () => {
    g.__DEV__ = true;
    mockExtra.POSTHOG_KEY = "phc_test_key";
    initAnalytics();
    expect(isAnalyticsEnabled()).toBe(false);
    expect(() => exerciseEverything()).not.toThrow();
    expect(instances()).toHaveLength(0);
  });

  it("stays off for a dev opt-in other than 1", () => {
    g.__DEV__ = true;
    process.env.EXPO_PUBLIC_POSTHOG_DEV = "true";
    mockExtra.POSTHOG_KEY = "phc_test_key";
    initAnalytics();
    expect(isAnalyticsEnabled()).toBe(false);
  });

  it("swallows a constructor that throws", () => {
    posthogMock().__behaviour.throwOnConstruct = true;
    expect(() => enableRelease()).not.toThrow();
    expect(isAnalyticsEnabled()).toBe(false);
    expect(() => exerciseEverything()).not.toThrow();
  });
});

describe("enabled", () => {
  it("is on in a dev bundle with EXPO_PUBLIC_POSTHOG_DEV=1, tagged app_channel dev", () => {
    g.__DEV__ = true;
    process.env.EXPO_PUBLIC_POSTHOG_DEV = "1";
    mockExtra.POSTHOG_KEY = "phc_test_key";
    initAnalytics();
    expect(isAnalyticsEnabled()).toBe(true);
    expect(only().register).toHaveBeenCalledWith(expect.objectContaining({ app_channel: "dev" }));
  });

  it("prefers the key from extra over process.env", () => {
    process.env.EXPO_PUBLIC_POSTHOG_KEY = "phc_from_process";
    enableRelease("phc_from_extra");
    expect(only().key).toBe("phc_from_extra");
  });

  it("falls back to process.env and the US host", () => {
    g.__DEV__ = false;
    process.env.EXPO_PUBLIC_POSTHOG_KEY = "phc_from_process";
    initAnalytics();
    expect(only().key).toBe("phc_from_process");
    expect(only().options.host).toBe("https://us.i.posthog.com");
  });

  it("uses a configured host", () => {
    mockExtra.POSTHOG_HOST = "https://eu.i.posthog.com";
    enableRelease();
    expect(only().options.host).toBe("https://eu.i.posthog.com");
  });

  it("constructs the SDK once with the exact spec options", () => {
    enableRelease();
    initAnalytics();
    initAnalytics();
    const { options } = only();
    expect(options).toEqual(
      expect.objectContaining({
        host: "https://us.i.posthog.com",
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
      }),
    );
    expect(options).not.toHaveProperty("captureTouches", true);
    expect(options).not.toHaveProperty("disableGeoip");
  });

  it("before_send keeps lifecycle events while the lever is on", () => {
    enableRelease();
    const beforeSend = only().options.before_send as (e: { event: string }) => unknown;
    const event = { event: "Application Backgrounded" };
    expect(beforeSend(event)).toBe(event);
  });

  it("registers the super properties after construction", () => {
    mockExtra.APP_ENV = "staging";
    enableRelease();
    expect(only().register).toHaveBeenCalledWith({
      app_channel: "production",
      runtime_version: "1.1",
      ota_update_id: "01a25bee-3b31-78a0-8357-1b1eb53872c8",
      app_env_label: "staging",
    });
  });

  it("re-registers the super properties after reset", async () => {
    enableRelease();
    const c = only();
    c.register.mockClear();
    resetAnalytics();
    await flushAnalytics();
    expect(c.reset).toHaveBeenCalledTimes(1);
    expect(c.register).toHaveBeenCalledWith(expect.objectContaining({ app_channel: "production" }));
    expect(c.reset.mock.invocationCallOrder[0]).toBeLessThan(c.register.mock.invocationCallOrder[0]);
  });

  it("track sends the event and its props", () => {
    enableRelease();
    track("challenge_sent", { challenge_id: "c1", close_band: true });
    expect(only().capture).toHaveBeenCalledWith("challenge_sent", { challenge_id: "c1", close_band: true });
  });

  it("trackOnce sends once per dedupe key", () => {
    enableRelease();
    const props = { match_id: "m1", mode: "self_run", role: "challenger" } as const;
    trackOnce("match_completed:m1", "match_completed", props);
    trackOnce("match_completed:m1", "match_completed", props);
    trackOnce("match_completed:m2", "match_completed", { ...props, match_id: "m2" });
    expect(only().capture).toHaveBeenCalledTimes(2);
  });

  it("trackScreen dedupes consecutive names and sends no properties", () => {
    enableRelease();
    trackScreen("/home");
    trackScreen("/home");
    trackScreen("/arena");
    trackScreen("/home");
    expect(only().screen.mock.calls).toEqual([["/home"], ["/arena"], ["/home"]]);
  });

  it("swallows SDK methods that throw", async () => {
    enableRelease();
    const c = only();
    for (const m of [c.capture, c.screen, c.identify, c.reset, c.register, c.flush]) {
      m.mockImplementation(() => {
        throw new Error("sdk");
      });
    }
    expect(() => exerciseEverything()).not.toThrow();
    await expect(flushAnalytics()).resolves.toBeUndefined();
  });

  it("swallows SDK promises that reject", async () => {
    enableRelease();
    const c = only();
    c.screen.mockImplementation(() => Promise.reject(new Error("net")));
    c.flush.mockImplementation(() => Promise.reject(new Error("net")));
    trackScreen("/home");
    await expect(flushAnalytics()).resolves.toBeUndefined();
  });

  it("flushAnalytics flushes the SDK queue", async () => {
    enableRelease();
    await flushAnalytics();
    expect(only().flush).toHaveBeenCalledTimes(1);
  });
});
