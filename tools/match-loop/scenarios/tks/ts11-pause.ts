import type { Scenario, ScenarioCtx } from "../context";
import { MobileOpponent, type Client } from "../../bot/opponent";
import { lit, psql, queryJson } from "../../lib/psql";
import { HarnessError, pace, pollUntil } from "../../lib/util";
import { tkDb } from "../../oracle/tk-db";
import { DevSim, sendLive } from "../../sim/dev-sim";
import { PAUSE_LABEL } from "../../sim/timekeeper-role-screens";
import { TKS_STUBS } from "./stubs";
import { recordControlSetting } from "./controls";
import { V2_CAPS } from "./ts00-bot-protocol";
import { athleteRole, timekeeperRole } from "./ts01-happy-path";

/**
 * TS-11 (plan 7.5, B-16): the pause, on TS-01's path once live.
 * Timekeeper role (the simulator taps Pause):
 *  - synced: the tap reaches the server (`paused_at`, the simulator's write);
 *  - not synced: the interceptor drops `pause_match_at`, the server keeps
 *    `paused_at` null and the toggle rolls back to "Pause match clock";
 *  - syncing: the interceptor delays `pause_match_at` 2 s (inside the 3 s tap
 *    grace) and the pause still lands at the tap.
 * Every role: after full time (`started_at` backdated as postgres, a fixture
 * write on this test match, before the tick's auto end) a pause is refused
 * `match_not_live` (the control's named oracle; asked as the timekeeper
 * through the API). Athlete roles: Green's bot pauses and resumes; Blue's
 * screen is recorded. The match then auto-ends and is recorded.
 *
 * Negative control (plan 7.5): a scratch backend that accepts a pause after
 * full time must turn `server:pause-refused-after-time-up` red first.
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-11")!;

async function rawPauseAt(ctx: ScenarioCtx, client: Client, matchId: string, actor: string): Promise<string | null> {
  return ctx.trace.rpc(actor, "raw:pause_match_at", { matchId }, async () => {
    const { error } = await (client as unknown as { rpc: (n: string, a: unknown) => Promise<{ error: { hint?: string | null; message?: string } | null }> }).rpc("pause_match_at", {
      p_match_id: matchId,
      p_tapped_at: new Date().toISOString(),
    });
    return error ? error.hint || error.message || "error" : null;
  });
}

/** Backdate started_at past full time (duration + countdown + 5 s), as postgres, before the tick ends it. */
async function pastFullTime(ctx: ScenarioCtx, matchId: string): Promise<void> {
  await ctx.step("started_at backdated past full time (fixture write on this test match)", () =>
    psql(
      `update public.matches set started_at = started_at - make_interval(secs => duration_seconds + coalesce(total_paused_duration, 0) + public._match_countdown_seconds() + 5) where id = ${lit(matchId)} and ended_at is null`,
    ),
  );
}

async function timeUpRefused(ctx: ScenarioCtx, matchId: string, tkClient: Client, actor: string): Promise<void> {
  await pastFullTime(ctx, matchId);
  const before = await tkDb.match(matchId);
  ctx.eq("env:still-in-progress-at-the-tap", { status: "in_progress", ended: false }, { status: before?.status ?? null, ended: !!before?.ended_at });
  ctx.eq("server:pause-refused-after-time-up", "match_not_live", await rawPauseAt(ctx, tkClient, matchId, actor), "the control's named oracle");
}

const scenario: Scenario = {
  id: "TS-11",
  tier: "tks",
  title: `${stub.covers} [one-simulator roles; the three-simulator run not written yet]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  threeSims: stub.threeSims ?? false,
  negativeControl: stub.negativeControl,
  async run(ctx) {
    const cast = ctx.requireCast();
    if (ctx.castMode?.kind !== "single") throw new HarnessError("TS-11 on three simulators is not written yet");
    await recordControlSetting(ctx, stub);
    if (ctx.castMode.role === "timekeeper") {
      await timekeeperRole(ctx, cast.challenger.account as "red", cast.challenged.account as "green", undefined, {
        duringLiveAsTimekeeper: async ({ matchId, ui, challenger }) => {
          const blueId = ctx.ids.blue;
          await pace(2_500);
          // Synced.
          await ctx.step("the simulator taps Pause", () => ui.tapPause());
          const paused = await tkDb.waitMatch(matchId, "paused", (m) => !!m.paused_at, 15_000).catch(() => tkDb.match(matchId));
          ctx.eq("db:a-synced-pause-the-simulator-made", true, !!paused?.paused_at);
          await ctx.frame("P-TKS-06/3");
          await pace(1_500);
          await ctx.step("the simulator resumes", () => ui.tapPause());
          const resumed = await tkDb.waitMatch(matchId, "resumed", (m) => !m.paused_at, 15_000).catch(() => tkDb.match(matchId));
          ctx.eq("db:the-resume-the-simulator-made", null, resumed ? resumed.paused_at : "no match row");
          await pace(1_500);
          try {
            // Not synced: dropped, rolled back.
            await ctx.step("arm the interceptor live: drop the next pause_match_at", () => sendLive(challenger.client, blueId, DevSim.drop("pause_match_at")));
            await pace(800);
            await ctx.step("the simulator taps Pause (dropped)", () => ui.tapPause());
            await ctx.frameAfter("P-TKS-06/4", 800);
            await pace(3_000);
            ctx.eq("db:a-dropped-pause-never-reached-the-server", null, (await tkDb.match(matchId))?.paused_at ?? null);
            await ctx.expect("ui:the-pause-toggle-rolls-back", PAUSE_LABEL.running, () =>
              pollUntil("the toggle back to Pause", async () => ((await ui.pauseLabel()) === PAUSE_LABEL.running ? PAUSE_LABEL.running : undefined), { timeoutMs: 8_000 }),
            );
            ctx.eq("logs:interceptor-dropped-pause_match_at", true, /\[dev-sim\] dropped rpc pause_match_at/.test(ctx.metro.slice(ctx.metroStart)));
            // Syncing: delayed inside the 3 s tap grace, then lands at the tap.
            await ctx.step("arm the interceptor live: delay pause_match_at 2 s", () => sendLive(challenger.client, blueId, DevSim.delay("pause_match_at", 2_000)));
            await pace(800);
            // REVIEW-H-r5 R6-m2: the server takes the TAP time (B-16): calibrate the database clock, then
            // paused_at must sit within 1 s of the tap, although the call arrived about 2 s later.
            const c0 = Date.now();
            const dbNow = Number((await queryJson<{ ms: number }>(`select (extract(epoch from clock_timestamp()) * 1000)::float8 as ms`))[0]?.ms);
            const skew = (c0 + Date.now()) / 2 - dbNow;
            const tapAt = Date.now();
            await ctx.step("the simulator taps Pause (delayed)", async () => {
              await ui.tapPause();
            });
            // --frames only: inside the held 2 s, before the SYNCING read (that read is info).
            await ctx.frame("P-TKS-06/2");
            const syncing = await pollUntil("PAUSED · SYNCING", async () => ((await ui.idb.describe()).some((e) => /PAUSED · SYNCING/.test(e.AXLabel ?? "")) ? true : undefined), { timeoutMs: 1_800 }).catch(() => false);
            ctx.info("ui:paused-syncing-shown-while-held", "the band's PAUSED · SYNCING (TKS-242) while the call is held (a 2 s window, read at idb's pace)", syncing);
            const late = await tkDb.waitMatch(matchId, "paused", (m) => !!m.paused_at, 15_000).catch(() => tkDb.match(matchId));
            ctx.eq("db:a-delayed-pause-lands", true, !!late?.paused_at);
            const offBy = late?.paused_at ? Date.parse(late.paused_at) + skew - tapAt : null;
            ctx.eq("db:the-delayed-pause-takes-the-tap-time", true, offBy !== null && Math.abs(offBy) <= 1_000, `paused_at minus the tap on the host clock: ${offBy === null ? null : Math.round(offBy)} ms (skew ${Math.round(skew)} ms)`);
            await pace(1_500);
            await ctx.step("the simulator resumes", () => ui.tapPause());
            await tkDb.waitMatch(matchId, "resumed", (m) => !m.paused_at, 15_000).catch(() => undefined);
          } finally {
            await sendLive(challenger.client, blueId, DevSim.rpcOff).catch(() => undefined);
          }
          // After full time, asked as the simulator's account through the API.
          const blue = new MobileOpponent(ctx.cfg, ctx.identity("blue"), ctx.trace, ctx.password, { capabilities: [...V2_CAPS] });
          try {
            await blue.signIn();
            await timeUpRefused(ctx, matchId, blue.client, "probe:blue-api");
          } finally {
            await blue.close().catch(() => undefined);
          }
          await ctx.step("the tick ends the match at full time; the simulator records a draw", async () => {
            await ui.idb.waitFor({ id: "result-outcome-draw" }, 100_000);
            await ctx.frame("P-TKS-07/2");
            await ui.recordDraw();
          });
          const done = await tkDb.waitMatch(matchId, "completed", (m) => m.status === "completed", 20_000).catch(() => tkDb.match(matchId));
          ctx.eq("db:recorded-after-the-auto-end", "completed", done?.status ?? null);
          await pace(1_500);
          await ctx.step("the simulator leaves the done screen", () => ui.exitDone());
          return "stop";
        },
      });
      return;
    }
    await athleteRole(ctx, ctx.castMode.role, undefined, {
      duringLiveAsAthlete: async ({ matchId, tkSide }) => {
        await pace(2_500);
        await ctx.step("Green's bot pauses (precondition)", () => tkSide.pause());
        // REVIEW-H-r5 R6-m2: Blue's live screen shows the pause within 2 s (the clock slab's PAUSED, or its "Paused, " label).
        const screen = await pollUntil("Blue's screen paused", async () => {
          const els = await ctx.idb.describe();
          const hit = els.filter((e) => /^PAUSED$|^Paused, /.test(e.AXLabel ?? "")).map((e) => e.AXLabel);
          return hit.length > 0 ? hit : undefined;
        }, { timeoutMs: 2_000 }).catch(() => null);
        ctx.eq("ui:blue-sees-the-pause-within-2s", true, screen !== null, JSON.stringify(screen));
        await pace(1_500);
        await ctx.step("Green's bot resumes (precondition)", () => tkSide.resume());
        await timeUpRefused(ctx, matchId, tkSide.api, "bot:green");
        await tkDb.waitMatch(matchId, "ended", (m) => !!m.ended_at, 100_000).catch(() => undefined);
        await ctx.step("Green's bot records a draw after the auto end", async () => {
          const r = await tkSide.record({ result: "draw" });
          if (!r.ok) throw new Error(`record: ${r.code} ${r.error}`);
        });
        await ctx.step("Blue reaches the verdict", () => ctx.ui.waitStep("summary", 30_000));
        await ctx.step("Blue leaves the verdict", () => ctx.ui.exitSummary());
        return "stop";
      },
    });
  },
};
export default scenario;
