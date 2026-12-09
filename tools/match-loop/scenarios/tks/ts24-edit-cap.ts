import type { Scenario, ScenarioCtx } from "../context";
import type { MatchSide } from "../../bot/match-side";
import type { MobileOpponent } from "../../bot/opponent";
import { HarnessError, pace, pollUntil } from "../../lib/util";
import { tkDb } from "../../oracle/tk-db";
import { DevSim, sendLive } from "../../sim/dev-sim";
import { blueEnds, blueRecordsDraw, bothConfirm, checkSummary, exitToArena, T } from "../flows";
import { TKS_STUBS } from "./stubs";
import { READY_AT } from "./ts01-happy-path";
import { expectOwnWeightMatch, ownWeightMatch } from "./ts19-own-weight-happy";

/**
 * TS-24 (plan 7.5): the own-weight edit cap after Ready, two-athlete mode,
 * Red's bot editing while Blue (the simulator) readies on screen. Blue's
 * start is held by the interceptor so the readies stay readies long enough
 * to edit against.
 *  - An edit while not ready is accepted and not counted.
 *  - After both are ready, an edit is accepted and clears both readies
 *    (twice).
 *  - The third edit after ready is refused `weight_edit_limit` and the
 *    readies stay (the control's named oracle).
 * Not covered yet (recorded skipped): the reason line on the capped phone
 * (it is Red's, a bot) and timekeeper mode.
 *
 * Negative control (plan 7.5): a scratch backend with the cap check removed
 * must turn `server:third-edit-refused-weight-edit-limit` red first.
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-24")!;
const HOLD_MS = 60_000;

const scenario: Scenario = {
  id: "TS-24",
  tier: "tks",
  title: `${stub.covers} [two-athlete mode, the bot edits; timekeeper mode and the capped phone's reason line not written yet]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  negativeControl: stub.negativeControl,
  async run(ctx) {
    const role = ctx.castMode?.kind === "single" ? ctx.castMode.role : null;
    if (role !== "challenger" && role !== "challenged") throw new HarnessError(`TS-24 runs with Blue as an athlete (this run: ${role ?? "three simulators"})`);
    await ownWeightMatch(ctx, role, (side, matchId, red) => editCap(ctx, side, matchId, red));
  },
};
export default scenario;

async function editCap(ctx: ScenarioCtx, side: MatchSide, matchId: string, red: MobileOpponent): Promise<void> {
  const sim = ctx.sim("blue");
  const blueId = ctx.ids.blue;
  await expectOwnWeightMatch(ctx, matchId, true);
  await ctx.step("Blue reaches the own-weight face-off (Ready at)", () => sim.idb.waitFor(READY_AT, T.step));
  const bothReady = async (label: string) => {
    ctx.eq(`bot:red-ready-${label}`, null, await side.markReadyOwnWeight());
    await ctx.step(`Blue taps Ready at (${label})`, () => sim.idb.tapQ({ ...READY_AT, enabled: true }, 15_000));
    const r = await pollUntil("both ready rows", async () => {
      const x = await tkDb.ready(matchId);
      return x.length >= 2 ? x : undefined;
    }, { timeoutMs: T.db }).catch(() => tkDb.ready(matchId));
    ctx.eq(`env:both-ready-${label}`, [blueId, red.me.id].sort(), [...r].sort());
  };
  try {
    await ctx.step("arm the interceptor live: hold Blue's start_match", () => sendLive(red.client, blueId, DevSim.delay("start_match", HOLD_MS, true)));
    await pace(800);
    ctx.eq("bot:edit-while-not-ready-accepted", null, await side.reweighOwnWeight(171.2));
    await pace(1_500);
    await bothReady("first");
    ctx.eq("bot:first-edit-after-ready-accepted", null, await side.reweighOwnWeight(171.8));
    ctx.eq("db:first-edit-cleared-both-readies", [], await tkDb.ready(matchId));
    await pace(1_500);
    await bothReady("second");
    ctx.eq("bot:second-edit-after-ready-accepted", null, await side.reweighOwnWeight(172.4));
    ctx.eq("db:second-edit-cleared-both-readies", [], await tkDb.ready(matchId));
    await pace(1_500);
    await bothReady("third");
    ctx.eq("server:third-edit-refused-weight-edit-limit", "weight_edit_limit", await side.reweighOwnWeight(173.0));
    ctx.eq("db:the-refused-edit-keeps-both-readies", [blueId, red.me.id].sort(), [...(await tkDb.ready(matchId))].sort());
  } finally {
    await sendLive(red.client, blueId, DevSim.rpcOff).catch(() => undefined);
  }
  ctx.skip("ui:capped-phone-reason-line", "the capped phone is Red's (a bot); the reason line needs Blue to edit: not written yet");
  ctx.skip("db:timekeeper-mode-edit-cap", "timekeeper mode: not written yet");
  // Both are ready: the start follows (Blue's next attempt, no longer held, or the bot's).
  const botRun = side.readyOwnWeight(T.handshake, { tapReady: false });
  botRun.catch(() => undefined);
  await Promise.all([
    ctx.step("the bot follows or wins the start race", () => botRun),
    ctx.step("Blue reaches the live step", async () => {
      await ctx.ui.waitStep("live", T.handshake);
      await ctx.ui.waitLiveScreen(T.step + 10_000);
    }),
  ]);
  await blueEnds(ctx, side);
  await blueRecordsDraw(ctx, side);
  await bothConfirm(ctx, side);
  await checkSummary(ctx, "DRAW", null);
  await exitToArena(ctx);
}
