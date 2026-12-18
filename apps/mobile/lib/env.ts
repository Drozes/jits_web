import Constants from "expo-constants";

type EnvKey = "SUPABASE_URL" | "SUPABASE_ANON_KEY";
type OptionalEnvKey = "FACEBOOK_APP_ID" | "POSTHOG_KEY" | "POSTHOG_HOST";

// `process.env` is injected at build time by the Expo/Metro bundler.
// Avoid pulling in `@types/node` just for this; reach via a structural cast.
const processEnv: Record<string, string | undefined> =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

/**
 * Reads an environment value at call time. Prefers `Constants.expoConfig.extra`
 * (which can be set via `app.config.js`), then falls back to
 * `process.env.EXPO_PUBLIC_*`.
 *
 * Throws at call time (not module-load time) so that `expo export` and other
 * static analysis can still load the bundle without secrets present.
 */
function readEnv(key: EnvKey): string {
  const fromExtra = Constants.expoConfig?.extra?.[key];
  if (typeof fromExtra === "string" && fromExtra.length > 0) return fromExtra;

  const fromProcess = processEnv[`EXPO_PUBLIC_${key}`];
  if (typeof fromProcess === "string" && fromProcess.length > 0) return fromProcess;

  throw new Error(
    `Missing env var: EXPO_PUBLIC_${key}. Set it in apps/mobile/.env or via app.config.js extras.`,
  );
}

/**
 * An OPTIONAL value: extra first, then `process.env.EXPO_PUBLIC_*`, trimmed;
 * absent or blank is null, never a throw.
 */
function readOptionalEnv(key: OptionalEnvKey): string | null {
  const fromExtra = Constants.expoConfig?.extra?.[key];
  if (typeof fromExtra === "string" && fromExtra.trim().length > 0) return fromExtra.trim();

  const fromProcess = processEnv[`EXPO_PUBLIC_${key}`];
  if (typeof fromProcess === "string" && fromProcess.trim().length > 0) return fromProcess.trim();

  return null;
}

/**
 * Lazy-evaluating env accessor. Each access reads the value fresh, ensuring
 * `expo export` can bundle without env vars set (the throw only fires when
 * code actually reads `env.supabaseUrl` at runtime).
 */
export const env = {
  get supabaseUrl(): string {
    return readEnv("SUPABASE_URL");
  },
  get supabaseAnonKey(): string {
    return readEnv("SUPABASE_ANON_KEY");
  },
  /**
   * Meta (Facebook) App ID for the Instagram Reels handoff
   * (`docs/meta-app-setup.md`). Optional: null means the Reels path is not
   * offered and sharing uses the system share sheet.
   */
  get facebookAppId(): string | null {
    return readOptionalEnv("FACEBOOK_APP_ID");
  },
  /**
   * PostHog project API key (`phc_...`, public and write-only by design) for
   * product analytics (specs/posthog-analytics). Optional: null means
   * analytics stays off (`lib/analytics`).
   */
  get posthogKey(): string | null {
    return readOptionalEnv("POSTHOG_KEY");
  },
  /** PostHog ingestion host. Optional: null means the US cloud default. */
  get posthogHost(): string | null {
    return readOptionalEnv("POSTHOG_HOST");
  },
};

/**
 * Sign in with Apple switch (jits-8s9v). On by default from the 1.0 binary,
 * which is the first build that ships the `com.apple.developer.applesignin`
 * entitlement (`ios.usesAppleSignIn` and the `expo-apple-authentication`
 * plugin in `app.json`). Builds before 1.0 lack the entitlement, so an OTA
 * cannot enable Apple sign-in on them. It is a plain JS constant (not a
 * `feature_flags` row) because the login and signup screens render before
 * auth and `feature_flags` is authenticated-only.
 *
 * Emergency kill switch only: bundling with `EXPO_PUBLIC_APPLE_SIGN_IN=false`
 * (or `0`) hides the button in that bundle (an OTA can carry it), and `true`
 * / `1` forces it on; anything else keeps the default. Turning it off while
 * Google sign-in is visible on iOS violates App Store guideline 4.8, so it
 * must not stay off in a store build. The env read is a static
 * `process.env.EXPO_PUBLIC_*` member access so Metro can inline it; if the
 * inlining does not happen the flag stays at the default.
 */
const APPLE_SIGN_IN_DEFAULT = true;

/**
 * Tri-state override: `"true"` / `"1"` is true, `"false"` / `"0"` is false
 * (case-insensitive, trimmed), anything else (unset included) is null.
 */
export function parseBooleanOverride(raw: string | undefined | null): boolean | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim().toLowerCase();
  if (value === "true" || value === "1") return true;
  if (value === "false" || value === "0") return false;
  return null;
}

export const APPLE_SIGN_IN_ENABLED: boolean =
  parseBooleanOverride(process.env.EXPO_PUBLIC_APPLE_SIGN_IN) ?? APPLE_SIGN_IN_DEFAULT;

/**
 * Signup G·K compiled default (specs/signup-gk 6.1 step 4 and 6.5). The last
 * fallback of the `signup_gk` flag, used only when there is no override, no
 * remote value and no cached value (a first launch offline, or an old
 * backend). `false` until the team flips it in a later OTA, after two OTAs
 * with the remote flag on and no revert.
 */
export const SIGNUP_GK_DEFAULT = false;

/**
 * Build or QA override for the `signup_gk` flag (spec 6.1 step 1):
 * `EXPO_PUBLIC_SIGNUP_GK=true` / `1` forces the new signup, `false` / `0` the
 * old one, anything else (unset included) defers to the remote flag. A static
 * `process.env.EXPO_PUBLIC_*` member access so Metro inlines it.
 */
export const SIGNUP_GK_OVERRIDE: boolean | null = parseBooleanOverride(process.env.EXPO_PUBLIC_SIGNUP_GK);
