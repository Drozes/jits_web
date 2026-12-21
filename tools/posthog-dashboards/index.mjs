#!/usr/bin/env node
// PostHog dashboards as code for ELO RATED (US cloud, https://us.posthog.com).
//
//   node tools/posthog-dashboards/index.mjs [plan] [--project <id>] [--include-internal] [--json] [--out <file>]
//   node tools/posthog-dashboards/index.mjs apply [--project <id>] [--include-internal]
//   node tools/posthog-dashboards/index.mjs auth [--check] [--project <id>]
//
// `plan` (the default) is read-only. Without credentials it prints what it would create and
// the full payloads; with credentials it reads PostHog and prints what would be
// created or updated. `apply` creates or updates, idempotently, only items carrying its
// "Managed in code: <id>" marker, and never deletes anything.
//
// Credentials: POSTHOG_PERSONAL_API_KEY (else the macOS Keychain item elo-posthog-personal-key)
// and the project id (--project, else POSTHOG_PROJECT_ID, else the Keychain item
// elo-posthog-project-id). The key goes only in the Authorization header and is never printed.
//
// Exit codes: 0 ok, 1 error, 2 usage error.

import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { runAuth } from "./lib/auth.mjs";
import { loadCatalog } from "./lib/catalog.mjs";
import { DASHBOARDS } from "./lib/definitions.mjs";
import { loadCredentials, PostHogClient } from "./lib/posthog.mjs";
import { applyPlan, buildDesired, formatPlan, planSync, readRemote } from "./lib/sync.mjs";
import { validate } from "./lib/validate.mjs";

const USAGE = `Usage: posthog-dashboards [plan|apply|auth] [options]
  plan       (default) read-only: what would be created or updated; offline without credentials
  apply      create or update the managed dashboards and insights (never deletes)
  auth       interactive: store the personal API key and project id in the macOS Keychain; --check validates them
Options: --project <id>  --include-internal (separate copies without the internal-traffic filter)
         --json (also print the full payloads when online)  --out <file> (write the plan JSON to a file)`;

class UsageError extends Error {}

/** "<name> (id <id>)" for the project the key reads; throws when PostHog returns another project. */
async function targetProject(client, projectId) {
  const project = await client.project();
  if (!project || String(project.id) !== String(projectId)) throw new Error(`PostHog did not return project ${projectId}; nothing was read or sent.`);
  return `${project.name || "(unnamed)"} (id ${project.id})`;
}

/** Run the CLI; `deps` lets tests inject fetch, env, keychain, output and the definitions. Returns the exit code. */
export async function main(argv, deps = {}) {
  const out = deps.stdout ?? ((s) => process.stdout.write(s + "\n"));
  const err = deps.stderr ?? ((s) => process.stderr.write(s + "\n"));
  try {
    const { values, positionals } = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        project: { type: "string" },
        "include-internal": { type: "boolean" },
        json: { type: "boolean" },
        out: { type: "string" },
        check: { type: "boolean" },
        help: { type: "boolean", short: "h" },
      },
    });
    if (values.help) {
      out(USAGE);
      return 0;
    }
    const command = positionals[0] ?? "plan";
    if (positionals.length > 1) throw new UsageError(`Unexpected argument: ${positionals[1]}`);
    if (command === "auth") return runAuth({ check: !!values.check, project: values.project, out, err, deps });
    if (command !== "plan" && command !== "apply") throw new UsageError(`Unknown command: ${command}`);
    if (values.check) throw new UsageError("--check only goes with auth");

    const includeInternal = !!values["include-internal"];
    const dashboards = deps.dashboards ?? DASHBOARDS;
    const desired = buildDesired(dashboards, { includeInternal });
    const problems = validate(dashboards, desired, deps.catalog ?? loadCatalog(), { includeInternal });
    if (problems.length) {
      err(`The definitions are invalid; nothing was read or sent:\n  ${problems.join("\n  ")}`);
      return 1;
    }

    const creds = loadCredentials({ env: deps.env ?? process.env, keychain: deps.keychain, project: values.project });
    const online = creds.missing.length === 0;
    if (command === "apply" && !online) {
      err(`apply needs PostHog credentials (missing: ${creds.missing.join(" and ")}). Run \`npm run posthog-dashboards -- auth\` in a terminal, or set POSTHOG_PERSONAL_API_KEY and POSTHOG_PROJECT_ID.`);
      return 1;
    }

    let client = null;
    let remote = null;
    let target = null;
    if (online) {
      client = new PostHogClient({ key: creds.key, projectId: creds.projectId, fetch: deps.fetch ?? globalThis.fetch, sleep: deps.sleep });
      // Name the project before reading or writing anything, so a wrong id is caught by eye.
      target = await targetProject(client, creds.projectId);
      out(`Target PostHog project: ${target}`);
      remote = await readRemote(client);
    }
    const plan = planSync(desired, remote);
    out(formatPlan(plan, { projectId: creds.projectId }));
    if (!online) out(`\nNo credentials (missing: ${creds.missing.join(" and ")}), so this plan did not read PostHog. The payloads it would send follow.\n`);

    const planJson = { offline: plan.offline, projectId: creds.projectId || null, actions: plan.actions, orphans: plan.orphans, warnings: plan.warnings };
    if (values.json || !online) out(JSON.stringify(planJson, null, 2));
    if (values.out) writeFileSync(resolve(values.out), JSON.stringify(planJson, null, 2) + "\n");

    if (command === "apply") {
      const pending = plan.actions.filter((a) => a.op !== "unchanged").length;
      if (pending === 0) {
        out("\nNothing to apply: PostHog already matches the code.");
        return 0;
      }
      out("");
      await applyPlan(plan, client, { log: out });
      out(`\nApplied ${client.writeCount} write(s) to project ${target}.`);
    }
    return 0;
  } catch (e) {
    if (e instanceof UsageError || e?.code === "ERR_PARSE_ARGS_UNKNOWN_OPTION" || e?.code === "ERR_PARSE_ARGS_INVALID_OPTION_VALUE") {
      err(`${e.message}\n${USAGE}`);
      return 2;
    }
    err(e?.message ?? String(e));
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).then((code) => process.exit(code));
}

export const SCRIPT = fileURLToPath(import.meta.url);
