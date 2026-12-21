// Credential loading, retries and key hygiene in the REST client.

import assert from "node:assert/strict";
import { test } from "node:test";

import { KEYCHAIN, loadCredentials, PostHogClient, readKeychain } from "../lib/posthog.mjs";
import { KEY, PROJECT, sleep } from "./helpers.mjs";

const res = (status, body = {}, headers = {}) => ({ status, ok: status >= 200 && status < 300, headers: { get: (h) => headers[h] ?? null }, text: async () => JSON.stringify(body) });

test("env wins over the Keychain for the key; --project wins for the project", () => {
  const keychain = (s) => (s === KEYCHAIN.key ? "phx_fromKeychain1234" : s === KEYCHAIN.project ? "1" : "");
  assert.deepEqual(loadCredentials({ env: {}, keychain }), { key: "phx_fromKeychain1234", projectId: "1", missing: [] });
  assert.deepEqual(loadCredentials({ env: { POSTHOG_PERSONAL_API_KEY: KEY, POSTHOG_PROJECT_ID: "2" }, keychain }), { key: KEY, projectId: "2", missing: [] });
  assert.equal(loadCredentials({ env: { POSTHOG_PROJECT_ID: "2" }, keychain, project: "3" }).projectId, "3");
});

test("missing values are listed, malformed ones throw without echoing the value", () => {
  assert.deepEqual(loadCredentials({ env: {}, keychain: () => "" }).missing, ["key", "project"]);
  const bad = "not-a-posthog-key-secret";
  assert.throws(
    () => loadCredentials({ env: { POSTHOG_PERSONAL_API_KEY: bad }, keychain: () => "" }),
    (e) => /malformed/.test(e.message) && !e.message.includes(bad),
  );
  assert.throws(() => loadCredentials({ env: {}, keychain: () => "", project: "abc" }), /must be a number/);
});

test("readKeychain tries the elo account first, then any account, and is empty off macOS", () => {
  const seen = [];
  const spawn = (_cmd, args) => {
    seen.push(args.join(" "));
    return args.includes("-a") ? { status: 44, stdout: "" } : { status: 0, stdout: "phx_x\n" };
  };
  assert.equal(readKeychain("svc", { spawn, platform: "darwin" }), "phx_x");
  assert.deepEqual(seen, ["find-generic-password -s svc -a elo -w", "find-generic-password -s svc -w"]);
  assert.equal(readKeychain("svc", { spawn, platform: "linux" }), "");
});

test("429 backs off and retries; a POST is not retried on 5xx; errors never contain the key", async () => {
  let n = 0;
  const waits = [];
  const c = new PostHogClient({ key: KEY, projectId: PROJECT, sleep: async (ms) => waits.push(ms), fetch: async () => (++n < 3 ? res(429, {}, { "retry-after": "2" }) : res(200, { id: 1 })) });
  assert.deepEqual(await c.project(), { id: 1 });
  assert.deepEqual(waits, [2000, 2000]);

  let posts = 0;
  const p = new PostHogClient({ key: KEY, projectId: PROJECT, sleep, fetch: async () => (posts++, res(502, { detail: `echo ${KEY}` })) });
  await assert.rejects(() => p.createInsight({}), (e) => e.status === 502 && !e.message.includes(KEY) && e.message.includes("<key>"));
  assert.equal(posts, 1);
  assert.equal(p.writeCount, 0);

  let gets = 0;
  const g = new PostHogClient({ key: KEY, projectId: PROJECT, sleep, maxRetries: 2, fetch: async () => (gets++, res(503)) });
  await assert.rejects(() => g.project(), /503/);
  assert.equal(gets, 3);
});

test("a network failure on a GET is retried; on a POST it is not", async () => {
  let gets = 0;
  const g = new PostHogClient({ key: KEY, projectId: PROJECT, sleep, fetch: async () => { if (++gets < 2) throw new Error(`down ${KEY}`); return res(200, { id: 2 }); } });
  assert.deepEqual(await g.project(), { id: 2 });
  let posts = 0;
  const p = new PostHogClient({ key: KEY, projectId: PROJECT, sleep, fetch: async () => { posts++; throw new Error(`down ${KEY}`); } });
  await assert.rejects(() => p.createDashboard({}), (e) => !e.message.includes(KEY));
  assert.equal(posts, 1);
});
