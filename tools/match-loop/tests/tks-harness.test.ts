/**
 * The harness skeleton of "Timekeeper mode, simplified" (plan 7.5): role
 * rotation, the three-simulator fleet, the dev hooks' harness side, the
 * build markers of the new slices and migrations, and the TS stubs.
 * Pure tests, no simulator. Run by `npm run match-loop:test` through the
 * import at the top of `tests/timekeeper.test.ts` until the root script
 * lists this file (a request in tks-handoff/SLICE-H.md).
 */
import { judgeTapTake } from "../scenarios/tks/ts11-pause";
import { flagClosedAtSql, mergeRestore } from "../fixtures/timekeeper";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { isAppCall, kongContainer, rpcCalls, rpcStatuses } from "../lib/kong";
import { liveGoAt, ownWeightNext } from "../bot/match-side";
import { resolve } from "node:path";
import { applyDevSimConfig, DEV_SIM_OFF } from "../../../apps/mobile/lib/dev/dev-control-protocol";
import { castFor, castRunsFor, castTag, parseSimRole, roleOf, SIM_ROLES, singleSimCast, THREE_SIM_CAST, uiAccounts } from "../scenarios/roles";
import { checkDevSimConfig, DevSim, devSimDefaultsArgv } from "../sim/dev-sim";
import { SKIP_THE_RELEASE } from "../scenarios/tks/ts27-camera-denied";
import { checklistFrames, frameFileName, frameIndex, isChecklistFrame } from "../lib/frames";
import { jsLocationOf, metroPortProblem, openInAlertCancel, parseSimsEnv, simsFrom } from "../sim/fleet";
import { BE_MIGRATION_VERSIONS, quotesId, readAppSources, tksSlicesIn, FOUNDATION_MARKER, TKS_SLICE_MARKER_IDS } from "../scenarios/tks/needs";
import { droppedRoleResult, exitCodeFor, negativeControlVerdict, notRunReason, notRunResult } from "../lib/results";
import { pendingReason, type MobileSlice } from "../scenarios/timekeeper/integration";
import type { Need } from "../scenarios/context";
import { TKS_SCENARIOS, TKS_STUBS } from "../scenarios/tks";
import { SCENARIOS, scenariosForTier } from "../scenarios";
import { HarnessError, EnvError } from "../lib/util";
import { Idb, matches, type AXElement } from "../sim/idb";
import { TK_ROLE_UI } from "../sim/timekeeper-role-screens";

const el = (p: Partial<AXElement>): AXElement => ({ AXLabel: null, AXUniqueId: null, AXValue: null, type: "Button", frame: { x: 0, y: 0, width: 10, height: 10 }, ...p });

// --- roles ----------------------------------------------------------------------

test("single-simulator casts: Blue plays the asked role, the bots the other two, each account once", () => {
  for (const role of SIM_ROLES) {
    const cast = singleSimCast(role);
    assert.equal(cast[role].account, "blue");
    assert.deepEqual(uiAccounts(cast), ["blue"]);
    assert.deepEqual(new Set(SIM_ROLES.map((r) => cast[r].account)).size, 3, `${role}: three distinct accounts`);
    assert.equal(roleOf(cast, "blue"), role);
  }
  // Blue the athlete: Red is the other athlete, Green the timekeeper (the shipped scenarios' cast).
  assert.equal(singleSimCast("challenger").challenged.account, "red");
  assert.equal(singleSimCast("challenged").challenger.account, "red");
  assert.equal(singleSimCast("challenger").timekeeper.account, "green");
  // Blue the timekeeper: Red challenges Green.
  assert.deepEqual([singleSimCast("timekeeper").challenger.account, singleSimCast("timekeeper").challenged.account], ["red", "green"]);
});

test("the three-simulator cast: every role a UI, Red (camera granted on the iPhone Air) timekeeps", () => {
  assert.deepEqual(uiAccounts(THREE_SIM_CAST), ["blue", "green", "red"]);
  assert.equal(THREE_SIM_CAST.timekeeper.account, "red");
  assert.equal(castFor({ kind: "three" }), THREE_SIM_CAST);
});

test("castRunsFor: one run per asked role the scenario has UI for, none for a legacy scenario under --sim-role", () => {
  const tsAll = { simRoles: [...SIM_ROLES], threeSims: true };
  const tkOnly = { simRoles: ["timekeeper" as const] };
  const legacy = {};
  assert.equal(castRunsFor(legacy, { simRole: null, threeSims: false }), null, "no cast asked: the scenario's own (legacy) cast");
  assert.equal(castRunsFor({ simRoles: [] }, { simRole: null, threeSims: false }), null, "bots only (TS-00, TS-16): runs with no cast");
  assert.deepEqual(castRunsFor(tkOnly, { simRole: null, threeSims: false }), [], "a scenario with roles needs --sim-role");
  assert.deepEqual(castRunsFor({ threeSims: true }, { simRole: null, threeSims: false }), [], "a three-simulator scenario needs --three-sims");
  assert.deepEqual(castRunsFor(legacy, { simRole: "challenger", threeSims: false }), []);
  assert.deepEqual(castRunsFor(tsAll, { simRole: "all", threeSims: false })?.map((m) => castTag("TS-01", m)), ["TS-01@challenger", "TS-01@challenged", "TS-01@timekeeper"]);
  assert.deepEqual(castRunsFor(tkOnly, { simRole: "challenger", threeSims: false }), []);
  assert.deepEqual(castRunsFor(tkOnly, { simRole: "timekeeper", threeSims: false }), [{ kind: "single", role: "timekeeper" }]);
  assert.deepEqual(castRunsFor(tsAll, { simRole: null, threeSims: true }), [{ kind: "three" }]);
  assert.deepEqual(castRunsFor(tkOnly, { simRole: null, threeSims: true }), [], "not a three-simulator scenario");
  assert.equal(castTag("SK1", null), "SK1");
});

test("parseSimRole accepts the three roles and all, refuses anything else", () => {
  for (const r of [...SIM_ROLES, "all"]) assert.equal(parseSimRole(r), r);
  assert.throws(() => parseSimRole("referee"), HarnessError);
});

// --- dev hooks (harness side) -----------------------------------------------------

test("every DevSim builder is a config the app's own parser applies with nothing ignored", () => {
  const configs = [
    DevSim.cameraReady,
    DevSim.cameraNotReady,
    DevSim.cameraSlow(2500),
    DevSim.cameraDenied,
    DevSim.micDenied,
    DevSim.drop("pause_match"),
    DevSim.drop("pause_match_at", true),
    DevSim.delay("start_match", 8000),
    DevSim.delay("start_match", 8000, true),
    DevSim.rpcOff,
    DevSim.reset,
  ];
  for (const c of configs) assert.deepEqual(applyDevSimConfig(DEV_SIM_OFF, c).ignored, [], c);
  assert.deepEqual(checkDevSimConfig(DevSim.cameraReady), { camera: "ready", slowMs: 0, mic: "granted", rpc: null });
  assert.deepEqual(checkDevSimConfig(DevSim.drop("pause_match")).rpc, { name: "pause_match", kind: "drop", delayMs: 0, sticky: false });
  assert.deepEqual(checkDevSimConfig(DevSim.delay("start_match", 8000, true)).rpc, { name: "start_match", kind: "delay", delayMs: 8000, sticky: true });
  assert.equal(checkDevSimConfig(DevSim.cameraSlow(2500)).slowMs, 2500);
});

test("a config the app would partly ignore is refused before it is armed (a typo never arms half a fault)", () => {
  assert.throws(() => checkDevSimConfig("camera=redy"), /would ignore: camera=redy/);
  assert.throws(() => checkDevSimConfig("rpc=pause_match:dorp"), HarnessError);
  assert.throws(() => checkDevSimConfig("camra=ready,mic=granted"), /camra=ready/);
});

test("the launch default is the app's own key on the app's own domain, written and deleted per simulator", () => {
  assert.deepEqual(devSimDefaultsArgv("U1", "com.elorated.mobile", "camera=ready"), ["simctl", "spawn", "U1", "defaults", "write", "com.elorated.mobile", "devSim", "camera=ready"]);
  assert.deepEqual(devSimDefaultsArgv("U1", "com.elorated.mobile", null), ["simctl", "spawn", "U1", "defaults", "delete", "com.elorated.mobile", "devSim"]);
});

// --- fleet ------------------------------------------------------------------------

test("the UDID list: Blue defaults to the legacy udid, two accounts on one simulator are refused", () => {
  assert.deepEqual(simsFrom("B", undefined), { blue: "B" });
  assert.deepEqual(simsFrom("B", { red: "R", green: "G" }), { blue: "B", red: "R", green: "G" });
  assert.deepEqual(simsFrom("B", { blue: "B", red: "R" }), { blue: "B", red: "R" }, "an explicit Blue entry equal to udid is fine");
  assert.throws(() => simsFrom("B", { blue: "B2", red: "R" }), EnvError, "Blue's simulator is always the legacy udid");
  assert.throws(() => simsFrom("B", { red: "B" }), EnvError);
  assert.deepEqual(parseSimsEnv("blue=B, red=R,green=G"), { blue: "B", red: "R", green: "G" });
  assert.throws(() => parseSimsEnv("gold=X"), EnvError);
  assert.throws(() => parseSimsEnv("red="), EnvError);
});

test("the run's Metro URL must be the Metro behind the Metro log", () => {
  assert.equal(metroPortProblem("Starting Metro\nWaiting on http://localhost:8083\n", "http://127.0.0.1:8083"), null);
  assert.match(metroPortProblem("Waiting on http://localhost:8082\n", "http://127.0.0.1:8083") ?? "", /waits on port 8082/);
  assert.equal(metroPortProblem("no port here", "http://127.0.0.1:8083"), null, "a log that names no port cannot tell");
});

test("RCT_jsLocation comes from the run's Metro URL", () => {
  assert.equal(jsLocationOf("http://127.0.0.1:8083"), "127.0.0.1:8083");
  assert.throws(() => jsLocationOf("http://127.0.0.1"), EnvError);
});

test("a SpringBoard Open-in alert is cancelled, never accepted; the app's own screens are left alone", () => {
  const alert = [el({ type: "Alert", AXLabel: "Open in “ELO RATED”?" }), el({ AXLabel: "Cancel" }), el({ AXLabel: "Open" })];
  assert.equal(openInAlertCancel(alert)?.AXLabel, "Cancel");
  assert.equal(openInAlertCancel([el({ AXLabel: "Home" }), el({ AXLabel: "Cancel", AXUniqueId: "faceoff-leave" })]), undefined);
});

// --- build markers ----------------------------------------------------------------

test("a slice is in once a non-definition app source quotes its marker id (comments and the deck modules do not count)", () => {
  assert.equal(quotesId(`const t = C["TKS-029"]({ m });`, "TKS-029"), true);
  assert.equal(quotesId(`// renders "TKS-029" later`, "TKS-029"), false);
  assert.equal(quotesId(`C["TKS-0290"]`, "TKS-029"), false);
  const files = new Map<string, string>([
    [FOUNDATION_MARKER, "export const DEV_SIM_DEFAULTS_KEY = 'devSim';"],
    ["apps/mobile/lib/match-flow/timekeeper-copy-tks.ts", `"TKS-029": (p) => p.m, "TKS-142": 1`],
    ["apps/mobile/components/match-flow/crew/finder.tsx", `C["TKS-029"]`],
  ]);
  assert.deepEqual([...tksSlicesIn(files)].sort(), ["TKS-A", "TKS-F"]);
});

test("on this build the markers read Foundation in, and any slice they read in really renders its marker id", () => {
  const sources = readAppSources();
  const slices = tksSlicesIn(sources);
  assert.ok(slices.has("TKS-F"));
  for (const s of slices) {
    if (s === "TKS-F") continue;
    const id = TKS_SLICE_MARKER_IDS[s];
    assert.ok([...sources.entries()].some(([rel, src]) => !rel.includes("timekeeper-copy") && src.includes(`"${id}"`)), `${s} renders ${id}`);
  }
});

test("notRunReason: a stub never runs, even with every need in; a legacy scenario always runs; a T scenario's text is pendingReason's", () => {
  const all = new Set<Need>(["M2", "M3", "M4", "M5", "M8", "TKS-F", "TKS-A", "BE-M1", "BE-M4"]);
  assert.match(notRunReason({ needs: ["TKS-A", "BE-M4"], stub: true }, all) ?? "", /^pending: stub, not written yet \(every need is in: write it\)$/);
  assert.match(notRunReason({ needs: ["TKS-B", "BE-M3b"], stub: true }, all) ?? "", /^pending: stub, not written yet \(needs TKS-B .*BE-M3b \(migration 20261203100250\)/);
  assert.equal(notRunReason({}, new Set()), null, "a legacy scenario has no needs");
  assert.equal(notRunReason({ needs: ["TKS-A", "BE-M1"] }, all), null);
  assert.match(notRunReason({ needs: ["BE-M9"] }, all) ?? "", /^pending: needs BE-M9 \(migration 20261203100800\)/);
  const shipped = new Set<MobileSlice>(["M2", "M8"]);
  assert.equal(notRunReason({ needs: ["M2", "M3", "M8"] }, shipped), pendingReason(["M2", "M3", "M8"], shipped), "byte for byte, so T fingerprints do not move");
  assert.equal(notRunReason({ needs: ["M2", "M8"] }, shipped), null);
});

test("the migration versions are CONTRACT part 1 section 1.1's, in file order", () => {
  const v = Object.values(BE_MIGRATION_VERSIONS);
  assert.deepEqual([...v].sort(), v);
  assert.equal(BE_MIGRATION_VERSIONS["BE-M1"], "20261203100000");
  assert.equal(BE_MIGRATION_VERSIONS["BE-M3b"], "20261203100250");
  assert.equal(BE_MIGRATION_VERSIONS["BE-M11"], "20261203101000");
});

// --- TS stubs ---------------------------------------------------------------------

test("the TS set is the plan's table: TS-00 to TS-32 and TS-T1, each once", () => {
  const ids = TKS_STUBS.map((s) => s.id);
  const want = [...Array.from({ length: 33 }, (_, i) => `TS-${String(i).padStart(2, "0")}`), "TS-T1"];
  assert.deepEqual([...ids].sort(), [...want].sort());
  assert.equal(new Set(ids).size, ids.length);
});

test("the three-simulator gate set is plan 7.9 item 5's (TS-01, TS-06, TS-11, TS-12, TS-14)", () => {
  assert.deepEqual(TKS_STUBS.filter((s) => s.threeSims).map((s) => s.id), ["TS-01", "TS-06", "TS-11", "TS-12", "TS-14"]);
});

test("the ten negative controls of plan 7.5 each sit on their scenario", () => {
  const nc = (id: string) => TKS_STUBS.find((s) => s.id === id)?.negativeControl ?? "";
  assert.match(nc("TS-02"), /queue lapse advance/);
  assert.match(nc("TS-05"), /seat failure keeps readies/);
  assert.match(nc("TS-10"), /away 30 s no contest/);
  assert.match(nc("TS-11"), /pause refused after time up/);
  assert.match(nc("TS-12"), /flag 2:00 continue/);
  assert.match(nc("TS-15"), /D-10 edit window/);
  assert.match(nc("TS-20"), /two-athlete D-12 blocker/);
  assert.match(nc("TS-24"), /own-weight edit cap/);
  assert.match(nc("TS-25"), /two-athlete flag lapse/);
  assert.match(nc("TS-27"), /camera-denied release/);
});

test("every TS scenario not written yet is a stub (never runs); all are in tier tks only, never in the flag-OFF guard", () => {
  const written = new Set(["TS-00", "TS-01", "TS-02", "TS-03", "TS-05", "TS-06", "TS-07", "TS-09", "TS-10", "TS-11", "TS-12", "TS-13", "TS-14", "TS-15", "TS-16", "TS-18", "TS-19", "TS-20", "TS-21", "TS-22", "TS-24", "TS-25", "TS-26", "TS-27", "TS-28", "TS-29", "TS-30", "TS-31", "TS-32"]);
  for (const s of TKS_SCENARIOS) {
    assert.equal(s.stub === true, !written.has(s.id), s.id);
    assert.equal(s.tier, "tks", s.id);
    const row = TKS_STUBS.find((x) => x.id === s.id)!;
    assert.deepEqual(s.needs, row.needs, `${s.id} keeps its table needs`);
  }
  const all = scenariosForTier("all").map((s) => s.id);
  assert.ok(!all.some((id) => id.startsWith("TS-") || id.startsWith("SK")), "--tier all is core plus extended only");
  assert.deepEqual(scenariosForTier("tks").map((s) => s.id).sort(), TKS_STUBS.map((s) => s.id).sort());
  assert.ok(SCENARIOS.some((s) => s.id === "TS-01"));
});

// --- the simulator as the timekeeper --------------------------------------------------

test("the simulated preview is read by its text (its container testID is not in idb's tree)", () => {
  const src = readFileSync(resolve(__dirname, "../../../apps/mobile/components/match-flow/camera-overlay.tsx"), "utf8");
  assert.match(src, /SIMULATED CAMERA: /, "the overlay draws the text the harness reads");
  assert.equal(matches(el({ type: "StaticText", AXLabel: "SIMULATED CAMERA: READY" }), TK_ROLE_UI.simulatedPreview), true);
  assert.equal(matches(el({ type: "StaticText", AXLabel: "SIMULATED CAMERA: NOT READY" }), TK_ROLE_UI.simulatedPreview), true);
  assert.equal(matches(el({ type: "StaticText", AXLabel: "CAMERA STOPPED" }), TK_ROLE_UI.simulatedPreview), false);
});

test("every timekeeper control the simulator taps is a shipped testID", () => {
  const files = ["crew/timekeep-sheet.tsx", "faceoff/faceoff-timekeeper.tsx", "live/hold-to-end-button.tsx", "live/pause-button.tsx", "steps/result-form.tsx", "steps/result-edit-entry.tsx", "steps/timekeeper-done.tsx"].map((f) =>
    readFileSync(resolve(__dirname, "../../../apps/mobile/components/match-flow", f), "utf8"),
  );
  files.push(readFileSync(resolve(__dirname, "../../../apps/mobile/components/moderation/ai-consent-sheet.tsx"), "utf8"));
  const all = files.join("\n");
  for (const [k, q] of Object.entries(TK_ROLE_UI)) {
    if (!("id" in q) || !q.id) continue;
    assert.ok(all.includes(`"${q.id}"`), `${k}: testID ${q.id} is drawn by the app`);
  }
});

test("TS-00 makes every call raw through the bot's own PostgREST client and proves steps with the database or another actor's view", () => {
  const src = readFileSync(resolve(__dirname, "../scenarios/tks/ts00-bot-protocol.ts"), "utf8");
  assert.doesNotMatch(src, /from "@jits\/shared\/api\/timekeeper"/, "no wrapper mapping between the server and the oracle");
  // Every db: oracle reads postgres (queryJson / tkDb / db), never a bot reply variable.
  const dbOracles = [...src.matchAll(/ctx\.eq\("db:[^"]+",[^;]*;/g)].map((m) => m[0]);
  assert.ok(dbOracles.length >= 12, `db oracles: ${dbOracles.length}`);
  for (const o of dbOracles) assert.doesNotMatch(o, /\.code\b|\.data\b/, `a db: oracle reads a bot reply: ${o.slice(0, 80)}`);
  // The bots send the new client's capabilities.
  assert.match(src, /V2_CAPS = \["timekeeper_v1", "timekeeper_v2", "own_weight_v1"\]/);
});

test("every negative control names, as data, the oracle that must go red first and the env: precondition that proves the setting (REVIEW-H-r1 M4)", () => {
  const withControl = TKS_STUBS.filter((s) => s.negativeControl);
  assert.equal(withControl.length, 11, "the ten controls of plan 7.5 (the queue advance on TS-02 and TS-03)");
  for (const s of withControl) {
    assert.ok(s.control, `${s.id} has its control as data`);
    assert.match(s.control!.mustFail, /^(db|server|ui):/, s.id);
    assert.match(s.control!.settingActive, /^env:/, s.id);
  }
});

test("negativeControlVerdict: only a plain fail whose FIRST red is the named oracle, with the setting proven, passes", () => {
  const o = (id: string, status: "pass" | "fail" | "skipped") => ({ id, ok: status !== "fail", status, expected: null, actual: null });
  const control = { mustFail: "db:readies-survive-the-seat-failure", settingActive: "env:unseat-clears-readies" };
  const good = { status: "fail" as const, oracles: [o("env:unseat-clears-readies", "pass"), o("db:seated", "pass"), o("db:readies-survive-the-seat-failure", "fail"), o("ui:later", "fail")] };
  assert.equal(negativeControlVerdict(good, control).passed, true);
  assert.equal(negativeControlVerdict({ ...good, status: "env_error" }, control).passed, false, "an environment error is a failed control");
  assert.equal(negativeControlVerdict({ ...good, status: "harness_error" }, control).passed, false, "a harness error is a failed control");
  assert.equal(negativeControlVerdict({ status: "fail", oracles: [o("env:unseat-clears-readies", "pass"), o("ui:setup-step", "fail"), o("db:readies-survive-the-seat-failure", "fail")] }, control).passed, false, "red first for another reason");
  assert.equal(negativeControlVerdict({ status: "fail", oracles: [o("env:unseat-clears-readies", "fail"), o("db:readies-survive-the-seat-failure", "fail")] }, control).passed, false, "the setting not proven");
  assert.equal(negativeControlVerdict({ status: "pass", oracles: [o("env:unseat-clears-readies", "pass")] }, control).passed, false, "green is a failed control");
});

test("a scenario the cast does not cover is recorded not_run and fails the run; bots-only scenarios run once under --sim-role all (REVIEW-H-r1 M3)", () => {
  const r = notRunResult({ id: "TS-29", title: "t" }, "it has no UI for --sim-role challenger");
  assert.equal(r.status, "not_run");
  assert.equal(exitCodeFor([r]), 1);
  assert.equal(castRunsFor({ simRoles: [] }, { simRole: "all", threeSims: false }), null, "TS-00 and TS-16 run once with no cast");
  assert.deepEqual(castRunsFor({ simRoles: [] }, { simRole: "challenger", threeSims: false }), [], "and are recorded not_run under one role");
  assert.match(readFileSync(resolve(__dirname, "../run.ts"), "utf8"), /const res = notRunResult\(s, why\);[^]*?results\.push\(res\);/);
});

// --- the two-athlete bot's own-weight mode (TS-19 to TS-22) ----------------------------

test("ownWeightNext: follow a started match, start once both ready rows exist, re-ready only when asked and my row was cleared", () => {
  const v = (readyIds: string[], status = "pending", startedAt: string | null = null) => ({ status, startedAt, readyIds });
  const on = { autoStart: true, tapped: false };
  assert.equal(ownWeightNext(v(["me", "opp"]), "me", "opp", on), "start");
  assert.equal(ownWeightNext(v(["me"]), "me", "opp", on), "wait", "the opponent's row is missing");
  assert.equal(ownWeightNext(v(["me", "opp"]), "me", "opp", { autoStart: false, tapped: false }), "wait", "a held start (TS-20)");
  assert.equal(ownWeightNext(v([], "in_progress", "2026-12-08T00:00:00Z"), "me", "opp", on), "follow");
  assert.equal(ownWeightNext(v(["opp"]), "me", "opp", { autoStart: true, tapped: true }), "reready", "an edit cleared my row (D-12)");
  assert.equal(ownWeightNext(v(["opp"]), "me", "opp", on), "wait", "never re-ready unasked");
});

test("liveGoAt takes the own-weight countdown's length (10 s when a phone films), 3 s by default", () => {
  const t0 = Date.parse("2026-12-08T00:00:00Z");
  assert.equal(liveGoAt(new Date(t0).toISOString(), t0), t0 + 3_000);
  assert.equal(liveGoAt(new Date(t0).toISOString(), t0, 10_000), t0 + 10_000);
});

test("the own-weight ready sends the opponent's RAW rated weight from the state (PM-TKS-38), never a label", () => {
  const bot = readFileSync(resolve(__dirname, "../bot/match-side.ts"), "utf8");
  assert.match(bot, /const seen = ratedWeightOf\(state, this\.opponentId\);[^]*?markReady\(this\.client, this\.matchId, seen\)/);
});

test("every written scenario with a negative control records the oracle its control names", () => {
  for (const s of TKS_STUBS.filter((x) => x.control)) {
    const w = TKS_SCENARIOS.find((x) => x.id === s.id)!;
    if (w.stub) continue;
    // The scenario sources (never the stub table) must record the named oracle.
    const sources = readdirSync(resolve(__dirname, "../scenarios/tks"))
      .filter((f) => f.endsWith(".ts") && f !== "stubs.ts" && f !== "index.ts")
      .map((f) => readFileSync(resolve(__dirname, "../scenarios/tks", f), "utf8"));
    assert.ok(sources.some((t) => t.includes(`"${s.control!.mustFail}"`)), `${s.id} records ${s.control!.mustFail}`);
    // REVIEW-H-r3 MJ4: the scenario records its env: precondition, through recordControlSetting, before its other oracles.
    const own = sources.find((t) => t.includes(`TKS_STUBS.find((s) => s.id === "${s.id}")`)) ?? sources.find((t) => t.includes("queuedHappyPath") && t.includes("recordControlSetting(ctx, row)"));
    assert.ok(own && /recordControlSetting\(ctx, (stub|row)\)/.test(own), `${s.id} records ${s.control!.settingActive} through recordControlSetting`);
  }
});

// --- the tap guard (PM-TKS-87) -----------------------------------------------------------

/** An Idb whose screens are scripted and whose presses are recorded (no simulator). */
class ScriptedIdb extends Idb {
  readonly presses: string[] = [];
  constructor(private readonly screens: AXElement[][]) {
    super("udid", "python");
  }
  override async describe(): Promise<AXElement[]> {
    return this.screens.length > 1 ? this.screens.shift()! : this.screens[0];
  }
  override async tapXY(x: number, y: number): Promise<void> {
    this.presses.push(`${Math.round(x)},${Math.round(y)}`);
  }
}

test("the tap guard closes a LogBox toast by its close control before the press, records it, and refuses a covered point", async () => {
  const ready: AXElement = { type: "Button", AXLabel: "Ready at 170.0 lbs", AXUniqueId: "ready-button", frame: { x: 16, y: 790, width: 370, height: 60 } } as AXElement;
  const toast: AXElement = { type: "Button", AXLabel: "! Open debugger to view warnings.", frame: { x: 10, y: 780, width: 382, height: 48 } } as AXElement;
  // The toast over Ready, then gone after the guard closes it.
  const idb = new ScriptedIdb([[ready, toast], [ready]]);
  const events: string[] = [];
  idb.onGuard = (e) => events.push(e);
  await idb.tap(ready);
  assert.deepEqual(events, ["logbox_dismissed"]);
  assert.equal(idb.presses.length, 2, "the close glyph, then the target");
  assert.equal(idb.presses[0], `${Math.round(toast.frame.x + toast.frame.width - 24)},${Math.round(toast.frame.y + toast.frame.height / 2)}`, "the toast's close control, never its body");
  assert.equal(idb.presses[1], "201,820");
  // The toast stays: the press fails loudly and nothing lands on the app.
  const stuck = new ScriptedIdb([[ready, toast]]);
  await assert.rejects(stuck.tap(ready), /is covered by/);
  assert.equal(stuck.presses.length, 1, "only the close attempt, never the covered press");
  // A clean screen: one describe, the press, no event.
  const clean = new ScriptedIdb([[ready]]);
  const none: string[] = [];
  clean.onGuard = (e) => none.push(e);
  await clean.tap(ready);
  assert.deepEqual([clean.presses, none], [["201,820"], []]);
});

test("REVIEW-H-r3 m10: the pure bot helpers' surviving mutants are killed", () => {
  const v = (status: string, startedAt: string | null, readyIds: string[] = []) => ({ status, startedAt, readyIds });
  const on = { autoStart: true, tapped: false };
  assert.equal(ownWeightNext(v("in_progress", null), "me", "opp", on), "wait", "in progress with no start time is not followed");
  assert.equal(ownWeightNext(v("completed", "2026-12-08T00:00:00Z"), "me", "opp", on), "wait", "a completed match is not followed");
  assert.equal(ownWeightNext(v("cancelled", "2026-12-08T00:00:00Z", ["me", "opp"]), "me", "opp", on), "start", "only in_progress is followed (the caller exits on cancelled first)");
  const t0 = Date.parse("2026-12-08T00:00:00Z");
  assert.equal(liveGoAt(new Date(t0).toISOString(), t0 + 5_000), t0 + 3_000, "a late-mounted bot goes at the SERVER's GO, never later");
  assert.equal(liveGoAt(new Date(t0).toISOString(), t0 + 5_000, 10_000), t0 + 10_000);
});

test("the tap guard refuses an off-screen point, a target that went, and a LogBox error toast; Minimize is exempt only on the inspector", async () => {
  const appEl: AXElement = { type: "Application", AXLabel: "ELO RATED", frame: { x: 0, y: 0, width: 402, height: 874 } } as AXElement;
  const keep: AXElement = { type: "Button", AXLabel: "My weight is right: 170.0 lbs", AXUniqueId: "weight-flag-keep", frame: { x: 16, y: 940, width: 370, height: 48 } } as AXElement;
  const off = new ScriptedIdb([[appEl, keep]]);
  await assert.rejects(off.tap(keep), /off screen/);
  assert.equal(off.presses.length, 0);
  const gone = new ScriptedIdb([[appEl]]);
  const ready: AXElement = { type: "Button", AXLabel: "Ready at 170.0 lbs", AXUniqueId: "ready-button", frame: { x: 16, y: 790, width: 370, height: 60 } } as AXElement;
  await assert.rejects(gone.tap(ready), /is gone/);
  // The target moved between the caller's read and the press: pressed where it is now.
  const moved: AXElement = { ...ready, frame: { x: 16, y: 700, width: 370, height: 60 } } as AXElement;
  const m = new ScriptedIdb([[appEl, moved]]);
  await m.tap(ready);
  assert.deepEqual(m.presses, ["201,730"]);
  const errorToast: AXElement = { type: "Button", AXLabel: "! Error: something broke", frame: { x: 10, y: 790, width: 382, height: 48 } } as AXElement;
  const covered = new ScriptedIdb([[appEl, ready, errorToast]]);
  await assert.rejects(covered.tap(ready), /covered by ! Error/);
  // A "Minimize" button that is not LogBox's is guarded like any other control.
  const mini: AXElement = { type: "Button", AXLabel: "Minimize", frame: { x: 16, y: 940, width: 100, height: 40 } } as AXElement;
  await assert.rejects(new ScriptedIdb([[appEl, mini]]).tap(mini), /off screen/);
});

test("recordControlSetting: info on a normal stack, a hard pass when this control is armed, a hard fail for another control", async () => {
  const { recordControlSetting } = await import("../scenarios/tks/controls");
  void recordControlSetting;
  const verdict = negativeControlVerdict(
    { status: "fail", oracles: [{ id: "env:reweigh-keeps-readies", ok: true, status: "pass", expected: null, actual: null }, { id: "db:the-edit-cleared-both-readies", ok: false, status: "fail", expected: [], actual: ["x"] }] },
    { mustFail: "db:the-edit-cleared-both-readies", settingActive: "env:reweigh-keeps-readies" },
  );
  assert.equal(verdict.passed, true, "TS-20's control passes when its direct effect is the first red (REVIEW-H-r3 MJ4)");
  const stub = TKS_STUBS.find((x) => x.id === "TS-20")!;
  assert.deepEqual(stub.control, { mustFail: "db:the-edit-cleared-both-readies", settingActive: "env:reweigh-keeps-readies" });
});

test("the gateway log is parsed per RPC and status (REVIEW-H-r3 MJ1, MJ3, m1)", () => {
  const log = [
    '172.18.0.1 - - [09/Dec/2026:03:47:15 +0000] "POST /rest/v1/rpc/mark_match_ready HTTP/1.1" 200 812 "-" "node"',
    '172.18.0.1 - - [09/Dec/2026:03:47:16 +0000] "POST /rest/v1/rpc/start_match HTTP/1.1" 400 120 "-" "okhttp"',
    '172.18.0.1 - - [09/Dec/2026:03:47:17 +0000] "POST /rest/v1/rpc/start_match HTTP/1.1" 200 90 "-" "okhttp"',
    '172.18.0.1 - - [09/Dec/2026:03:47:18 +0000] "POST /rest/v1/rpc/start_match_from_challenge HTTP/1.1" 200 90 "-" "okhttp"',
  ].join("\n");
  assert.deepEqual(rpcStatuses(log, "start_match"), [400, 200], "start_match_from_challenge is another RPC");
  assert.deepEqual(rpcStatuses(log, "check_opponent_weight"), []);
  assert.equal(kongContainer({ realtimeContainer: "supabase_realtime_jr_be_tks_integ" }), "supabase_kong_jr_be_tks_integ");
  const app = rpcCalls(log.replace(/okhttp/g, "ELORATED/1 CFNetwork/3860.400.51 Darwin/24.6.0"), "start_match").filter(isAppCall);
  assert.deepEqual(app.map((c) => c.status), [400, 200], "the app's calls by user agent");
  assert.deepEqual(rpcCalls(log, "mark_match_ready").filter(isAppCall), [], "a bot (node) is never the app");
});

test("--negative-control: judged per scenario by its stub's control, the armed control must be its own; a normal run refuses an armed stack", async () => {
  const { controlOutcome } = await import("../scenarios/tks/controls");
  const o = (id: string, status: "pass" | "fail") => ({ id, ok: status === "pass", status, expected: null, actual: null });
  const r = (id: string, status: "fail" | "pass", oracles: ReturnType<typeof o>[]) => ({ id, title: "", status, attempts: 1, steps: [], oracles, artifacts: {}, fingerprint: null, fingerprints: [], knownBeads: [], skippedOracles: [], ms: 0 });
  const good = r("TS-20@challenger", "fail", [o("env:reweigh-keeps-readies", "pass"), o("db:the-edit-cleared-both-readies", "fail")]);
  assert.equal(controlOutcome(good as never, "env:reweigh-keeps-readies").passed, true);
  assert.match(controlOutcome(good as never, "env:edit-cap-check-removed").why, /the armed control is/);
  assert.equal(controlOutcome(r("TS-20@challenger", "pass", [o("env:reweigh-keeps-readies", "pass")]) as never, "env:reweigh-keeps-readies").passed, false, "green under its control is a failed control");
  assert.match(controlOutcome(r("TS-19@challenger", "fail", []) as never, "env:reweigh-keeps-readies").why, /no negative control/);
  const src = readFileSync(resolve(__dirname, "../run.ts"), "utf8");
  assert.match(src, /if \(!args\.negativeControl && armed\) throw new EnvError/);
  assert.match(src, /if \(args\.negativeControl && !armed\) throw new EnvError/);
});

test("bootedUdids reads simctl's booted list; the gateway windows cut at the marker line", async () => {
  const { bootedUdids } = await import("../sim/sims-config");
  const { afterMarker } = await import("../lib/kong");
  assert.deepEqual(bootedUdids(JSON.stringify({ devices: { "iOS-26": [{ udid: "A", state: "Booted" }, { udid: "B", state: "Shutdown" }] } })), ["A"]);
  assert.deepEqual(bootedUdids("not json"), []);
  const log = 'x "GET /rest/v1/feature_flags?key=eq.tks_window_1 HTTP/1.1" 200\ny "POST /rest/v1/rpc/start_match HTTP/1.1" 200 1 "-" "ELORATED/1"\n';
  assert.equal(afterMarker(log, "tks_window_1"), 'y "POST /rest/v1/rpc/start_match HTTP/1.1" 200 1 "-" "ELORATED/1"\n');
  assert.equal(afterMarker(log, "tks_window_2"), null, "a missing marker is refused by the callers");
});

/**
 * REVIEW-H-r5 R5-M1: under its control a scenario must go red FIRST on its
 * named oracle. A source-order check, per controlled scenario: every oracle
 * the scenario's own file records before the named one (in source order,
 * which the files keep equal to the run order: helpers above their callers)
 * must be listed here as one the broken rule cannot affect, with the reason.
 * An oracle added before the named one fails this test until it is judged.
 * The runners' oracles before a hook (TS-01's path) are the shipped flow's
 * and none depends on a control's rule (they are listed in SLICE-H).
 */
const UNAFFECTED_BEFORE_MUSTFAIL: Record<string, Record<string, string>> = {
  "TS-02": {
    "db:the-accept-the-simulator-made-created-the-match": "the handshake, before any ask",
    "db:the-pick-the-simulator-saved": "the picks, before any ask",
    "env:timekeeper-mode-match": "the match's mode",
    "db:the-first-pick-is-asked-first": "the seeded first ask still goes out under env:queue-advance-disabled (BE-A's fix: only declined and no_answer stop)",
    "bot:gold-declined": "the decline itself is accepted; only the advance after it is stopped",
  },
  "TS-03": {
    "db:the-accept-the-simulator-made-created-the-match": "the handshake, before any ask",
    "db:the-pick-the-simulator-saved": "the picks, before any ask",
    "env:timekeeper-mode-match": "the match's mode",
    "db:the-first-pick-is-asked-first": "the seeded first ask still goes out (BE-A's fix)",
    "bot:gold-declined": "not recorded on the lapse path (shared source with TS-02)",
    "db:decline-advances-to-the-next-name": "the decline branch of the same if, not run on the lapse path",
  },
  "TS-05": {
    "bot:red-picks-green-then-gold": "the picks, before any seat",
    "bot:green-released-camera-denied": "the release call itself is accepted; the control changes what it does to the readies",
    "env:both-ready-before-the-seat-fails": "the readies are made before any seat fails",
    "bot:red-ready": "Red's ready, before any seat fails",
  },
  "TS-10": { "db:the-simulator-reported-backgrounded": "the app's own beat, before the limit runs" },
  "TS-11": {
    "db:a-synced-pause-red-made": "a pause before full time, three simulators (the control accepts only taps AT or after full time)",
    "ui:both-athletes-see-the-pause-within-2s": "the athletes' screens on a pause before full time (three simulators)",
    "env:still-in-progress-at-the-tap": "the precondition of the tap, not the pause rule",
    "db:a-synced-pause-the-simulator-made": "a pause before full time (the control accepts only taps AT or after full time)",
    "db:the-resume-the-simulator-made": "a resume",
    "db:a-dropped-pause-never-reached-the-server": "the interceptor's drop",
    "ui:the-pause-toggle-rolls-back": "the app's rollback",
    "logs:interceptor-dropped-pause_match_at": "the interceptor's log",
    "db:a-delayed-pause-lands": "a pause before full time",
    "db:the-delayed-pause-takes-the-tap-time": "a pause before full time",
    "ui:blue-sees-the-pause-within-2s": "a pause before full time (athlete roles)",
  },
  "TS-12": {
    "bot:flagged": "the flag opens before the decision time can lapse",
    "ui:tks-211-under-start-during-the-hold": "the hold line, before the decision time",
    "bot:kept": "the answer, before the decision time",
    "db:blue-flagged-red": "the flag opens before the decision time can lapse",
    "bot:red-kept": "the answer, before the decision time",
    "ui:blue-sees-the-decision-card-while-the-flag-waits": "the card shows once the answer is in, before the decision time can lapse",
    "db:blue-flagged-green": "the flag opens before the decision time can lapse (three simulators)",
    "db:green-kept-from-the-ui": "the answer, before the decision time (three simulators)",
  },
  "TS-20": {
    "bot:red-ready": "Red's ready, before the edit",
    "env:both-ready-before-the-edit": "both readies, before the edit",
    "logs:blue-start-held-by-the-interceptor": "the interceptor, not the server",
    "bot:red-edit-ok": "the edit itself succeeds whatever the readies rule",
  },
  "TS-24": {
    "bot:red-ready-": "Red's readies",
    "env:both-ready-": "both readies",
    "bot:edit-while-not-ready-accepted": "an edit under the cap",
    "bot:first-edit-after-ready-accepted": "an edit under the cap",
    "db:first-edit-cleared-both-readies": "D-12, not the cap",
    "bot:second-edit-after-ready-accepted": "an edit under the cap",
    "db:second-edit-cleared-both-readies": "D-12, not the cap",
  },
  "TS-25": { "db:blue-flagged-red": "the flag is opened before its answer time can lapse" },
  "TS-27": { "env:simulator-seated-before-the-denied-camera": "the seat comes before the release" },
};

/** Controls whose rule also blocks a step before the named oracle: listed for BE-A, never silently passed. */
const BLOCKED_CONTROLS: Record<string, string> = {};

/**
 * REVIEW-H-r5 R6-m1: the oracles the RUNNERS record before a scenario's hook
 * (TS-01's path, the own-weight frame). They are the shipped flow up to the
 * hook: the seat, the readies, the start, the record, the handshake. Each is
 * judged once here against every control whose scenario runs through it.
 */
const RUNNER_PRE_HOOK_UNAFFECTED: Record<string, string> = {
  "env:timekeeper-role-on": "TS-18's flag-on precondition (only when the caller holds the flag on; never under a control)",
  "env:simulator-seated-before-the-denied-camera": "the seat, before the camera's release (TS-27's runner)",
  "env:simulator-seated-before-leaving": "the seat, before the Leave (TS-05's timekeeper role)",
  "db:the-pick-the-challenger-saved": "the pre-pick, before the match exists (three simulators)",
  "db:timekeeper-mode-match": "the match's mode (three simulators)",
  "db:the-timekeeper-seated-by-the-ui": "the seat (three simulators)",
  "ui:blue-film-card-on-with-no-tap": "the film card (three simulators)",
  "ui:green-film-card-on-with-no-tap": "the film card (three simulators)",
  "db:both-ready-from-the-ui": "the readies, before any flag or pause (three simulators)",
  "db:started-by-the-timekeeper-ui": "the start, before any pause (three simulators)",
  "ui:both-athletes-show-the-countdown-within-2s-of-start": "the start's cross-screen time, before any pause (three simulators)",
  "ui:blue-go-within-1s-of-the-server-go": "the start's GO, before any pause (three simulators)",
  "ui:green-go-within-1s-of-the-server-go": "the start's GO, before any pause (three simulators)",
  "ui:the-athletes-go-within-1s-of-each-other": "the start's GO, before any pause (three simulators)",
  "db:simulator-seated-as-timekeeper": "the seat (no control touches the seat itself)",
  "db:the-pick-is-the-seat": "the seat",
  "env:timekeeper-mode-match": "the match's mode",
  "ui:accept-and-film-when-consent-is-not-current": "the asked person's sheet",
  "ui:accept-reaches-the-face-off": "the accept",
  "ui:simulated-camera-ready": "the dev camera",
  "db:started-by-simulator": "the start (TS-10's away limit and TS-11's full time apply after it)",
  "db:result-recorded-by-simulator": "the record (TS-15's edit window applies after it)",
  "db:no-athlete-confirmation": "D-8",
  "db:the-accept-the-simulator-made-created-the-match": "the handshake",
  "db:the-pick-the-simulator-saved": "the picks",
  "db:the-ready-the-simulator-made": "Blue's ready (no hook-based control touches a ready)",
  "ui:crew-marks-the-first-pick-no-answer": "only with a queue plan (TS-02, TS-03: their named oracle comes first)",
  "ui:crew-marks-the-first-pick-said-no": "only with a queue plan (as above)",
  "ui:film-card-on-with-no-tap": "the film card",
  "ui:no-weight-check-plate": "the face-off's controls",
  "ui:verdict-draw": "the verdict before the edit (TS-15's edit window applies after it)",
  "bot:match_started-broadcast-received": "the handshake's broadcast",
  "env:timekeeper-role-off": "the flag",
};

/** Which runner hook each hook-based controlled scenario uses (its runner file and the call). */
const HOOKS_OF: Record<string, { file: string; calls: string[] }[]> = {
  "TS-10": [{ file: "ts01-happy-path.ts", calls: ["hooks.duringLiveAsTimekeeper?.(", "hooks.duringLiveAsAthlete?.("] }],
  "TS-11": [
    { file: "ts01-happy-path.ts", calls: ["hooks.duringLiveAsTimekeeper?.(", "hooks.duringLiveAsAthlete?.("] },
    { file: "three-sims.ts", calls: ["hooks.duringLive?.("] },
  ],
  "TS-12": [
    { file: "ts01-happy-path.ts", calls: ["hooks.beforeReadiesAsTimekeeper?.(", "hooks.beforeReadyAsAthlete?.("] },
    { file: "three-sims.ts", calls: ["hooks.beforeReadies?.("] },
  ],
  "TS-15": [{ file: "ts01-happy-path.ts", calls: ["hooks.afterRecordAsTimekeeper?.(", "hooks.afterVerdictAsAthlete?.("] }],
  "TS-05": [{ file: "ts27-camera-denied.ts", calls: ["await body({ gold, mid, tkId"] }],
  "TS-27": [{ file: "ts27-camera-denied.ts", calls: ["await body({ gold, mid, tkId"] }],
  "TS-20": [{ file: "ts19-own-weight-happy.ts", calls: ["await body(side, matchId, red, gateway)"] }],
  "TS-24": [{ file: "ts19-own-weight-happy.ts", calls: ["await body(side, matchId, red, gateway)"] }],
  "TS-25": [{ file: "ts19-own-weight-happy.ts", calls: ["await body(side, matchId, red, gateway)"] }],
};

test("REVIEW-H-r5 R5-M1 and R6-m1: in every controlled scenario the named oracle is the first possible red under its control (literal ids, callers and runners included)", () => {
  const dir = resolve(__dirname, "../scenarios/tks");
  const names = readdirSync(dir).filter((f) => f.endsWith(".ts") && f !== "stubs.ts" && f !== "index.ts");
  const text = new Map(names.map((f) => [f, readFileSync(resolve(dir, f), "utf8")]));
  // Every oracle id is a literal or a template at its call site (controls.ts records the stub's own env: id).
  for (const [f, t] of text) {
    if (f === "controls.ts") continue;
    const bad = [...t.matchAll(/ctx\.(?:eq|expect|oracle)\(\s*([^"`\s])/g)].map((m) => m[0]);
    assert.deepEqual(bad, [], `${f}: an oracle id that is not a literal cannot be ordered`);
  }
  const sourceOf = (id: string) =>
    id === "TS-02" || id === "TS-03" ? "ts01-happy-path.ts" : names.find((f) => text.get(f)!.includes(`TKS_STUBS.find((s) => s.id === "${id}")`))!;
  const idRe = /ctx\.(?:eq|expect|oracle)\(\s*[`"]([a-z]+:[^`"$]*)/g;
  const oracleIds = (t: string) => [...t.matchAll(idRe)].map((m) => m[1]);
  const enclosingStart = (t: string, at: number) => {
    let best = 0;
    for (const m of t.slice(0, at).matchAll(/(?:export )?async function \w+\(|async \(\{[^)]*\}\) =>|async run\(ctx\)/g)) best = m.index!;
    return best;
  };
  for (const s of TKS_STUBS.filter((x) => x.control)) {
    const w = TKS_SCENARIOS.find((x) => x.id === s.id)!;
    if (w.stub || BLOCKED_CONTROLS[s.id]) continue;
    const file = sourceOf(s.id);
    const src = text.get(file)!;
    const at = src.indexOf(`"${s.control!.mustFail}"`);
    assert.ok(at >= 0, `${s.id}'s source ${file} records ${s.control!.mustFail}`);
    // Before it in the file, from the start of the function that holds it...
    const fnStart = enclosingStart(src, at);
    const before = new Set(oracleIds(src.slice(fnStart, at)));
    // ...and, for a helper, in every caller before the call (run order, not source order).
    const helper = /async function (\w+)\(/.exec(src.slice(fnStart, fnStart + 200))?.[1];
    if (helper) {
      // The FIRST call of the helper in each caller is the one that can record the named oracle first.
      const def = fnStart + src.slice(fnStart).indexOf(`${helper}(`);
      const seenCallers = new Set<number>();
      for (const m of src.matchAll(new RegExp(`\\b${helper}\\(`, "g"))) {
        if (m.index! === def) continue;
        const caller = enclosingStart(src, m.index!);
        if (seenCallers.has(caller)) continue;
        seenCallers.add(caller);
        for (const id of oracleIds(src.slice(caller, m.index!))) before.add(id);
      }
    }
    const allowed = UNAFFECTED_BEFORE_MUSTFAIL[s.id] ?? {};
    assert.deepEqual([...before].filter((id) => !(id in allowed)).sort(), [], `${s.id}: oracles that run before ${s.control!.mustFail} and that its control could turn red`);
    // The runner's oracles before the scenario's hook.
    for (const hooks of HOOKS_OF[s.id] ?? []) {
      const runner = readFileSync(resolve(dir, hooks.file), "utf8");
      for (const call of hooks.calls) {
        const c = runner.indexOf(call);
        assert.ok(c >= 0, `${hooks.file} still calls ${call}`);
        const pre = oracleIds(runner.slice(enclosingStart(runner, c), c));
        assert.deepEqual(pre.filter((id) => !(id in RUNNER_PRE_HOOK_UNAFFECTED)).sort(), [], `${s.id}: the runner's oracles before ${call} (${hooks.file}) must be judged`);
      }
    }
  }
  assert.deepEqual(Object.keys(BLOCKED_CONTROLS), [], "no control is blocked (BE-A made env:queue-advance-disabled cause-specific)");
});

test("REVIEW-H-r5 n-3, m-4, m-5: the T tier is retired (not_run), Edit result is required on normal runs, the booted-simulator check covers every TS run", () => {
  for (const s of SCENARIOS.filter((x) => x.tier === "timekeeper")) assert.ok(s.retired, `${s.id} is retired`);
  const run = readFileSync(resolve(__dirname, "../run.ts"), "utf8");
  assert.match(run, /if \(s\.retired\) \{[^]*?results\.push\(notRunResult\(s, `retired: \$\{s\.retired\}`\)\);/);
  assert.match(run, /const wantsGateway = args\.tier === "tks" \|\| \(args\.only \?\? \[\]\)\.some\(\(id\) => id\.startsWith\("TS-"\)\);/);
  const screens = readFileSync(resolve(__dirname, "../sim/timekeeper-role-screens.ts"), "utf8");
  assert.match(screens, /else await this\.idb\.waitFor\(TK_ROLE_UI\.editOpen, timeoutMs\);/);
});

test("TS-27's control: the launch config denies the camera and drops EVERY release_timekeeper_seat call (no token the app ignores)", () => {
  const c = checkDevSimConfig(SKIP_THE_RELEASE);
  assert.equal(c.camera, "denied");
  assert.deepEqual(c.rpc, { name: "release_timekeeper_seat", kind: "drop", delayMs: 0, sticky: true });
  // The exact RPC name the shared wrapper calls (the interceptor matches names exactly).
  assert.match(readFileSync(resolve(__dirname, "../../../packages/shared/src/api/timekeeper.ts"), "utf8"), /supabase\.rpc\("release_timekeeper_seat"/);
});

test("the screenshot pass: the checklist holds VISUAL-CONFORMANCE.md's 72 frames, names stay unique, and the index lists every frame and any stray id", () => {
  // 71 checklist lines; P-TKS-02's "2c and 2d" line is two frames here.
  const all = checklistFrames();
  assert.equal(all.length, 72);
  assert.equal(new Set(all).size, 72);
  assert.ok(isChecklistFrame("P-TKS-03/1") && isChecklistFrame("P-TKS-07/8b"));
  assert.ok(!isChecklistFrame("P-TKS-03/9") && !isChecklistFrame("P-TKS-09/1") && !isChecklistFrame("P-TKS-03"));
  const saved = [
    { frame: "P-TKS-03/1", path: "/x/a.png", scenario: "TS-19@challenger" },
    { frame: "P-TKS-03/1", path: "/x/b.png", note: "flag link", scenario: "TS-25@challenged" },
    { frame: "P-TKS-03/99", path: "/x/c.png", scenario: "TS-28@challenger" },
  ];
  assert.equal(frameFileName(saved[0]), "P-TKS-03-1--TS-19@challenger.png");
  assert.equal(frameFileName(saved[1]), "P-TKS-03-1-flag_link--TS-25@challenged.png");
  const idx = frameIndex(saved, { runId: "R", device: "iPhone SE (3rd generation)", gitSha: "abc", stack: "integ" });
  assert.match(idx, /\| P-TKS-03\/1 \| One tap Ready \| `P-TKS-03-1--TS-19@challenger.png`<br>`P-TKS-03-1-flag_link--TS-25@challenged.png` \|/);
  assert.match(idx, /\| P-TKS-08\/8 \| Settings, TIMEKEEPING section \| not reached in this run \|/);
  assert.match(idx, /1 of 72 checklist frames captured\./);
  assert.match(idx, /outside the checklist[\s\S]*P-TKS-03\/99/);
});

test("every ctx.frame id a scenario saves is a checklist frame (a literal, so a typo fails here, not in the evidence)", () => {
  const dir = resolve(__dirname, "../scenarios");
  const ids: string[] = [];
  for (const f of readdirSync(dir, { recursive: true, encoding: "utf8" })) {
    if (!f.endsWith(".ts")) continue;
    const src = readFileSync(resolve(dir, f), "utf8");
    for (const m of src.matchAll(/ctx\.frame(?:When|After)?\(\s*([^,)]+)/g)) {
      const lit = /^"([^"]+)"$/.exec(m[1].trim());
      assert.ok(lit, `${f}: ctx.frame's id must be a string literal (${m[1].trim()})`);
      ids.push(lit[1]);
    }
  }
  for (const id of ids) assert.ok(isChecklistFrame(id), `${id} is not a VISUAL-CONFORMANCE.md checklist frame`);
  // REVIEW-H-r5 R7-m2: the pass saves frames at all (not a vacuous subset).
  assert.ok(new Set(ids).size >= 30, `the scenarios name ${new Set(ids).size} distinct frames`);
});

test("REVIEW-H-r5 R7-m1: a control with mustPass passes only when its break was shown to take effect", () => {
  const control = { mustFail: "db:x", settingActive: "env:y", mustPass: ["logs:drop"] };
  const o = (id: string, status: "pass" | "fail" | "info") => ({ id, status }) as never;
  const base = { status: "fail" as const, oracles: [o("env:y", "pass"), o("db:x", "fail")] };
  assert.match(negativeControlVerdict(base, control).why, /not shown to take effect \(logs:drop missing\)/);
  assert.equal(negativeControlVerdict({ ...base, oracles: [...base.oracles, o("logs:drop", "fail")] }, control).passed, false);
  assert.equal(negativeControlVerdict({ ...base, oracles: [...base.oracles, o("logs:drop", "info")] }, control).passed, false, "info is not proof");
  assert.equal(negativeControlVerdict({ ...base, oracles: [...base.oracles, o("logs:drop", "pass")] }, control).passed, true);
  const ts27 = TKS_STUBS.find((s) => s.id === "TS-27")!.control!;
  assert.deepEqual(ts27.mustPass, ["logs:interceptor-dropped-release_timekeeper_seat"]);
});

test("REVIEW-H-r8 m3: the aged flags are recorded first and put back by match and flagger (the restore record keeps the original closed_at)", () => {
  const f1 = { matchId: "m1", flaggerId: "b", closedAt: "2026-12-09 05:00:00+00" };
  const rec = mergeRestore(null, { weightFlags: [f1] });
  const again = mergeRestore(rec, { weightFlags: [{ ...f1, closedAt: "2026-12-01 05:00:00+00" }, { matchId: "m2", flaggerId: "b", closedAt: "2026-12-08 01:00:00+00" }] });
  assert.deepEqual(again.weightFlags, [f1, { matchId: "m2", flaggerId: "b", closedAt: "2026-12-08 01:00:00+00" }], "an existing entry keeps its original value");
  assert.equal(flagClosedAtSql([f1]), "update public.match_weight_flags set closed_at = '2026-12-09 05:00:00+00' where match_id = 'm1' and flagger_id = 'b';");
});

test("REVIEW-H-r10 m1: a delayed-pause take is retaken only when the slow tap makes it inconclusive; a proven miss fails at once", () => {
  const quick = { issuedAt: 10_000, doneAt: 10_200 };
  const slow = { issuedAt: 10_000, doneAt: 10_900 };
  assert.equal(judgeTapTake(10_100, quick), "at_tap");
  assert.equal(judgeTapTake(12_100, quick), "missed", "the held call's arrival (2 s after the tap)");
  assert.equal(judgeTapTake(10_500, slow), "inconclusive", "inside the slow tap's window: cannot tell");
  assert.equal(judgeTapTake(12_200, slow), "missed", "later than the tap's end + 1 s: a miss even with a slow tap");
  assert.equal(judgeTapTake(8_500, slow), "missed", "earlier than the tap's start - 1 s");
  assert.equal(judgeTapTake(null, quick), "missed", "no pause at all");
  assert.equal(judgeTapTake(10_100, null), "inconclusive", "no tap record: nothing measured");
});

test("REVIEW-H-r13 m1: TS-07, TS-09 and TS-13 keep the stub's roles and declare each dropped one with a reason citing its coverage", () => {
  const by = (id: string) => TKS_SCENARIOS.find((s) => s.id === id)!;
  for (const [id, dropped] of [["TS-07", ["challenger", "challenged"]], ["TS-09", ["timekeeper"]], ["TS-13", ["timekeeper"]]] as const) {
    const s = by(id);
    assert.deepEqual([...(s.simRoles ?? [])].sort(), [...(TKS_STUBS.find((x) => x.id === id)!.simRoles ?? [])].sort(), `${id} keeps the stub's roles`);
    for (const r of dropped) assert.match(s.notRunRoles?.[r] ?? "", /TS-\d\d/, `${id}@${r} cites where it is proven`);
  }
  const run = readFileSync(resolve(__dirname, "../run.ts"), "utf8");
  assert.match(run, /const dropped = mode && mode\.kind === "single" \? s\.notRunRoles\?\.\[mode\.role\] : undefined;[^]*?const res = droppedRoleResult\(\{ \.\.\.s, id \}, dropped, args\.simRole \?\? "all"\);[^]*?results\.push\(res\);/);
});

test("REVIEW-H-r13 round 14: a declared dropped role is not_applicable under --sim-role all (not failing, listed), not_run when asked by name, and an undeclared missing role stays failing not_run", () => {
  const s = { id: "TS-09@timekeeper", title: "t" };
  const all = droppedRoleResult(s, "the seat states are drawn on the athletes' plates (TS-01@timekeeper)", "all");
  assert.equal(all.status, "not_applicable");
  assert.match(all.error ?? "", /PM-TKS-102/);
  assert.equal(exitCodeFor([all, { status: "pass" }]), 0, "--sim-role all is not failed by a declared dropped role");
  const named = droppedRoleResult(s, "reason", "timekeeper");
  assert.equal(named.status, "not_run");
  assert.equal(exitCodeFor([named]), 1, "asking for the dropped role by name fails");
  const undeclared = notRunResult({ id: "TS-29", title: "t" }, "it has no UI for --sim-role challenger");
  assert.equal(exitCodeFor([undeclared]), 1, "an undeclared missing role still fails");
  assert.deepEqual(castRunsFor({ simRoles: ["timekeeper"] }, { simRole: "challenger", threeSims: false }), [], "an undeclared missing role yields no run (recorded not_run by the runner)");
});
