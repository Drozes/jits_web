/**
 * app.config.js must only ADD the OTA criticality keys to `extra`
 * (updateCriticalIndex from update-critical-index.json, optional updateNotice
 * from env UPDATE_NOTICE). Every native-relevant field must pass through
 * untouched, or a JS-only OTA could silently diverge from the native build.
 */
import fs from "fs";
import path from "path";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const appConfig = require("../app.config.js") as (ctx: {
  config: Record<string, unknown>;
}) => Record<string, unknown> & { extra: Record<string, unknown> };

const counterValue = (
  JSON.parse(
    fs.readFileSync(path.join(__dirname, "..", "update-critical-index.json"), "utf8"),
  ) as { criticalIndex: number }
).criticalIndex;

function fixture(): Record<string, unknown> {
  return {
    name: "ELO RATED",
    slug: "elo-rated",
    version: "0.3.0",
    scheme: "elorated",
    runtimeVersion: { policy: "appVersion" },
    updates: { url: "https://u.expo.dev/example", fallbackToCacheTimeout: 0 },
    plugins: ["expo-router", ["expo-camera", { cameraPermission: "x" }]],
    ios: { bundleIdentifier: "com.elorated.mobile", infoPlist: { UIBackgroundModes: [] } },
    android: { package: "com.elorated.mobile", permissions: ["CAMERA"] },
    extra: { eas: { projectId: "abc" }, router: {} },
  };
}

const ENV_KEYS = [
  "UPDATE_NOTICE",
  "SENTRY_ORG",
  "SENTRY_PROJECT",
  "SENTRY_AUTH_TOKEN",
  "EAS_BUILD",
  "EAS_BUILD_PROFILE",
  "EAS_BUILD_PLATFORM",
  "GOOGLE_SERVICES_JSON",
  "EXPO_PUBLIC_SUPABASE_URL",
  "EXPO_PUBLIC_SUPABASE_ANON_KEY",
  "EXPO_PUBLIC_POSTHOG_KEY",
  "EXPO_PUBLIC_POSTHOG_HOST",
] as const;
type EnvSnapshot = Record<string, string | undefined>;
let savedEnv: EnvSnapshot;

function snapshotEnv(): EnvSnapshot {
  return Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
}

function restoreEnv(snapshot: EnvSnapshot): void {
  for (const k of ENV_KEYS) {
    if (snapshot[k] === undefined) delete process.env[k];
    else process.env[k] = snapshot[k];
  }
}

beforeEach(() => {
  savedEnv = snapshotEnv();
  // Keep the run deterministic: no Sentry plugin push, no EAS hard-fail.
  for (const k of ENV_KEYS) delete process.env[k];
  jest.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  restoreEnv(savedEnv);
  jest.restoreAllMocks();
});

describe("app.config.js", () => {
  it("passes every top-level key except extra and plugins through unchanged", () => {
    const input = fixture();
    const out = appConfig({ config: fixture() });
    for (const key of Object.keys(input)) {
      if (key === "extra" || key === "plugins") continue;
      expect(out[key]).toEqual(input[key]);
    }
    expect(Object.keys(out).sort()).toEqual(Object.keys(input).sort());
    expect(out.plugins).toEqual(input.plugins);
  });

  it("keeps existing extra keys and adds updateCriticalIndex from the counter file", () => {
    const out = appConfig({ config: fixture() });
    expect(out.extra.eas).toEqual({ projectId: "abc" });
    expect(out.extra.router).toEqual({});
    expect(Number.isSafeInteger(counterValue)).toBe(true);
    expect(out.extra.updateCriticalIndex).toBe(counterValue);
  });

  it("omits updateNotice when UPDATE_NOTICE is unset", () => {
    const out = appConfig({ config: fixture() });
    expect(out.extra.updateNotice).toBeUndefined();
    expect(JSON.parse(JSON.stringify(out.extra))).not.toHaveProperty("updateNotice");
  });

  it("trims UPDATE_NOTICE", () => {
    process.env.UPDATE_NOTICE = "  Hello  ";
    expect(appConfig({ config: fixture() }).extra.updateNotice).toBe("Hello");
  });

  it("omits a whitespace-only UPDATE_NOTICE", () => {
    process.env.UPDATE_NOTICE = "   ";
    expect(appConfig({ config: fixture() }).extra.updateNotice).toBeUndefined();
  });

  it("passes the optional PostHog key and host through to extra", () => {
    process.env.EXPO_PUBLIC_POSTHOG_KEY = "phc_test";
    process.env.EXPO_PUBLIC_POSTHOG_HOST = "https://eu.i.posthog.com";
    const out = appConfig({ config: fixture() });
    expect(out.extra.POSTHOG_KEY).toBe("phc_test");
    expect(out.extra.POSTHOG_HOST).toBe("https://eu.i.posthog.com");
  });

  it("omits the PostHog key and host when unset or blank", () => {
    process.env.EXPO_PUBLIC_POSTHOG_HOST = "";
    const out = appConfig({ config: fixture() });
    const extra = JSON.parse(JSON.stringify(out.extra)) as Record<string, unknown>;
    expect(extra).not.toHaveProperty("POSTHOG_KEY");
    expect(extra).not.toHaveProperty("POSTHOG_HOST");
  });

  it("restores env after a test mutates it (self-contained)", () => {
    const before = snapshotEnv();
    process.env.UPDATE_NOTICE = "leaked";
    process.env.EAS_BUILD = "true";
    restoreEnv(before);
    expect(process.env.UPDATE_NOTICE).toBe(before.UPDATE_NOTICE);
    expect(process.env.EAS_BUILD).toBe(before.EAS_BUILD);
    expect(snapshotEnv()).toEqual(before);
  });
});

describe("android.googleServicesFile (jits-mafl.1, FCM)", () => {
  const LOCAL = path.join(__dirname, "..", "google-services.json");
  function withLocalFile(present: boolean) {
    const real = fs.existsSync;
    jest.spyOn(fs, "existsSync").mockImplementation((p) => (p === LOCAL ? present : real(p)));
  }

  it("uses the EAS file env var GOOGLE_SERVICES_JSON first", () => {
    withLocalFile(true);
    process.env.GOOGLE_SERVICES_JSON = "/home/expo/workingdir/google-services.json";
    const out = appConfig({ config: fixture() });
    expect(out.android).toEqual({
      package: "com.elorated.mobile",
      permissions: ["CAMERA"],
      googleServicesFile: "/home/expo/workingdir/google-services.json",
    });
  });

  it("falls back to ./google-services.json when that file exists", () => {
    withLocalFile(true);
    const out = appConfig({ config: fixture() }) as unknown as { android: Record<string, unknown> };
    expect(out.android.googleServicesFile).toBe("./google-services.json");
  });

  it("omits the key with neither (local expo config, iOS exports)", () => {
    withLocalFile(false);
    const out = appConfig({ config: fixture() }) as unknown as { android: Record<string, unknown> };
    expect(out.android).not.toHaveProperty("googleServicesFile");
    expect(out.android).toEqual(fixture().android);
  });

  it("throws only on a production Android EAS build with neither", () => {
    withLocalFile(false);
    process.env.EXPO_PUBLIC_SUPABASE_URL = "https://x.supabase.co";
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = "anon";
    process.env.EAS_BUILD = "true";
    process.env.EAS_BUILD_PLATFORM = "android";
    process.env.EAS_BUILD_PROFILE = "production";
    expect(() => appConfig({ config: fixture() })).toThrow(/google-services\.json/);

    process.env.EAS_BUILD_PROFILE = "preview";
    expect(() => appConfig({ config: fixture() })).not.toThrow();

    process.env.EAS_BUILD_PLATFORM = "ios";
    process.env.EAS_BUILD_PROFILE = "production";
    expect(() => appConfig({ config: fixture() })).not.toThrow();
  });
});
