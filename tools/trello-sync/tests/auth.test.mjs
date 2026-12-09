// `trello-sync auth`: prompts, validation, Keychain writes and output hygiene, with
// injected prompt / spawn / fetch. Nothing here touches the real Keychain or Trello.

import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { test } from "node:test";

import { authorizeUrl, hiddenPrompt, KEYCHAIN, storeKeychain } from "../lib/auth.mjs";
import { main } from "../trello-sync.mjs";

const KEY = "authKEY0123456789abcdef";
const TOKEN = "authTOKEN9876543210fedcbaZZ";

/** A fake `security` binary: a Map-backed keychain reachable through spawnSync-shaped calls. */
function fakeSecurity({ interactiveWorks = true, addFails = false } = {}) {
  const items = new Map();
  const calls = [];
  const spawn = (cmd, args, opts = {}) => {
    calls.push({ cmd, args, input: opts.input });
    if (cmd !== "security") return { status: 0, stdout: "" };
    if (args[0] === "-i") {
      if (!interactiveWorks || addFails) return { status: 0, stdout: "security> " };
      const m = String(opts.input).match(/^add-generic-password -U -s (\S+) -a (\S+) -w (\S+)\n$/);
      if (m) items.set(m[1], m[3]);
      return { status: 0, stdout: "security> " };
    }
    if (args[0] === "find-generic-password") {
      const svc = args[args.indexOf("-s") + 1];
      return items.has(svc) ? { status: 0, stdout: items.get(svc) + "\n" } : { status: 44, stdout: "" };
    }
    if (args[0] === "add-generic-password") {
      if (addFails) return { status: 1, stdout: "" };
      items.set(args[args.indexOf("-s") + 1], args[args.indexOf("-w") + 1]);
      return { status: 0, stdout: "" };
    }
    return { status: 1, stdout: "" };
  };
  return { spawn, items, calls };
}

/** fetch answering /members/me: 200 for the right pair, 401 otherwise; records headers and URLs. */
function fakeFetch({ status } = {}) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    calls.push({ url: String(url), auth: init.headers?.Authorization });
    const ok = init.headers?.Authorization === `OAuth oauth_consumer_key="${KEY}", oauth_token="${TOKEN}"`;
    const s = status ?? (ok ? 200 : 401);
    return {
      status: s,
      ok: s >= 200 && s < 300,
      headers: { get: () => null },
      text: async () => (s === 200 ? JSON.stringify({ id: "m1", username: "thomas_elo" }) : "invalid token"),
    };
  };
  return { fetch, calls };
}

async function runAuth(args = [], { answers = [KEY, TOKEN], isTTY = true, opened = true, security = fakeSecurity(), fetch = fakeFetch(), env = {} } = {}) {
  const lines = [];
  const prompts = [];
  const opens = [];
  const queue = [...answers];
  const deps = {
    isTTY,
    prompt: async (label) => {
      prompts.push(label);
      if (!queue.length) throw new Error("cancelled");
      return queue.shift();
    },
    openUrl: (url) => {
      opens.push(url);
      return opened;
    },
    spawn: security.spawn,
    fetch: fetch.fetch,
    sleep: async () => {},
    env,
    keychain: (svc) => security.items.get(svc) ?? "",
    stdout: (s) => lines.push(s),
    stderr: (s) => lines.push(`ERR ${s}`),
    logFile: "/dev/null",
  };
  const code = await main(["auth", ...args], deps);
  return { code, output: lines.join("\n"), prompts, opens, security, fetch };
}

const noSecrets = (text) => {
  assert.ok(!text.includes(KEY), "API key leaked into output");
  assert.ok(!text.includes(TOKEN), "token leaked into output");
};

test("auth: hidden prompts, browser opened with the key only, validated via the Authorization header, stored with -U, output has only the username", async () => {
  const r = await runAuth();
  assert.equal(r.code, 0, r.output);
  assert.deepEqual(r.prompts, ["Paste the API key (input hidden): ", "Paste the token (input hidden): "]);
  assert.match(r.output, /power-ups\/admin/);
  assert.equal(r.opens.length, 1);
  assert.equal(r.opens[0], authorizeUrl(KEY));
  assert.ok(!r.opens[0].includes(TOKEN));
  // Validation: /members/me with the credentials in the header, never in the URL.
  assert.equal(r.fetch.calls.length, 1);
  assert.match(r.fetch.calls[0].url, /\/1\/members\/me\?fields=username$/);
  assert.ok(!r.fetch.calls[0].url.includes(KEY) && !r.fetch.calls[0].url.includes(TOKEN));
  // Keychain: security -i with the command on stdin, -U, never the value in argv.
  const adds = r.security.calls.filter((c) => c.args[0] === "-i");
  assert.equal(adds.length, 2);
  assert.match(adds[0].input, new RegExp(`^add-generic-password -U -s ${KEYCHAIN.key} -a elo -w `));
  assert.match(adds[1].input, new RegExp(`^add-generic-password -U -s ${KEYCHAIN.token} -a elo -w `));
  for (const c of r.security.calls) assert.ok(!c.args.includes(KEY) && !c.args.includes(TOKEN), `value in argv: ${c.args.join(" ")}`);
  assert.equal(r.security.items.get(KEYCHAIN.key), KEY);
  assert.equal(r.security.items.get(KEYCHAIN.token), TOKEN);
  assert.match(r.output, /thomas_elo/);
  noSecrets(r.output);
});

test("auth: browser cannot open -> the authorize URL (key only) is printed; the token never is", async () => {
  const r = await runAuth([], { opened: false });
  assert.equal(r.code, 0);
  assert.ok(r.output.includes(authorizeUrl(KEY)));
  assert.ok(!r.output.includes(TOKEN));
});

test("auth: authorize URL is Trello's never-expiring read,write token page", () => {
  assert.equal(
    authorizeUrl("abc123"),
    "https://trello.com/1/authorize?expiration=never&scope=read,write&response_type=token&name=ELO%20RATED%20beads%20sync&key=abc123",
  );
});

test("auth: refuses when stdin is not a TTY, before any prompt", async () => {
  const r = await runAuth([], { isTTY: false });
  assert.equal(r.code, 2);
  assert.equal(r.prompts.length, 0);
  assert.match(r.output, /not a TTY/);
});

test("auth: failure paths are generic, save nothing and never echo the values", async () => {
  const cases = [
    ["malformed key", { answers: ["not a key!"] }, /does not look like a Trello API key/],
    ["malformed token", { answers: [KEY, "tok-en with spaces"] }, /does not look like a Trello token/],
    ["rejected by Trello", { answers: [KEY, "wrongTOKEN123456"] }, /Trello rejected these credentials/],
    ["Trello unreachable", { fetch: fakeFetch({ status: 503 }) }, /Could not reach Trello/],
    ["cancelled at the token prompt", { answers: [KEY] }, /Cancelled/],
  ];
  for (const [name, opts, re] of cases) {
    const security = fakeSecurity();
    const r = await runAuth([], { ...opts, security });
    assert.equal(r.code, 1, name);
    assert.match(r.output, re, name);
    assert.match(r.output, /Nothing was saved/, name);
    assert.equal(security.items.size, 0, `${name}: nothing stored`);
    noSecrets(r.output.replace(authorizeUrl(KEY), ""));
    assert.ok(!r.output.includes("wrongTOKEN123456") && !r.output.includes("tok-en"), name);
  }
});

test("auth: a Keychain write that cannot be confirmed is a generic error", async () => {
  const r = await runAuth([], { security: fakeSecurity({ addFails: true }) });
  assert.equal(r.code, 1);
  assert.match(r.output, /Could not save the credentials to the macOS Keychain/);
  noSecrets(r.output);
});

test("storeKeychain: falls back to argv (-U) only when security -i cannot be confirmed, and says so", () => {
  const security = fakeSecurity({ interactiveWorks: false });
  const res = storeKeychain(KEYCHAIN.key, KEY, { spawn: security.spawn });
  assert.deepEqual(res, { ok: true, viaArgv: true });
  const argvAdd = security.calls.find((c) => c.args[0] === "add-generic-password");
  assert.ok(argvAdd.args.includes("-U"));
});

test("auth --check: prints only the username for valid stored credentials; generic errors otherwise", async () => {
  const security = fakeSecurity();
  security.items.set(KEYCHAIN.key, KEY);
  security.items.set(KEYCHAIN.token, TOKEN);
  let r = await runAuth(["--check"], { security, isTTY: false });
  assert.equal(r.code, 0);
  assert.equal(r.output, "Trello credentials OK: thomas_elo");
  assert.equal(r.prompts.length, 0);

  security.items.set(KEYCHAIN.token, "wrongTOKEN123456");
  r = await runAuth(["--check"], { security, isTTY: false });
  assert.equal(r.code, 1);
  assert.match(r.output, /Trello rejected these credentials/);
  assert.ok(!r.output.includes("wrongTOKEN123456"));
  noSecrets(r.output);

  r = await runAuth(["--check"], { security: fakeSecurity(), isTTY: false });
  assert.equal(r.code, 1);
  assert.match(r.output, /missing or malformed/);
});

test("hiddenPrompt: the typed value is not echoed to the terminal", async () => {
  const input = new PassThrough();
  input.isTTY = true;
  input.setRawMode = () => input;
  let written = "";
  const output = new PassThrough();
  output.on("data", (d) => (written += d));
  const p = hiddenPrompt("Secret: ", { input, output });
  input.write(`${TOKEN}\r`);
  assert.equal(await p, TOKEN);
  assert.ok(written.startsWith("Secret: "));
  assert.ok(!written.includes(TOKEN));
});
