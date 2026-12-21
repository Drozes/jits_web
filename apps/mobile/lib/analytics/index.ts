/**
 * Product analytics (PostHog), the ONLY import path for call sites
 * (specs/posthog-analytics section 5.2). Rules for call sites: fire after the
 * operation succeeded, never inside a React state updater or in render, and
 * never await or branch on track/trackOnce. Without a key (Jest, local dev)
 * every function is a no-op; tests that assert an event mock this module.
 */
export {
  initAnalytics,
  isAnalyticsEnabled,
  track,
  trackOnce,
  trackScreen,
  identifyAthlete,
  resetAnalytics,
  setSignupFlowProperty,
  getSignupFlowProperty,
  flushAnalytics,
  __resetAnalyticsForTests,
} from "./client";
/**
 * Side-effect component: identity sync + screen tracking. Renders null.
 *
 * The implementation is required lazily so that importing `@/lib/analytics`
 * (from any call site, arena store, upload manager, hooks) never loads the
 * auth context, the Supabase client or expo-router at module load: those
 * throw or are heavy under Jest without env, and call-site modules must stay
 * as cheap to import as they were. Only the root layout ever renders this.
 */
export function AnalyticsBootstrap(): null {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const impl = require("./analytics-bootstrap") as typeof import("./analytics-bootstrap");
  return impl.AnalyticsBootstrapImpl();
}

export { normalizeScreenName } from "@jits/shared/analytics";
export type { AnalyticsEventName, AnalyticsEventProps } from "@jits/shared/analytics";
