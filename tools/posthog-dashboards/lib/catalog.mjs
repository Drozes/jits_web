// The event vocabulary the dashboards may use, read from the app's own source of truth:
// packages/shared/src/analytics/events.ts (`AnalyticsEventMap`). Parsed as text so this
// plain-Node tool needs no TypeScript step; tests/catalog.test.mjs pins the parser.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const EVENTS_TS = join(HERE, "..", "..", "..", "packages", "shared", "src", "analytics", "events.ts");

/** Events the PostHog SDK sends by itself (captureAppLifecycleEvents, manual $screen). */
export const SDK_EVENTS = Object.freeze({
  "Application Installed": [],
  "Application Updated": [],
  "Application Opened": ["from_background"],
  "Application Backgrounded": [],
  $screen: ["$screen_name"],
});

/**
 * Events a parallel slice is adding to the app (signup G·K step completion and errors).
 * The insights that use them show no data until that app version is live. Once an event
 * lands in AnalyticsEventMap the map wins and this entry is simply unused.
 */
export const PENDING_EVENTS = Object.freeze({
  onboarding_step_completed: ["step", "step_index"],
  onboarding_step_error: ["step", "kind"],
});

/** Super properties on every event (lib/analytics/super-properties.ts); signup_flow is pending. */
export const SUPER_PROPERTIES = Object.freeze(["app_channel", "runtime_version", "ota_update_id", "app_env_label", "signup_flow"]);
/** Person properties set on identify (spec PM4). */
export const PERSON_PROPERTIES = Object.freeze(["athlete_status", "platform_role", "is_bot"]);

/**
 * Parse `export interface AnalyticsEventMap { ... }` into { eventName: [propKeys] }.
 * Handles single-line and multi-line property blocks and line comments.
 */
export function parseEventMap(source) {
  const start = source.indexOf("export interface AnalyticsEventMap {");
  if (start < 0) throw new Error("AnalyticsEventMap not found in events.ts");
  const body = source.slice(start, source.indexOf("\n}", start));
  const withoutComments = body.replace(/\/\/[^\n]*/g, "");
  const map = {};
  for (const m of withoutComments.matchAll(/^\s+([a-z][a-z_]*):\s*\{([\s\S]*?)\};/gm)) {
    map[m[1]] = [...m[2].matchAll(/([a-z_$][a-z0-9_$]*)\??:/gi)].map((p) => p[1]);
  }
  if (Object.keys(map).length === 0) throw new Error("No events parsed from AnalyticsEventMap");
  return map;
}

/** { event: [props] } for app events, SDK events and pending events, plus a `kind` lookup. */
export function loadCatalog({ path = EVENTS_TS, read = (p) => readFileSync(p, "utf8") } = {}) {
  const app = parseEventMap(read(path));
  const events = { ...PENDING_EVENTS, ...SDK_EVENTS, ...app };
  const kindOf = (e) => (e in app ? "app" : e in SDK_EVENTS ? "sdk" : e in PENDING_EVENTS ? "pending" : null);
  return { events, app, kindOf };
}
