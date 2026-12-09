import type { Scenario, ScenarioCtx } from "../context";
import type { MatchSide } from "../../bot/match-side";
import { HarnessError, pollUntil } from "../../lib/util";
import { T } from "../flows";
import { TKS_STUBS } from "./stubs";
import { FILM_ON, filmCardSettled, READY_AT } from "./ts01-happy-path";
import { finishWithADraw, bothLive, blueTapsReadyAt, expectOwnWeightMatch, matchRules, ownWeightMatch } from "./ts19-own-weight-happy";

/**
 * TS-28 (plan 7.5, B-45, CONTRACT part 2 section 7): the countdown's length
 * in a two-athlete own-weight match, per athlete role.
 *  - Blue's film card ON (simulated camera, consent seeded current): the
 *    server snapshots 10 s (`match_weight_rules.countdown_seconds`, read as
 *    postgres) and Blue's countdown shows the phone-down line (TKS-176).
 *  - Blue turns the card OFF and the bot never films: 3 s, and no line.
 * Not covered yet (recorded skipped): the legacy 3 s (no rules row; the
 * shipped countdown) and the clock reading 0:00 at GO.
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-28")!;

const PHONE_DOWN = /^SET YOUR PHONE DOWN FACING THE MAT$/i;

const scenario: Scenario = {
  id: "TS-28",
  tier: "tks",
  title: `${stub.covers} [10 s with Blue filming, 3 s with both cards off; legacy and 0:00 at GO not written yet]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  async run(ctx) {
    const role = ctx.castMode?.kind === "single" ? ctx.castMode.role : null;
    if (role !== "challenger" && role !== "challenged") throw new HarnessError(`TS-28 runs with Blue as an athlete (this run: ${role ?? "three simulators"})`);
    await ownWeightMatch(ctx, role, (side, matchId) => countdownCase(ctx, side, matchId, true));
    await ownWeightMatch(ctx, role, (side, matchId) => countdownCase(ctx, side, matchId, false));
    ctx.skip("db:legacy-countdown-3s", "a legacy match has no rules row; its 3 s is the shipped countdown (core tiers): not re-checked here");
    ctx.skip("ui:clock-0-00-at-go", "the live clock's container is not in idb's tree: not written yet");
  },
};
export default scenario;

async function countdownCase(ctx: ScenarioCtx, side: MatchSide, matchId: string, filming: boolean): Promise<void> {
  const sim = ctx.sim("blue");
  const tag = filming ? "blue-films" : "both-cards-off";
  await expectOwnWeightMatch(ctx, matchId, true);
  await ctx.step(`${tag}: Blue reaches the own-weight face-off (Ready at)`, () => sim.idb.waitFor(READY_AT, T.step));
  const card = await filmCardSettled(sim.idb);
  ctx.eq(`env:${tag}:film-card-arrives-on`, FILM_ON.label, card);
  if (!filming) {
    await ctx.step(`${tag}: Blue turns the film card OFF`, () => sim.idb.tapQ({ id: FILM_ON.id }, 10_000));
    const off = await pollUntil("the card OFF", async () => {
      const l = (await sim.idb.find({ id: FILM_ON.id }))?.AXLabel;
      return l && l !== FILM_ON.label ? l : undefined;
    }, { timeoutMs: 8_000 }).catch(() => "still on");
    ctx.eq(`ui:${tag}:film-card-off`, "Film from your phone too", off);
  }
  ctx.eq(`bot:${tag}:red-ready`, null, await side.markReadyOwnWeight());
  const botRun = side.readyOwnWeight(T.handshake, { tapReady: false });
  botRun.catch(() => undefined);
  await blueTapsReadyAt(ctx, tag, true);
  // The phone-down line shows only during a countdown longer than 3 s.
  const line = await pollUntil("the phone-down line", async () => ((await sim.idb.describe()).some((e) => PHONE_DOWN.test(e.AXLabel ?? "")) ? true : undefined), {
    timeoutMs: filming ? 8_000 : 4_000,
  }).catch(() => false);
  await bothLive(ctx, botRun, tag);
  const rules = await matchRules(matchId);
  ctx.eq(`db:${tag}:countdown-seconds`, filming ? 10 : 3, rules?.countdown_seconds ?? null, "match_weight_rules.countdown_seconds, the server's snapshot at the start");
  ctx.eq(`ui:${tag}:phone-down-line`, filming, line);
  await finishWithADraw(ctx, side);
}
