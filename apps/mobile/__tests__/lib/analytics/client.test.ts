/**
 * lib/analytics client (specs/posthog-analytics 5.2, 6.1 to 6.3, 6.6): off
 * without a key and in dev unless opted in, the exact SDK options, super
 * properties, trackOnce / trackScreen dedupe, SDK errors swallowed, and the
 * `signup_flow` super-property's lifetime (jits-643p.24).
 */
import { posthogMock } from "../../support/posthog-mock";
import { readAnalyticsConfig } from "@/lib/analytics/config";
import { resetAnalyticsIfIdentified } from "@/lib/analytics/client";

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
  getSignupFlowProperty,
  initAnalytics,
  isAnalyticsEnabled,
  resetAnalytics,
  setSignupFlowProperty,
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
  posthogMock().__behaviour.persistedDistinctId = null;
  posthogMock().__behaviour.ready = null;
  for (const k of Object.keys(mockExtra)) delete mockExtra[k];
  delete process.env.EXPO_PUBLIC_POSTHOG_KEY;
  delete process.env.EXPO_PUBLIC_POSTHOG_HOST;
  delete process.env.EXPO_PUBLIC_POSTHOG_DEV;
  delete process.env.EXPO_PUBLIC_APP_ENV;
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
        disableRemoteFeatureFlags: true,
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

  describe("before_send strips every URL (review blocker)", () => {
    type Ev = {
      event: string;
      properties?: Record<string, unknown>;
      $set?: Record<string, unknown>;
      $set_once?: Record<string, unknown>;
    };
    function beforeSend() {
      enableRelease();
      return only().options.before_send as (e: Ev) => Ev | null;
    }

    it.each([
      "elorated://reset-password#access_token=eyJhbGci.secret&refresh_token=r3fr35h&type=recovery",
      "https://elorated.com/c/INVITE-TOKEN-123",
      "https://elorated.com/athlete/3f6e51e1-bd4a-4ca5-bd34-441815b0783c",
    ])("removes the cold-start Application Opened url %s", (url) => {
      const out = beforeSend()({
        event: "Application Opened",
        properties: { from_background: false, url, $app_version: "1.1" },
      });
      expect(out).not.toBeNull();
      expect(out!.properties).toEqual({ from_background: false, $app_version: "1.1" });
      expect(JSON.stringify(out)).not.toMatch(/token|athlete|elorated\.com|reset-password/);
    });

    it("strips web-style URL keys and any URL-valued property on any event, incl. $set and $set_once", () => {
      const out = beforeSend()({
        event: "$screen",
        properties: {
          $screen_name: "/match/[matchId]",
          $current_url: "elorated://x",
          $pathname: "/c/abc",
          $referrer: "https://ref.example/p?q=1",
          $referring_domain: "ref.example",
          some_link: "https://elorated.com/c/TOKEN",
          app_channel: "production",
        },
        $set: { $initial_current_url: "https://elorated.com/c/T", deep: "elorated://c/T", athlete_status: "active" },
        $set_once: { $initial_referrer: "https://x.example/" },
      });
      expect(out!.properties).toEqual({ $screen_name: "/match/[matchId]", app_channel: "production" });
      expect(out!.$set).toEqual({ athlete_status: "active" });
      expect(out!.$set_once).toEqual({});
    });

    it("leaves an event with no URL untouched", () => {
      const event = { event: "went_live", properties: { attempt: "tap" } };
      expect(beforeSend()(event)).toEqual({ event: "went_live", properties: { attempt: "tap" } });
    });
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

describe("readAnalyticsConfig in a staging-labelled release (the production binary, jits-643p.24)", () => {
  // Production builds ship EXPO_PUBLIC_APP_ENV=staging (CLAUDE.md): the label
  // must never switch analytics off.
  const REAL_LOOKING_KEY = "phc_" + "A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8S9t0U1v";

  it("is enabled with a real-looking key, __DEV__ false and the staging label", () => {
    g.__DEV__ = false;
    process.env.EXPO_PUBLIC_APP_ENV = "staging";
    mockExtra.APP_ENV = "staging";
    mockExtra.POSTHOG_KEY = REAL_LOOKING_KEY;
    expect(readAnalyticsConfig()).toEqual({ enabled: true, key: REAL_LOOKING_KEY, host: "https://us.i.posthog.com" });
    initAnalytics();
    expect(isAnalyticsEnabled()).toBe(true);
    expect(only().key).toBe(REAL_LOOKING_KEY);
    expect(only().register).toHaveBeenCalledWith(expect.objectContaining({ app_env_label: "staging" }));
  });
});

describe("signup_flow super-property (jits-643p.24)", () => {
  const PENDING = { athleteId: "a1", status: "pending", platformRole: null, isBot: false };
  const ACTIVE = { ...PENDING, status: "active" };

  it("registers the decided flow once, ordered on the identity chain, and dedupes repeats", async () => {
    enableRelease();
    const c = only();
    c.register.mockClear();
    setSignupFlowProperty("gk");
    setSignupFlowProperty("gk");
    await flushAnalytics();
    expect(c.register.mock.calls).toEqual([[{ signup_flow: "gk" }]]);
    expect(getSignupFlowProperty()).toBe("gk");
    setSignupFlowProperty("legacy");
    await flushAnalytics();
    expect(c.register).toHaveBeenLastCalledWith({ signup_flow: "legacy" });
  });

  it("a decision made before init rides the first super-property registration", () => {
    setSignupFlowProperty("legacy");
    enableRelease();
    expect(only().register).toHaveBeenCalledWith(expect.objectContaining({ app_channel: "production", signup_flow: "legacy" }));
  });

  it("is kept through identify for an athlete seen pending, including activation in the same run", async () => {
    enableRelease();
    const c = only();
    setSignupFlowProperty("gk");
    identifyAthlete(PENDING);
    identifyAthlete(ACTIVE);
    await flushAnalytics();
    expect(getSignupFlowProperty()).toBe("gk");
    expect(c.unregister).not.toHaveBeenCalled();
  });

  it("is dropped when an athlete never seen pending signs in (an existing athlete on Welcome)", async () => {
    enableRelease();
    const c = only();
    setSignupFlowProperty("gk");
    identifyAthlete(ACTIVE);
    await flushAnalytics();
    expect(getSignupFlowProperty()).toBeNull();
    expect(c.unregister).toHaveBeenCalledWith("signup_flow");
  });

  it("ignores a decision that resolves after an existing athlete is identified (stale decision race)", async () => {
    enableRelease();
    const c = only();
    c.register.mockClear();
    identifyAthlete(ACTIVE);
    setSignupFlowProperty("gk");
    await flushAnalytics();
    expect(getSignupFlowProperty()).toBeNull();
    expect(c.register).not.toHaveBeenCalledWith(expect.objectContaining({ signup_flow: expect.anything() }));
    expect(c.unregister).toHaveBeenCalledWith("signup_flow");
  });

  it("removes a value persisted by an earlier runtime when an active athlete is identified on launch", async () => {
    posthogMock().__behaviour.persistedDistinctId = "a1";
    enableRelease();
    const c = only();
    expect(getSignupFlowProperty()).toBeNull();
    identifyAthlete(ACTIVE);
    await flushAnalytics();
    expect(c.unregister).toHaveBeenCalledTimes(1);
    expect(c.unregister).toHaveBeenCalledWith("signup_flow");
    expect(c.unregister.mock.invocationCallOrder[0]).toBeLessThan(c.identify.mock.invocationCallOrder[0]);
  });

  it("an identify with a changed person property for the same existing athlete unregisters once", async () => {
    enableRelease();
    const c = only();
    identifyAthlete(ACTIVE);
    identifyAthlete({ ...ACTIVE, platformRole: "admin" });
    await flushAnalytics();
    expect(c.unregister).toHaveBeenCalledTimes(1);
  });

  it("a pending athlete who activates keeps later decisions too", async () => {
    enableRelease();
    const c = only();
    identifyAthlete(PENDING);
    setSignupFlowProperty("legacy");
    identifyAthlete(ACTIVE);
    setSignupFlowProperty("gk");
    await flushAnalytics();
    expect(getSignupFlowProperty()).toBe("gk");
    expect(c.unregister).not.toHaveBeenCalled();
  });

  it("decisions are accepted again once the existing athlete signs out", async () => {
    enableRelease();
    const c = only();
    identifyAthlete(ACTIVE);
    await flushAnalytics();
    resetAnalyticsIfIdentified();
    setSignupFlowProperty("gk");
    await flushAnalytics();
    expect(c.reset).toHaveBeenCalledTimes(1);
    expect(getSignupFlowProperty()).toBe("gk");
    expect(c.register).toHaveBeenLastCalledWith({ signup_flow: "gk" });
  });

  it("a pending identify requested after resetAnalytics (before its op runs) is not forgotten", async () => {
    enableRelease();
    const c = only();
    identifyAthlete(PENDING);
    await flushAnalytics();
    resetAnalytics();
    setSignupFlowProperty("gk");
    identifyAthlete({ ...PENDING, athleteId: "a2" });
    await flushAnalytics();
    c.unregister.mockClear();
    identifyAthlete({ ...ACTIVE, athleteId: "a2" });
    await flushAnalytics();
    expect(getSignupFlowProperty()).toBe("gk");
    expect(c.unregister).not.toHaveBeenCalled();
  });

  it("resetAnalyticsIfIdentified forgets only the athletes known when it was requested", async () => {
    enableRelease();
    const c = only();
    identifyAthlete(PENDING);
    await flushAnalytics();
    resetAnalyticsIfIdentified();
    setSignupFlowProperty("gk");
    identifyAthlete({ ...PENDING, athleteId: "a2" });
    await flushAnalytics();
    expect(c.reset).toHaveBeenCalledTimes(1);
    c.unregister.mockClear();
    identifyAthlete({ ...ACTIVE, athleteId: "a2" });
    await flushAnalytics();
    expect(getSignupFlowProperty()).toBe("gk");
    expect(c.unregister).not.toHaveBeenCalled();
    // a1 was forgotten by the sign-out: seen again as active, it is an existing athlete.
    identifyAthlete(ACTIVE);
    await flushAnalytics();
    expect(getSignupFlowProperty()).toBeNull();
    expect(c.unregister).toHaveBeenCalledWith("signup_flow");
  });

  it("is cleared by a sign-out reset and not re-registered", async () => {
    enableRelease();
    const c = only();
    setSignupFlowProperty("gk");
    identifyAthlete(PENDING);
    await flushAnalytics();
    c.register.mockClear();
    resetAnalytics();
    await flushAnalytics();
    expect(c.reset).toHaveBeenCalledTimes(1);
    expect(getSignupFlowProperty()).toBeNull();
    expect(c.register).toHaveBeenCalledTimes(1);
    expect(c.register.mock.calls[0][0]).not.toHaveProperty("signup_flow");
  });

  it("a decision made after the reset was requested survives it", async () => {
    enableRelease();
    const c = only();
    identifyAthlete(PENDING);
    await flushAnalytics();
    c.register.mockClear();
    resetAnalytics();
    setSignupFlowProperty("gk");
    await flushAnalytics();
    expect(getSignupFlowProperty()).toBe("gk");
    expect(c.register).toHaveBeenLastCalledWith({ signup_flow: "gk" });
    expect(c.reset.mock.invocationCallOrder[0]).toBeLessThan(c.register.mock.invocationCallOrder[c.register.mock.calls.length - 1]);
  });

  it("is re-registered after the shared-device reset inside identify", async () => {
    posthogMock().__behaviour.persistedDistinctId = "someone-else";
    enableRelease();
    const c = only();
    setSignupFlowProperty("gk");
    await flushAnalytics();
    c.register.mockClear();
    identifyAthlete(PENDING);
    await flushAnalytics();
    expect(c.reset).toHaveBeenCalledTimes(1);
    expect(c.register).toHaveBeenCalledWith(expect.objectContaining({ app_channel: "production", signup_flow: "gk" }));
    expect(c.identify).toHaveBeenCalledWith("a1", expect.anything());
  });

  it("an anonymous sign-out (no athlete row yet) keeps the person and their flow", async () => {
    enableRelease();
    const c = only();
    setSignupFlowProperty("gk");
    resetAnalyticsIfIdentified();
    await flushAnalytics();
    expect(c.reset).not.toHaveBeenCalled();
    expect(getSignupFlowProperty()).toBe("gk");
  });

  it("an identified sign-out through resetAnalyticsIfIdentified clears it", async () => {
    enableRelease();
    const c = only();
    setSignupFlowProperty("gk");
    identifyAthlete(PENDING);
    await flushAnalytics();
    resetAnalyticsIfIdentified();
    await flushAnalytics();
    expect(c.reset).toHaveBeenCalledTimes(1);
    expect(getSignupFlowProperty()).toBeNull();
  });
});
