// Plan and apply against a fake PostHog: idempotent, never duplicates, never deletes, keeps
// hand-made tiles, and keeps the key out of every message.

import assert from "node:assert/strict";
import { test } from "node:test";

import { DASHBOARDS } from "../lib/definitions.mjs";
import { PostHogClient } from "../lib/posthog.mjs";
import { applyPlan, buildDesired, isSubset, markerOf, planSync, readRemote, withMarker } from "../lib/sync.mjs";
import { fakePostHog, KEY, PROJECT, sleep } from "./helpers.mjs";

const desired = buildDesired(DASHBOARDS);
const insightCount = desired.reduce((n, d) => n + d.insights.length, 0);
const client = (fake) => new PostHogClient({ key: KEY, projectId: PROJECT, fetch: fake.fetch, sleep });

async function sync(fake, want = desired) {
  const c = client(fake);
  const plan = planSync(want, await readRemote(c));
  await applyPlan(plan, c);
  return { plan, writes: c.writeCount };
}

test("the marker round-trips and only matches at the end of a description", () => {
  assert.equal(markerOf(withMarker("Some text.", "growth.aha")), "growth.aha");
  assert.equal(markerOf("Managed in code: growth.aha and then more words"), null);
  assert.equal(markerOf(undefined), null);
});

test("isSubset ignores extra server keys but not changed values", () => {
  assert.ok(isSubset({ a: 1, b: [{ c: 2 }] }, { a: 1, b: [{ c: 2, d: 3 }], e: 4 }));
  assert.equal(isSubset({ a: 1, b: [{ c: 2 }] }, { a: 1, b: [{ c: 3 }] }), false);
  assert.equal(isSubset({ b: [1, 2] }, { b: [1] }), false);
});

test("an offline plan creates everything and cannot be applied", async () => {
  const plan = planSync(desired, null);
  assert.equal(plan.offline, true);
  assert.equal(plan.actions.filter((a) => a.op === "create").length, desired.length + insightCount);
  await assert.rejects(() => applyPlan(plan, client(fakePostHog())), /offline/);
});

test("first apply creates five dashboards and every insight on its dashboard", async () => {
  const fake = fakePostHog();
  const { writes } = await sync(fake);
  assert.equal(writes, desired.length + insightCount);
  assert.equal(fake.state.dashboards.length, 5);
  assert.equal(fake.state.insights.length, insightCount);
  for (const d of desired) {
    const dash = fake.state.dashboards.find((x) => markerOf(x.description) === d.id);
    for (const i of d.insights) {
      const ins = fake.state.insights.find((x) => markerOf(x.description) === i.id);
      assert.deepEqual(ins.dashboards, [dash.id], i.id);
      assert.equal(ins.query.kind, "InsightVizNode");
    }
  }
  assert.ok(fake.calls.every((c) => c.auth === `Bearer ${KEY}`));
  assert.ok(fake.calls.every((c) => !c.search.includes(KEY) && !c.path.includes(KEY)), "the key is never in a URL");
});

test("a second apply changes nothing and creates no duplicates", async () => {
  const fake = fakePostHog();
  await sync(fake);
  const { plan, writes } = await sync(fake);
  assert.equal(writes, 0);
  assert.ok(plan.actions.every((a) => a.op === "unchanged"));
  assert.equal(fake.state.insights.length, insightCount);
});

test("a changed definition is updated in place, and hand-added dashboards on an insight are kept", async () => {
  const fake = fakePostHog({ dashboards: [{ id: 7, name: "Mattie's own", description: "made by hand" }] });
  await sync(fake);
  const target = fake.state.insights.find((x) => markerOf(x.description) === "growth.aha");
  target.dashboards.push(7);
  target.query.source.dateRange.date_from = "-7d";
  const { plan, writes } = await sync(fake);
  assert.equal(writes, 1);
  assert.deepEqual(plan.actions.filter((a) => a.op !== "unchanged").map((a) => a.id), ["growth.aha"]);
  assert.equal(target.query.source.dateRange.date_from, desired.flatMap((d) => d.insights).find((i) => i.id === "growth.aha").payload.query.source.dateRange.date_from);
  assert.ok(target.dashboards.includes(7), "the hand-added tile stays");
  assert.equal(fake.state.dashboards.find((d) => d.id === 7).name, "Mattie's own");
});

test("an insight removed from its dashboard by hand is put back", async () => {
  const fake = fakePostHog();
  await sync(fake);
  const target = fake.state.insights.find((x) => markerOf(x.description) === "pulse.active-users");
  target.dashboards = [];
  const { writes } = await sync(fake);
  assert.equal(writes, 1);
  assert.equal(target.dashboards.length, 1);
});

test("unmanaged items are never touched and orphans are reported, not deleted", async () => {
  const fake = fakePostHog({
    insights: [
      { id: 1, name: "Someone's chart", description: "no marker", query: {}, dashboards: [] },
      { id: 2, name: "Old managed chart", description: withMarker("old", "pulse.retired"), query: {}, dashboards: [] },
    ],
  });
  const { plan } = await sync(fake);
  assert.deepEqual(plan.orphans.map((o) => o.id), ["pulse.retired"]);
  assert.equal(fake.state.insights.find((i) => i.id === 1).name, "Someone's chart");
  assert.ok(fake.state.insights.find((i) => i.id === 2), "the orphan is left in place");
  assert.ok(!fake.calls.some((c) => c.method === "DELETE"));
});

test("two items with the same marker warn and the lowest id is used; deleted items are ignored", async () => {
  const fake = fakePostHog();
  await sync(fake);
  const orig = fake.state.insights.find((x) => markerOf(x.description) === "growth.aha");
  fake.state.insights.push({ ...orig, id: 99999 }, { ...orig, id: 5, deleted: true });
  const plan = planSync(desired, await readRemote(client(fake)));
  assert.equal(plan.warnings.length, 1);
  assert.match(plan.warnings[0], /growth\.aha/);
  assert.equal(plan.actions.find((a) => a.id === "growth.aha").remoteId, orig.id);
});

test("the include-internal copies live beside the filtered ones without touching them", async () => {
  const fake = fakePostHog();
  await sync(fake);
  const { writes } = await sync(fake, buildDesired(DASHBOARDS, { includeInternal: true }));
  assert.equal(writes, desired.length + insightCount);
  assert.equal(fake.state.dashboards.length, 10);
  const again = await sync(fake);
  assert.equal(again.writes, 0);
  assert.equal(again.plan.orphans.length, desired.length + insightCount, "the copies show as not in this set, never deleted");
});

test("listing follows every page", async () => {
  const fake = fakePostHog({ pageSize: 7 });
  await sync(fake);
  const remote = await readRemote(client(fake));
  assert.equal(remote.insights.length, insightCount);
  assert.ok(fake.calls.filter((c) => c.method === "GET" && c.path.endsWith("/insights/")).length > 2);
});
