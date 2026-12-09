/**
 * Collect the board frames a `--frames` run saved (plan 7.7, the screenshot
 * pass) into one evidence folder, with an INDEX.md that lists every frame of
 * VISUAL-CONFORMANCE.md's checklist as captured or not reached.
 *
 *   npx tsx tools/match-loop/collect-frames.ts --run <run id[,run id...] | latest> --out <dir> [--device "<name>"]
 *
 * Several runs (comma-separated, e.g. one per --sim-role) are merged into one set and one INDEX.md.
 *
 * The device name defaults to the simulator's name (`xcrun simctl list`)
 * for the run's udid. Copies only; it never deletes anything in `--out`.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { frameFileName, frameIndex, type SavedFrame } from "./lib/frames";

const RUNS = resolve(__dirname, ".runs");

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function latestRun(): string {
  const dirs = readdirSync(RUNS).filter((d) => existsSync(join(RUNS, d, "result.json")) && statSync(join(RUNS, d)).isDirectory());
  if (!dirs.length) throw new Error(`no finished run under ${RUNS}`);
  return dirs.sort().at(-1)!;
}

function deviceName(udid: string | undefined): string {
  if (!udid) return "unknown simulator";
  try {
    const d = JSON.parse(execFileSync("xcrun", ["simctl", "list", "devices", "-j"], { encoding: "utf8" })) as { devices: Record<string, { udid: string; name: string }[]> };
    return Object.values(d.devices).flat().find((x) => x.udid === udid)?.name ?? udid;
  } catch {
    return udid;
  }
}

function main(): void {
  const runArg = arg("--run");
  const out = arg("--out");
  if (!runArg || !out) throw new Error("usage: collect-frames.ts --run <run id | latest> --out <dir> [--device <name>]");
  // REVIEW-H-r5 R7-m2: evidence goes outside every git worktree (tks-evidence/<date>/screens/), never into a branch.
  const insideGit = (dir: string): boolean => {
    let d = resolve(dir);
    while (!existsSync(d)) d = resolve(d, "..");
    try {
      return execFileSync("git", ["-C", d, "rev-parse", "--is-inside-work-tree"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() === "true";
    } catch {
      return false;
    }
  };
  if (insideGit(out)) throw new Error(`--out ${out} is inside a git worktree: write the set to tks-evidence/<date>/screens/<device>`);
  const runIds = runArg === "latest" ? [latestRun()] : runArg.split(",").map((r) => r.trim()).filter(Boolean);
  type Result = { gitSha: string; udid?: string; stack: { name: string }; scenarios: { id: string; frames?: { frame: string; path: string; note?: string }[] }[] };
  const results = runIds.map((id) => JSON.parse(readFileSync(join(RUNS, id, "result.json"), "utf8")) as Result);
  const result = results[0];
  const runId = runIds.join(", ");
  const saved: SavedFrame[] = results.flatMap((r) => r.scenarios.flatMap((s) => (s.frames ?? []).map((f) => ({ ...f, scenario: s.id }))));
  mkdirSync(out, { recursive: true });
  for (const f of saved) {
    if (existsSync(f.path)) copyFileSync(f.path, join(out, frameFileName(f)));
  }
  const device = arg("--device") ?? deviceName(result.udid);
  writeFileSync(join(out, "INDEX.md"), frameIndex(saved, { runId, device, gitSha: result.gitSha, stack: result.stack.name }));
  console.log(`${saved.length} frames from ${runId} (${device}) into ${out}`);
}

main();
