// `trello-sync auth`: interactive setup of the Trello API key and token, stored in the macOS
// Keychain. The owner runs it in their own terminal.
//
// The values are never printed, logged, put in a URL (the API key alone goes in Trello's
// authorize URL, as Trello documents) or written to a file. Prompts read with echo off.
// Keychain writes go through `security -i`, which reads the command from stdin, so the value
// is not in any process's argv; each write is confirmed by reading the item back, and a
// write that cannot be confirmed fails (there is no argv fallback).

import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";

import { loadCredentials, TrelloClient } from "./trello.mjs";

export const KEYCHAIN = { key: "elo-trello-key", token: "elo-trello-token", account: "elo" };
export const APP_NAME = "ELO RATED beads sync";
const CREDENTIAL_RE = /^[A-Za-z0-9]+$/;

/** Trello's authorize page for a never-expiring read/write token for this app. */
export function authorizeUrl(key) {
  return `https://trello.com/1/authorize?expiration=never&scope=read,write&response_type=token&name=${encodeURIComponent(APP_NAME)}&key=${encodeURIComponent(key)}`;
}

/**
 * Read one line from the terminal with echo off: readline writes its echo to a sink.
 * Rejects on Ctrl-C.
 */
export function hiddenPrompt(label, { input = process.stdin, output = process.stderr } = {}) {
  return new Promise((resolve, reject) => {
    output.write(label);
    const sink = new Writable({ write: (_c, _e, cb) => cb() });
    const rl = createInterface({ input, output: sink, terminal: true });
    let done = false;
    rl.question("", (answer) => {
      done = true;
      rl.close();
      output.write("\n");
      resolve(answer);
    });
    rl.on("SIGINT", () => {
      rl.close();
      output.write("\n");
      reject(new Error("cancelled"));
    });
    rl.on("close", () => {
      if (!done) reject(new Error("cancelled"));
    });
  });
}

/** Open a URL in the default browser (macOS `open`); false when that is not possible. */
export function defaultOpenUrl(url, { spawn = spawnSync, platform = process.platform } = {}) {
  if (platform !== "darwin") return false;
  const r = spawn("open", [url], { stdio: "ignore" });
  return r.status === 0;
}

/**
 * Store one value under a generic-password service with -U (update if present), through
 * `security -i` with the command on stdin (no argv exposure), confirmed by reading the item
 * back. Returns { ok }; there is no argv fallback.
 */
export function storeKeychain(service, value, { spawn = spawnSync } = {}) {
  const readBack = () => {
    const r = spawn("security", ["find-generic-password", "-s", service, "-a", KEYCHAIN.account, "-w"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    return r.status === 0 && String(r.stdout ?? "").trim() === value;
  };
  // The value is alphanumeric (validated before we get here), so it needs no quoting.
  const cmd = `add-generic-password -U -s ${service} -a ${KEYCHAIN.account} -w ${value}\n`;
  spawn("security", ["-i"], { input: cmd, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
  return { ok: readBack() };
}

/** Remove the item this tool stored (service + account elo); used to undo a half-done save. */
export function deleteKeychain(service, { spawn = spawnSync } = {}) {
  spawn("security", ["-i"], { input: `delete-generic-password -s ${service} -a ${KEYCHAIN.account}\n`, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
}

/** The authorize URL with a placeholder instead of the key, for printing. */
export const AUTHORIZE_URL_TEMPLATE =
  "https://trello.com/1/authorize?expiration=never&scope=read,write&response_type=token&name=ELO%20RATED%20beads%20sync&key=<paste your API key>";

/** Username for these credentials, or throws a generic Error (never echoing the values). */
export async function verifyCredentials({ key, token }, { fetch, sleep } = {}) {
  const client = new TrelloClient({ credentials: { key, token }, fetch, sleep, maxRetries: 2 });
  let me;
  try {
    me = await client.request("GET", "/members/me", { query: { fields: "username" } });
  } catch (e) {
    if (e.status === 401 || e.status === 400 || e.status === 403) throw new Error("Trello rejected these credentials.");
    throw new Error("Could not reach Trello to check the credentials.");
  }
  if (!me?.username) throw new Error("Trello rejected these credentials.");
  return me.username;
}

/**
 * Run `auth` (or `auth --check`). Returns the exit code. Every message is generic: no key or
 * token ever reaches `out`/`err`.
 */
export async function runAuth({ check = false, out, err, deps = {} }) {
  const fetch = deps.fetch ?? globalThis.fetch;
  const sleep = deps.sleep;
  if (check) {
    let creds;
    try {
      creds = loadCredentials({ env: deps.env ?? process.env, keychain: deps.keychain });
    } catch {
      err("Trello credentials are missing or malformed. Run `trello-sync auth` in a terminal.");
      return 1;
    }
    try {
      const username = await verifyCredentials(creds, { fetch, sleep });
      out(`Trello credentials OK: ${username}`);
      return 0;
    } catch (e) {
      err(e.message);
      return 1;
    }
  }

  const isTTY = deps.isTTY ?? Boolean(process.stdin.isTTY);
  if (!isTTY) {
    err("`trello-sync auth` is interactive: run it in a terminal (stdin is not a TTY).");
    return 2;
  }
  const prompt = deps.prompt ?? hiddenPrompt;
  const openUrl = deps.openUrl ?? defaultOpenUrl;
  const store = deps.storeKeychain ?? ((service, value) => storeKeychain(service, value, { spawn: deps.spawn ?? spawnSync }));
  const remove = deps.deleteKeychain ?? ((service) => deleteKeychain(service, { spawn: deps.spawn ?? spawnSync }));

  out(
    [
      "Trello setup for the ELO RATED beads sync.",
      "",
      "1. Create an API key (this CLI cannot create one):",
      "   https://trello.com/power-ups/admin -> your Power-Up -> \"Trello Auth\" tab -> \"Generate a new API Key\".",
      "   Copy the API key (not the secret).",
      "",
    ].join("\n"),
  );
  let key;
  let token;
  try {
    key = String(await prompt("Paste the API key (input hidden): ")).trim();
    if (!CREDENTIAL_RE.test(key)) {
      err("That does not look like a Trello API key (letters and digits only). Nothing was saved.");
      return 1;
    }
    const url = authorizeUrl(key);
    out("\n2. Approve read/write access for \"" + APP_NAME + "\" in the browser, then copy the token it shows.");
    // The printed fallback carries a placeholder, never the key itself.
    if (!openUrl(url)) out(`   Open this page, putting your API key after key=: ${AUTHORIZE_URL_TEMPLATE}`);
    token = String(await prompt("Paste the token (input hidden): ")).trim();
  } catch {
    err("Cancelled. Nothing was saved.");
    return 1;
  }
  if (!CREDENTIAL_RE.test(token)) {
    err("That does not look like a Trello token (letters and digits only). Nothing was saved.");
    return 1;
  }

  let username;
  try {
    username = await verifyCredentials({ key, token }, { fetch, sleep });
  } catch (e) {
    err(`${e.message} Nothing was saved.`);
    return 1;
  }

  const k = store(KEYCHAIN.key, key);
  const t = k.ok ? store(KEYCHAIN.token, token) : { ok: false };
  if (!k.ok || !t.ok) {
    // Undo a half-done save so the Keychain never holds a key without its token.
    if (k.ok) remove(KEYCHAIN.key);
    err("Could not save the credentials to the macOS Keychain. Nothing was saved.");
    return 1;
  }
  out(`Saved to the Keychain (${KEYCHAIN.key}, ${KEYCHAIN.token}). Authorized as ${username}.`);
  return 0;
}
