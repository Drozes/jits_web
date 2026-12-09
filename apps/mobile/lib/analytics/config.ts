import { env } from "@/lib/env";

/** PostHog US cloud ingestion (owner decision: US region). */
export const POSTHOG_DEFAULT_HOST = "https://us.i.posthog.com";

/**
 * Free-plan volume levers (spec section 9). Each is a one-line, OTA-able
 * change: set to false if monthly volume trends past 700,000 by mid-month.
 * - LIFECYCLE_BACKGROUNDED_ENABLED: false drops `Application Backgrounded`
 *   in `before_send` (about 10 percent of volume).
 * - SCREEN_VIEWS_ENABLED: false stops every `$screen` (about half).
 */
export const LIFECYCLE_BACKGROUNDED_ENABLED: boolean = true;
export const SCREEN_VIEWS_ENABLED: boolean = true;

/** Template values that mean "not configured" (a copied .env.example, a doc placeholder). */
const PLACEHOLDER_KEY = /^(your[-_].*|phc_x+|phc_\.\.\.|changeme|<.*>)$/i;

export type AnalyticsConfig = {
  /** True when a usable key is present and the dev gate allows sending. */
  enabled: boolean;
  key: string | null;
  host: string;
};

/** A key that is present, not blank and not a placeholder. */
export function isUsableKey(key: string | null | undefined): key is string {
  if (typeof key !== "string") return false;
  const trimmed = key.trim();
  return trimmed.length > 0 && !PLACEHOLDER_KEY.test(trimmed);
}

/**
 * Read at call time (not module load) so `expo export` and tests never depend
 * on env at import. Enabled rule (spec 6.1): a usable key AND (release bundle
 * OR `EXPO_PUBLIC_POSTHOG_DEV === "1"`). The dev opt-in is a static
 * `process.env.EXPO_PUBLIC_*` member access so Metro inlines it.
 */
export function readAnalyticsConfig(): AnalyticsConfig {
  const key = env.posthogKey;
  const host = env.posthogHost ?? POSTHOG_DEFAULT_HOST;
  const devOptIn = process.env.EXPO_PUBLIC_POSTHOG_DEV === "1";
  const enabled = isUsableKey(key) && (!__DEV__ || devOptIn);
  return { enabled, key: isUsableKey(key) ? key : null, host };
}
