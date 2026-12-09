/**
 * Everything a scenario gets: config, ids, drivers, the bot factory, and the
 * bookkeeping (steps, oracles, artifacts) that becomes result.json.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { AthleteIds, Config } from "../config";
import { Trace } from "../bot/trace";
import { MobileOpponent, TIMEKEEPER_CAP, type AccountKey, type ClientOptions, type Identity } from "../bot/opponent";
import { MatchSide, type Fidelity, type Timing } from "../bot/match-side";
import { TimekeeperBot, TkAthleteSide } from "../bot/timekeeper";
import type { MobileSlice } from "./timekeeper/integration";
import type { BeMigration, TksSlice } from "./tks/needs";
import type { Idb, Query } from "../sim/idb";
import { summarise } from "../sim/idb";
import type { Simctl } from "../sim/simctl";
import type { Screens } from "../sim/screens";
import type { SimDriver } from "../sim/fleet";
import type { Cast, CastAccount, CastMode, SimRole } from "./roles";
import { proveAppOnline } from "../bot/app-on-local";
import { ensureFourthAccount } from "../fixtures/timekeeper";
import { MetroLog } from "../oracle/logs";
import { redactJson } from "../lib/redact";
import { ExpectationTimeout, HarnessError, log } from "../lib/util";

/**
 * `timekeeper`: the shipped timekeeper-mode scenarios T0 to T18 (TEST-PLAN
 * 4.2); `tks`: the "Timekeeper mode, simplified" set TS-00 to TS-32 (plan
 * 7.5, stubs until their slices land); `skeleton`: the harness skeleton's
 * own proofs (SK1, SK3). None of the three is part of the flag-OFF guard.
 */
export type Tier = "core" | "extended" | "timekeeper" | "tks" | "skeleton";

/** What a scenario needs from the build or the stack before it can run. */
export type Need = MobileSlice | TksSlice | BeMigration;

export interface Scenario {
  id: string;
  tier: Tier;
  title: string;
  /**
   * Slices (the shipped M2 to M10, this build's TKS-F to TKS-E) and this
   * build's migrations (BE-M1 to BE-M11) the scenario needs. Until every
   * one is in the build or on the stack (`scenarios/timekeeper/integration.ts`,
   * `scenarios/tks/needs.ts`) the runner records the scenario as `pending`
   * with the reason, without running it.
   */
  needs?: Need[];
  /** Roles the simulator can play in it (`--sim-role`); absent: a legacy scenario with its own cast (Blue an athlete). */
  simRoles?: SimRole[];
  /** It runs with all three actors on real UIs (`--three-sims`). */
  threeSims?: boolean;
  /** A stub (TS set): registered with its id and needs, never run (always `pending`). */
  stub?: boolean;
  /** The plan's negative control for it (7.5), for the record. */
  negativeControl?: string;
  /** Retired (REVIEW-H-r5 n-3): never run; recorded `not_run` with this reason, so its red is never read as a regression. */
  retired?: string;
  /**
   * REVIEW-H-r13 m1: roles of the stub this scenario does not play, each with the one-line reason citing
   * where that role's behaviour is proven (PM-TKS-102); `not_applicable` under `--sim-role all` (listed,
   * not failing), `not_run` (failing) when that role is asked for by name.
   */
  notRunRoles?: Partial<Record<"challenger" | "challenged" | "timekeeper", string>>;
  /** Default status when the scenario fails on a documented hypothesis. */
  expectedFailure?: string;
  /** Broadcast sends are EXPECTED to fail (E8 outage): record, do not fail. */
  allowFailedSends?: boolean;
  run: (ctx: ScenarioCtx) => Promise<void>;
}

export interface StepRecord {
  name: string;
  ok: boolean;
  ms: number;
  error?: string;
  screenshot?: string;
}

export interface OracleRecord {
  id: string;
  /** False only for a real failure; a skipped oracle is ok but not a pass. */
  ok: boolean;
  /** `info`: a measurement recorded for the evidence, checking no bound (neither a pass nor a fail). */
  status: "pass" | "fail" | "skipped" | "info";
  expected: unknown;
  actual: unknown;
  note?: string;
}

export interface RunOptions {
  fidelity: Fidelity;
  timing: Timing;
  /** `--frames`: `ctx.frame()` saves a named board-frame screenshot (the screenshot pass, plan 7.7). */
  frames?: boolean;
}

/** One board-frame screenshot a scenario saved under `--frames` (collected by `collect-frames.ts`). */
export interface FrameShot {
  /** The board frame, `P-TKS-0x/<frame>` as VISUAL-CONFORMANCE.md's checklist names it. */
  frame: string;
  path: string;
  /** What the screen shows beyond the frame id (the variant), if anything. */
  note?: string;
}

/** Another simulator to save a frame from (three-simulator runs); Blue's by default. */
export interface FrameSource {
  account: string;
  idb: Idb;
  simctl: { screenshot(path: string): Promise<void> };
}

export class ScenarioCtx {
  readonly steps: StepRecord[] = [];
  readonly oracles: OracleRecord[] = [];
  readonly artifacts: Record<string, string> = {};
  readonly trace: Trace;
  private readonly bots: MobileOpponent[] = [];
  private readonly sides: MatchSide[] = [];
  private readonly timekeepers: TimekeeperBot[] = [];
  private readonly tkSides: TkAthleteSide[] = [];
  /** The fourth account's athlete id, once a timekeeper scenario provisioned it (`ensureFourthAccount`). */
  fourthId: string | null = null;
  private shot = 0;
  readonly metroStart: number;
  readonly startedAt = new Date().toISOString();
  readonly opts: RunOptions;

  /** The cast of this run (`--sim-role`, `--three-sims`); null for a legacy run. */
  readonly cast: Cast | null;
  readonly castMode: CastMode | null;
  /** The simulator of each UI account in the cast (Blue's is the run's own `idb`). */
  private readonly fleet: ReadonlyMap<CastAccount, SimDriver>;

  constructor(
    readonly cfg: Config,
    readonly ids: AthleteIds,
    readonly dir: string,
    readonly idb: Idb,
    readonly simctl: Simctl,
    readonly ui: Screens,
    readonly metro: MetroLog,
    opts: RunOptions,
    readonly password: string,
    roles: { cast: Cast; mode: CastMode; fleet: ReadonlyMap<CastAccount, SimDriver> } | null = null,
  ) {
    // Per-scenario copy: a scenario may switch itself to fast timing.
    this.opts = { ...opts };
    mkdirSync(dir, { recursive: true });
    this.trace = new Trace(join(dir, "trace.jsonl"));
    this.artifacts.trace = join(dir, "trace.jsonl");
    this.metroStart = metro.offset();
    this.cast = roles?.cast ?? null;
    this.castMode = roles?.mode ?? null;
    this.fleet = roles?.fleet ?? new Map();
    // The tap guard's dismissals go into this scenario's trace (PM-TKS-87) and are counted for
    // result.json; each one marks where to look for a debugger launch (REVIEW-H-r3 m5).
    for (const d of [idb, ...[...this.fleet.values()].map((f) => f.idb)]) {
      d.onGuard = (event, payload) => {
        this.trace.note("idb", event, payload);
        if (event === "logbox_dismissed") {
          this.guardDismissals++;
          this.dismissalOffsets.push(this.metro.offset());
        }
      };
    }
  }

  /** LogBox overlays the tap guard closed in this scenario (written to result.json). */
  guardDismissals = 0;
  private readonly dismissalOffsets: number[] = [];

  /**
   * After the scenario (REVIEW-H-r3 m5): a dismissal whose press hit the
   * toast's BODY opens the debugger, which Metro logs as "Launching
   * DevTools" right after it. Any such line within the Metro output that
   * follows a dismissal fails the run as an environment fault.
   */
  checkLogBoxDismissals(): void {
    for (const at of this.dismissalOffsets) {
      const after = this.metro.slice(at).slice(0, 4_000);
      if (/Launching DevTools|open-debugger/.test(after)) {
        this.oracle("env:logbox-close-hit-the-body", false, "the toast's close control", "a DevTools launch followed a dismissal");
        return;
      }
    }
  }

  /** The cast; a scenario that has roles runs only under `--sim-role` or `--three-sims`. */
  requireCast(): Cast {
    if (!this.cast) throw new HarnessError("this scenario needs a cast: run it with --sim-role or --three-sims");
    return this.cast;
  }

  /** The simulator an account plays through in this run. */
  sim(account: CastAccount): SimDriver {
    const d = this.fleet.get(account);
    if (!d) throw new HarnessError(`${account} is not on a simulator in this run (cast: ${JSON.stringify(this.cast)})`);
    return d;
  }

  /**
   * Each account's app is signed in and on the LOCAL realtime (`app:online`),
   * seen by a Demo Gold bot (provisioned if missing): never an account a
   * simulator plays, so a bot's own presence cannot stand in for an app.
   */
  async proveOnline(accounts: readonly CastAccount[]): Promise<string[]> {
    this.fourthId ??= await ensureFourthAccount(this.cfg, this.password);
    const gold = this.identity("gold");
    const out: string[] = [];
    for (const a of accounts) out.push(await proveAppOnline(this.cfg, this.ids, this.password, a, 20_000, gold));
    return out;
  }

  identity(key: AccountKey): Identity {
    const id = key === "gold" ? this.fourthId : this.ids[key];
    if (!id) throw new Error("the fourth account is not provisioned in this scenario (ensureFourthAccount first)");
    return { id, email: this.cfg.emails[key], displayName: this.cfg.names[key], key };
  }

  /**
   * A signed-in bot whose realtime listeners have joined. Closed by
   * `dispose`. No capability header unless `opts` asks for one, so every
   * flag-OFF scenario's bot is the shipped client.
   */
  async bot(key: Exclude<AccountKey, "blue"> = "red", opts: ClientOptions = {}): Promise<MobileOpponent> {
    const b = new MobileOpponent(this.cfg, this.identity(key), this.trace, this.password, opts);
    this.bots.push(b);
    await b.signIn();
    await b.ready();
    return b;
  }

  /** A timekeeper-capable bot that listens for timekeeper requests (`bot/timekeeper.ts`). */
  async timekeeperBot(key: "green" | "gold"): Promise<TimekeeperBot> {
    const b = await this.bot(key, { capabilities: [TIMEKEEPER_CAP] });
    const tk = new TimekeeperBot(this.cfg, b, this.trace);
    this.timekeepers.push(tk);
    await tk.listen();
    return tk;
  }

  /** The other athlete's (a bot's) side of a timekeeper-mode match. */
  tkAthleteSide(bot: MobileOpponent, matchId: string, opponentId: string, viewer: "challenger" | "opponent"): TkAthleteSide {
    const side = new TkAthleteSide(bot.client, this.trace, matchId, bot.me.id, opponentId, viewer, `bot:${bot.me.key}`);
    this.tkSides.push(side);
    side.start();
    return side;
  }

  async matchSide(bot: MobileOpponent, matchId: string, opponentId = this.ids.blue): Promise<MatchSide> {
    const side = new MatchSide(this.cfg, bot.client, this.trace, matchId, bot.me.id, opponentId, this.opts, `bot:${bot.me.key}`);
    this.sides.push(side);
    await side.start();
    return side;
  }

  /** The board frames saved under `--frames` (empty otherwise). */
  readonly frames: FrameShot[] = [];

  /**
   * Under `--frames`, save the screen as board frame `frame` (`P-TKS-03/1`);
   * a no-op otherwise, so normal runs keep their timing. Never fails the
   * scenario: a frame that could not be saved is simply not in the set.
   */
  async frame(frame: string, note?: string, on?: FrameSource): Promise<void> {
    if (!this.opts.frames) return;
    const path = join(this.dir, `FRAME-${frame.replace(/[^a-z0-9-]+/gi, "_")}${note ? `-${note.replace(/[^a-z0-9-]+/gi, "_")}` : ""}${on ? `-${on.account}` : ""}.png`);
    try {
      await (on?.simctl ?? this.simctl).screenshot(path);
      this.frames.push({ frame, path, ...(note ? { note } : {}) });
      this.trace.note("harness", "frame", { frame, note: note ?? null });
    } catch {
      // not in the set
    }
  }

  /**
   * Under `--frames`: wait (up to `timeoutMs`) for `q` on Blue's screen, then
   * save frame `frame`; a no-op otherwise (normal runs neither wait nor
   * screenshot). A frame whose state never shows is not saved.
   */
  async frameWhen(frame: string, q: Query, timeoutMs = 15_000, note?: string, on?: FrameSource): Promise<void> {
    if (!this.opts.frames) return;
    const seen = await (on?.idb ?? this.idb).waitFor(q, timeoutMs).then(() => true, () => false);
    if (seen) await this.frame(frame, note, on);
    else this.trace.note("harness", "frame_not_reached", { frame, query: q });
  }

  /** Under `--frames`: let the screen settle `ms`, then save frame `frame` (for a state no listed element marks); a no-op otherwise. */
  async frameAfter(frame: string, ms: number, note?: string): Promise<void> {
    if (!this.opts.frames) return;
    await new Promise((r) => setTimeout(r, ms));
    await this.frame(frame, note);
  }

  /** Screenshot into the scenario folder; returns the path. */
  async screenshot(label: string): Promise<string | undefined> {
    const path = join(this.dir, `${String(++this.shot).padStart(2, "0")}-${label.replace(/[^a-z0-9-]+/gi, "_")}.png`);
    try {
      await this.simctl.screenshot(path);
      return path;
    } catch {
      return undefined;
    }
  }

  /** Run a named step; screenshot after it (pass or fail). */
  async step<T>(name: string, fn: () => Promise<T>): Promise<T> {
    const t0 = Date.now();
    log(`  - ${name}`);
    try {
      const v = await fn();
      this.steps.push({ name, ok: true, ms: Date.now() - t0, screenshot: await this.screenshot(name) });
      return v;
    } catch (e) {
      const err = e instanceof Error ? e.message : String(e);
      const screenshot = await this.screenshot(`FAIL-${name}`);
      this.steps.push({ name, ok: false, ms: Date.now() - t0, error: err, screenshot });
      if (e instanceof ExpectationTimeout) {
        const screen = await this.idb.describe().then(summarise).catch(() => []);
        this.oracle(`ui:${name}`, false, e.what, { lastSeen: e.lastSeen, screen });
      }
      throw e;
    }
  }

  /** Record an oracle. Returns `ok` so callers can branch. */
  oracle(id: string, ok: boolean, expected: unknown, actual: unknown, note?: string): boolean {
    this.oracles.push({ id, ok, status: ok ? "pass" : "fail", expected, actual, note });
    log(`    ${ok ? "ok  " : "FAIL"} ${id}${ok ? "" : ` expected=${JSON.stringify(expected)} actual=${JSON.stringify(actual)}`}`);
    return ok;
  }

  /** A measurement for the evidence (REVIEW-H-r1 m1): checks no bound, so it is neither a pass nor a fail. */
  info(id: string, what: string, actual: unknown, note?: string): void {
    this.oracles.push({ id, ok: true, status: "info", expected: what, actual, note });
    log(`    INFO ${id} ${JSON.stringify(actual)}`);
  }

  /** An oracle that could not be evaluated. Does not fail the scenario, is not a pass. */
  skip(id: string, reason: string): void {
    this.oracles.push({ id, ok: true, status: "skipped", expected: null, actual: null, note: reason });
    log(`    SKIP ${id}: ${reason}`);
  }

  /** Deep-equality oracle. */
  eq(id: string, expected: unknown, actual: unknown, note?: string): boolean {
    return this.oracle(id, JSON.stringify(expected) === JSON.stringify(actual), expected, actual, note);
  }

  /** Oracle that awaits a probe; a timeout becomes a failed oracle, not a crash. */
  async expect(id: string, expected: unknown, probe: () => Promise<unknown>): Promise<boolean> {
    try {
      const actual = await probe();
      return this.eq(id, expected, actual);
    } catch (e) {
      if (e instanceof ExpectationTimeout) {
        return this.oracle(id, false, expected, { timeout: e.what, lastSeen: e.lastSeen });
      }
      throw e;
    }
  }

  writeJson(name: string, value: unknown): string {
    const path = join(this.dir, name);
    writeFileSync(path, redactJson(value, 2));
    this.artifacts[name.replace(/\.json$/, "")] = path;
    return path;
  }

  async dispose(): Promise<void> {
    for (const t of this.timekeepers) await t.close().catch(() => undefined);
    for (const s of this.tkSides) await s.close().catch(() => undefined);
    for (const s of this.sides) await s.close().catch(() => undefined);
    for (const b of this.bots) await b.close().catch(() => undefined);
  }
}
