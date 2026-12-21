// Every definition builds a valid insight payload, uses only events and properties the app
// sends, and carries the internal-traffic filter.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { EVENTS_TS, loadCatalog, PENDING_EVENTS, SDK_EVENTS } from "../lib/catalog.mjs";
import { DASHBOARDS } from "../lib/definitions.mjs";
import { hasInternalFilter, internalFilter } from "../lib/filters.mjs";
import { QUERY_KINDS, retention } from "../lib/query.mjs";
import { buildDesired, markerOf } from "../lib/sync.mjs";
import { eventNodes, eventsOf, lengthProblems, POSTHOG_MAX_LENGTH, RETENTION_WORDING, retentionWordingProblems, validate } from "../lib/validate.mjs";

const catalog = loadCatalog();
const desired = buildDesired(DASHBOARDS);
const allInsights = desired.flatMap((d) => d.insights);

test("the definitions pass validation, filtered and include-internal", () => {
  assert.deepEqual(validate(DASHBOARDS, desired, catalog), []);
  assert.deepEqual(validate(DASHBOARDS, buildDesired(DASHBOARDS, { includeInternal: true }), catalog, { includeInternal: true }), []);
});

test("five dashboards in order, each with insights", () => {
  assert.deepEqual(
    DASHBOARDS.map((d) => d.name),
    ["1. Company pulse", "2. Signup and activation", "3. Arena and matches", "4. Film and highlights", "5. Retention and growth"],
  );
  for (const d of DASHBOARDS) assert.ok(d.insights.length >= 5, d.id);
});

test("every payload is an InsightVizNode with a current query kind and no deprecated filters", () => {
  for (const i of allInsights) {
    assert.equal(i.payload.query.kind, "InsightVizNode", i.id);
    assert.ok(QUERY_KINDS.includes(i.payload.query.source.kind), i.id);
    assert.equal("filters" in i.payload, false, i.id);
    assert.equal(typeof i.payload.name, "string");
    assert.equal(markerOf(i.payload.description), i.id);
    const s = i.payload.query.source;
    assert.ok(s.dateRange?.date_from, `${i.id} has a date range`);
    if (s.kind === "TrendsQuery") {
      assert.ok(s.series.length >= 1 && s.trendsFilter.display, i.id);
      for (const f of s.trendsFilter.formulaNodes ?? []) assert.match(f.formula, /^[A-Z]( [/*+-] [A-Z])+$/);
      if (s.trendsFilter.formulaNodes) assert.ok(s.series.length >= 2, `${i.id}: a formula needs two series`);
    }
    if (s.kind === "FunnelsQuery") {
      assert.ok(s.series.length >= 2, `${i.id}: a funnel needs two steps`);
      assert.equal(s.funnelsFilter.funnelOrderType, "ordered");
      assert.ok(["day", "minute"].includes(s.funnelsFilter.funnelWindowIntervalUnit));
      if (s.breakdownFilter) assert.equal(typeof s.breakdownFilter.breakdown, "string", `${i.id}: funnels take one breakdown`);
    }
    if (s.kind === "RetentionQuery") {
      assert.equal(s.retentionFilter.period, "Week");
      assert.equal(s.retentionFilter.retentionType, "retention_first_time");
    }
    for (const n of eventNodes(s)) {
      if (n.math === "hogql") assert.match(n.math_hogql, /^count\(distinct properties\.(match_id|highlight_id)\)$/);
    }
  }
});

test("the internal filter is on every insight, at the query level", () => {
  for (const i of allInsights) {
    assert.ok(hasInternalFilter(i.payload.query.source.properties), i.id);
    assert.equal(i.payload.query.source.filterTestAccounts, false, `${i.id}: explicit filter, not the project setting`);
  }
  assert.deepEqual(
    internalFilter().map((f) => `${f.type}:${f.key}:${f.operator}:${f.value.join("|")}`),
    ["event:app_channel:exact:production", "person:platform_role:is_not:admin|founder", "person:is_bot:is_not:true"],
  );
});

test("the internal filter values match the app: production channel and the platform_role enum", () => {
  const types = readFileSync(new URL("../../../packages/shared/src/types/database.ts", import.meta.url), "utf8");
  assert.match(types, /platform_role: "member" \| "admin" \| "founder"/);
  const superProps = readFileSync(new URL("../../../apps/mobile/lib/analytics/super-properties.ts", import.meta.url), "utf8");
  assert.match(superProps, /app_channel: __DEV__ \|\| !channel \? "dev" : channel/);
  const client = readFileSync(new URL("../../../apps/mobile/lib/analytics/client.ts", import.meta.url), "utf8");
  for (const p of ["platform_role", "is_bot"]) assert.match(client, new RegExp(`${p}:`));
});

test("include-internal builds separate copies without the filter", () => {
  const all = buildDesired(DASHBOARDS, { includeInternal: true });
  for (const d of all) {
    assert.match(d.id, /\.all$/);
    assert.match(d.payload.name, /including internal and test accounts/);
    for (const i of d.insights) {
      assert.match(i.id, /\.all$/);
      assert.equal(i.payload.query.source.properties, undefined, i.id);
    }
  }
});

test("every event used exists in AnalyticsEventMap, the SDK lifecycle set, or the pending list", () => {
  const used = new Set(DASHBOARDS.flatMap((d) => d.insights.flatMap((i) => eventsOf(i.query))));
  for (const e of used) assert.ok(e in catalog.app || e in SDK_EVENTS || e in PENDING_EVENTS, `unknown event ${e}`);
  const pendingUsed = [...used].filter((e) => catalog.kindOf(e) === "pending");
  assert.deepEqual(pendingUsed.sort(), ["onboarding_step_completed", "onboarding_step_error"]);
});

test("validate catches an unknown event, a wrong property and a missing filter", () => {
  const bad = [
    {
      id: "x",
      name: "X",
      description: "d",
      insights: [
        { id: "x.a", name: "A", description: "a long enough plain language description here", query: { kind: "TrendsQuery", series: [{ kind: "EventsNode", event: "nope_event" }] } },
        {
          id: "x.b",
          name: "B",
          description: "a long enough plain language description here",
          query: { kind: "TrendsQuery", series: [{ kind: "EventsNode", event: "match_completed", properties: [{ key: "gym", type: "event" }] }], breakdownFilter: { breakdowns: [{ property: "city", type: "event" }] } },
        },
      ],
    },
  ];
  const payloads = [{ id: "dash.x", insights: [{ id: "x.a", payload: { query: { kind: "InsightVizNode", source: { kind: "TrendsQuery" } } } }] }];
  const problems = validate(bad, payloads, catalog).join("\n");
  assert.match(problems, /unknown event "nope_event"/);
  assert.match(problems, /has no property "gym"/);
  assert.match(problems, /breakdown "city"/);
  assert.match(problems, /internal filter missing/);
});

test("the catalog sees the signup G·K events the dashboards depend on", () => {
  assert.ok(readFileSync(EVENTS_TS, "utf8").includes("signup_flow_resolved"));
  for (const e of ["signup_flow_resolved", "onboarding_step_viewed", "signup_consent_accepted", "push_priming_choice"]) assert.ok(e in catalog.app, e);
  assert.ok(catalog.app.athlete_activated.includes("source"));
});

test("every retention insight's description matches its mode (week by week vs cumulative)", () => {
  const retentions = DASHBOARDS.flatMap((d) => d.insights).filter((i) => i.query.kind === "RetentionQuery");
  assert.ok(retentions.length >= 2);
  for (const i of retentions) {
    const cumulative = i.query.retentionFilter.cumulative === true;
    assert.equal(cumulative, false, `${i.id}: the dashboards use week-by-week retention`);
    assert.ok(i.description.includes(RETENTION_WORDING.weekByWeek), `${i.id} must say "that particular week"`);
    assert.doesNotMatch(i.description, RETENTION_WORDING.cumulative, `${i.id} must not say "or a later one"`);
    assert.deepEqual(retentionWordingProblems(i.id, i.description, i.query.retentionFilter), []);
  }
  // The check follows the flag both ways.
  const weekly = "the share who completed a match in that particular week";
  const later = "the share who completed a match in that week or a later one";
  assert.deepEqual(retentionWordingProblems("x", weekly, { cumulative: false }), []);
  assert.equal(retentionWordingProblems("x", later, { cumulative: false }).length, 1);
  assert.deepEqual(retentionWordingProblems("x", later, { cumulative: true }), []);
  assert.equal(retentionWordingProblems("x", weekly, { cumulative: true }).length, 1);
  // validate() runs it on every definition.
  const bad = [{ id: "growth", name: "G", description: "d", insights: [{ id: "growth.r", name: "R", description: later, query: retention({ start: "athlete_activated", returning: "match_completed" }) }] }];
  assert.match(validate(bad, [], catalog).join("\n"), /week-by-week retention/);
});

test("the two Arena loops only count the match events of their own side", () => {
  const byId = Object.fromEntries(DASHBOARDS.flatMap((d) => d.insights).map((i) => [i.id, i]));
  const roleOf = (n) => (n.properties ?? []).filter((p) => p.key === "role").map((p) => `${p.operator}:${p.value.join("|")}`);
  const check = (id, role) => {
    for (const n of byId[id].query.series.filter((s) => s.event === "match_started" || s.event === "match_completed")) {
      assert.deepEqual(roleOf(n), [`exact:${role}`], `${id} ${n.event}`);
    }
    assert.equal(byId[id].query.series.filter((s) => s.event.startsWith("match_")).length, 2, id);
  };
  check("arena.challenger-loop", "challenger");
  check("arena.accepter-loop", "opponent");
  const events = readFileSync(EVENTS_TS, "utf8");
  assert.match(events, /export type MatchViewerRole = "challenger" \| "opponent" \| "timekeeper";/);
});

test("every stored name and description fits PostHog's 400 characters, marker and .all suffix included", () => {
  assert.deepEqual(POSTHOG_MAX_LENGTH, { name: 400, description: 400 });
  for (const includeInternal of [false, true]) {
    for (const d of buildDesired(DASHBOARDS, { includeInternal })) {
      for (const x of [d, ...d.insights]) {
        assert.ok(x.payload.description.length <= 400, `${x.id}: description is ${x.payload.description.length}`);
        assert.ok(x.payload.name.length <= 400, `${x.id}: name is ${x.payload.name.length}`);
      }
    }
  }
  // The insight that PostHog refused on the first apply now has room to spare.
  const r = buildDesired(DASHBOARDS, { includeInternal: true }).flatMap((d) => d.insights).find((i) => i.id === "growth.retention-matches.all");
  assert.ok(r.payload.description.length <= 380, `${r.id}: ${r.payload.description.length}`);
  assert.match(r.payload.description, /that particular week/);
  assert.match(r.payload.description, /20% or more completing a match in week 4 itself/);
});

test("lengthProblems counts the stored text: 400 passes, 401 fails, for name and description", () => {
  assert.deepEqual(lengthProblems("x", { name: "n".repeat(400), description: "d".repeat(400) }), []);
  const problems = lengthProblems("x", { name: "n".repeat(401), description: "d".repeat(401) });
  assert.equal(problems.length, 2);
  assert.match(problems[0], /x: name is 401 characters/);
  assert.match(problems[1], /x: description is 401 characters as stored \(marker included\); PostHog allows 400/);
  assert.deepEqual(lengthProblems("x", { name: "n" }), []);
});

test("validate flags an insight or dashboard whose description only overflows once the marker is added", () => {
  const body = "a plain language description, long enough for Thomas. ".padEnd(380, "x");
  const defs = [{ id: "x", name: "X", description: body, insights: [{ id: "x.a", name: "A", description: body, query: { kind: "TrendsQuery", series: [{ kind: "EventsNode", event: "Application Opened" }] } }] }];
  assert.ok(body.length <= 400);
  const problems = validate(defs, buildDesired(defs), catalog).join("\n");
  assert.match(problems, /payload dash\.x: description is \d+ characters as stored/);
  assert.match(problems, /payload x\.a: description is \d+ characters as stored/);
});
