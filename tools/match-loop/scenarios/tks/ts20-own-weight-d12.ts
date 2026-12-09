import type { Scenario, ScenarioCtx } from "../context";
import type { MatchSide } from "../../bot/match-side";
import type { Client, MobileOpponent } from "../../bot/opponent";
import { lit, queryJson } from "../../lib/psql";
import { HarnessError, pace, pollUntil } from "../../lib/util";
import { tkDb } from "../../oracle/tk-db";
import { DevSim, sendLive } from "../../sim/dev-sim";
import { blueEnds, blueRecordsDraw, bothConfirm, checkSummary, exitToArena, T } from "../flows";
import { TKS_STUBS } from "./stubs";
import { READY_AT } from "./ts01-happy-path";
import { expectOwnWeightMatch, ownWeightMatch } from "./ts19-own-weight-happy";

/**
 * TS-20 (plan 7.5): two-athlete D-12. Both athletes are ready, Blue's start
 * is held by the request interceptor (armed live on the simulator's client
 * only), and Red's bot edits its weight before the held start lands:
 *  - the edit clears both ready rows (postgres);
 *  - the server refuses a start on the stale view, `athletes_not_ready`
 *    (Red's own raw call: the server's typed refusal, the control's named
 *    oracle);
 *  - Blue's screen shows UPDATED and offers Ready again at Red's NEW weight;
 *  - the held call then lands and starts nothing (the match stays pending);
 *  - only a second ready from both starts the match.
 * Not covered yet (recorded skipped, SLICE-H): the stale tap refused
 * `weight_changed` with no toast, Blue's own edit, the big-change tap and
 * the trace tag.
 *
 * Negative control (plan 7.5, `stubs.ts`): a scratch backend that keeps the
 * ready rows on a re-weigh must turn `server:start-refused-athletes-not-ready-after-the-edit`
 * red first.
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-20")!;

/** The new weight Red's bot edits to (a small change, under the big-change threshold). */
const RED_NEW_LBS = 172.4;
/** How long the interceptor holds Blue's start_match. */
const HOLD_MS = 12_000;

async function rawStart(client: Client, matchId: string): Promise<string | null> {
  const { error } = await (client as unknown as { rpc: (n: string, a: unknown) => Promise<{ error: { hint?: string | null; message?: string } | null }> }).rpc("start_match", { p_match_id: matchId });
  return error ? error.hint || error.message || "error" : null;
}

const scenario: Scenario = {
  id: "TS-20",
  tier: "tks",
  title: `${stub.covers} [D-12 core; stale tap, own edit, big change, trace tag not written yet]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  negativeControl: stub.negativeControl,
  async run(ctx) {
    const role = ctx.castMode?.kind === "single" ? ctx.castMode.role : null;
    if (role !== "challenger" && role !== "challenged") throw new HarnessError(`TS-20 runs with Blue as an athlete (this run: ${role ?? "three simulators"})`);
    await ownWeightMatch(ctx, role, (side, matchId, red) => d12(ctx, side, matchId, red));
  },
};
export default scenario;

async function d12(ctx: ScenarioCtx, side: MatchSide, matchId: string, red: MobileOpponent): Promise<void> {
  const sim = ctx.sim("blue");
  const blueId = ctx.ids.blue;
  await expectOwnWeightMatch(ctx, matchId, true);
  await ctx.step("Blue reaches the own-weight face-off (Ready at)", () => sim.idb.waitFor(READY_AT, T.step));
  try {
    await ctx.step(`arm the interceptor live: hold Blue's start_match ${HOLD_MS} ms`, () => sendLive(red.client, blueId, DevSim.delay("start_match", HOLD_MS, true)));
    await pace(800);
    ctx.eq("bot:red-ready", null, await ctx.step("Red taps Ready at (precondition)", () => side.markReadyOwnWeight()));
    await ctx.step("Blue taps Ready at", () => sim.idb.tapQ({ ...READY_AT, enabled: true }, 10_000));
    const both = await pollUntil("both ready rows", async () => {
      const r = await tkDb.ready(matchId);
      return r.length >= 2 ? r : undefined;
    }, { timeoutMs: T.db }).catch(() => tkDb.ready(matchId));
    ctx.eq("env:both-ready-before-the-edit", [blueId, red.me.id].sort(), [...both].sort());
    await ctx.expect("logs:blue-start-held-by-the-interceptor", true, () =>
      pollUntil("the app's held start_match", () => (/\[dev-sim\] delaying rpc start_match/.test(ctx.metro.slice(ctx.metroStart)) ? true : undefined), { timeoutMs: 8_000 }),
    );
    const heldAt = Date.now();

    const edited = await ctx.step(`Red edits its weight to ${RED_NEW_LBS} (Not my weight? Edit)`, () => side.reweighOwnWeight(RED_NEW_LBS));
    ctx.eq("bot:red-edit-ok", null, edited);
    ctx.eq("db:the-edit-cleared-both-readies", [], await tkDb.ready(matchId), "D-12");
    ctx.eq("server:start-refused-athletes-not-ready-after-the-edit", "athletes_not_ready", await rawStart(red.client, matchId));

    // The UPDATED block's View testID (own-weight-updated) is a container idb does not list: read its
    // two texts, the tag TKS-161 and the line TKS-160 naming Red's new weight.
    const updated = await pollUntil(
      "Blue's UPDATED tag and line",
      async () => {
        const els = await sim.idb.describe();
        const tag = els.some((e) => e.AXLabel === "UPDATED");
        const line = els.find((e) => /changed their weight to .* lbs\. Check it, then tap Ready again\.$/.test(e.AXLabel ?? ""))?.AXLabel;
        return tag && line ? line : undefined;
      },
      { timeoutMs: 10_000 },
    ).catch(() => null);
    ctx.eq("ui:updated-tag-and-line-shown", true, !!updated && updated.includes(`${RED_NEW_LBS.toFixed(1)} lbs`), updated ?? "no UPDATED tag and line");
    const again = await pollUntil("Ready at offered again", async () => (await sim.idb.find(READY_AT))?.AXLabel ?? undefined, { timeoutMs: 10_000 }).catch(() => null);
    ctx.eq("ui:ready-offered-again-at-the-new-weight", true, !!again && again.includes(RED_NEW_LBS.toFixed(1)), again ?? "no Ready at");

    // The held call lands after the edit and must start nothing.
    await pace(Math.max(0, heldAt + HOLD_MS + 3_000 - Date.now()));
    const still = await tkDb.match(matchId);
    ctx.eq("db:the-held-start-started-nothing", { status: "pending", started: false }, { status: still?.status ?? null, started: !!still?.started_at });
  } finally {
    await sendLive(red.client, blueId, DevSim.rpcOff).catch(() => undefined);
  }
  ctx.skip("server:stale-tap-refused-weight-changed-with-no-toast", "needs Blue's view frozen across the edit (interceptor on the state reads): not written yet");
  ctx.skip("ui:own-edit-and-big-change-tap", "Blue's own edit through the edit sheet: not written yet");
  ctx.skip("db:trace-tag", "the weight trace's tag for the edit: not written yet");

  // A second ready from both starts the match.
  const botRun = side.readyOwnWeight(T.handshake, { tapReady: true });
  botRun.catch(() => undefined);
  await ctx.step("Blue taps Ready at again", () => sim.idb.tapQ({ ...READY_AT, enabled: true }, 10_000));
  await Promise.all([
    ctx.step("the bot follows or wins the start race", () => botRun),
    ctx.step("Blue reaches the live step", async () => {
      await ctx.ui.waitStep("live", T.handshake);
      await ctx.ui.waitLiveScreen(T.step + 10_000);
    }),
  ]);
  const live = await tkDb.match(matchId);
  ctx.eq("db:started-after-the-second-ready", "in_progress", live?.status ?? null);
  const trace = await queryJson<{ source: string; after_ready: boolean }>(
    `select source, after_ready from public.match_weight_trace where match_id = ${lit(matchId)} and athlete_id = ${lit(red.me.id)} order by created_at`,
  );
  ctx.info("db:red-weight-trace", "Red's weight trace rows", trace);
  await blueEnds(ctx, side);
  await blueRecordsDraw(ctx, side);
  await bothConfirm(ctx, side);
  await checkSummary(ctx, "DRAW", null);
  await exitToArena(ctx);
}
