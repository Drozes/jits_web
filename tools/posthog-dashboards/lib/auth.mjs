// `posthog-dashboards auth`: interactive setup of the PostHog personal API key and project
// id, stored in the macOS Keychain. The owner runs it in their own terminal. Same pattern as
// tools/trello-sync/lib/auth.mjs:
//
// - the key is read with echo off and is never printed, logged, put in a URL or written to a
//   file; every message is generic;
// - Keychain writes go through `security -i` with the command on stdin, so the value is not
//   in any process's argv, and each write is confirmed by reading it back (no argv fallback);
// - nothing is saved unless PostHog accepts the key for that project.

import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";

import { KEY_RE, KEYCHAIN, loadCredentials, PostHogClient, PROJECT_RE } from "./posthog.mjs";

export const KEY_SETTINGS_URL = "https://us.posthog.com/settings/user-api-keys";

/** Read one line from the terminal with echo off (readline echoes into a sink). */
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

/** Read one visible line (the project id is not a secret). */
export function visiblePrompt(label, { input = process.stdin, output = process.stderr } = {}) {
  return new Promise((resolve, reject) => {
    const rl = createInterface({ input, output, terminal: true });
    let done = false;
    rl.question(label, (answer) => {
      done = true;
      rl.close();
      resolve(answer);
    });
    rl.on("close", () => {
      if (!done) reject(new Error("cancelled"));
    });
  });
}

/** Store under service + account elo via `security -i` (stdin), confirmed by a read-back. */
export function storeKeychain(service, value, { spawn = spawnSync } = {}) {
  const readBack = () => {
    const r = spawn("security", ["find-generic-password", "-s", service, "-a", KEYCHAIN.account, "-w"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    return r.status === 0 && String(r.stdout ?? "").trim() === value;
  };
  // The value matched KEY_RE or PROJECT_RE (letters, digits, _ and -), so it needs no quoting.
  spawn("security", ["-i"], { input: `add-generic-password -U -s ${service} -a ${KEYCHAIN.account} -w ${value}\n`, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
  return { ok: readBack() };
}

export function deleteKeychain(service, { spawn = spawnSync } = {}) {
  spawn("security", ["-i"], { input: `delete-generic-password -s ${service} -a ${KEYCHAIN.account}\n`, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
}

/** The project name when the key can read that project; throws a generic Error otherwise. */
export async function verifyCredentials({ key, projectId }, { fetch, sleep } = {}) {
  const client = new PostHogClient({ key, projectId, fetch, sleep, maxRetries: 1 });
  let project;
  try {
    project = await client.project();
  } catch (e) {
    if (e.status === 401) throw new Error("PostHog rejected this personal API key.");
    if (e.status === 403 || e.status === 404) throw new Error("This key cannot read that project: check the project id and that the key has the project:read scope for it.");
    throw new Error("Could not reach PostHog to check the key.");
  }
  if (!project || String(project.id) !== String(projectId)) throw new Error("PostHog did not return that project.");
  return project.name ?? `project ${projectId}`;
}

/** Run `auth` or `auth --check`. Returns the exit code. */
export async function runAuth({ check = false, project, out, err, deps = {} }) {
  const fetch = deps.fetch ?? globalThis.fetch;
  const sleep = deps.sleep;
  if (check) {
    let creds;
    try {
      creds = loadCredentials({ env: deps.env ?? process.env, keychain: deps.keychain, project });
    } catch (e) {
      err(e.message);
      return 1;
    }
    if (creds.missing.length) {
      err(`PostHog credentials are missing (${creds.missing.join(" and ")}). Run \`npm run posthog-dashboards -- auth\` in a terminal.`);
      return 1;
    }
    try {
      const name = await verifyCredentials(creds, { fetch, sleep });
      out(`PostHog credentials OK: project ${creds.projectId} (${name}).`);
      return 0;
    } catch (e) {
      err(e.message);
      return 1;
    }
  }

  const isTTY = deps.isTTY ?? Boolean(process.stdin.isTTY);
  if (!isTTY) {
    err("`posthog-dashboards auth` is interactive: run it in a terminal (stdin is not a TTY).");
    return 2;
  }
  const prompt = deps.prompt ?? hiddenPrompt;
  const ask = deps.ask ?? visiblePrompt;
  const store = deps.storeKeychain ?? ((service, value) => storeKeychain(service, value, { spawn: deps.spawn ?? spawnSync }));
  const remove = deps.deleteKeychain ?? ((service) => deleteKeychain(service, { spawn: deps.spawn ?? spawnSync }));

  out(
    [
      "PostHog setup for the ELO RATED dashboards tool.",
      "",
      `1. Create a personal API key: ${KEY_SETTINGS_URL}`,
      '   "Create personal API key", limit it to the ELO RATED project, and give it only these scopes:',
      "   dashboard: write, insight: write, project: read.",
      "",
    ].join("\n"),
  );
  let key;
  let projectId;
  try {
    key = String(await prompt("Paste the personal API key (input hidden): ")).trim();
    if (!KEY_RE.test(key)) {
      err("That does not look like a PostHog personal API key (it starts with phx_). Nothing was saved.");
      return 1;
    }
    projectId = String(project ?? (await ask("2. Project ID (Settings, Project, General; a number): "))).trim();
  } catch {
    err("Cancelled. Nothing was saved.");
    return 1;
  }
  if (!PROJECT_RE.test(projectId)) {
    err("The project id must be a number. Nothing was saved.");
    return 1;
  }

  let name;
  try {
    name = await verifyCredentials({ key, projectId }, { fetch, sleep });
  } catch (e) {
    err(`${e.message} Nothing was saved.`);
    return 1;
  }

  const k = store(KEYCHAIN.key, key);
  const p = k.ok ? store(KEYCHAIN.project, projectId) : { ok: false };
  if (!k.ok || !p.ok) {
    if (k.ok) remove(KEYCHAIN.key);
    err("Could not save to the macOS Keychain. Nothing was saved.");
    return 1;
  }
  out(`Saved to the Keychain (${KEYCHAIN.key}, ${KEYCHAIN.project}). Project ${projectId} (${name}).`);
  return 0;
}
