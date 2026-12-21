// `auth` and `auth --check` with a fake Keychain and a fake PostHog. No real Keychain, no
// network, and the key never appears in any output or argv.

import assert from "node:assert/strict";
import { test } from "node:test";

import { runAuth, storeKeychain } from "../lib/auth.mjs";
import { KEYCHAIN } from "../lib/posthog.mjs";
import { capture, fakePostHog, KEY, noKeychain, PROJECT, sleep } from "./helpers.mjs";

/** A fake `security` binary: `-i` reads commands on stdin; find-generic-password reads back. */
function fakeSecurity({ failStore = false } = {}) {
  const store = new Map();
  const argvSeen = [];
  const spawn = (_cmd, args, opts = {}) => {
    argvSeen.push(args.join(" "));
    if (args[0] === "-i") {
      const line = String(opts.input ?? "").trim();
      const add = line.match(/^add-generic-password -U -s (\S+) -a (\S+) -w (\S+)$/);
      const del = line.match(/^delete-generic-password -s (\S+) -a (\S+)$/);
      if (add && !failStore) store.set(`${add[1]}|${add[2]}`, add[3]);
      if (del) store.delete(`${del[1]}|${del[2]}`);
      return { status: 0, stdout: "" };
    }
    if (args[0] === "find-generic-password") {
      const v = store.get(`${args[2]}|${args[4]}`);
      return v ? { status: 0, stdout: `${v}\n` } : { status: 44, stdout: "" };
    }
    return { status: 1 };
  };
  return { spawn, store, argvSeen };
}

const tty = (over = {}) => ({ isTTY: true, prompt: async () => KEY, ask: async () => PROJECT, sleep, ...over });

test("auth verifies the key against the project, then stores both, key never in argv or output", async () => {
  const sec = fakeSecurity();
  const fake = fakePostHog();
  const io = capture();
  const code = await runAuth({ out: io.stdout, err: io.stderr, deps: tty({ spawn: sec.spawn, fetch: fake.fetch }) });
  assert.equal(code, 0, io.text());
  assert.equal(sec.store.get(`${KEYCHAIN.key}|elo`), KEY);
  assert.equal(sec.store.get(`${KEYCHAIN.project}|elo`), PROJECT);
  assert.match(io.text(), /dashboard: write, insight: write, project: read/);
  assert.match(io.text(), /Project 4242 \(ELO RATED\)/);
  assert.ok(!io.text().includes(KEY));
  assert.ok(sec.argvSeen.every((a) => !a.includes(KEY)), "the key only travels on stdin");
});

test("a rejected key, a malformed key or a bad project id saves nothing", async () => {
  for (const [over, re] of [
    [{ prompt: async () => "phx_wrongwrongwrong" }, /rejected this personal API key/],
    [{ prompt: async () => "sk_live_abc" }, /does not look like/],
    [{ ask: async () => "abc" }, /must be a number/],
    [{ ask: async () => "999" }, /cannot read that project/],
  ]) {
    const sec = fakeSecurity();
    const io = capture();
    const code = await runAuth({ out: io.stdout, err: io.stderr, deps: tty({ spawn: sec.spawn, fetch: fakePostHog().fetch, ...over }) });
    assert.equal(code, 1);
    assert.match(io.text(), re);
    assert.match(io.text(), /Nothing was saved/);
    assert.equal(sec.store.size, 0);
    assert.ok(!io.text().includes(KEY) && !io.text().includes("phx_wrongwrongwrong"));
  }
});

test("a Keychain write that does not read back is undone", async () => {
  let calls = 0;
  const removed = [];
  const io = capture();
  const code = await runAuth({
    out: io.stdout,
    err: io.stderr,
    deps: tty({ fetch: fakePostHog().fetch, storeKeychain: () => ({ ok: ++calls === 1 }), deleteKeychain: (s) => removed.push(s) }),
  });
  assert.equal(code, 1);
  assert.deepEqual(removed, [KEYCHAIN.key]);
  assert.match(io.text(), /Could not save/);
});

test("storeKeychain reports failure when the read-back does not match", () => {
  assert.equal(storeKeychain("svc", "phx_abcdefgh1", { spawn: fakeSecurity({ failStore: true }).spawn }).ok, false);
  assert.equal(storeKeychain("svc", "phx_abcdefgh1", { spawn: fakeSecurity().spawn }).ok, true);
});

test("auth without a TTY refuses; a cancelled prompt saves nothing", async () => {
  const io = capture();
  assert.equal(await runAuth({ out: io.stdout, err: io.stderr, deps: { isTTY: false } }), 2);
  const io2 = capture();
  const code = await runAuth({ out: io2.stdout, err: io2.stderr, deps: tty({ prompt: async () => { throw new Error("cancelled"); } }) });
  assert.equal(code, 1);
  assert.match(io2.text(), /Cancelled/);
});

test("auth --check works without a TTY and reports OK, missing or rejected", async () => {
  const fake = fakePostHog();
  const ok = capture();
  assert.equal(await runAuth({ check: true, out: ok.stdout, err: ok.stderr, deps: { env: { POSTHOG_PERSONAL_API_KEY: KEY, POSTHOG_PROJECT_ID: PROJECT }, keychain: noKeychain, fetch: fake.fetch, sleep } }), 0);
  assert.match(ok.text(), /credentials OK: project 4242/);
  assert.ok(!ok.text().includes(KEY));

  const missing = capture();
  assert.equal(await runAuth({ check: true, out: missing.stdout, err: missing.stderr, deps: { env: {}, keychain: noKeychain } }), 1);
  assert.match(missing.text(), /missing \(key and project\)/);

  const bad = capture();
  assert.equal(await runAuth({ check: true, out: bad.stdout, err: bad.stderr, deps: { env: { POSTHOG_PERSONAL_API_KEY: "phx_notTheRightOne1", POSTHOG_PROJECT_ID: PROJECT }, keychain: noKeychain, fetch: fake.fetch, sleep } }), 1);
  assert.match(bad.text(), /rejected/);
});
