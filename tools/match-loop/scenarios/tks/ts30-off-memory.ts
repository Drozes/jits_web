import type { Scenario, ScenarioCtx } from "../context";
import type { MatchSide } from "../../bot/match-side";
import { HarnessError, pollUntil } from "../../lib/util";
import { tkDb } from "../../oracle/tk-db";
import { ARENA_GO_LIVE, ARENA_GO_OFFLINE } from "../../sim/screens";
import { T } from "../flows";
import { TKS_STUBS } from "./stubs";
import { FILM_ON, filmCardSettled, READY_AT } from "./ts01-happy-path";
import { ownWeightMatch, pressSwitchInView, tapInView } from "./ts19-own-weight-happy";
import { TIMEKEEPER_COPY as C } from "../../../../apps/mobile/lib/match-flow/timekeeper-copy";

/**
 * TS-30 (plan 7.5, question 19, A5): the film card's OFF memory, Blue in
 * two-athlete own-weight matches. An OFF counts when Blue's card is frozen at
 * Ready after Blue turned it OFF by choice; after three in a row the fourth
 * match's card starts OFF; turning it ON there ends the run, so the fifth
 * starts ON again. Each match ends with Red's bot cancelling after Blue's
 * Ready. Not covered yet (recorded skipped): the low-space and at-cap OFFs
 * not counted (they need those device states).
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-30")!;

const OFF = "Film from your phone too";
const label = async (ctx: ScenarioCtx) => (await ctx.sim("blue").idb.find({ id: FILM_ON.id }))?.AXLabel ?? null;

async function press(ctx: ScenarioCtx, want: string, what: string): Promise<string | null> {
  await ctx.step(what, () => pressSwitchInView(ctx, { id: FILM_ON.id }));
  return pollUntil(`the card ${want === OFF ? "OFF" : "ON"}`, async () => ((await label(ctx)) === want ? want : undefined), { timeoutMs: 5_000 }).catch(() => label(ctx));
}

async function readyThenCancel(ctx: ScenarioCtx, side: MatchSide, matchId: string): Promise<void> {
  await ctx.step("Blue taps Ready at (the card freezes)", () => tapInView(ctx, { ...READY_AT, enabled: true }));
  await pollUntil("Blue's ready row", async () => ((await tkDb.ready(matchId)).includes(ctx.ids.blue) ? true : undefined), { timeoutMs: T.db }).catch(() => undefined);
  await ctx.step("Red's bot cancels the match", () => side.cancelReady());
  await ctx.step("Blue is back on the Arena", () => ctx.idb.waitAny([ARENA_GO_LIVE, ARENA_GO_OFFLINE], T.step));
}

const scenario: Scenario = {
  id: "TS-30",
  tier: "tks",
  title: `${stub.covers} [three OFFs, the fourth starts OFF, ON resets; low space and the cap not written yet]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  async run(ctx) {
    const role = ctx.castMode?.kind === "single" ? ctx.castMode.role : null;
    if (role !== "challenger" && role !== "challenged") throw new HarnessError(`TS-30 runs with Blue as an athlete (this run: ${role ?? "three simulators"})`);
    ctx.skip("ui:low-space-and-cap-offs-not-counted", "needs the low-space and upload-cap device states: not written yet");
    for (let n = 1; n <= 3; n++) {
      await ownWeightMatch(ctx, role, async (side, matchId) => {
        await ctx.step(`OFF ${n}: Blue reaches the own-weight face-off`, () => ctx.idb.waitFor(READY_AT, T.step));
        const arrived = await filmCardSettled(ctx.sim("blue").idb);
        if (n === 1 && arrived !== FILM_ON.label) {
          // Earlier runs on this phone may have left a run of OFFs: ON here resets it (the rule under test, logged).
          ctx.info("env:run-of-offs-reset-first", "the card arrived OFF from earlier runs; turned ON to start from zero", arrived);
          await press(ctx, FILM_ON.label, "Blue turns the card ON (start from zero)");
        } else if (n > 1) {
          if (n === 2) ctx.eq("ui:second-match-card-arrives-on", FILM_ON.label, arrived);
          else ctx.eq("ui:third-match-card-arrives-on", FILM_ON.label, arrived);
        }
        const off = await press(ctx, OFF, `OFF ${n}: Blue turns the card OFF by choice`);
        if (n === 1) ctx.eq("ui:first-off-by-choice", OFF, off);
        else if (n === 2) ctx.eq("ui:second-off-by-choice", OFF, off);
        else ctx.eq("ui:third-off-by-choice", OFF, off);
        await readyThenCancel(ctx, side, matchId);
      });
    }
    await ownWeightMatch(ctx, role, async (side, matchId) => {
      await ctx.step("Fourth match: Blue reaches the own-weight face-off", () => ctx.idb.waitFor(READY_AT, T.step));
      const arrived = await filmCardSettled(ctx.sim("blue").idb);
      ctx.eq("ui:the-fourth-card-starts-off", OFF, arrived, "after three OFFs by choice in a row (OFF_RUN_LIMIT 3)");
      // REVIEW-H-r13 m4: the OFF card's line is the deck's TKS-143 ("Two angles make a better highlight.").
      const line = await pollUntil("TKS-143 on the fourth card", async () => ((await ctx.idb.describe()).some((e) => e.AXLabel === C["TKS-143"]) ? C["TKS-143"] : undefined), { timeoutMs: 5_000 }).catch(() => null);
      ctx.eq("ui:the-fourth-card-line-tks-143", C["TKS-143"], line);
      await ctx.frame("P-TKS-03/1", "starts OFF after three OFFs");
      const on = await press(ctx, FILM_ON.label, "Blue turns the card ON (ends the run)");
      ctx.eq("ui:on-turns-the-fourth-card-on", FILM_ON.label, on);
      await readyThenCancel(ctx, side, matchId);
    });
    await ownWeightMatch(ctx, role, async (side, matchId) => {
      await ctx.step("Fifth match: Blue reaches the own-weight face-off", () => ctx.idb.waitFor(READY_AT, T.step));
      ctx.eq("ui:on-reset-the-run-the-fifth-card-starts-on", FILM_ON.label, await filmCardSettled(ctx.sim("blue").idb));
      await ctx.step("Red's bot cancels the match", () => side.cancelReady());
      await ctx.step("Blue is back on the Arena", () => ctx.idb.waitAny([ARENA_GO_LIVE, ARENA_GO_OFFLINE], T.step));
      void matchId;
    });
  },
};
export default scenario;
