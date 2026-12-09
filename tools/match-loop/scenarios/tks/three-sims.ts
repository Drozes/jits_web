/**
 * The three-simulator runs (plan 7.5 stage 2, plan 7.9 item 5): TS-01's
 * happy path with every actor on a real UI, one simulator each
 * (`THREE_SIM_CAST`: Blue challenges, Green is challenged, Red timekeeps),
 * on the timekeeper-mode flow of the integration build. No bot plays a
 * role: the athletes' own apps (and the stack's minute cron) tick the queue,
 * and every action is a tap. TS-11 and TS-12 run their checks inside it
 * through the hooks.
 *
 * Cross-screen timing (plan 7.5: each screen within 2 s of the action on
 * another): asserted for the timekeeper's Start (the countdown on both
 * athletes' screens), read at idb's pace, so the bound is 2 s plus one read
 * (0.5 s); then each athlete's GO within 1 s of the server's GO and of the
 * other's.
 */
import type { ScenarioCtx } from "../context";
import { CONSENT_COLUMNS, withAthleteColumns, withFlags, withFriendships } from "../../fixtures/timekeeper";
import { AI_PROCESSING_CONSENT_VERSION } from "@jits/shared/api/moderation";
import { resetFixtures } from "../../fixtures/reset";
import { db } from "../../oracle/db";
import { tkDb } from "../../oracle/tk-db";
import { queryJson } from "../../lib/psql";
import { clearAtLaunch, DevSim } from "../../sim/dev-sim";
import { readySim, type SimDriver } from "../../sim/fleet";
import { TimekeeperRoleScreens } from "../../sim/timekeeper-role-screens";
import { HarnessError, pace, pollUntil } from "../../lib/util";
import { onInterrupt } from "../../lib/cleanup";
import { tkCreationFlags, TK } from "../timekeeper/tk-flows";
import { doneFrame, FILM_ON, filmCardSettled, READY_AT, setPrePicks } from "./ts01-happy-path";
import { matchRules } from "./ts19-own-weight-happy";

/** The cross-screen bound (plan 7.5) plus one idb read of slack. */
export const CROSS_SCREEN_MS = 2_000 + 500;

/** The three apps' first ask: the athletes' finder ticks it, or the stack's minute cron. */
const FIRST_ASK_MS = 75_000;

export interface ThreeRun {
  matchId: string;
  /** Blue, the challenger. */
  ch: SimDriver;
  /** Green, the challenged. */
  cd: SimDriver;
  /** Red, the timekeeper. */
  tk: SimDriver;
  tkUi: TimekeeperRoleScreens;
}

export interface ThreeHooks {
  /** On the face-off, the timekeeper seated, before any athlete taps Ready. */
  beforeReadies?: (r: ThreeRun) => Promise<void>;
  /** The live hook records a result other than a draw and judges it itself (TS-14): the path skips its draw oracles. */
  ownResult?: boolean;
  /** Live, before the end; "stop" when the hook ended the match itself. */
  duringLive?: (r: ThreeRun) => Promise<"stop" | void>;
}

/** Tap `q` on one of the three simulators once its frame holds still, scrolled into view. */
export async function tapOn(d: SimDriver, q: import("../../sim/idb").Query, timeoutMs = 15_000): Promise<void> {
  await d.idb.waitFor(q, timeoutMs);
  const el = (await d.idb.settled(q)) ?? (await d.idb.waitFor(q, timeoutMs));
  await d.idb.tap(d.idb.onScreen(el) ? el : await d.idb.scrollTo(q));
}

/**
 * From the Start tap: when `d` first shows the countdown (its timer element,
 * "Match starts in N", countdown.tsx) and when it reaches GO (the timer
 * says "Go" or is gone), on the host clock, reading as fast as idb allows
 * (REVIEW-H-r9 round 11).
 */
async function countdownAndGo(d: SimDriver, t0: number, timeoutMs: number, timeline: string[]): Promise<{ countdownAt: number | null; goAt: number | null }> {
  let countdownAt: number | null = null;
  let goAt: number | null = null;
  while (Date.now() - t0 < timeoutMs && goAt === null) {
    const els = await d.idb.describe().catch(() => []);
    const at = Date.now();
    const timer = els.find((e) => /^Match starts in \d+$/.test(e.AXLabel ?? ""))?.AXLabel ?? null;
    if (timer && countdownAt === null) countdownAt = at;
    // GO: the timer says "Go", or the countdown it showed is gone (an athlete's live screen has no End;
    // run 175: the timer left both athletes' screens about 3.8 s after the tap of a 3 s countdown).
    // REVIEW-H-r9 round 12 m1: the fallback (the timer gone) counts only when the same read shows the live step.
    const go = els.some((e) => e.AXLabel === "Go") || (countdownAt !== null && timer === null && (await d.ui.currentStep(els)) === "live");
    if (go) goAt = at;
    timeline.push(`${at - t0}:${timer ?? (goAt ? "GO" : "-")}`);
    if (goAt === null) await new Promise((r) => setTimeout(r, 80));
  }
  return { countdownAt, goAt };
}

export async function threeSimPath(ctx: ScenarioCtx, hooks: ThreeHooks = {}): Promise<void> {
  const cast = ctx.requireCast();
  if (ctx.castMode?.kind !== "three") throw new HarnessError("threeSimPath needs --three-sims");
  if (cast.challenger.account !== "blue" || cast.challenged.account !== "green" || cast.timekeeper.account !== "red") throw new HarnessError("threeSimPath is written for THREE_SIM_CAST (Blue, Green, Red)");
  const ch = ctx.sim(cast.challenger.account);
  const cd = ctx.sim(cast.challenged.account);
  const tk = ctx.sim(cast.timekeeper.account);
  const names = ctx.cfg.names;
  const allNames = [names.blue, names.red, names.green];
  const who = (d: SimDriver) => ({ email: ctx.cfg.emails[d.account], displayName: names[d.account] });
  const note = (what: string, payload: unknown) => ctx.trace.note("harness", what, payload);
  const id = (d: SimDriver) => ctx.ids[d.account];
  const name = (x: string) => Object.entries(ctx.ids).find(([, v]) => v === x)?.[0] ?? x.slice(0, 8);

  await ctx.step("reset fixtures", async () => note("reset", await resetFixtures(ctx.ids, {})));
  const clean = async () => {
    for (const d of [ch, cd, tk]) await clearAtLaunch(d.udid, ctx.cfg.bundleId).catch(() => undefined);
    for (const d of [ch, cd, tk]) if (d.account !== "blue") await d.simctl.terminate();
    await resetFixtures(ctx.ids, {}).catch(() => undefined);
  };
  const unhook = onInterrupt("three-sims-clean", clean);
  let matchId: string | null = null;
  try {
    // The flag is held ON for the whole run, from before the launches (each app reads it at launch and on
    // foreground); the timekeeper's consent is not current (Accept and film), the athletes' is (the film card ON).
    // The flag is held ON and the consents set BEFORE the launches (each app reads both at launch and on
    // foreground; run 173: consent seeded after the launch left both film cards in the first-time state).
    // The timekeeper's consent is not current (Accept and film); the athletes' is (the film card ON).
    const ready = async () => {
      for (const d of [ch, cd, tk]) {
        const r = await ctx.step(`${names[d.account]}'s simulator ready on Metro, signed in, simulated camera armed at launch`, () =>
          readySim(d, ctx.cfg, who(d), ctx.password, { devSim: DevSim.cameraReady, allNames }),
        );
        note("sim_ready", { account: d.account, udid: d.udid, ...r });
      }
      await ctx.step("all three apps on the local stack (app:online)", () => ctx.proveOnline([ch.account, cd.account, tk.account]));
    };
    await withFlags(
      tkCreationFlags(false),
      () =>
        withAthleteColumns(
          [id(tk)],
          CONSENT_COLUMNS,
          () =>
            withAthleteColumns(
              [id(ch), id(cd)],
              CONSENT_COLUMNS,
              async () => {
                await ready();
                await withFriendships(
                  [id(ch), id(cd), id(tk)],
                  async () => {
                    matchId = await flow(ctx, ch, cd, tk, hooks, name);
                  },
                  note,
                );
              },
              { ai_processing_consent_at: new Date().toISOString(), ai_processing_consent_version: AI_PROCESSING_CONSENT_VERSION },
              undefined,
              note,
            ),
          { ai_processing_consent_at: null, ai_processing_consent_version: null },
          undefined,
          note,
        ),
      note,
    );
  } finally {
    if (matchId) {
      const row = await tkDb.match(matchId).catch(() => null);
      note("three_sims_end_state", { matchId, status: row?.status ?? null });
    }
    await clean();
    unhook();
  }
}

async function flow(ctx: ScenarioCtx, ch: SimDriver, cd: SimDriver, tk: SimDriver, hooks: ThreeHooks, name: (id: string) => string): Promise<string> {
  const names = ctx.cfg.names;
  const tkUi = new TimekeeperRoleScreens(tk.idb);
  for (const d of [cd, ch]) {
    await ctx.step(`${names[d.account]} goes live on the Arena (UI)`, async () => {
      await d.ui.openArena();
      await d.ui.ensureLive();
    });
  }
  const since = new Date(Date.now() - 2_000).toISOString();
  await ctx.step(`${names[ch.account]} challenges ${names[cd.account]} (UI)`, () => ch.ui.challenge(names[cd.account]));
  const challenge = await pollUntil("the challenge row", () => db.latestChallenge(ctx.ids[ch.account], ctx.ids[cd.account], since).then((r) => r ?? undefined), { timeoutMs: TK.db });
  await ctx.frame("P-TKS-01/1", "three simulators");
  const picks = await setPrePicks(ctx, challenge.id, [ctx.ids[tk.account]], name);
  ctx.eq("db:the-pick-the-challenger-saved", [tk.account], picks.map(name));
  await ctx.step(`${names[cd.account]} sees the prompt`, () => cd.ui.waitPrompt(TK.prompt));
  await ctx.step(`${names[cd.account]} accepts (UI)`, () => cd.ui.acceptPrompt());
  const matchId = await pollUntil("the match the accept created", async () => {
    const rows = await db.matchesForChallenge(challenge.id);
    return rows.length ? rows[0].id : undefined;
  }, { timeoutMs: TK.handshake, intervalMs: 300 });
  const created = await tkDb.match(matchId);
  ctx.eq("db:timekeeper-mode-match", { requires_timekeeper: true, status: "pending" }, { requires_timekeeper: created?.requires_timekeeper ?? null, status: created?.status ?? null });

  // No bot ticks: the athletes' apps (the finder) or the stack's minute cron ask the pick.
  await ctx.step(`${names[tk.account]}'s sheet opens by itself (the apps' tick asks the pick)`, () => tkUi.waitSheet(FIRST_ASK_MS));
  await ctx.frameWhen("P-TKS-02/1", { id: "timekeep-consent" }, 3_000, "three simulators", tk);
  const accepted = await ctx.step(`${names[tk.account]} accepts and films (UI, one tap)`, () => tkUi.accept());
  ctx.eq("ui:accept-reaches-the-face-off", "faceoff", accepted.reached, `consent shown: ${accepted.consent}`);
  const seated = await tkDb.waitMatch(matchId, "seated", (m) => m.timekeeper_id === ctx.ids[tk.account], TK.db).catch(() => tkDb.match(matchId));
  ctx.eq("db:the-timekeeper-seated-by-the-ui", ctx.ids[tk.account], seated?.timekeeper_id ?? null);

  // THREE_SIM_CAST: the challenger is Blue and the challenged Green (literal oracle ids, REVIEW-H-r5 R6-m1).
  await ctx.step("Blue reaches the own-weight face-off (Ready at)", () => ch.idb.waitFor(READY_AT, 45_000));
  ctx.eq("ui:blue-film-card-on-with-no-tap", FILM_ON.label, await filmCardSettled(ch.idb), "simulated camera, consent current");
  await ctx.frameWhen("P-TKS-03/1b", { id: "own-weight-film-first-time" }, 1_000, "three simulators", ch);
  await ctx.step("Green reaches the own-weight face-off (Ready at)", () => cd.idb.waitFor(READY_AT, 45_000));
  ctx.eq("ui:green-film-card-on-with-no-tap", FILM_ON.label, await filmCardSettled(cd.idb), "simulated camera, consent current");
  await ctx.frame("P-TKS-05/1", "three simulators", tk);
  await ctx.frame("P-TKS-03/1", "three simulators", cd);
  const run: ThreeRun = { matchId, ch, cd, tk, tkUi };
  await hooks.beforeReadies?.(run);

  // An athlete a hook already readied (TS-06: Green's "Save and ready") does not tap again.
  for (const d of [ch, cd]) {
    if ((await tkDb.ready(matchId)).includes(ctx.ids[d.account])) continue;
    await ctx.step(`${names[d.account]} taps Ready at (UI)`, () => d.idb.tapQ({ ...READY_AT, enabled: true }, 15_000));
  }
  const ready = await pollUntil("both match_ready rows", async () => {
    const r = await tkDb.ready(matchId);
    return r.length === 2 ? r : undefined;
  }, { timeoutMs: TK.db }).catch(() => tkDb.ready(matchId));
  ctx.eq("db:both-ready-from-the-ui", [ctx.ids[ch.account], ctx.ids[cd.account]].sort(), [...ready].sort());

  await ctx.step(`${names[tk.account]}'s Start enabled`, () => tk.idb.waitFor({ id: "faceoff-start", enabled: true }, TK.start));
  const tapAt = Date.now();
  await ctx.step(`${names[tk.account]} taps Start (UI)`, () => tkUi.startWhenEnabled(5_000));
  const chTimeline: string[] = [];
  const cdTimeline: string[] = [];
  // Plan 7.5's cross-screen bound applies to the screen's reaction: the countdown on both athletes' screens
  // within the bound of the tap; then GO on each within 1 s of the server's GO (started_at + the countdown,
  // on a calibrated clock), and the two GOs within 1 s of each other (REVIEW-H-r9 round 11).
  const [chT, cdT] = await Promise.all([countdownAndGo(ch, tapAt, 25_000, chTimeline), countdownAndGo(cd, tapAt, 25_000, cdTimeline)]);
  ctx.trace.note("harness", "athletes_after_start", { blue: chTimeline, green: cdTimeline });
  const started = await tkDb.match(matchId);
  ctx.eq("db:started-by-the-timekeeper-ui", "in_progress", started?.status ?? null);
  const shown = (t: number | null) => (t === null ? null : t - tapAt);
  ctx.eq("ui:both-athletes-show-the-countdown-within-2s-of-start", true, chT.countdownAt !== null && cdT.countdownAt !== null && shown(chT.countdownAt)! <= CROSS_SCREEN_MS && shown(cdT.countdownAt)! <= CROSS_SCREEN_MS, `ms from the Start tap to "Match starts in N": blue ${shown(chT.countdownAt)}, green ${shown(cdT.countdownAt)} (bound ${CROSS_SCREEN_MS})`);
  const c0 = Date.now();
  const dbNow = Number((await queryJson<{ ms: number }>(`select (extract(epoch from clock_timestamp()) * 1000)::float8 as ms`))[0]?.ms);
  const skew = (c0 + Date.now()) / 2 - dbNow;
  const rules = await matchRules(matchId);
  const countdownS = rules?.countdown_seconds ?? Number((await queryJson<{ s: number }>(`select public._match_countdown_seconds()::int as s`))[0]?.s);
  const serverGo = started?.started_at ? Date.parse(started.started_at) + skew + countdownS * 1000 : null;
  const off = (t: number | null) => (t === null || serverGo === null ? null : Math.round(t - serverGo));
  const note = `server GO = started_at + ${countdownS} s on the host clock (skew ${Math.round(skew)} ms)`;
  ctx.eq("ui:blue-go-within-1s-of-the-server-go", true, off(chT.goAt) !== null && Math.abs(off(chT.goAt)!) <= 1_000, `blue's GO ${off(chT.goAt)} ms from the server GO; ${note}`);
  ctx.eq("ui:green-go-within-1s-of-the-server-go", true, off(cdT.goAt) !== null && Math.abs(off(cdT.goAt)!) <= 1_000, `green's GO ${off(cdT.goAt)} ms from the server GO; ${note}`);
  ctx.eq("ui:the-athletes-go-within-1s-of-each-other", true, chT.goAt !== null && cdT.goAt !== null && Math.abs(chT.goAt - cdT.goAt) <= 1_000, `blue minus green: ${chT.goAt !== null && cdT.goAt !== null ? chT.goAt - cdT.goAt : null} ms`);
  await ctx.step(`${names[tk.account]}'s live screen shows`, () => tkUi.waitLive(20_000));
  await ctx.frame("P-TKS-06/1", "three simulators", tk);
  await ctx.frame("P-TKS-06/7", "three simulators", cd);

  if ((await hooks.duringLive?.(run)) !== "stop") {
    await pace(4_000);
    const holds = await ctx.step(`${names[tk.account]} holds to end (UI)`, () => tkUi.holdToEnd(2));
    ctx.info("ui:end-holds", "Hold to end presses made", holds);
    await ctx.frameWhen("P-TKS-07/1", { id: "result-record" }, 20_000, "three simulators", tk);
    await ctx.step(`${names[tk.account]} records a draw (UI)`, () => tkUi.recordDraw(20_000));
  }
  const done = await tkDb.waitMatch(matchId, "completed", (m) => m.status === "completed", TK.db).catch(() => tkDb.match(matchId));
  if (!hooks.ownResult) ctx.eq("db:result-recorded-by-the-timekeeper-ui", { status: "completed", result: "draw" }, { status: done?.status ?? null, result: done?.result ?? null });
  ctx.eq("db:no-athlete-confirmation", [], (await db.confirmations(matchId)).map((c) => c.athlete_id), "D-8");
  await doneFrame(ctx, tk);
  await ctx.step("Blue reaches the verdict", () => ch.ui.waitStep("summary", TK.handshake));
  if (!hooks.ownResult) ctx.eq("ui:blue-verdict-draw", "DRAW", (await ch.ui.readSummary()).verdict);
  await ctx.step("Green reaches the verdict", () => cd.ui.waitStep("summary", TK.handshake));
  if (!hooks.ownResult) ctx.eq("ui:green-verdict-draw", "DRAW", (await cd.ui.readSummary()).verdict);
  await ctx.step("everyone leaves the match", async () => {
    await tkUi.exitDone();
    await ch.ui.exitSummary();
    await cd.ui.exitSummary();
  });
  await ctx.step("both athletes go offline (UI)", async () => {
    for (const d of [ch, cd]) {
      await d.ui.openArena();
      await d.ui.ensureOffline();
    }
  });
  return matchId;
}
