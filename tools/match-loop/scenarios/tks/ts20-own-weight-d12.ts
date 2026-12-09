import type { Scenario, ScenarioCtx } from "../context";
import type { MatchSide } from "../../bot/match-side";
import type { Client, MobileOpponent } from "../../bot/opponent";
import { lit, queryJson } from "../../lib/psql";
import { HarnessError, pace, pollUntil } from "../../lib/util";
import { tkDb } from "../../oracle/tk-db";
import { DevSim, sendLive } from "../../sim/dev-sim";
import { T } from "../flows";
import { TKS_STUBS } from "./stubs";
import { recordControlSetting } from "./controls";
import { READY_AT } from "./ts01-happy-path";
import { appCallsIn, openGatewayWindow } from "../../lib/kong";
import { botCalls, finishWithADraw, bothLive, blueTapsReadyAt, expectOwnWeightMatch, ownWeightMatch } from "./ts19-own-weight-happy";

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

/**
 * The new weight Red's bot edits to: a small change, under the big-change
 * threshold, on two decimals whose one-decimal label (172.5) differs, so
 * Blue's second ready proves the raw weight went out (REVIEW-H-r3 MJ5).
 */
const RED_NEW_LBS = 172.46;
/** How long the interceptor holds Blue's start_match. */
const HOLD_MS = 12_000;

async function rawStart(ctx: ScenarioCtx, client: Client, matchId: string): Promise<string | null> {
  // Traced as raw:start_match, so the gateway count of the app's calls can subtract it.
  return ctx.trace.rpc("bot:red", "raw:start_match", { matchId }, async () => {
    const { error } = await (client as unknown as { rpc: (n: string, a: unknown) => Promise<{ error: { hint?: string | null; message?: string } | null }> }).rpc("start_match", { p_match_id: matchId });
    return error ? error.hint || error.message || "error" : null;
  });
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
    await recordControlSetting(ctx, stub);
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
    await blueTapsReadyAt(ctx, "first", true);
    const both = await pollUntil("both ready rows", async () => {
      const r = await tkDb.ready(matchId);
      return r.length >= 2 ? r : undefined;
    }, { timeoutMs: T.db }).catch(() => tkDb.ready(matchId));
    ctx.eq("env:both-ready-before-the-edit", [blueId, red.me.id].sort(), [...both].sort());
    await ctx.expect("logs:blue-start-held-by-the-interceptor", true, () =>
      pollUntil("the app's held start_match", () => (/\[dev-sim\] delaying rpc start_match/.test(ctx.metro.slice(ctx.metroStart)) ? true : undefined), { timeoutMs: 8_000 }),
    );
    const heldAt = Date.now();
    // The held call reaches the gateway only when the hold ends, after this marker (REVIEW-H-r4 m-K2).
    const held = await openGatewayWindow(ctx.cfg);

    const edited = await ctx.step(`Red edits its weight to ${RED_NEW_LBS} (Not my weight? Edit)`, () => side.reweighOwnWeight(RED_NEW_LBS));
    ctx.eq("bot:red-edit-ok", null, edited);
    ctx.eq("db:the-edit-cleared-both-readies", [], await tkDb.ready(matchId), "D-12 (the control's named oracle)");
    ctx.eq("server:start-refused-athletes-not-ready-after-the-edit", "athletes_not_ready", await rawStart(ctx, red.client, matchId));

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
    await ctx.frame("P-TKS-03/4");
    ctx.eq("ui:updated-tag-and-line-shown", true, !!updated && updated.includes(`${RED_NEW_LBS.toFixed(1)} lbs`), updated ?? "no UPDATED tag and line");
    // PM-TKS-89: "Ready at" shows at once with the UPDATED state and its "tap Ready again" line, even
    // while this phone's earlier start call is still in flight (held here). EXPECTED RED until the
    // app fix on tks/copy-fix merges into tks/integration (SLICE-H section 9); never weakened.
    const atOnce = await pollUntil("Ready at with the UPDATED state", async () => (await sim.idb.find({ ...READY_AT, enabled: true }))?.AXLabel ?? undefined, { timeoutMs: 5_000 }).catch(() => null);
    ctx.eq("ui:ready-offered-at-once-with-the-updated-line", true, !!atOnce, atOnce ?? "no enabled Ready at within 5 s of UPDATED (PM-TKS-89; expected red until tks/copy-fix merges)");

    // The held call lands after the edit (REVIEW-H-r3 m1): proven by the gateway, where the app's
    // start_match shows as a refused call (4xx) beyond the bot's own raw one, and it starts nothing.
    const landed = await pollUntil(
      "the app's held start_match at the gateway",
      async () => {
        const st = await appCallsIn(ctx.cfg, held, "start_match");
        return st.some((x) => x >= 400) ? st : undefined;
      },
      { timeoutMs: HOLD_MS + 10_000 },
    ).catch(() => null);
    ctx.eq("app:the-held-start-reached-the-server-and-was-refused", true, !!landed, JSON.stringify(landed));
    const still = await tkDb.match(matchId);
    ctx.eq("db:the-held-start-started-nothing", { status: "pending", started: false }, { status: still?.status ?? null, started: !!still?.started_at });
    // After the held call's refusal the app re-reads silently and still offers "Ready at" (my weight, TKS-142).
    const again = await pollUntil("Ready at offered again", async () => (await sim.idb.find({ ...READY_AT, enabled: true }))?.AXLabel ?? undefined, { timeoutMs: 10_000 }).catch(() => null);
    ctx.eq("ui:ready-offered-after-the-held-start-is-refused", true, !!again, again ?? "no enabled Ready at");
  } finally {
    await sendLive(red.client, blueId, DevSim.rpcOff).catch(() => undefined);
  }
  ctx.skip("server:stale-tap-refused-weight-changed-with-no-toast", "needs Blue's view frozen across the edit (interceptor on the state reads): not written yet");
  ctx.skip("ui:own-edit-and-big-change-tap", "Blue's own edit through the edit sheet: not written yet");
  ctx.skip("db:trace-tag", "the weight trace's tag for the edit: not written yet");

  // A second ready from both starts the match.
  const botRun = side.readyOwnWeight(T.handshake, { tapReady: true });
  botRun.catch(() => undefined);
  await blueTapsReadyAt(ctx, "again", false);
  await bothLive(ctx, botRun);
  const live = await tkDb.match(matchId);
  ctx.eq("db:started-after-the-second-ready", "in_progress", live?.status ?? null);
  const trace = await queryJson<{ source: string; after_ready: boolean }>(
    `select source, after_ready from public.match_weight_trace where match_id = ${lit(matchId)} and athlete_id = ${lit(red.me.id)} order by created_at`,
  );
  ctx.info("db:red-weight-trace", "Red's weight trace rows", trace);
  await finishWithADraw(ctx, side);
}
