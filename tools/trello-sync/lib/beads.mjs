// beads (bd) access through an injectable runner, so tests never touch a real database.
//
// A runner is `(args: string[], { cwd }) => { status, stdout, stderr }`. The default spawns
// `bd` synchronously. Reads pass --readonly so a read can never mutate a database.

import { spawnSync } from "node:child_process";

export function defaultRunner(args, { cwd }) {
  const r = spawnSync("bd", args, { cwd, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  if (r.error) return { status: 127, stdout: "", stderr: String(r.error.message) };
  return { status: r.status ?? 1, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

function parseJson(stdout, what) {
  const text = stdout.trim();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    // Some bd builds print a notice before the JSON document; parse from the first bracket.
    const i = text.search(/[[{]/);
    if (i > 0) return JSON.parse(text.slice(i));
    throw new Error(`could not parse bd JSON output for ${what}`);
  }
}

export const TRELLO_CLOSE_REASON = "Closed from Trello (card moved to Done; approved in trello-sync)";

export class Beads {
  /**
   * @param {{ repos: Record<string,string>, runner?: Function, log?: (s:string)=>void }} opts
   *   repos: repo name -> canonical working directory holding that repo's .beads
   */
  constructor({ repos, runner = defaultRunner, log = () => {} }) {
    this.repos = repos;
    this.runner = runner;
    this.log = log;
    this.writeCount = 0;
  }

  run(repo, args, { write = false } = {}) {
    const cwd = this.repos[repo];
    if (!cwd) throw new Error(`unknown beads repo "${repo}"`);
    if (write) this.writeCount++;
    const r = this.runner(args, { cwd });
    if (r.status !== 0) {
      throw new Error(`bd ${args[0]} in ${repo} failed (exit ${r.status}): ${(r.stderr || r.stdout).trim().slice(0, 300)}`);
    }
    return r.stdout;
  }

  /** Every issue (all statuses) in one repo, each tagged with `repo`. */
  list(repo) {
    const out = parseJson(this.run(repo, ["list", "--json", "--all", "--limit", "0", "--readonly"]), "list") ?? [];
    const arr = Array.isArray(out) ? out : out.issues ?? [];
    return arr.map((i) => ({ ...i, repo, labels: i.labels ?? [] }));
  }

  /** Every issue across all configured repos. Failures are reported per repo, not thrown. */
  listAll() {
    const beads = [];
    const errors = [];
    for (const repo of Object.keys(this.repos)) {
      try {
        beads.push(...this.list(repo));
      } catch (e) {
        errors.push({ repo, message: e.message });
      }
    }
    return { beads, errors };
  }

  /** One issue (bd show), tagged with `repo`; null when bd returns nothing. */
  show(repo, id) {
    const out = parseJson(this.run(repo, ["show", id, "--json", "--readonly"]), "show");
    const issue = Array.isArray(out) ? out[0] : out;
    return issue ? { ...issue, repo, labels: issue.labels ?? [] } : null;
  }

  /**
   * Replace an issue's description. `bd update --description` replaces the whole field, so
   * callers pass the full new text (summary.mjs setSection keeps everything else). The
   * `--description=<text>` form keeps a description that starts with "-" from being read as
   * a flag.
   */
  setDescription(repo, id, description) {
    return this.run(repo, ["update", id, `--description=${description}`, "--json"], { write: true });
  }

  setExternalRef(repo, id, ref) {
    return this.run(repo, ["update", id, "--external-ref", ref, "--json"], { write: true });
  }

  setStatus(repo, id, status) {
    if (status === "closed") {
      return this.run(repo, ["close", id, "--reason", TRELLO_CLOSE_REASON, "--json"], { write: true });
    }
    return this.run(repo, ["update", id, "--status", status, "--json"], { write: true });
  }

  /** Create a bead; returns its new id. Status other than open is set with a follow-up update. */
  create(repo, { title, description, type, priority, labels, externalRef, status }) {
    const args = ["create", "--title", title, "--type", type, "--priority", String(priority), "--external-ref", externalRef, "--json"];
    if (labels?.length) args.push("--labels", labels.join(","));
    if (description) args.push("--description", description);
    const created = parseJson(this.run(repo, args, { write: true }), "create");
    const id = (Array.isArray(created) ? created[0] : created)?.id;
    if (!id) throw new Error(`bd create in ${repo} returned no id`);
    if (status && status !== "open") this.setStatus(repo, id, status);
    return id;
  }
}

/** Which configured repo owns a bead id, by prefix (e.g. "jits-" -> jits_web). */
export function repoForBeadId(id, prefixes) {
  const hit = Object.entries(prefixes).find(([, prefix]) => id.startsWith(prefix));
  return hit ? hit[0] : null;
}
