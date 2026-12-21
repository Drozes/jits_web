// The text parser of AnalyticsEventMap stays in step with the app's runtime list.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { EVENTS_TS, loadCatalog, parseEventMap } from "../lib/catalog.mjs";

const source = readFileSync(EVENTS_TS, "utf8");

/** Keys of EVENT_NAME_SET, the runtime list the compiler keeps equal to the map. */
function runtimeNames(src) {
  const start = src.indexOf("const EVENT_NAME_SET");
  const body = src.slice(start, src.indexOf("};", start));
  return [...body.matchAll(/^\s+([a-z_]+): true,/gm)].map((m) => m[1]);
}

test("the parsed map has exactly the events of the runtime list", () => {
  const parsed = Object.keys(parseEventMap(source));
  const names = runtimeNames(source);
  assert.ok(names.length >= 25);
  assert.deepEqual([...parsed].sort(), [...names].sort());
});

test("properties are parsed from single-line and multi-line blocks, comments ignored", () => {
  const map = parseEventMap(source);
  assert.deepEqual(map.match_abandoned, ["match_id", "mode", "role", "stage", "reason"]);
  assert.deepEqual(map.match_result_recorded, ["match_id", "mode", "role", "result_type", "queued"]);
  assert.deepEqual(map.video_upload_finished, ["match_id", "outcome", "error_class"]);
  assert.deepEqual(map.signup_viewed, ["has_invite"]);
});

test("a synthetic map parses, and a file without the map throws", () => {
  const src = `export interface AnalyticsEventMap {\n  a_b: { x: string; y?: number };\n  c_d: {\n    z: boolean; // note: free\n  };\n}\n`;
  assert.deepEqual(parseEventMap(src), { a_b: ["x", "y"], c_d: ["z"] });
  assert.throws(() => parseEventMap("nothing here"), /not found/);
});

test("loadCatalog merges app, SDK and pending events and labels each", () => {
  const c = loadCatalog();
  assert.equal(c.kindOf("match_completed"), "app");
  assert.equal(c.kindOf("Application Opened"), "sdk");
  assert.equal(c.kindOf("onboarding_step_error"), c.app.onboarding_step_error ? "app" : "pending");
  assert.equal(c.kindOf("made_up"), null);
});
