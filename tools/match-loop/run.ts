/**
 * Match-loop runner.
 *
 *   npm run match-loop -- [--tier core|extended|timekeeper|all] [--only C1,C3] [--repeat N]
 *                         [--fidelity strict|lenient] [--timing human|fast]
 *                         [--rerun-failures N] [--preflight | --preflight-only]
 *                         [--signin-blue] [--no-typecheck] [--tk-flag-on] [--no-pending]
 *                         [--sim-role challenger|challenged|timekeeper|all] [--three-sims] [--frames]
 *
 * `--sim-role` (plan 7.5 stage 1) puts the one simulator (Blue) in that role
 * of every selected scenario that has UI for it, bots playing the other two
 * roles (`all`: once per role); legacy scenarios, which have no roles, are
 * not run under it. `--three-sims` (stage 2) runs the selected scenarios
 * that support it with all three actors on real UIs, one simulator per
 * account (`sims` in local.config.json). See `scenarios/roles.ts`.
 *
 * `--tier all` is core plus extended (the flag-OFF guard); the timekeeper
 * tier runs only with `--tier timekeeper` or `--only`.
 *
 * `--tk-flag-on` holds `timekeeper_role` ON for the whole run (restored at
 * the end, on Ctrl-C, and by the next run's start if this one is killed):
 * the flag-OFF tiers once more with the flag on and the bots sending no
 * capability header (TEST-PLAN 4.1, PLAN 5 Wave 3 step 3). The app is
 * closed after the flag is set and again after it is restored, so it reads
 * the flag at its next launch. A timekeeper
 * scenario whose slices are not yet in the build (read from the app source,
 * scenarios/timekeeper/integration.ts) is recorded `pending` and not run;
 * that fails the run on a build with M8 (every slice must be in by then)
 * and always with `--no-pending` (the Wave 3 gate).
 *
 * Writes tools/match-loop/.runs/<iso>/result.json (plus per-scenario folders
 * with screenshots, trace.jsonl, device.log) and appends a line to
 * .runs/history.jsonl. Exits non-zero when any scenario is fail,
 * harness_error or env_error (`known` and `flake` do not fail the run).
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { embeddedStackProblem, stackForApi } from "./lib/stacks";
import { join } from "node:path";
import { loadConfig, loadPassword, resolveAthleteIds, RUNS_DIR, REPO_ROOT, type Config, type AthleteIds } from "./config";
import { EnvError, HarnessError, ExpectationTimeout, isoStamp, log, run } from "./lib/util";
import { redact, redactJson } from "./lib/redact";
import { installSignalHandlers, onInterrupt, runCleanup } from "./lib/cleanup";
import { Idb } from "./sim/idb";
import { Simctl } from "./sim/simctl";
import { Screens } from "./sim/screens";
import { MetroLog, metroTreeProblem, readMetroProjectRoot } from "./oracle/logs";
import { readRealtimeLog, scanRealtimeLog } from "./oracle/realtime";
import { preflight, signInBlue } from "./preflight";
import { ScenarioCtx, type Scenario, type RunOptions } from "./scenarios/context";
import { SCENARIOS, NOT_IMPLEMENTED, scenariosForTier } from "./scenarios";
import { validatePayload } from "./bot/protocol";
import type { Fidelity, Timing } from "./bot/match-side";
import { holdFlagForRun, putBackFailures, recoverFixtures, timekeeperRoleOffProblem } from "./fixtures/timekeeper";
import { acquireRunLock } from "./lib/run-lock";
import { integratedSlices, pendingFails } from "./scenarios/timekeeper/integration";
import { beMigrationsOnStack, readAppSources, tksSlicesIn } from "./scenarios/tks/needs";
import { castFor, castRunsFor, castTag, parseSimRole, uiAccounts, type CastAccount, type CastMode, type SimRole } from "./scenarios/roles";
import { simDriver, type SimDriver } from "./sim/fleet";
import { clearAtLaunch } from "./sim/dev-sim";
import type { Need } from "./scenarios/context";
import { droppedRoleResult, exitCodeFor, notRunReason, notRunResult, pendingResult, scenarioResult, type ScenarioResult, type Status } from "./lib/results";
import { armedControl, controlOutcome } from "./scenarios/tks/controls";
import { bootedUdids } from "./sim/sims-config";

interface Args {
  tier: "core" | "extended" | "timekeeper" | "tks" | "skeleton" | "all";
  only: string[] | null;
  repeat: number;
  fidelity: Fidelity;
  timing: Timing;
  rerunFailures: number;
  preflight: boolean;
  preflightOnly: boolean;
  signinBlue: boolean;
  typecheck: boolean;
  tkFlagOn: boolean;
  noPending: boolean;
  /** Run as a negative control (plan 7.5): a control must be armed, and each scenario must go red as its control names. */
  negativeControl: boolean;
  simRole: SimRole | "all" | null;
  threeSims: boolean;
  /** Save the board frames the scenarios name (`ctx.frame`, the screenshot pass). */
  frames: boolean;
}

function parseArgs(argv: string[]): Args {
  const a: Args = {
    tier: "core",
    only: null,
    repeat: 1,
    fidelity: "strict",
    timing: "human",
    rerunFailures: 0,
    preflight: false,
    preflightOnly: false,
    signinBlue: false,
    typecheck: true,
    tkFlagOn: false,
    noPending: false,
    negativeControl: false,
    simRole: null,
    threeSims: false,
    frames: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const v = () => {
      const x = argv[++i];
      if (x === undefined) throw new Error(`${k} needs a value`);
      return x;
    };
    if (k === "--tier") a.tier = v() as Args["tier"];
    else if (k === "--only") a.only = v().split(",").map((s) => s.trim().toUpperCase());
    else if (k === "--repeat") a.repeat = Math.max(1, Number(v()));
    else if (k === "--fidelity") a.fidelity = v() as Fidelity;
    else if (k === "--timing") a.timing = v() as Timing;
    else if (k === "--rerun-failures") a.rerunFailures = Math.max(0, Number(v()));
    else if (k === "--preflight") a.preflight = true;
    else if (k === "--preflight-only") a.preflightOnly = true;
    else if (k === "--signin-blue") a.signinBlue = true;
    else if (k === "--no-typecheck") a.typecheck = false;
    else if (k === "--tk-flag-on") a.tkFlagOn = true;
    else if (k === "--no-pending") a.noPending = true;
    else if (k === "--negative-control") a.negativeControl = true;
    else if (k === "--sim-role") a.simRole = parseSimRole(v());
    else if (k === "--three-sims") a.threeSims = true;
    else if (k === "--frames") a.frames = true;
    else throw new Error(`unknown flag ${k}`);
  }
  if (!["core", "extended", "timekeeper", "tks", "skeleton", "all"].includes(a.tier)) throw new Error(`bad --tier ${a.tier}`);
  if (a.simRole && a.threeSims) throw new Error("--sim-role and --three-sims are exclusive (three simulators play every role)");
  if ((a.simRole || a.threeSims) && !a.only && a.tier !== "tks" && a.tier !== "skeleton") {
    throw new Error(`--sim-role and --three-sims run the tks and skeleton tiers (or --only): --tier ${a.tier} has no scenario with roles`);
  }
  if (!["strict", "lenient"].includes(a.fidelity)) throw new Error(`bad --fidelity ${a.fidelity}`);
  if (!["human", "fast"].includes(a.timing)) throw new Error(`bad --timing ${a.timing}`);
  return a;
}

/** Open / in-progress match-loop beads, keyed by fingerprint, so repeats read `known`. */
async function knownFingerprints(): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const status of ["open", "in_progress"]) {
    try {
      const { stdout } = await run("bd", ["list", "-l", "match-loop", "--status", status, "--json"], { timeoutMs: 20_000 });
      const issues = JSON.parse(stdout) as { id: string; external_ref?: string | null }[];
      for (const i of issues) {
        const m = i.external_ref?.match(/^match-loop:([0-9a-f]{8,40})$/);
        if (m) out.set(m[1], i.id);
      }
    } catch {
      /* bd unavailable: nothing is known */
    }
  }
  return out;
}

/** Protocol oracle over the bot trace: shapes, unknown events, send status. */
function protocolOracles(ctx: ScenarioCtx, s: Scenario): void {
  const spy = ctx.trace.filter((e) => e.kind === "spy");
  const shapeErrors: string[] = [];
  const unknown: string[] = [];
  for (const e of spy) {
    const err = validatePayload(e.name, e.payload);
    // match_disputed is a protocol event now (validated like the rest), so
    // no event name gets a pass any more.
    if (err?.startsWith("unknown event")) unknown.push(e.name);
    else if (err) shapeErrors.push(`${e.name}: ${err}`);
  }
  const recv = ctx.trace.filter((e) => e.kind === "broadcast_recv" && !!e.topic?.startsWith("arena-challenge:"));
  for (const e of recv) {
    const err = validatePayload(e.name, e.payload);
    if (err) shapeErrors.push(`${e.name}: ${err}`);
  }
  const failedSends = ctx.trace
    .filter((e) => e.kind === "broadcast_sent" && e.ok === false)
    .map((e) => `${e.name} -> ${String(e.result)}`);
  ctx.eq("protocol:payload-shapes", [], shapeErrors);
  ctx.eq("protocol:no-unexpected-events", [], unknown);
  if (s.allowFailedSends) ctx.skip("protocol:broadcast-status-ok", `sends allowed to fail here: ${JSON.stringify(failedSends)}`);
  else ctx.eq("protocol:broadcast-status-ok", [], failedSends);
}

function logOracles(ctx: ScenarioCtx): void {
  if (!ctx.metro.available) {
    ctx.skip("logs:metro-clean", "METRO_LOG not configured or unreadable");
    return;
  }
  const text = ctx.metro.slice(ctx.metroStart);
  const path = join(ctx.dir, "metro.slice.log");
  writeFileSync(path, redact(text));
  ctx.artifacts.metro = path;
  ctx.eq("logs:metro-clean", [], MetroLog.scan(text));
}

/**
 * Informational: the local realtime server's error lines since the scenario
 * started go to realtime.log, and any presence rate-limit hit is surfaced in
 * result.json (jits-fa9x). Never fails a scenario (ok is always true), so it
 * never adds a fingerprint.
 */
async function realtimeOracle(ctx: ScenarioCtx): Promise<void> {
  const id = "env:realtime-no-rate-limit";
  let text: string;
  try {
    text = await readRealtimeLog(ctx.cfg.realtimeContainer, ctx.startedAt);
  } catch (e) {
    ctx.skip(id, `docker logs unavailable: ${e instanceof Error ? e.message.split("\n")[0] : String(e)}`);
    return;
  }
  const scan = scanRealtimeLog(text);
  const path = join(ctx.dir, "realtime.log");
  try {
    writeFileSync(path, redact(scan.lines.map((l) => `${l}\n`).join("")));
  } catch (e) {
    ctx.skip(id, `could not write realtime.log: ${e instanceof Error ? e.message : String(e)}`);
    return;
  }
  ctx.artifacts.realtimeLog = path;
  const hits = scan.presenceRateLimited;
  ctx.oracle(
    id,
    true,
    "informational",
    { presenceRateLimited: hits.length, lines: hits.slice(0, 20) },
    hits.length
      ? "ClientPresenceRateLimitReached: the server closed a channel, so later presence oracles may be environmental"
      : undefined,
  );
}

interface Env {
  cfg: Config;
  ids: AthleteIds;
  password: string;
  idb: Idb;
  simctl: Simctl;
  ui: Screens;
  metro: MetroLog;
  opts: RunOptions;
  /** The simulator of each UI account this run drives (Blue's is the run's own idb). */
  fleet: Map<CastAccount, SimDriver>;
}

/**
 * Run one scenario. A cast run gets the scenario with its tagged id
 * (`castTag`), so its fingerprints and `known` beads are its own:
 * TS-01@challenger is not TS-01@timekeeper.
 */
async function runOne(env: Env, s: Scenario, dir: string, known: Map<string, string>, mode: CastMode | null = null): Promise<ScenarioResult> {
  const t0 = Date.now();
  log(`== ${s.id}: ${s.title}`);
  const roles = mode ? { cast: castFor(mode), mode, fleet: env.fleet } : null;
  const ctx = new ScenarioCtx(env.cfg, env.ids, dir, env.idb, env.simctl, env.ui, env.metro, env.opts, env.password, roles);
  let stopLog: (() => void) | null = null;
  try {
    stopLog = await env.simctl.startLogStream(join(dir, "device.log"));
    ctx.artifacts.deviceLog = join(dir, "device.log");
  } catch {
    /* artifact only */
  }
  let error: unknown = null;
  try {
    await s.run(ctx);
  } catch (e) {
    error = e;
  } finally {
    await ctx.dispose();
    stopLog?.();
  }
  await realtimeOracle(ctx);
  let status: Status;
  const errMsg = error instanceof Error ? `${error.name}: ${error.message}` : error ? String(error) : undefined;
  if (error instanceof EnvError) {
    status = "env_error";
  } else if (
    error instanceof HarnessError ||
    error instanceof TypeError ||
    error instanceof ReferenceError ||
    error instanceof SyntaxError
  ) {
    status = "harness_error";
  } else {
    // Any thrown error that is not a recorded UI/DB wait gets its own oracle,
    // EVEN when other oracles already failed, so a new crash can never hide
    // behind an already-filed (known) fingerprint.
    if (error && !(error instanceof ExpectationTimeout)) {
      ctx.oracle("error", false, "no error", errMsg);
    }
    protocolOracles(ctx, s);
    ctx.checkLogBoxDismissals();
    logOracles(ctx);
    status = ctx.oracles.every((o) => o.ok) && !error ? "pass" : "fail";
  }
  // A fixture put-back that failed after the scenario had failed: the error
  // above stays the scenario's own, and the put-back rides alongside it. The
  // fingerprints and the `known` rule are `scenarioResult`'s (lib/results.ts).
  const putBacks = putBackFailures(error);
  const result = scenarioResult(
    { scenario: s, status, steps: ctx.steps, oracles: ctx.oracles, artifacts: ctx.artifacts, error: errMsg, putBacks, ms: Date.now() - t0 },
    known,
  );
  if (ctx.guardDismissals) result.logboxDismissed = ctx.guardDismissals;
  if (ctx.frames.length) result.frames = ctx.frames;
  const fp = result.fingerprint;
  writeFileSync(join(dir, "scenario.json"), redactJson(result, 2));
  log(`== ${result.id}: ${result.status.toUpperCase()}${fp ? ` (${fp})` : ""} in ${Math.round(result.ms / 1000)}s${errMsg ? ` - ${errMsg}` : ""}`);
  for (const p of putBacks) log(`   and a put-back failed after it: ${p}`);
  return result;
}

let releaseRunLock: () => void = () => undefined;

async function main(): Promise<number> {
  installSignalHandlers();
  // Safety net: a stray rejected promise (e.g. a bot wait nobody awaits after
  // its scenario failed) must be logged, not kill the run before result.json
  // is written. Scenario failures are still recorded by runOne's try/catch.
  process.on("unhandledRejection", (reason) => {
    console.error("[match-loop] unhandled rejection (ignored, run continues):", redact(String((reason as Error)?.message ?? reason)));
  });
  const args = parseArgs(process.argv.slice(2));
  const cfg = loadConfig();
  // One run at a time on this machine, from any worktree (lib/run-lock.ts):
  // taken before anything touches the simulator or the stack, released
  // after every cleanup hook has run (a run killed by a signal leaves a
  // lock whose pid is gone, which the next run takes over).
  releaseRunLock = acquireRunLock();
  // A previous run killed mid-E8 could have left realtime paused. Always
  // unpause at start (a no-op error when it is not paused).
  await run("docker", ["unpause", cfg.realtimeContainer]).then(
    () => log(`unpaused ${cfg.realtimeContainer} (it was paused)`),
    () => undefined,
  );
  // A previous run killed inside a timekeeper fixture may have left a flag
  // on or a test window set: put them back before anything else runs.
  for (const line of await recoverFixtures()) log(`recovered from an interrupted run: ${line}`);
  // A dev-hook launch default left by a killed skeleton or TS run would put
  // the next app launch on a simulated camera: clear it on every simulator
  // this machine's runs drive (a no-op when none is set), and close the app
  // there, since a running app keeps the config it read (and any RPC fault
  // armed live) until it is relaunched.
  for (const u of new Set([cfg.udid, ...Object.values(cfg.sims)])) {
    const was = await clearAtLaunch(u, cfg.bundleId).catch(() => null);
    if (!was) continue;
    await new Simctl(u, cfg.bundleId).terminate();
    log(`recovered from an interrupted run: cleared the devSim launch default "${was}" on simulator ${u} and closed the app`);
  }
  // Every run, gate or not (preflight is optional): the flag-OFF tiers must
  // never run with the shared flag left on by hand or by a run whose restore
  // record is gone. The harness never turns off a flag it did not set.
  // A negative control (nc.sh) patches the stack's code: a normal run never runs on an armed stack,
  // and a control run never runs on an unarmed one (BE-A's tooling, SLICE-H "BE-A's answer to MJ4").
  const armed = await armedControl();
  if (!args.negativeControl && armed) throw new EnvError(`a negative control is armed on this stack (${armed}): disarm it (tks-handoff/tools/negative-controls/nc.sh disarm) before a normal run`);
  if (args.negativeControl && !armed) throw new EnvError("--negative-control needs a control armed on the stack (nc.sh arm env:<id>)");
  if (armed) log(`NEGATIVE CONTROL armed: ${armed}`);
  const flagProblem = await timekeeperRoleOffProblem();
  if (flagProblem) throw new EnvError(flagProblem);
  // The harness reads the app under test from its own tree (the timekeeper
  // slices, the copy deck, the app's .env), so the simulator's Metro must
  // serve this checkout (oracle/logs.ts). A log that names no project
  // cannot tell, and the run goes on.
  const metroRoot = readMetroProjectRoot(cfg.metroLog);
  // The stack each simulator's installed build talks to (embedded at native build time).
  for (const u of new Set([cfg.udid, ...(args.threeSims ? Object.values(cfg.sims) : [])])) {
    const container = await run("xcrun", ["simctl", "get_app_container", u, cfg.bundleId, "app"]).then((r) => r.stdout.trim(), () => "");
    const file = container ? join(container, "EXConstants.bundle", "app.config") : "";
    const text = file && existsSync(file) ? readFileSync(file, "utf8") : null;
    const problem = embeddedStackProblem(text, stackForApi(cfg.supabaseUrl), `simulator ${u}`);
    if (problem) throw new EnvError(problem);
  }
  // REVIEW-H-r4 m-K3: the gateway tells the app's calls by its user agent, which every build of
  // the app shares; no other booted simulator may run a build on this stack, so "the app" is the
  // run's own simulator(s). (A physical device on the LAN cannot be seen from here: SLICE-H.)
  const fleetUdids = new Set([cfg.udid, ...(args.threeSims ? Object.values(cfg.sims) : [])]);
  const booted = await run("xcrun", ["simctl", "list", "devices", "booted", "-j"]).then((r) => r.stdout, () => "{}");
  // REVIEW-H-r5 m-5: for every run that selects a TS scenario (the gateway oracles), whatever the
  // stack (after G1 they run on the shared stack too); never for the legacy tiers alone.
  const wantsGateway = args.tier === "tks" || (args.only ?? []).some((id) => id.startsWith("TS-"));
  for (const u of wantsGateway ? bootedUdids(booted) : []) {
    if (fleetUdids.has(u)) continue;
    const container = await run("xcrun", ["simctl", "get_app_container", u, cfg.bundleId, "app"]).then((r) => r.stdout.trim(), () => "");
    const file = container ? join(container, "EXConstants.bundle", "app.config") : "";
    const text = file && existsSync(file) ? readFileSync(file, "utf8") : null;
    if (text !== null && embeddedStackProblem(text, stackForApi(cfg.supabaseUrl), u) === null && /SUPABASE_URL/.test(text)) {
      throw new EnvError(`another booted simulator (${u}) has a build on the ${cfg.stack} stack: shut it down, so the gateway's app calls are this run's simulator's`);
    }
  }
  const treeProblem = metroTreeProblem(metroRoot, REPO_ROOT);
  if (treeProblem) throw new EnvError(treeProblem);
  if (!metroRoot) log("the Metro log names no project root: cannot confirm that Metro serves this checkout");
  const password = await loadPassword(cfg);
  const ids = await resolveAthleteIds(cfg);
  const runId = isoStamp();
  const runDir = join(RUNS_DIR, runId);
  mkdirSync(runDir, { recursive: true });
  const idb = new Idb(cfg.udid, cfg.idbPython, join(runDir, "idb-commands.log"));
  const simctl = new Simctl(cfg.udid, cfg.bundleId);
  const ui = new Screens(idb, simctl);
  // Slice A's challenge-sent screen exists only while the flag is ON (M2 of REVIEW-H-r1).
  ui.sentScreenExpected = args.tkFlagOn;
  const metro = new MetroLog(cfg.metroLog);
  const fleet = new Map<CastAccount, SimDriver>([["blue", { account: "blue", udid: cfg.udid, idb, simctl, ui }]]);
  if (args.threeSims) {
    for (const acct of uiAccounts(castFor({ kind: "three" }))) {
      if (fleet.has(acct)) continue;
      const u = cfg.sims[acct];
      if (!u) throw new EnvError(`--three-sims needs a simulator for ${acct}: add "sims": { "${acct}": "<udid>" } to tools/match-loop/local.config.json (or MATCH_LOOP_SIMS)`);
      fleet.set(acct, simDriver(cfg, acct, u, runDir));
    }
  }
  const env: Env = { cfg, ids, password, idb, simctl, ui, metro, opts: { fidelity: args.fidelity, timing: args.timing, frames: args.frames }, fleet };

  if (args.signinBlue) await signInBlue({ cfg, ui, idb, simctl, password, ids });

  const selected = args.only ? SCENARIOS.filter((s) => args.only!.includes(s.id)) : scenariosForTier(args.tier);

  if (args.preflight || args.preflightOnly) {
    const wantsCamera = selected.some((s) => s.id === "E13") && selected.length === 1;
    const checks = await preflight({ cfg, ids, password, idb, simctl, ui, camera: wantsCamera ? "granted" : "revoked", typecheck: args.typecheck });
    writeFileSync(join(runDir, "preflight.json"), redactJson(checks, 2));
    const failed = checks.filter((c) => !c.ok);
    if (failed.length) {
      log(`preflight FAILED: ${failed.map((c) => c.id).join(", ")} (see ${join(runDir, "preflight.json")})`);
      return 2;
    }
    log("preflight passed");
    if (args.preflightOnly) return 0;
  }

  if (selected.length === 0) {
    log(`no scenarios selected (not implemented: ${NOT_IMPLEMENTED.map((n) => n.id).join(", ")})`);
    return 1;
  }

  const known = await knownFingerprints();
  let gitSha = "unknown";
  try {
    gitSha = (await run("git", ["-C", REPO_ROOT, "rev-parse", "--short", "HEAD"])).stdout.trim();
  } catch {
    /* ignore */
  }

  const present = integratedSlices();
  const failPending = pendingFails(present, args.noPending);
  // This build's slices and migrations, read from the tree and the stack (scenarios/tks/needs.ts).
  const have = new Set<Need>([...present, ...tksSlicesIn(readAppSources()), ...(await beMigrationsOnStack())]);
  const results: ScenarioResult[] = [];
  const releaseFlag = args.tkFlagOn ? await holdFlagForRun() : null;
  // On Ctrl-C or SIGTERM the cleanup hooks run in the order they were
  // registered: holdFlagForRun's put-back first, then this one, which closes
  // the app so it does not keep the ON it read (M7 review). Removed only
  // after the normal path below has closed it.
  const unhookAppClose = releaseFlag ? onInterrupt("tk-flag-run-app-close", () => simctl.terminate()) : () => undefined;
  // The app reads timekeeper_role on mount and on foreground only (slice
  // M6's use-timekeeper-enabled.ts): close it, so the first scenario's
  // normaliseApp launches it with the flag ON and the Arena copy follows it.
  if (releaseFlag) await simctl.terminate();
  try {
    for (let rep = 0; rep < args.repeat; rep++) {
      for (const s of selected) {
        // `--sim-role` / `--three-sims`: one run per cast the scenario supports; a run with no cast otherwise.
        // A stub never runs: it is recorded pending once, whatever the cast.
        // REVIEW-H-r5 m-6: a control armed (or disarmed) during the run stops it before the next scenario.
        const armedNow = await armedControl();
        if (armedNow !== armed) throw new EnvError(`the negative-control state changed during the run (${armed ?? "none"} -> ${armedNow ?? "none"}): stopped`);
        if (s.retired) {
          log(`== ${s.id}: NOT RUN (retired: ${s.retired})`);
          results.push(notRunResult(s, `retired: ${s.retired}`));
          continue;
        }
        const runs: (CastMode | null)[] = s.stub ? [null] : (castRunsFor(s, { simRole: args.simRole, threeSims: args.threeSims }) ?? [null]);
        if (runs.length === 0) {
          // Recorded and failing the run (REVIEW-H-r1 M3): never green over a scenario that did not run.
          const why = args.threeSims ? "it has no three-simulator run" : args.simRole ? `it has no UI for --sim-role ${args.simRole}` : "it needs --sim-role or --three-sims";
          const res = notRunResult(s, why);
          log(`== ${s.id}: NOT RUN (${why})`);
          results.push(res);
          continue;
        }
        for (const mode of runs) {
          const id = castTag(s.id, mode);
          // REVIEW-H-r13 m1 and round 14: a role the scenario declares it does not play (PM-TKS-102) is
          // not_applicable under --sim-role all (listed, not failing) and not_run when asked for by name.
          const dropped = mode && mode.kind === "single" ? s.notRunRoles?.[mode.role] : undefined;
          if (dropped) {
            const res = droppedRoleResult({ ...s, id }, dropped, args.simRole ?? "all");
            log(`== ${id}: ${res.status === "not_applicable" ? "NOT APPLICABLE" : "NOT RUN"} (${dropped})`);
            results.push(res);
            continue;
          }
          const tag = args.repeat > 1 ? `${id}-r${rep + 1}` : id;
          const pending = notRunReason(s, have);
          if (pending) {
            // Tagged before the fingerprint, as runOne's results are: X@challenger is not X@timekeeper.
            const res = pendingResult({ ...s, id }, pending, failPending);
            log(`== ${id}: ${res.status.toUpperCase()} (${res.error})`);
            results.push(res);
            continue;
          }
          const cs = mode ? { ...s, id } : s;
          let res = await runOne(env, cs, join(runDir, tag), known, mode);
          if (res.status === "env_error") {
            results.push(res);
            continue;
          }
          const history: ScenarioResult["previousAttempts"] = [];
          let attempts = 1;
          while ((res.status === "fail" || res.status === "harness_error") && attempts <= args.rerunFailures) {
            history.push({ status: res.status, fingerprint: res.fingerprint, dir: join(runDir, attempts === 1 ? tag : `${tag}-a${attempts}`) });
            attempts++;
            const again = await runOne(env, cs, join(runDir, `${tag}-a${attempts}`), known, mode);
            if (again.status === "pass") {
              res = { ...again, status: "flake" };
              break;
            }
            res = again;
          }
          res.attempts = attempts;
          if (history.length) res.previousAttempts = history;
          results.push(res);
        }
      }
    }
  } finally {
    if (releaseFlag) {
      await releaseFlag();
      // And again, so the next run's app does not keep the ON it read here.
      await simctl.terminate();
      unhookAppClose();
    }
  }

  // Nothing ran (every selected scenario needed another cast): never a green run, and recorded.
  if (results.length === 0) {
    const why = `no scenario ran: each of ${selected.map((x) => x.id).join(", ")} needs another cast (--sim-role, --three-sims)`;
    writeFileSync(join(runDir, "result.json"), redactJson({ runId, gitSha, args, finishedAt: new Date().toISOString(), summary: {}, nothingRan: why, scenarios: [] }, 2));
    appendFileSync(join(RUNS_DIR, "history.jsonl"), redactJson({ type: "run", runId, gitSha, ts: new Date().toISOString(), summary: {}, nothingRan: why, results: [] }) + "\n");
    log(why);
    return 1;
  }

  const summary = results.reduce<Record<string, number>>((acc, r) => {
    acc[r.status] = (acc[r.status] ?? 0) + 1;
    return acc;
  }, {});
  const out = {
    runId,
    gitSha,
    args,
    integratedSlices: [...have].sort(),
    // Which stack this run drove (REVIEW-H-r1 m5).
    stack: { name: cfg.stack, supabaseUrl: cfg.supabaseUrl, dbUrl: cfg.dbUrl },
    // Blue's simulator (the screenshot pass names its device from it: collect-frames.ts).
    udid: cfg.udid,
    cast: args.threeSims ? "three" : args.simRole,
    startedAt: runId,
    finishedAt: new Date().toISOString(),
    summary,
    notImplemented: NOT_IMPLEMENTED,
    scenarios: results,
  };
  // A control run is judged by negativeControlVerdict: a pass is the scenario going red as named.
  const controls = args.negativeControl ? results.map((r) => controlOutcome(r, armed)) : [];
  if (args.negativeControl) (out as Record<string, unknown>).negativeControls = controls;
  const resultPath = join(runDir, "result.json");
  writeFileSync(resultPath, redactJson(out, 2));
  appendFileSync(
    join(RUNS_DIR, "history.jsonl"),
    redactJson({ type: "run", runId, gitSha, stack: cfg.stack, ts: new Date().toISOString(), summary, results: results.map((r) => ({ id: r.id, status: r.status, fingerprint: r.fingerprint })) }) + "\n",
  );
  log(`result: ${resultPath}`);
  log(`summary: ${JSON.stringify(summary)}`);
  if (args.negativeControl) {
    for (const c of controls) log(`negative control ${c.id}: ${c.passed ? "PASSED (went red as named)" : "FAILED"} - ${c.why}`);
    return controls.length > 0 && controls.every((c) => c.passed) ? 0 : 1;
  }
  return exitCodeFor(results);
}



main()
  .then(async (code) => {
    await runCleanup();
    releaseRunLock();
    process.exit(code);
  })
  .catch(async (e) => {
    log(`fatal: ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}`);
    await runCleanup();
    releaseRunLock();
    process.exit(e instanceof EnvError ? 2 : 3);
  });
