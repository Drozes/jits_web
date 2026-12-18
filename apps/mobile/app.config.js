// Dynamic Expo config.
//
// Why this file exists: the public Supabase credentials are read at startup by
// lib/env.ts. They MUST be present in the production JS bundle or the app throws
// at launch ("Missing env var: EXPO_PUBLIC_SUPABASE_URL") -> uncaught error ->
// SIGABRT. Relying on Metro's `EXPO_PUBLIC_*` inlining is unreliable for release
// `expo export:embed` / EAS bundles (it shipped two launch-crashing TestFlight
// builds). This config reads the values from the build environment and writes
// them to `extra`, which:
//   - lib/env.ts reads FIRST (before process.env), and
//   - is embedded into the app via the config manifest (EXConstants app.config),
//     independent of the flaky `EXPO_PUBLIC_*` inlining transform.
//
// On EAS the values come from eas.json `env`; locally they come from
// apps/mobile/.env (both loaded into process.env before this runs).
const REQUIRED_ENV = ["EXPO_PUBLIC_SUPABASE_URL", "EXPO_PUBLIC_SUPABASE_ANON_KEY"];

// OTA criticality (in-app update control, jits-5i2w).
// - extra.updateCriticalIndex comes from the COMMITTED monotonic counter in
//   update-critical-index.json. The running app compares a downloaded update's
//   index (manifest.extra.expoClient.extra) with its own
//   (Constants.expoConfig.extra); strictly greater => critical (blocking
//   restart prompt), otherwise a soft banner. Because it is monotonic, a user
//   who skipped a critical update is still forced by any later publish.
// - Bump it ONLY for a critical OTA with `npm run ota:critical`, and commit the
//   bump before `eas update` so later publishes keep the higher index.
// - extra.updateNotice comes from env UPDATE_NOTICE (trimmed, omitted when
//   blank). Env, not the JSON, so a notice never persists into later publishes.
// A missing or corrupt counter throws: fail loudly at publish/build time.
const fs = require("fs");
const path = require("path");

const CRITICAL_INDEX_FILE = path.join(__dirname, "update-critical-index.json");

function readUpdateCriticalIndex() {
  let raw;
  try {
    raw = fs.readFileSync(CRITICAL_INDEX_FILE, "utf8");
  } catch (err) {
    throw new Error(
      `[app.config] Cannot read ${CRITICAL_INDEX_FILE} (OTA criticality counter): ${err.message}`,
    );
  }
  let data;
  try {
    data = JSON.parse(raw);
  } catch (err) {
    throw new Error(`[app.config] ${CRITICAL_INDEX_FILE} is not valid JSON: ${err.message}`);
  }
  const value = data && data.criticalIndex;
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(
      `[app.config] ${CRITICAL_INDEX_FILE} must contain {"criticalIndex": <non-negative integer>}, ` +
        `got ${JSON.stringify(value)}`,
    );
  }
  return value;
}

function readUpdateNotice() {
  const notice = (process.env.UPDATE_NOTICE ?? "").trim();
  return notice.length > 0 ? notice : undefined;
}

// Android push (FCM) config (jits-mafl.1, M2). expo-notifications needs a
// google-services.json in the Android binary or getExpoPushTokenAsync fails
// and Android gets no push. Resolution order:
//   1. env GOOGLE_SERVICES_JSON: an EAS "file" environment variable, which EAS
//      materialises on the builder and exposes as the file's path;
//   2. ./google-services.json next to this file, when present: local builds
//      only. It is gitignored, so EAS never uploads it; EAS builds must use 1;
//   3. none: the key is omitted (local `expo config`, iOS builds and exports
//      need no file), with a warning on a non-production Android EAS build.
// A production Android EAS build with neither throws: that binary would ship
// with push silently broken. The Firebase project and the file are OWNER
// actions (see the jits-mafl epic).
const LOCAL_GOOGLE_SERVICES = "./google-services.json";

function resolveGoogleServicesFile() {
  const fromEnv = (process.env.GOOGLE_SERVICES_JSON ?? "").trim();
  if (fromEnv) return fromEnv;
  if (fs.existsSync(path.join(__dirname, LOCAL_GOOGLE_SERVICES))) return LOCAL_GOOGLE_SERVICES;
  const platform = process.env.EAS_BUILD_PLATFORM;
  if (platform === "android" && process.env.EAS_BUILD_PROFILE === "production") {
    throw new Error(
      "[app.config] Android production build without google-services.json: set the EAS file " +
        "env var GOOGLE_SERVICES_JSON (eas env:create --type file); the local apps/mobile/google-services.json " +
        "is gitignored and never reaches EAS. " +
        "Without it the binary has no push.",
    );
  }
  if (platform === "android") {
    console.warn("[app.config] No google-services.json (GOOGLE_SERVICES_JSON unset): Android push is disabled in this build.");
  }
  return undefined;
}

module.exports = ({ config }) => {
  const missing = REQUIRED_ENV.filter((key) => !process.env[key]);

  // Fail the EAS build loudly rather than ship a binary that crashes on launch.
  // EAS sets both EAS_BUILD=true and EAS_BUILD_PROFILE=<profile> on its builders;
  // check both so a change to either signal can't silently disable this guard.
  const isEasBuild =
    process.env.EAS_BUILD === "true" || Boolean(process.env.EAS_BUILD_PROFILE);
  if (missing.length > 0 && isEasBuild) {
    throw new Error(
      `[app.config] Missing required env on EAS build: ${missing.join(", ")}. ` +
        `Set them in the EAS environment (eas env:list) or eas.json "env".`,
    );
  }
  if (missing.length > 0) {
    // Local dev: only Supabase breaks, not the whole app -- warn and continue.
    console.warn(`[app.config] Missing env (local build): ${missing.join(", ")}`);
  }

  // Sentry source-map / dSYM upload is configured from the environment so no
  // org/project/token live in the repo. The native SDK is autolinked
  // regardless (crash + feedback capture works without this), so the Expo
  // plugin (which only adds the build-time symbol upload) is added ONLY when
  // ALL of org + project + auth token are present. Requiring the token too
  // means a credential-less build never attempts (and can't fail on) an
  // upload, and `expo export` stays clean before the values are provided.
  const plugins = [...(config.plugins ?? [])];
  if (
    process.env.SENTRY_ORG &&
    process.env.SENTRY_PROJECT &&
    process.env.SENTRY_AUTH_TOKEN
  ) {
    plugins.push([
      "@sentry/react-native/expo",
      {
        organization: process.env.SENTRY_ORG,
        project: process.env.SENTRY_PROJECT,
        url: process.env.SENTRY_URL || "https://sentry.io/",
      },
    ]);
  }

  const googleServicesFile = resolveGoogleServicesFile();
  const android = googleServicesFile ? { ...config.android, googleServicesFile } : config.android;

  return {
    ...config,
    ...(android !== undefined ? { android } : {}),
    plugins,
    extra: {
      ...config.extra,
      SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
      SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
      // Bake the Sentry runtime config into the manifest (EXConstants) so it is
      // embedded reliably in release bundles, independent of the flaky
      // EXPO_PUBLIC_* Metro inlining (same hardening as the Supabase values
      // above). sentry.ts reads these from Constants.expoConfig.extra first.
      SENTRY_DSN: process.env.EXPO_PUBLIC_SENTRY_DSN,
      APP_ENV: process.env.EXPO_PUBLIC_APP_ENV,
      // Meta App ID for the Instagram Reels handoff. OPTIONAL and deliberately
      // not in REQUIRED_ENV: unset, the app shares through the system share
      // sheet instead. Config, not native: it reaches a field build by OTA.
      FACEBOOK_APP_ID: process.env.EXPO_PUBLIC_FACEBOOK_APP_ID || undefined,
      // PostHog product analytics (specs/posthog-analytics). OPTIONAL and
      // deliberately not in REQUIRED_ENV: unset, analytics stays off and a
      // build never fails on it. Config, not native: it reaches a field build
      // by OTA (publish with --environment so the EAS env value resolves).
      POSTHOG_KEY: process.env.EXPO_PUBLIC_POSTHOG_KEY || undefined,
      POSTHOG_HOST: process.env.EXPO_PUBLIC_POSTHOG_HOST || undefined,
      // OTA criticality: see the comment block at the top of this file.
      updateCriticalIndex: readUpdateCriticalIndex(),
      updateNotice: readUpdateNotice(),
    },
  };
};
