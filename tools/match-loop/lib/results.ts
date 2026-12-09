/**
 * What a run records per scenario, and the rules that turn those records
 * into fingerprints and the run's exit code. Pure and free of side effects
 * (the runner, `run.ts`, starts a run when it is imported), so the tests can
 * exercise the rules that keep a gate from reading green: a pending
 * scenario that must fail does fail, and fails the run (M7 review).
 */
import { createHash } from "node:crypto";
import type { Need, OracleRecord, Scenario, StepRecord } from "../scenarios/context";
import { pendingReason, type MobileSlice } from "../scenarios/timekeeper/integration";
import { needWhat, type BeMigration, type TksSlice } from "../scenarios/tks/needs";
import { normaliseError } from "./util";

/**
 * Why a scenario does not run on this build (pure, for tests): a stub never
 * runs, even with every need in; otherwise the needs still missing, or null.
 * For the shipped slices (M2 to M10) the text is `pendingReason`'s, byte for
 * byte, so the T scenarios' pending fingerprints do not move.
 */
export function notRunReason(s: Pick<Scenario, "needs" | "stub">, present: ReadonlySet<Need>): string | null {
  const needs = s.needs ?? [];
  const isMobile = (n: Need): n is MobileSlice => /^M\d+$/.test(n);
  const mobile = needs.filter(isMobile);
  const other = needs.filter((n): n is TksSlice | BeMigration => !isMobile(n));
  const parts: string[] = [];
  const m = pendingReason(mobile, present as ReadonlySet<MobileSlice>);
  if (m) parts.push(m.replace(/^pending: /, ""));
  const missing = other.filter((n) => !present.has(n));
  if (missing.length) parts.push(`needs ${missing.map(needWhat).join("; ")}, not yet in this build or on the stack`);
  if (s.stub) return `pending: stub, not written yet${parts.length ? ` (${parts.join("; ")})` : " (every need is in: write it)"}`;
  return parts.length ? `pending: ${parts.join("; ")}` : null;
}

/**
 * `pending`: a timekeeper scenario whose slices are not in this build yet;
 * not run. It does not fail the run while the build is still partial;
 * on a build with M8, or with `--no-pending`, it is recorded `fail` instead.
 */
export type Status = "pass" | "fail" | "flake" | "harness_error" | "env_error" | "known" | "pending" | "not_run" | "not_applicable";

export interface ScenarioResult {
  id: string;
  title: string;
  status: Status;
  attempts: number;
  expectedFailure?: string;
  steps: StepRecord[];
  oracles: OracleRecord[];
  artifacts: Record<string, string>;
  /** First failure's fingerprint (the one used for bead external refs). */
  fingerprint: string | null;
  /** Every failed oracle's fingerprint. */
  fingerprints: string[];
  knownBeads: string[];
  skippedOracles: string[];
  error?: string;
  /**
   * Fixture put-backs that failed after the scenario had already failed, as
   * `<fixture>: <error>` (`putBackFailures` in `fixtures/timekeeper.ts`).
   * `error`, the status and the fingerprints stay the scenario's own.
   */
  putBackFailures?: string[];
  /** LogBox overlays the tap guard closed (REVIEW-H-r3 m4), next to the exit's `logBoxRetap`. */
  logboxDismissed?: number;
  /** Board frames saved under `--frames` (`ctx.frame`), for `collect-frames.ts`. */
  frames?: { frame: string; path: string; note?: string }[];
  ms: number;
  previousAttempts?: { status: Status; fingerprint: string | null; dir: string }[];
}

function sha12(basis: string): string {
  return createHash("sha1").update(basis).digest("hex").slice(0, 12);
}

/**
 * Fingerprint of one failed oracle. Stable across runs: scenario + oracle id
 * + what it EXPECTED (the actual value carries screen dumps and timings).
 * The generic "error" oracle expects nothing useful, so it hashes the
 * normalised actual (the error message) instead.
 * NOTE: this formula backs the external refs on filed beads
 * (match-loop:<fp>). Changing it orphans them.
 */
export function oracleFingerprint(scenarioId: string, o: OracleRecord): string {
  const detail = o.id === "error" ? JSON.stringify(o.actual ?? "") : JSON.stringify(o.expected ?? "");
  return sha12([scenarioId, o.id, normaliseError(detail)].join("|"));
}

/** Fingerprint of a scenario that died with no failed oracle. */
export function errorFingerprint(scenarioId: string, error: string): string {
  return sha12([scenarioId, "error", normaliseError(error)].join("|"));
}

/**
 * The result of a scenario that was not run because its slices are not in
 * this build: `pending`, or `fail` when this run may not leave one pending
 * (`pendingFails`).
 */
/**
 * A selected scenario the run's cast does not cover (REVIEW-H-r1 M3): it is
 * recorded, counted in the summary and fails the run, so no run reads green
 * over a scenario that never ran (`--sim-role challenger` over a
 * timekeeper-only scenario, `--three-sims` over a one-simulator scenario).
 */
/**
 * REVIEW-H-r13 round 14: a role a scenario declares it does not play (`Scenario.notRunRoles`, PM-TKS-102),
 * met under `--sim-role all`: recorded with its reason, listed in the summary, and never failing the run.
 * Asking for that role by name still fails (`notRunResult`), as does a missing role nobody declared.
 */
export function notApplicableResult(s: Pick<Scenario, "id" | "title">, reason: string): ScenarioResult {
  return {
    id: s.id,
    title: s.title,
    status: "not_applicable",
    attempts: 0,
    steps: [],
    oracles: [],
    artifacts: {},
    fingerprint: null,
    fingerprints: [],
    knownBeads: [],
    skippedOracles: [],
    error: `not applicable (PM-TKS-102): ${reason}`,
    ms: 0,
  };
}

/**
 * How a declared dropped role is recorded (pure, for tests): `not_applicable` when the run asked for every
 * role, `not_run` (failing) when the run asked for exactly that role.
 */
export function droppedRoleResult(s: Pick<Scenario, "id" | "title">, reason: string, asked: "all" | string): ScenarioResult {
  return asked === "all" ? notApplicableResult(s, reason) : notRunResult(s, `--sim-role ${asked} asks for a role this scenario does not play: ${reason}`);
}

export function notRunResult(s: Pick<Scenario, "id" | "title">, reason: string): ScenarioResult {
  const error = `not run: ${reason}`;
  const fingerprint = errorFingerprint(s.id, error);
  return {
    id: s.id,
    title: s.title,
    status: "not_run",
    attempts: 0,
    steps: [],
    oracles: [],
    artifacts: {},
    fingerprint,
    fingerprints: [fingerprint],
    knownBeads: [],
    skippedOracles: [],
    error,
    ms: 0,
  };
}

/**
 * A negative control's verdict (plan 7.5; REVIEW-H-r1 M4), pure: the control
 * passes only when the run is a plain `fail` (never an env or harness error,
 * never pending), the precondition oracle proving the breaking setting is
 * active passed, the FIRST failing oracle is the one the control names, and
 * every oracle before it passed. A red for any other reason is a failed
 * control. (The paired positive run, the same scenario green on the same
 * stack once the setting is put back, is the caller's second check.)
 */
export function negativeControlVerdict(
  r: Pick<ScenarioResult, "status" | "oracles">,
  control: { mustFail: string; settingActive: string; mustPass?: readonly string[] },
): { passed: boolean; why: string } {
  if (r.status !== "fail") return { passed: false, why: `status ${r.status}, not fail` };
  const pre = r.oracles.find((o) => o.id === control.settingActive);
  if (!pre || pre.status !== "pass") return { passed: false, why: `the breaking setting was not proven active (${control.settingActive})` };
  const firstFail = r.oracles.findIndex((o) => o.status === "fail");
  if (firstFail < 0) return { passed: false, why: "no oracle failed" };
  if (r.oracles[firstFail].id !== control.mustFail) return { passed: false, why: `the first red is ${r.oracles[firstFail].id}, not ${control.mustFail}` };
  // REVIEW-H-r5 R7-m1: a break that lives in the run (a client break) must be shown to have taken effect.
  for (const id of control.mustPass ?? []) {
    const o = r.oracles.find((x) => x.id === id);
    if (!o || o.status !== "pass") return { passed: false, why: `the break was not shown to take effect (${id} ${o ? o.status : "missing"})` };
  }
  return { passed: true, why: `${control.mustFail} went red as required${control.mustPass?.length ? `, with ${control.mustPass.join(", ")} passed` : ""}` };
}

export function pendingResult(s: Pick<Scenario, "id" | "title">, reason: string, fails: boolean): ScenarioResult {
  const error = fails ? `${reason} (a build with M8, or --no-pending, must run every timekeeper scenario)` : reason;
  const fingerprint = fails ? errorFingerprint(s.id, error) : null;
  return {
    id: s.id,
    title: s.title,
    status: fails ? "fail" : "pending",
    attempts: 0,
    steps: [],
    oracles: [],
    artifacts: {},
    fingerprint,
    fingerprints: fingerprint ? [fingerprint] : [],
    knownBeads: [],
    skippedOracles: [],
    error,
    ms: 0,
  };
}

/**
 * A scenario's status once its failures are fingerprinted: a `fail` is
 * `known` only when EVERY failure is already filed (one new failure keeps it
 * `fail`) and no fixture put-back failed after it (no bead files one, and a
 * leftover flag, window or row must not read as an old app bug). `known`
 * does not fail the run, so this rule is part of the gate (W3FIX review
 * minor 3). Every other status is returned as it is.
 */
export function finalStatus(
  status: Status,
  fingerprints: readonly string[],
  known: ReadonlyMap<string, string>,
  putBacks: readonly string[],
): Status {
  if (status !== "fail" || putBacks.length > 0 || fingerprints.length === 0) return status;
  return fingerprints.every((f) => known.has(f)) ? "known" : status;
}

/** What a scenario's run left behind, before the rules above (`runOne` in `run.ts`). */
export interface ScenarioRun {
  scenario: Pick<Scenario, "id" | "title" | "expectedFailure">;
  /** From the scenario's own error and oracles: `pass`, `fail`, `harness_error` or `env_error`. */
  status: Status;
  steps: StepRecord[];
  oracles: OracleRecord[];
  artifacts: Record<string, string>;
  error?: string;
  /** `putBackFailures` of the scenario's error (`fixtures/timekeeper.ts`). */
  putBacks: readonly string[];
  ms: number;
}

/**
 * The scenario's recorded result: every failed oracle's fingerprint (or the
 * error's, when it died with none failed), the status by `finalStatus`, the
 * beads already filed for it, and the put-backs that failed after it, listed
 * next to its own error (which stays the scenario's).
 */
export function scenarioResult(run: ScenarioRun, known: ReadonlyMap<string, string>): ScenarioResult {
  const { scenario: s, status, putBacks } = run;
  let fingerprints: string[] = [];
  if (status !== "pass") {
    fingerprints = run.oracles.filter((o) => !o.ok).map((o) => oracleFingerprint(s.id, o));
    if (fingerprints.length === 0 && run.error) fingerprints = [errorFingerprint(s.id, run.error)];
  }
  return {
    id: s.id,
    title: s.title,
    status: finalStatus(status, fingerprints, known, putBacks),
    attempts: 1,
    expectedFailure: s.expectedFailure,
    steps: run.steps,
    oracles: run.oracles,
    artifacts: run.artifacts,
    fingerprint: fingerprints[0] ?? null,
    fingerprints,
    knownBeads: fingerprints.filter((f) => known.has(f)).map((f) => `${f}=${known.get(f)}`),
    skippedOracles: run.oracles.filter((o) => o.status === "skipped").map((o) => o.id),
    error: run.error,
    ...(putBacks.length ? { putBackFailures: [...putBacks] } : {}),
    ms: run.ms,
  };
}

/** The statuses that fail a run (`known` and `flake` do not; nor does a `pending` the run may leave). */
const FAILS_THE_RUN: ReadonlySet<Status> = new Set<Status>(["fail", "harness_error", "env_error", "not_run"]);

/** The run's exit code from its scenario results: 1 when any of them fails the run, else 0. */
export function exitCodeFor(results: readonly Pick<ScenarioResult, "status">[]): 0 | 1 {
  return results.some((r) => FAILS_THE_RUN.has(r.status)) ? 1 : 0;
}
