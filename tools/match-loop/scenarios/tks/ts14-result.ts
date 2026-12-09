import type { Scenario, ScenarioCtx } from "../context";
import type { Client } from "../../bot/opponent";
import { lit, psql, queryJson } from "../../lib/psql";
import { HarnessError, pace, pollUntil } from "../../lib/util";
import { tkDb } from "../../oracle/tk-db";
import { TKS_STUBS } from "./stubs";
import { TIMEKEEPER_COPY as C } from "../../../../apps/mobile/lib/match-flow/timekeeper-copy";
import { athleteRole, timekeeperRole } from "./ts01-happy-path";
import { tapInView } from "./ts19-own-weight-happy";

/**
 * TS-14 (plan 7.5): the result and the verdicts, per one-simulator role, on
 * TS-01's path once live.
 *  - Timekeeper role: the result form's one primary names the outcome
 *    (M-9: TKS-272 "Record {name} win by {finish}" once a winner and a
 *    finish are chosen, TKS-278 "Record draw" on Draw); the simulator records
 *    Red's win by the form's first finish (postgres: completed, submission,
 *    the winner Red).
 *  - Athlete roles: Green's bot (the seated timekeeper) records Blue's win
 *    by armbar; Blue's verdict reads YOU WON under the kicker: TK-R5 (the
 *    timekeeper) as the challenger, TKS-318 (CHALLENGED BY D. RED ·
 *    DEFENDED) as the challenged. A dispute outside the 24 h window
 *    (completed_at backdated 25 h as postgres, then put back) is refused
 *    `dispute_window_closed` (Red's raw call, the server's code); then Blue
 *    disputes inside the window from the verdict (the simulator's write:
 *    the `match_disputes` row, read as postgres).
 * Not covered yet (recorded skipped): the loser verdict, the first-view
 * payoff after a relaunch, and the time up Draw preselect (TS-11 reaches
 * the time-up form).
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-14")!;

async function rawDispute(client: Client, matchId: string): Promise<string | null> {
  const { error } = await (client as unknown as { rpc: (n: string, a: unknown) => Promise<{ error: { hint?: string | null; message?: string } | null }> }).rpc("dispute_match_result", {
    p_match_id: matchId,
    p_reason: "harness: outside the window",
  });
  return error ? error.hint || error.message || "error" : null;
}

/**
 * TS-14 on three simulators: Red (the timekeeper's UI) ends the match and
 * records Green's win by the form's first finish under the named Record
 * (TKS-272); Green (challenged) reads YOU WON under TKS-318 DEFENDED; Blue
 * reaches its verdict (the loser verdict's words are not asserted yet).
 */
async function winOnThree(ctx: ScenarioCtx, r: import("./three-sims").ThreeRun): Promise<"stop"> {
  const { tapOn } = await import("./three-sims");
  const greenId = ctx.ids[r.cd.account];
  await pace(4_000);
  await ctx.step("Red holds to end (UI)", () => r.tkUi.holdToEnd(2));
  await ctx.step("Red's result form shows", () => r.tk.idb.waitFor({ id: "result-record" }, 20_000));
  await ctx.step("Red picks Green as the winner (UI)", () => tapOn(r.tk, { id: `result-winner-${greenId}` }));
  const chip = (await r.tk.idb.describe()).find((e) => (e.AXUniqueId ?? "").startsWith("result-submission-"));
  if (!chip) throw new HarnessError("no finish chip on Red's result form");
  const finish = chip.AXLabel ?? "";
  await ctx.step(`Red picks the finish ${finish} (UI)`, () => tapOn(r.tk, { id: chip.AXUniqueId! }));
  const want = C["TKS-272"]({ name: "D. Green", finish });
  const label = await pollUntil("Record names the win", async () => {
    const l = (await r.tk.idb.find({ id: "result-record" }))?.AXLabel ?? null;
    return l === want ? l : undefined;
  }, { timeoutMs: 5_000 }).catch(async () => (await r.tk.idb.find({ id: "result-record" }))?.AXLabel ?? null);
  ctx.eq("ui:record-names-the-win-tks-272", want, label);
  await ctx.step("Red records Green's win (UI)", () => tapOn(r.tk, { id: "result-record", enabled: true }));
  const done = await tkDb.waitMatch(r.matchId, "completed", (m) => m.status === "completed", 20_000).catch(() => tkDb.match(r.matchId));
  const winner = (await queryJson<{ athlete_id: string }>(`select athlete_id from public.match_participants where match_id = ${lit(r.matchId)} and outcome = 'win'`))[0]?.athlete_id ?? null;
  ctx.eq("db:the-win-red-recorded", { status: "completed", result: "submission", winner: greenId }, { status: done?.status ?? null, result: done?.result ?? null, winner });
  await ctx.step("Green reaches the verdict", () => r.cd.ui.waitStep("summary", 30_000));
  ctx.eq("ui:green-verdict-you-won", "YOU WON", (await r.cd.ui.readSummary()).verdict);
  const kicker = C["TKS-318"]({ athleteA: "D. Blue" });
  const shown = await pollUntil("Green's kicker", async () => ((await r.cd.idb.describe()).some((e) => e.AXLabel === kicker) ? kicker : undefined), { timeoutMs: 10_000 }).catch(() => null);
  ctx.eq("ui:green-kicker-defended-tks-318", kicker, shown);
  await ctx.frame("P-TKS-07/6", "three simulators", r.cd);
  return "stop";
}

const scenario: Scenario = {
  id: "TS-14",
  tier: "tks",
  title: `${stub.covers} [per one-simulator role and on three simulators: the named Record, the win and DEFENDED verdicts, the dispute window; the loser verdict and the relaunch payoff not written yet]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  threeSims: stub.threeSims ?? false,
  async run(ctx) {
    const cast = ctx.requireCast();
    // REVIEW-H-r9 m4: the skips are recorded on every cast, the three-simulator run included.
    ctx.skip("ui:loser-verdict", "the loser verdict: not written yet");
    ctx.skip("ui:first-view-payoff-after-a-relaunch", "not written yet");
    ctx.skip("ui:time-up-preselects-draw", "TS-11's timekeeper role reaches the time-up form; the preselect is not asserted yet");
    if (ctx.castMode?.kind === "three") {
      const { threeSimPath } = await import("./three-sims");
      await threeSimPath(ctx, { ownResult: true, duringLive: (r) => winOnThree(ctx, r) });
      return;
    }
    if (ctx.castMode?.kind !== "single") throw new HarnessError("TS-14 needs a cast");
    if (ctx.castMode.role === "timekeeper") {
      await timekeeperRole(ctx, cast.challenger.account as "red", cast.challenged.account as "green", undefined, {
        duringLiveAsTimekeeper: async ({ matchId, ui, challenger }) => {
          const sim = ctx.sim("blue");
          await pace(4_000);
          await ctx.step("the simulator holds to end", () => ui.holdToEnd(2));
          await ctx.step("the result form shows", () => sim.idb.waitFor({ id: "result-record" }, 20_000));
          const label = async () => (await sim.idb.find({ id: "result-record" }))?.AXLabel ?? null;
          await ctx.step("the simulator picks Draw", () => tapInView(ctx, { id: "result-outcome-draw" }));
          const draw = await pollUntil("Record draw", async () => ((await label()) === C["TKS-278"] ? C["TKS-278"] : undefined), { timeoutMs: 5_000 }).catch(label);
          ctx.eq("ui:record-names-a-draw-tks-278", C["TKS-278"], draw);
          await ctx.step("the simulator picks Red as the winner", () => tapInView(ctx, { id: `result-winner-${challenger.me.id}` }));
          const chip = (await sim.idb.describe()).find((e) => (e.AXUniqueId ?? "").startsWith("result-submission-"));
          if (!chip) throw new HarnessError("no finish chip on the result form");
          const finish = chip.AXLabel ?? "";
          await ctx.step(`the simulator picks the finish ${finish}`, () => tapInView(ctx, { id: chip.AXUniqueId! }));
          const want = C["TKS-272"]({ name: "D. Red", finish });
          const win = await pollUntil("Record names the win", async () => ((await label()) === want ? want : undefined), { timeoutMs: 5_000 }).catch(label);
          ctx.eq("ui:record-names-the-win-tks-272", want, win);
          await ctx.frame("P-TKS-07/1", "a win chosen");
          await ctx.step("the simulator records the win", () => tapInView(ctx, { id: "result-record", enabled: true }));
          const done = await tkDb.waitMatch(matchId, "completed", (m) => m.status === "completed", 20_000).catch(() => tkDb.match(matchId));
          const winner = (await queryJson<{ athlete_id: string }>(`select athlete_id from public.match_participants where match_id = ${lit(matchId)} and outcome = 'win'`))[0]?.athlete_id ?? null;
          ctx.eq("db:the-win-the-simulator-recorded", { status: "completed", result: "submission", winner: challenger.me.id }, { status: done?.status ?? null, result: done?.result ?? null, winner });
          await pace(1_500);
          await ctx.step("the simulator leaves the done screen", () => ui.exitDone());
          return "stop";
        },
      });
      return;
    }
    const role = ctx.castMode.role;
    await athleteRole(ctx, role, undefined, {
      duringLiveAsAthlete: async ({ matchId, tkSide, other }) => {
        await pace(4_000);
        await ctx.step("Green's bot ends and records Blue's win by armbar (precondition)", async () => {
          await tkSide.endClock();
          const r = await tkSide.record({ result: "submission", winnerId: ctx.ids.blue, submissionCode: "armbar", finishTimeSeconds: 1 });
          if (!r.ok) throw new Error(`record: ${r.code} ${r.error}`);
        });
        await ctx.step("Blue reaches the verdict", () => ctx.ui.waitStep("summary", 30_000));
        ctx.eq("ui:verdict-you-won", "YOU WON", (await ctx.ui.readSummary()).verdict);
        // The kicker by deck id: the challenged winner DEFENDED (TKS-318), the challenger the timekeeper's line (TK-R5).
        let kicker: string;
        if (role === "challenged") kicker = C["TKS-318"]({ athleteA: "D. Red" });
        else kicker = C["TK-R5"]("D. Green");
        const shown = await pollUntil("the verdict's kicker", async () => ((await ctx.idb.describe()).some((e) => e.AXLabel === kicker) ? kicker : undefined), { timeoutMs: 10_000 }).catch(() => null);
        if (role === "challenged") ctx.eq("ui:kicker-defended-tks-318", kicker, shown);
        else ctx.eq("ui:kicker-timekeeper-tk-r5", kicker, shown);
        if (role === "challenged") await ctx.frame("P-TKS-07/6");
        else await ctx.frame("P-TKS-07/4");

        // Outside the window first (the server's code, Red's raw call), then put completed_at back.
        const was = (await tkDb.match(matchId))?.completed_at ?? null;
        if (!was) throw new HarnessError("no completed_at to backdate");
        await ctx.step("completed_at backdated 25 h (fixture write on this test match)", () =>
          psql(`update public.matches set completed_at = completed_at - interval '25 hours' where id = ${lit(matchId)}`),
        );
        ctx.eq("server:dispute-after-24h-refused", "dispute_window_closed", await rawDispute(other.client, matchId));
        await ctx.step("completed_at put back (fixture write)", () => psql(`update public.matches set completed_at = ${lit(was)} where id = ${lit(matchId)}`));
        ctx.eq("env:completed-at-put-back", was, (await tkDb.match(matchId))?.completed_at ?? null);

        await ctx.step("Blue opens the dispute from the verdict", () => tapInView(ctx, { id: "verdict-dispute-link" }));
        await ctx.step("Blue sends the dispute", () => tapInView(ctx, { id: "dispute-submit", enabled: true }));
        const row = await pollUntil("Blue's dispute", async () => {
          const r = (await queryJson<{ raised_by: string }>(`select raised_by from public.match_disputes where match_id = ${lit(matchId)}`))[0];
          return r ?? undefined;
        }, { timeoutMs: 15_000 }).catch(() => null);
        ctx.eq("db:blue-disputed-inside-the-window", ctx.ids.blue, row?.raised_by ?? null);
        await ctx.step("Blue leaves the verdict", () => ctx.ui.exitSummary());
        return "stop";
      },
    });
  },
};
export default scenario;
