import type { Scenario, ScenarioCtx } from "../context";
import { CONSENT_COLUMNS, withAthleteColumns, withFlags, withFriendships } from "../../fixtures/timekeeper";
import { resetFixtures } from "../../fixtures/reset";
import { db } from "../../oracle/db";
import { tkDb } from "../../oracle/tk-db";
import { clearAtLaunch, DevSim } from "../../sim/dev-sim";
import { readySim, type SimDriver } from "../../sim/fleet";
import { TimekeeperRoleScreens } from "../../sim/timekeeper-role-screens";
import { TimekeeperScreens } from "../../sim/timekeeper-screens";
import type { WizardStep } from "../../sim/screens";
import { pace, pollUntil } from "../../lib/util";
import { onInterrupt } from "../../lib/cleanup";
import { tkCreationFlags, TK } from "../timekeeper/tk-flows";

/**
 * SK3 (harness skeleton proof, plan 7.5 stage 2): one smoke run of the
 * SHIPPED timekeeper flow with all three actors on real UIs, one simulator
 * each (`THREE_SIM_CAST`: Blue challenges, Green is challenged, Red
 * timekeeps with the simulated camera armed at launch). No bot plays any
 * role; the bots only observe presence.
 *
 * What it proves about the skeleton: three simulators on one Metro, each
 * signed in to its own account without a deep link, driven in one run; and
 * the cross-screen timing the three-simulator gate needs (each screen
 * within 2 s of the action elsewhere, plan 7.5): recorded here for Start
 * (the athletes' live screens) as an informational oracle, not yet a gate.
 *
 * On Foundation the athletes follow the new routing: seated means `ready`
 * (the shipped ready phase as the stub), and a recorded result means the
 * verdict (`summary`), with no athlete confirm (D-8). Retired by the
 * three-simulator runs of TS-01, TS-06, TS-11, TS-12 and TS-14.
 */
const scenario: Scenario = {
  id: "SK3",
  tier: "skeleton",
  title: "Skeleton: three simulators (Blue challenges, Green is challenged, Red timekeeps) through the shipped timekeeper flow",
  needs: ["M2", "M3", "M4", "M5", "M8"],
  threeSims: true,
  async run(ctx) {
    const cast = ctx.requireCast();
    const ch = ctx.sim(cast.challenger.account);
    const cd = ctx.sim(cast.challenged.account);
    const tk = ctx.sim(cast.timekeeper.account);
    const note = (what: string, payload: unknown) => ctx.trace.note("harness", what, payload);
    const names = ctx.cfg.names;
    const allNames = [names.blue, names.red, names.green];
    const who = (d: SimDriver) => ({ email: ctx.cfg.emails[d.account], displayName: names[d.account] });

    await ctx.step("reset fixtures", async () => note("reset", await resetFixtures(ctx.ids, {})));
    // Everything after the first launch is inside the try, so the cleanup always runs.
    const unhook = onInterrupt("sk3-clean-simulators", () => cleanUp(ctx, [ch, cd, tk], tk));
    try {
      for (const d of [ch, cd, tk]) {
        const arm = d === tk ? DevSim.cameraReady : null;
        const r = await ctx.step(`${d.account}'s simulator ready on Metro, signed in, ${arm ? "simulated camera armed at launch" : "no dev hook"}`, () =>
          readySim(d, ctx.cfg, who(d), ctx.password, { devSim: arm, allNames }),
        );
        note("sim_ready", { account: d.account, udid: d.udid, ...r });
      }
      await ctx.step("all three apps on the local stack (app:online, watched by Demo Gold)", () => ctx.proveOnline([ch.account, cd.account, tk.account]));
      await ctx.expect("logs:dev-sim-armed-at-launch", true, async () =>
        pollUntil("the timekeeper app's [dev-sim] config line", () => (/\[dev-sim\] config \{"camera":"ready"/.test(ctx.metro.slice(ctx.metroStart)) ? true : undefined), { timeoutMs: 10_000 }),
      );
      await withAthleteColumns(
        [ctx.ids[tk.account]],
        CONSENT_COLUMNS,
        () => withFriendships([ctx.ids.blue, ctx.ids.red, ctx.ids.green], () => flow(ctx, ch, cd, tk), note),
        { ai_processing_consent_at: null, ai_processing_consent_version: null },
        undefined,
        note,
      );
    } finally {
      await cleanUp(ctx, [ch, cd, tk], tk);
      unhook();
    }
  },
};
export default scenario;

/**
 * Leave no simulator dirty for the next run: the timekeeper's launch default
 * cleared, and every app but Blue's (the legacy simulator, which the next
 * scenario normalises) closed, so Red and Green (bot accounts in the legacy
 * tiers) leave `app:online` and their persisted live intent cannot re-assert
 * live; `resetFixtures` clears Red's and Green's `looking_for_ranked` in the
 * database (Blue's simulator is normalised by the next scenario).
 */
async function cleanUp(ctx: ScenarioCtx, drivers: SimDriver[], tk: SimDriver): Promise<void> {
  await clearAtLaunch(tk.udid, ctx.cfg.bundleId).catch(() => undefined);
  for (const d of drivers) if (d.account !== "blue") await d.simctl.terminate();
  await resetFixtures(ctx.ids, {}).catch(() => undefined);
}

async function athleteStep(d: SimDriver): Promise<WizardStep | null> {
  return d.ui.currentStep(await d.idb.describe());
}

async function flow(ctx: ScenarioCtx, ch: SimDriver, cd: SimDriver, tk: SimDriver): Promise<void> {
  const names = ctx.cfg.names;
  const note = (what: string, payload: unknown) => ctx.trace.note("harness", what, payload);
  await ctx.step(`${names[cd.account]} goes live on the Arena (UI)`, async () => {
    await cd.ui.openArena();
    await cd.ui.ensureLive();
  });
  await ctx.step(`${names[ch.account]} goes live on the Arena (UI)`, async () => {
    await ch.ui.openArena();
    await ch.ui.ensureLive();
  });
  const since = new Date(Date.now() - 2_000).toISOString();
  await ctx.step(`${names[ch.account]} challenges ${names[cd.account]} (UI)`, () => ch.ui.challenge(names[cd.account]));
  await ctx.step(`${names[cd.account]} sees the prompt`, () => cd.ui.waitPrompt(TK.prompt));
  const challenge = await pollUntil("the challenge row", () => db.latestChallenge(ctx.ids[ch.account], ctx.ids[cd.account], since).then((r) => r ?? undefined), { timeoutMs: TK.db });
  const matchId = await ctx.step(`${names[cd.account]} accepts (UI; timekeeper_role on for the match's creation only)`, () =>
    withFlags(
      tkCreationFlags(false),
      async () => {
        await cd.ui.acceptPrompt();
        const ms = await pollUntil("the match the accept creates", async () => {
          const rows = await db.matchesForChallenge(challenge.id);
          return rows.length ? rows : undefined;
        }, { timeoutMs: TK.handshake, intervalMs: 300 });
        return ms[0].id;
      },
      note,
    ),
  );
  const created = await tkDb.match(matchId);
  ctx.eq("db:timekeeper-mode-match", { requires_timekeeper: true, status: "pending" }, { requires_timekeeper: created?.requires_timekeeper, status: created?.status });
  await ctx.step("both athletes land on crew", async () => {
    await ch.ui.waitStep("crew", TK.handshake);
    await cd.ui.waitStep("crew", TK.handshake);
  });

  const chTk = new TimekeeperScreens(ch.idb, ch.ui);
  const cdTk = new TimekeeperScreens(cd.idb, cd.ui);
  const tkUi = new TimekeeperRoleScreens(tk.idb);
  await ctx.step(`${names[ch.account]} asks ${names[tk.account]} on the picker (UI)`, () => chTk.ask(names[tk.account]));
  await ctx.step(`${names[tk.account]}'s sheet opens by itself`, () => tkUi.waitSheet(TK.request));
  const accepted = await ctx.step(`${names[tk.account]} accepts and allows filming (UI)`, () => tkUi.accept());
  ctx.eq("ui:timekeeper-accept-one-press", "faceoff", accepted.reached, `consent sheet: ${accepted.consent}`);
  const seated = await tkDb.waitMatch(matchId, "seated", (m) => m.timekeeper_id === ctx.ids[tk.account], TK.db).catch(() => tkDb.match(matchId));
  ctx.eq("db:timekeeper-seated-by-ui", ctx.ids[tk.account], seated?.timekeeper_id ?? null);

  const presses = await ctx.step("both athletes tap ready (UI, the shipped ready phase as Foundation's stub)", async () => {
    const a = await chTk.weighInAndReady(TK.start);
    const b = await cdTk.weighInAndReady(TK.start);
    return { challenger: a.readyPresses, challenged: b.readyPresses };
  });
  ctx.eq("ui:one-ready-press-each", { challenger: 1, challenged: 1 }, presses);
  const ready = await pollUntil("both match_ready rows", async () => {
    const r = await tkDb.ready(matchId);
    return r.length === 2 ? r : undefined;
  }, { timeoutMs: TK.db }).catch(() => tkDb.ready(matchId));
  ctx.eq("db:both-ready-from-the-ui", [ctx.ids[ch.account], ctx.ids[cd.account]].sort(), [...ready].sort());

  await ctx.step(`${names[tk.account]}'s Start enabled`, () => tk.idb.waitFor({ id: "faceoff-start", enabled: true }, TK.start));
  const tapAt = Date.now();
  await ctx.step(`${names[tk.account]} taps Start (UI)`, () => tkUi.startWhenEnabled(5_000));
  const latencies: Record<string, number | null> = {};
  await Promise.all(
    [ch, cd].map(async (d) => {
      const t = await pollUntil(`${d.account} off the face-off`, async () => {
        const s = await athleteStep(d);
        return s === "live" || s === "end" || s === "result" ? Date.now() - tapAt : undefined;
      }, { timeoutMs: 20_000, intervalMs: 150 }).catch(() => null);
      latencies[d.account] = t;
    }),
  );
  ctx.oracle("ui:athletes-live-within-2s-of-start", true, "<= 2000 ms each (plan 7.5 three-simulator oracle; informational in the skeleton)", latencies,
    Object.values(latencies).some((v) => v === null || v > 2_000) ? "above the plan's 2 s: the gate oracle will need a faster read or a lower bound per platform" : undefined);
  ctx.eq("ui:both-athletes-reached-live", true, Object.values(latencies).every((v) => v !== null));
  const live = await tkDb.match(matchId);
  ctx.eq("db:started-by-the-timekeeper-ui", "in_progress", live?.status ?? null);

  await pace(4_000);
  const holds = await ctx.step(`${names[tk.account]} holds to end (UI)`, () => tkUi.holdToEnd(2));
  ctx.oracle("ui:end-holds", true, "1 (informational)", holds);
  await ctx.step(`${names[tk.account]} records a draw (UI)`, () => tkUi.recordDraw());
  const done = await tkDb.waitMatch(matchId, "completed", (m) => m.status === "completed", TK.db).catch(() => tkDb.match(matchId));
  ctx.eq("db:result-recorded-by-the-timekeeper-ui", { status: "completed", result: "draw" }, { status: done?.status ?? null, result: done?.result ?? null });
  await ctx.step("both athletes reach the verdict (Foundation's D-8 routing: no athlete confirm)", async () => {
    await ch.ui.waitStep("summary", TK.handshake);
    await cd.ui.waitStep("summary", TK.handshake);
  });
  await ctx.step("everyone leaves the match", async () => {
    await tkUi.exitDone();
    await ch.ui.exitSummary().catch(() => undefined);
    await cd.ui.exitSummary().catch(() => undefined);
  });
  await ctx.step("both athletes go offline (UI)", async () => {
    await ch.ui.openArena();
    await ch.ui.ensureOffline();
    await cd.ui.openArena();
    await cd.ui.ensureOffline();
  });
}
