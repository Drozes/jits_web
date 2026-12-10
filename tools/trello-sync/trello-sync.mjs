#!/usr/bin/env node
// Trello <-> beads sync for the ELO RATED planning board.
//
//   node tools/trello-sync/trello-sync.mjs plan [--json] [--out <file>]
//   node tools/trello-sync/trello-sync.mjs status                (alias of plan)
//   node tools/trello-sync/trello-sync.mjs apply --plan <file> --approve <ids|all-updates> [--apply]
//   node tools/trello-sync/trello-sync.mjs link <cardShortLink|url> <beadId> [--force] [--apply]
//   node tools/trello-sync/trello-sync.mjs unlink <cardShortLink|url> [beadId] [--apply]
//   node tools/trello-sync/trello-sync.mjs setup-board [--apply]
//   node tools/trello-sync/trello-sync.mjs summary <beadId> [--what "..."] [--how "..."] [--apply]
//   node tools/trello-sync/trello-sync.mjs auth [--check]    (interactive Keychain setup)
//
// Shared options: --config <file> (default: config.json next to this script),
//   --repo <name>=<path> (repeatable; overrides a beads repo path),
//   --board-fixture <file> (read the board from a JSON file instead of Trello; read-only).
//
// Every command is a DRY RUN unless --apply is given. Real writes are printed and appended
// to sync-log.jsonl next to this script. Credentials: TRELLO_API_KEY / TRELLO_TOKEN, or the
// macOS Keychain items elo-trello-key / elo-trello-token. They are sent only in the
// Authorization header and never printed or logged. See README.md.
//
// Exit codes: 0 ok, 1 error, 2 usage error.

import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { applyApproved, Executor } from "./lib/apply.mjs";
import { runAuth } from "./lib/auth.mjs";
import { Beads, defaultRunner, repoForBeadId } from "./lib/beads.mjs";
import { loadConfig } from "./lib/config.mjs";
import { buildPlan } from "./lib/plan.mjs";
import { formatEntry, formatPlan } from "./lib/report.mjs";
import { setupBoard } from "./lib/setup.mjs";
import { changedLines, parseSummary, SECTIONS, setSection } from "./lib/summary.mjs";
import { attachLatestListMoves, FixtureTrello, loadCredentials, parseShortLink, TrelloClient } from "./lib/trello.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULTS = {
  config: join(HERE, "config.json"),
  planFile: join(HERE, ".plan.json"),
  logFile: join(HERE, "sync-log.jsonl"),
};

const USAGE = `Usage: trello-sync <command> [options]
  plan | status        print the change plan (read-only); --json writes it to --out (default .plan.json)
  apply                --plan <file> --approve <id,id,...|all-updates> [--apply]
  link <card> <bead>   link a card to a bead [--force to replace another external_ref] [--apply]
  unlink <card> [bead] remove a link [--apply]
  setup-board          create missing configured lists and labels [--apply]
  summary <bead>       show or set the bead's plain-language card summary: --what "..." --how "..." [--apply]
  auth                 interactive setup: API key + token into the macOS Keychain; --check validates the stored ones
Options: --config <file>  --repo name=path  --board-fixture <file>  --apply
Everything is a dry run unless --apply is passed.`;

class UsageError extends Error {}

/**
 * Run the CLI. `deps` lets tests inject fetch, the bd runner, env, output and file paths.
 * Returns the exit code.
 */
export async function main(argv, deps = {}) {
  const out = deps.stdout ?? ((s) => process.stdout.write(s + "\n"));
  const err = deps.stderr ?? ((s) => process.stderr.write(s + "\n"));
  const logFile = deps.logFile ?? DEFAULTS.logFile;
  try {
    const { values, positionals } = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        config: { type: "string" },
        repo: { type: "string", multiple: true },
        "board-fixture": { type: "string" },
        json: { type: "boolean" },
        out: { type: "string" },
        plan: { type: "string" },
        approve: { type: "string", multiple: true },
        apply: { type: "boolean" },
        force: { type: "boolean" },
        check: { type: "boolean" },
        what: { type: "string" },
        how: { type: "string" },
        help: { type: "boolean", short: "h" },
      },
    });
    const [command, ...args] = positionals;
    if (values.help || !command || command === "help") {
      out(USAGE);
      return command || values.help ? 0 : 2;
    }

    // auth needs no config, board or beads; it never logs to sync-log.jsonl.
    if (command === "auth") return await runAuth({ check: Boolean(values.check), out, err, deps });

    const repoOverrides = {};
    for (const r of values.repo ?? []) {
      const i = r.indexOf("=");
      if (i < 1) throw new UsageError(`--repo expects name=path, got "${r}"`);
      repoOverrides[r.slice(0, i)] = r.slice(i + 1);
    }
    const config = loadConfig(values.config ?? deps.configPath ?? DEFAULTS.config, { repoOverrides });
    const apply = Boolean(values.apply);

    const beads = new Beads({ repos: config.repos, runner: deps.runner ?? defaultRunner });
    const log = (entry) => {
      out(formatEntry(entry));
      if (!entry.dryRun && entry.action !== "skip" && entry.action !== "noop") {
        appendFileSync(logFile, JSON.stringify(entry) + "\n");
      }
    };
    // summary needs only beads (no Trello credentials).
    if (command === "summary") return runSummary({ beadId: args[0], values, beads, config, apply, out, log });
    const trello = makeTrello(values, deps, out);

    const loadState = async ({ needBeads = true, strict = false } = {}) => {
      const board = await trello.getBoard(config.boardId);
      board.cards ??= [];
      let beadState = { beads: [], errors: [] };
      if (needBeads) {
        beadState = beads.listAll();
        if (strict && beadState.errors.length) {
          throw new Error(`refusing to write with incomplete beads data: ${beadState.errors.map((e) => `${e.repo}: ${e.message}`).join("; ")}`);
        }
        const p = config.externalRefPrefix;
        const linked = new Set(beadState.beads.filter((b) => typeof b.external_ref === "string" && b.external_ref.startsWith(p)).map((b) => b.external_ref.slice(p.length)));
        await attachLatestListMoves(board, trello, { alsoListIds: sprintListIdsWhileInProgress(board, config), linkedShortLinks: linked });
      }
      return { board, beads: beadState.beads, beadErrors: beadState.errors };
    };
    if (apply && trello instanceof FixtureTrello) throw new UsageError("--apply cannot be used with --board-fixture");

    switch (command) {
      case "plan":
      case "status": {
        const state = await loadState();
        const plan = buildPlan({ board: state.board, beads: state.beads, config, beadErrors: state.beadErrors });
        out(formatPlan(plan));
        if (values.json) {
          const file = resolve(values.out ?? deps.planFile ?? DEFAULTS.planFile);
          writeFileSync(file, JSON.stringify(plan, null, 2) + "\n");
          out(`\nPlan written to ${file}`);
        }
        return 0;
      }
      case "apply": {
        const file = resolve(values.plan ?? deps.planFile ?? DEFAULTS.planFile);
        let savedPlan;
        try {
          savedPlan = JSON.parse(readFileSync(file, "utf8"));
        } catch {
          throw new UsageError(`cannot read plan file ${file}; run: trello-sync plan --json`);
        }
        if (savedPlan.board?.shortLink && savedPlan.board.shortLink !== config.boardId && savedPlan.board.id !== config.boardId) {
          throw new UsageError(`plan file is for board ${savedPlan.board.shortLink}, config is for ${config.boardId}`);
        }
        const state = await loadState({ strict: true });
        out(`${apply ? "APPLYING" : "DRY RUN (add --apply to write)"}: plan ${file}`);
        const { results, failed } = await applyApproved({ savedPlan, approve: values.approve, state, trello, beads, config, apply, log });
        summarize(out, results, apply);
        return failed.length ? 1 : 0;
      }
      case "link":
      case "unlink": {
        const [cardArg, beadId] = args;
        if (!cardArg || (command === "link" && !beadId)) throw new UsageError(`${command} needs <card>${command === "link" ? " <beadId>" : " [beadId]"}`);
        const state = await loadState({ strict: true });
        const ex = new Executor({ state, trello, beads, config, apply, log });
        const sl = parseShortLink(cardArg);
        out(`${apply ? "APPLYING" : "DRY RUN (add --apply to write)"}: ${command} ${sl}${beadId ? ` ${beadId}` : ""}`);
        const id = command === "link" ? `link:${sl}:${beadId}` : `unlink:${sl}${beadId ? `:${beadId}` : ""}`;
        try {
          if (command === "link") await ex.link(id, sl, beadId, { force: Boolean(values.force) });
          else await ex.unlink(id, sl, beadId);
        } catch (e) {
          ex.fail(id, e.message, { card: sl });
        }
        summarize(out, ex.results, apply);
        return ex.failed.length ? 1 : 0;
      }
      case "setup-board": {
        const state = await loadState({ needBeads: false });
        out(`${apply ? "APPLYING" : "DRY RUN (add --apply to write)"}: setup-board`);
        await setupBoard({ board: state.board, config, trello, apply, log });
        return 0;
      }
      default:
        throw new UsageError(`unknown command "${command}"\n${USAGE}`);
    }
  } catch (e) {
    err(`trello-sync: ${e.message}`);
    return e instanceof UsageError || e.code === "ERR_PARSE_ARGS_UNKNOWN_OPTION" ? 2 : 1;
  }
}

/**
 * `summary <beadId>`: print the bead's "## What it is" / "## How it works" sections, or set
 * them (--what / --how) leaving the rest of the description untouched. Dry run unless --apply.
 */
/**
 * Ids of the board's Current Sprint (role sprint) lists, when the board also has the In
 * Progress list: cards there may have been dragged out of In Progress by a person, which only
 * their latest list move shows (see attachLatestListMoves). Empty otherwise (no extra reads).
 */
function sprintListIdsWhileInProgress(board, config) {
  const byName = new Map((board.lists ?? []).filter((l) => !l.closed).map((l) => [l.name.trim().toLowerCase(), l]));
  const ids = (role) => Object.entries(config.lists).filter(([, s]) => s.role === role).map(([n]) => byName.get(n.trim().toLowerCase())?.id).filter(Boolean);
  return ids("in_progress").length ? ids("sprint") : [];
}

/** bd stores a description in a text column of at most this many bytes. */
const BD_DESC_MAX_BYTES = 65535;

function runSummary({ beadId, values, beads, config, apply, out, log }) {
  if (!beadId) throw new UsageError('summary needs <beadId> [--what "..."] [--how "..."]');
  const repo = repoForBeadId(beadId, config.prefixes);
  if (!repo) throw new UsageError(`${beadId} has no configured bead prefix (${Object.values(config.prefixes).join(", ")})`);
  const bead = beads.show(repo, beadId);
  if (!bead) throw new Error(`bead ${beadId} not found in ${repo}`);
  const desc = bead.description ?? "";
  if (values.what === undefined && values.how === undefined) {
    const s = parseSummary(desc);
    out(`${beadId} (${repo}): ${bead.title}`);
    out(`${SECTIONS.what}\n${s.what ?? "(missing)"}`);
    out(`${SECTIONS.how}\n${s.how ?? "(missing)"}`);
    return 0;
  }
  let next = desc;
  try {
    if (values.what !== undefined) next = setSection(next, "what", values.what);
    if (values.how !== undefined) next = setSection(next, "how", values.how);
  } catch (e) {
    throw new UsageError(e.message);
  }
  const id = `summary:${beadId}`;
  out(`${apply ? "APPLYING" : "DRY RUN (add --apply to write)"}: summary ${beadId}`);
  if (next === desc) {
    log({ action: "skip", id, detail: `${beadId} summary already says that` });
    return 0;
  }
  // Show exactly what changes in the description (the rest is untouched).
  const { removed, added } = changedLines(desc, next);
  for (const l of removed) out(`  - ${l}`);
  for (const l of added) out(`  + ${l}`);
  if (Buffer.byteLength(next, "utf8") > BD_DESC_MAX_BYTES) {
    throw new Error(`${beadId}: the description would be ${Buffer.byteLength(next, "utf8")} bytes, over bd's ${BD_DESC_MAX_BYTES}-byte limit; shorten the summary or the description`);
  }
  if (apply) {
    // Compare-and-swap: abort when someone changed the description since it was read.
    const now = beads.show(repo, beadId)?.description ?? "";
    if (now !== desc) throw new Error(`${beadId}: the description changed while the summary was being prepared; nothing written, run the command again`);
    beads.setDescription(repo, beadId, next);
  }
  const what = [values.what !== undefined && '"What it is"', values.how !== undefined && '"How it works"'].filter(Boolean).join(" and ");
  log({ ts: new Date().toISOString(), action: "bead.summary", id, dryRun: !apply, detail: `set ${what} on ${beadId}: ${removed.length} line(s) removed, ${added.length} added (shown above)`, bead: beadId, repo });
  return 0;
}

function makeTrello(values, deps, out) {
  if (values["board-fixture"]) return new FixtureTrello(JSON.parse(readFileSync(values["board-fixture"], "utf8")));
  if (deps.trello) return deps.trello;
  return new TrelloClient({
    credentials: loadCredentials({ env: deps.env ?? process.env, keychain: deps.keychain }),
    fetch: deps.fetch ?? globalThis.fetch,
    sleep: deps.sleep,
    log: out,
  });
}

function summarize(out, results, apply) {
  const writes = results.filter((r) => !["skip", "noop", "failed"].includes(r.action)).length;
  const skips = results.filter((r) => r.action === "skip").length;
  const failed = results.filter((r) => r.action === "failed").length;
  out(`${apply ? "Wrote" : "Would write"} ${writes} change(s); ${skips} skipped${failed ? `; ${failed} FAILED (see above)` : ""}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).then((code) => process.exit(code));
}
