// The CLI: plan works with no credentials, apply needs them, and the key never reaches output.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { main, SCRIPT } from "../index.mjs";
import { DASHBOARDS } from "../lib/definitions.mjs";
import { capture, fakePostHog, KEY, noKeychain, PROJECT, sleep } from "./helpers.mjs";

const env = { POSTHOG_PERSONAL_API_KEY: KEY, POSTHOG_PROJECT_ID: PROJECT };

test("plan with no credentials prints the plan and every payload, offline, exit 0", async () => {
  const io = capture();
  const calls = [];
  const code = await main([], { ...io, env: {}, keychain: noKeychain, fetch: async (...a) => (calls.push(a), assert.fail("no network")) });
  assert.equal(code, 0);
  const text = io.text();
  assert.match(text, /offline: no credentials/);
  assert.match(text, /DASHBOARD 1\. Company pulse/);
  const json = JSON.parse(io.lines.out.at(-1));
  assert.equal(json.offline, true);
  assert.ok(json.actions.some((a) => a.payload.query?.kind === "InsightVizNode"));
  assert.equal(calls.length, 0);
});

test("apply with no credentials refuses and sends nothing", async () => {
  const io = capture();
  assert.equal(await main(["apply"], { ...io, env: {}, keychain: noKeychain }), 1);
  assert.match(io.text(), /apply needs PostHog credentials/);
});

test("online plan reads only; apply writes; a second apply has nothing to do; the key is never printed", async () => {
  const fake = fakePostHog();
  const deps = { env, keychain: noKeychain, fetch: fake.fetch, sleep };
  const plan = capture();
  assert.equal(await main(["plan"], { ...deps, ...plan }), 0);
  assert.ok(fake.calls.every((c) => c.method === "GET"));
  assert.match(plan.text(), /plan for project 4242/);

  const first = capture();
  assert.equal(await main(["apply"], { ...deps, ...first }), 0);
  assert.match(first.text(), /created dashboard 1\. Company pulse/);
  assert.match(first.text(), /Applied \d+ write\(s\)/);

  const second = capture();
  assert.equal(await main(["apply", "--json"], { ...deps, ...second }), 0);
  assert.match(second.text(), /Nothing to apply/);
  for (const io of [plan, first, second]) assert.ok(!io.text().includes(KEY));
});

test("--out writes the plan JSON; --project overrides the env", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ph-dash-"));
  const out = join(dir, "plan.json");
  const fake = fakePostHog({ project: "77" });
  const io = capture();
  assert.equal(await main(["--project", "77", "--out", out], { ...io, env, keychain: noKeychain, fetch: fake.fetch, sleep }), 0);
  const json = JSON.parse(readFileSync(out, "utf8"));
  assert.equal(json.projectId, "77");
  assert.ok(!readFileSync(out, "utf8").includes(KEY));
});

test("--include-internal plans the separate unfiltered copies", async () => {
  const io = capture();
  assert.equal(await main(["--include-internal"], { ...io, env: {}, keychain: noKeychain }), 0);
  assert.match(io.text(), /including internal and test accounts/);
  const json = JSON.parse(io.lines.out.at(-1));
  assert.ok(json.actions.filter((a) => a.type === "insight").every((a) => a.payload.query.source.properties === undefined));
});

test("usage errors exit 2; an API failure exits 1 without the key", async () => {
  for (const argv of [["delete"], ["plan", "extra"], ["--bogus"], ["plan", "--check"]]) {
    const io = capture();
    assert.equal(await main(argv, { ...io, env: {}, keychain: noKeychain }), 2, argv.join(" "));
  }
  const fake = fakePostHog({ failOn: () => 500 });
  const io = capture();
  assert.equal(await main(["plan"], { ...io, env, keychain: noKeychain, fetch: fake.fetch, sleep }), 1);
  assert.match(io.text(), /failed with 500/);
  assert.ok(!io.text().includes(KEY));
});

test("the script runs as a program", () => {
  // --help only: a real plan here could read a Keychain key on the owner's machine and call PostHog.
  const r = spawnSync(process.execPath, [SCRIPT, "--help"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Usage: posthog-dashboards/);
});

test("plan and apply name the target project before any other call; a different project stops the run", async () => {
  const fake = fakePostHog();
  const deps = { env, keychain: noKeychain, fetch: fake.fetch, sleep };
  for (const argv of [["plan"], ["apply"]]) {
    const io = capture();
    const before = fake.calls.length;
    assert.equal(await main(argv, { ...deps, ...io }), 0, argv[0]);
    assert.equal(io.lines.out[0], "Target PostHog project: ELO RATED (id 4242)", argv[0]);
    assert.deepEqual([fake.calls[before].method, fake.calls[before].path], ["GET", `/api/projects/${PROJECT}/`], argv[0]);
  }

  // PostHog answers for another project: nothing else is read or written.
  const other = fakePostHog();
  const calls = [];
  const wrongProject = async (url, init) => {
    calls.push(init?.method ?? "GET");
    const res = await other.fetch(url, init);
    if (new URL(String(url)).pathname === `/api/projects/${PROJECT}/`) return { ...res, text: async () => JSON.stringify({ id: 9999, name: "Someone else" }) };
    return res;
  };
  const io = capture();
  assert.equal(await main(["apply"], { env, keychain: noKeychain, fetch: wrongProject, sleep, ...io }), 1);
  assert.match(io.text(), /did not return project 4242/);
  assert.deepEqual(calls, ["GET"]);
});

test("apply stops before any read or write when a stored description is over PostHog's limit", async () => {
  const fake = fakePostHog();
  const long = [{ ...DASHBOARDS[0], insights: [{ ...DASHBOARDS[0].insights[0], description: "d".repeat(390) }] }];
  const io = capture();
  assert.equal(await main(["apply"], { ...io, env, keychain: noKeychain, fetch: fake.fetch, sleep, dashboards: long }), 1);
  assert.match(io.text(), /The definitions are invalid; nothing was read or sent/);
  assert.match(io.text(), /description is \d+ characters as stored/);
  assert.equal(fake.calls.length, 0);
});
