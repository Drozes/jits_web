import type { Scenario, ScenarioCtx } from "../context";
import { lit, queryJson } from "../../lib/psql";
import { HarnessError, pace, pollUntil, run } from "../../lib/util";
import { tkDb } from "../../oracle/tk-db";
import { TKS_STUBS } from "./stubs";
import { recordControlSetting } from "./controls";
import { athleteRole, timekeeperRole } from "./ts01-happy-path";

/**
 * TS-10 (plan 7.5, B-15, M5, PM-TKS-51): after Start, a timekeeper whose
 * app stays backgrounded for the live away limit (30 s) ends the match as a
 * no contest (`cancelled`, `timekeeper_left`), applied by the stack's tick
 * (cron, once a minute). On TS-01's path, once live:
 *  - timekeeper role: the simulator's app goes to the background (Settings
 *    is opened over it); its own heartbeat reports it (the presence row's
 *    `backgrounded_at`, the simulator's write, read as postgres);
 *  - athlete roles: Green's bot reports itself backgrounded and goes silent;
 *    Blue's screen leaves the live step.
 * Then `db:away-30s-is-a-no-contest` (the control's named oracle) and the
 * athletes' no-contest notice. Not covered yet (recorded skipped): a lost
 * connection (the shipped offline rule) and the cron backstop with every
 * phone backgrounded.
 *
 * Negative control (plan 7.5): a scratch backend whose away limit is longer
 * than the wait must turn `db:away-30s-is-a-no-contest` red first.
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-10")!;

/** The live away limit (30 s) plus a minute's tick plus margin. */
const NO_CONTEST_WAIT_MS = 120_000;

async function expectNoContest(ctx: ScenarioCtx, matchId: string, athletes: string[]): Promise<void> {
  const m = await tkDb.waitMatch(matchId, "no contest", (x) => x.status === "cancelled", NO_CONTEST_WAIT_MS).catch(() => tkDb.match(matchId));
  const reason = (await queryJson<{ cancel_reason: string | null }>(`select cancel_reason from public.matches where id = ${lit(matchId)}`))[0]?.cancel_reason ?? null;
  ctx.eq("db:away-30s-is-a-no-contest", { status: "cancelled", reason: "timekeeper_left" }, { status: m?.status ?? null, reason }, "the control's named oracle");
  const told = await queryJson<{ recipient_athlete_id: string }>(
    `select recipient_athlete_id from public.social_notifications where match_id = ${lit(matchId)} and kind = 'match_no_contest' order by recipient_athlete_id`,
  );
  ctx.eq("db:the-athletes-told-no-contest", true, athletes.every((a) => told.some((t) => t.recipient_athlete_id === a)), JSON.stringify(told));
}

const scenario: Scenario = {
  id: "TS-10",
  tier: "tks",
  title: `${stub.covers} [backgrounded 30 s per role; the offline rule and the cron backstop not written yet]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  negativeControl: stub.negativeControl,
  async run(ctx) {
    const cast = ctx.requireCast();
    if (ctx.castMode?.kind !== "single") throw new HarnessError("TS-10 on three simulators is not written yet");
    await recordControlSetting(ctx, stub);
    if (ctx.castMode.role === "timekeeper") {
      await timekeeperRole(ctx, cast.challenger.account as "red", cast.challenged.account as "green", undefined, {
        duringLiveAsTimekeeper: async ({ matchId, challenger, challenged }) => {
          const sim = ctx.sim("blue");
          await pace(2_000);
          await ctx.step("the simulator's app goes to the background (Settings opened over it)", () => run("xcrun", ["simctl", "launch", sim.udid, "com.apple.Preferences"]));
          const bg = await pollUntil("the simulator's backgrounded beat", async () => {
            const r = (await queryJson<{ backgrounded: boolean }>(
              `select backgrounded_at is not null as backgrounded from public.match_timekeeper_presence where match_id = ${lit(matchId)} and timekeeper_id = ${lit(ctx.ids.blue)}`,
            ))[0];
            return r?.backgrounded ? true : undefined;
          }, { timeoutMs: 20_000 }).catch(() => false);
          ctx.eq("db:the-simulator-reported-backgrounded", true, bg, "the app's own heartbeat on going to the background");
          await expectNoContest(ctx, matchId, [challenger.me.id, challenged.me.id]);
          await ctx.step("the simulator's app comes back", () => run("xcrun", ["simctl", "launch", sim.udid, ctx.cfg.bundleId]));
          return "stop";
        },
      });
    } else {
      await athleteRole(ctx, ctx.castMode.role, undefined, {
        duringLiveAsAthlete: async ({ matchId, tkSide, other }) => {
          await pace(2_000);
          await ctx.step("Green's bot reports itself backgrounded and goes silent (precondition)", () => tkSide.background());
          await expectNoContest(ctx, matchId, [ctx.ids.blue, other.me.id]);
          const left = await pollUntil("Blue leaves the live step", async () => ((await ctx.ui.currentStep()) !== "live" ? (await ctx.ui.screen()).slice(0, 12) : undefined), { timeoutMs: 20_000 }).catch(() => null);
          ctx.eq("ui:blue-leaves-the-live-step", true, left !== null, JSON.stringify(left));
          return "stop";
        },
      });
    }
    ctx.skip("db:lost-connection-offline-rule", "a lost connection keeps the shipped offline rule: not written yet");
    ctx.skip("db:cron-backstop-every-phone-backgrounded", "every phone backgrounded: not written yet");
  },
};
export default scenario;
