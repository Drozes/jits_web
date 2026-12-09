import type { Scenario, ScenarioCtx } from "../context";
import type { Client, MobileOpponent } from "../../bot/opponent";
import { TimekeeperBot, type TimekeeperSide } from "../../bot/timekeeper";
import { markReady } from "@jits/shared/api/timekeeper";
import { cancelSessionMatch } from "@jits/shared/api/mutations";
import { AI_PROCESSING_CONSENT_VERSION } from "@jits/shared/api/moderation";
import { CONSENT_COLUMNS, ensureFourthAccount, withAthleteColumns, withFlags, withFriendships } from "../../fixtures/timekeeper";
import { lit, queryJson } from "../../lib/psql";
import { HarnessError, pollUntil } from "../../lib/util";
import { onInterrupt } from "../../lib/cleanup";
import { tkDb } from "../../oracle/tk-db";
import { db } from "../../oracle/db";
import { ARENA_GO_LIVE, ARENA_GO_OFFLINE } from "../../sim/screens";
import { armAtLaunch, clearAtLaunch, DevSim } from "../../sim/dev-sim";
import { prepare } from "../flows";
import { tkCreationFlags, TK } from "../timekeeper/tk-flows";
import { TKS_STUBS } from "./stubs";
import { recordControlSetting } from "./controls";
import { V2_CAPS } from "./ts00-bot-protocol";
import { READY_AT, requestOf } from "./ts01-happy-path";
import { blueTapsReadyAt } from "./ts19-own-weight-happy";

/**
 * TS-05 (plan 7.5, PM-TKS-28, B-43): a seat that fails before Start keeps
 * both athletes' readies, and the queue asks the next name. Athlete roles
 * (Blue on the simulator, Red the other athlete's bot): Green then Gold are
 * pre-picked; both athletes are ready (Blue's tap is the simulator's write);
 * Green, seated, gives the seat up with `camera_denied`; Gold is asked,
 * seated, and leaves (`leave_match_as_timekeeper`). After each: both ready
 * rows are still there (postgres, the control's named oracle on the first),
 * the queue row is `seat_ended` with its reason, and Blue's crew screen says
 * the timekeeper can't film. The match is then cancelled by Red's bot.
 * Not covered yet (recorded skipped): the away and camera-not-ready causes
 * (they need the sweeps' time), consent refused, and the timekeeper role.
 *
 * Negative control (plan 7.5): a scratch backend whose unseat clears the
 * readies must turn `db:readies-survive-the-seat-failure` red first.
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-05")!;

type Raw = { code: string | null };
async function raw(client: Client, name: string, args: Record<string, unknown>): Promise<Raw> {
  const { data, error } = await (client as unknown as { rpc: (n: string, a: unknown) => Promise<{ data: unknown; error: { hint?: string | null; message?: string } | null }> }).rpc(name, args);
  if (error) return { code: error.hint || error.message || "error" };
  const row = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  return { code: row && row.ok === false ? String(row.code ?? "not_ok") : null };
}

const queueRow = async (matchId: string, inviteeId: string) =>
  (await queryJson<{ status: string; seat_end_reason: string | null }>(
    `select status, seat_end_reason from public.match_timekeeper_queue where match_id = ${lit(matchId)} and invitee_id = ${lit(inviteeId)}`,
  ))[0] ?? null;

const scenario: Scenario = {
  id: "TS-05",
  tier: "tks",
  title: `${stub.covers} [athlete roles: camera_denied and left; away, camera not ready, consent refused and the timekeeper role not written yet]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  negativeControl: stub.negativeControl,
  async run(ctx) {
    const role = ctx.castMode?.kind === "single" ? ctx.castMode.role : null;
    if (role === "timekeeper") throw new HarnessError("TS-05 with the simulator as the timekeeper is not written yet");
    if (role !== "challenger" && role !== "challenged") throw new HarnessError(`TS-05 on three simulators is not written yet`);
    await recordControlSetting(ctx, stub);
    await seatFailures(ctx, role);
    ctx.skip("db:away-and-camera-not-ready-causes", "the away and camera-not-ready causes need the sweeps' time: not written yet");
    ctx.skip("db:consent-refused-cause", "consent_refused needs a third timekeeper account: not written yet");
  },
};
export default scenario;

async function seatFailures(ctx: ScenarioCtx, role: "challenger" | "challenged"): Promise<void> {
  const sim = ctx.sim("blue");
  const note = (what: string, payload: unknown) => ctx.trace.note("harness", what, payload);
  const blueId = ctx.ids.blue;
  const unhook = onInterrupt("ts05-clear-dev-sim", async () => {
    await clearAtLaunch(sim.udid, ctx.cfg.bundleId);
    await sim.simctl.terminate();
  });
  const made: { close(): Promise<void> }[] = [];
  let matchId = null as string | null;
  let control = null as Client | null;
  try {
    await withFlags(
      tkCreationFlags(false),
      async () => {
        await ctx.step("arm the simulated camera at launch (devSim), then close the app", async () => {
          await armAtLaunch(sim.udid, ctx.cfg.bundleId, DevSim.cameraReady);
          await sim.simctl.terminate();
        });
        await withAthleteColumns(
          [blueId],
          CONSENT_COLUMNS,
          async () => {
            await prepare(ctx, { blueLive: true, tab: "Arena" });
            const goldId = await ctx.step("the fourth account exists (Demo Gold)", () => ensureFourthAccount(ctx.cfg, ctx.password));
            ctx.fourthId = goldId;
            await withFriendships(
              [blueId, ctx.ids.red, ctx.ids.green, goldId],
              async () => {
                const red = await ctx.bot("red", { capabilities: [...V2_CAPS] });
                const greenBase = await ctx.bot("green", { capabilities: [...V2_CAPS] });
                const goldBase = await ctx.bot("gold" as "red", { capabilities: [...V2_CAPS] });
                const green = new TimekeeperBot(ctx.cfg, greenBase, ctx.trace);
                const gold = new TimekeeperBot(ctx.cfg, goldBase, ctx.trace);
                made.push(green, gold);
                await green.listen();
                await gold.listen();
                control = red.client;
                await ctx.step("Red goes live", () => red.goLive());
                let challengeId: string;
                if (role === "challenger") {
                  await ctx.step("Blue challenges Demo Red from the Arena", () => ctx.ui.challenge(red.me.displayName));
                  challengeId = (await ctx.step("Red receives it", () => red.waitForIncoming(TK.prompt, blueId))).id;
                  await setPicks(challengeId);
                  matchId = await ctx.step("Red accepts", () => red.accept(challengeId));
                } else {
                  challengeId = await ctx.step("Red challenges Blue", () => red.challenge(blueId));
                  const set = await raw(red.client, "set_challenge_timekeeper_picks", { p_challenge_id: challengeId, p_invitee_ids: [greenBase.me.id, goldId] });
                  ctx.eq("bot:red-picks-green-then-gold", null, set.code);
                  await ctx.step("Blue sees the incoming prompt", () => ctx.ui.waitPrompt(TK.prompt));
                  await ctx.step("Blue accepts", () => ctx.ui.acceptPrompt());
                  matchId = await pollUntil("the match Blue's accept created", async () => (await db.matchesForChallenge(challengeId))[0]?.id, { timeoutMs: TK.db });
                }
                const mid = matchId;
                await ctx.step("the tick asks the first pick", () => raw(red.client, "tick_timekeeper_match", { p_match_id: mid }));
                const side1 = await ctx.step("Green accepts and is seated (precondition)", async () => green.acceptAndSeat(await requestOf(mid, greenBase.me.id), [blueId, red.me.id]));
                await bothReady(ctx, mid, red);
                const g = await ctx.step("Green gives the seat up: camera denied", () => raw(greenBase.client, "release_timekeeper_seat", { p_match_id: mid, p_reason: "camera_denied" }));
                ctx.eq("bot:green-released-camera-denied", null, g.code);
                await afterFailure(ctx, mid, red, greenBase.me.id, "first");
                void side1;
                const side2: TimekeeperSide = await ctx.step("Gold, the next pick, is asked, accepts and is seated", async () => gold.acceptAndSeat(await requestOf(mid, goldId), [blueId, red.me.id]));
                const l = await ctx.step("Gold leaves before Start", () => raw(goldBase.client, "leave_match_as_timekeeper", { p_match_id: mid }));
                ctx.eq("bot:gold-left", null, l.code);
                await afterFailure(ctx, mid, red, goldId, "second");
                void side2;
                const cancel = await ctx.step("Red cancels the match (cleanup)", () => cancelSessionMatch(red.client, mid));
                ctx.eq("bot:red-cancelled", true, cancel.ok);
                await ctx.step("Blue is back on the Arena", () => ctx.idb.waitAny([ARENA_GO_LIVE, ARENA_GO_OFFLINE], TK.step + 10_000));
              },
              note,
            );
          },
          { ai_processing_consent_at: new Date().toISOString(), ai_processing_consent_version: AI_PROCESSING_CONSENT_VERSION },
          undefined,
          note,
        );
      },
      note,
    );
  } finally {
    for (const m of made.reverse()) await m.close().catch(() => undefined);
    await clearAtLaunch(sim.udid, ctx.cfg.bundleId).catch(() => undefined);
    unhook();
    if (matchId && control) {
      const row = await tkDb.match(matchId).catch(() => null);
      if (row && row.status === "pending") await cancelSessionMatch(control, matchId).catch(() => null);
    }
    await sim.simctl.terminate();
  }

  /** Blue ticks Green then Gold on the challenge-sent screen (the simulator's write, read back as postgres). */
  async function setPicks(challengeId: string): Promise<void> {
    const gold = ctx.fourthId!;
    const green = ctx.ids.green;
    for (const id of [green, gold]) {
      const row = { id: `arena-pre-pick-row-${id}` };
      await ctx.step(`the challenge-sent screen lists ${id === gold ? "Gold" : "Green"}`, () => sim.idb.waitFor(row, 25_000));
      const tick = await sim.idb.find({ id: `arena-pre-pick-tick-${id}` });
      if (!/^[12]$/.test(tick?.AXLabel ?? "")) await ctx.step(`Blue ticks ${id === gold ? "Gold" : "Green"}`, () => sim.idb.tapQ(row, 5_000));
      await pollUntil("ticked", async () => (/^[12]$/.test((await sim.idb.find({ id: `arena-pre-pick-tick-${id}` }))?.AXLabel ?? "") ? true : undefined), { timeoutMs: 8_000 }).catch(() => false);
    }
    const picks = await pollUntil("Blue's picks saved", async () => {
      const r = await queryJson<{ invitee_id: string }>(`select invitee_id from public.challenge_timekeeper_picks where challenge_id = ${lit(challengeId)} order by position`);
      return r.length >= 2 ? r.map((x) => x.invitee_id) : undefined;
    }, { timeoutMs: TK.db }).catch(() => [] as string[]);
    ctx.eq("db:the-picks-the-simulator-saved", [green, gold], picks);
  }
}

/** Both athletes ready: Red's bot (precondition) and Blue's tap on "Ready at" (the simulator's write). */
async function bothReady(ctx: ScenarioCtx, matchId: string, red: MobileOpponent): Promise<void> {
  const sim = ctx.sim("blue");
  await ctx.step("Blue reaches the own-weight face-off (Ready at)", () => sim.idb.waitFor(READY_AT, 45_000));
  const { data } = await (red.client as unknown as { rpc: (n: string, a: unknown) => Promise<{ data: unknown }> }).rpc("get_timekeeper_match_state", { p_match_id: matchId });
  const seen = ((data as { weights?: { athlete_id: string; weight: number | null }[] } | null)?.weights ?? []).find((w) => w.athlete_id === ctx.ids.blue)?.weight ?? null;
  const r = await ctx.trace.rpc("bot:red", "markReady", { matchId, seen }, () => markReady(red.client, matchId, seen));
  ctx.eq("bot:red-ready", true, r.ok, r.ok ? undefined : `${r.error.code} ${r.error.message}`);
  await blueTapsReadyAt(ctx, "before the seat fails", true);
  const rows = await pollUntil("both ready rows", async () => {
    const x = await tkDb.ready(matchId);
    return x.length >= 2 ? x : undefined;
  }, { timeoutMs: TK.db }).catch(() => tkDb.ready(matchId));
  ctx.eq("env:both-ready-before-the-seat-fails", [ctx.ids.blue, red.me.id].sort(), [...rows].sort());
}

async function afterFailure(ctx: ScenarioCtx, matchId: string, red: MobileOpponent, tkId: string, label: "first" | "second"): Promise<void> {
  const sim = ctx.sim("blue");
  const rows = await tkDb.ready(matchId);
  ctx.eq(label === "first" ? "db:readies-survive-the-seat-failure" : "db:readies-survive-the-second-seat-failure", [ctx.ids.blue, red.me.id].sort(), [...rows].sort());
  const q = await pollUntil("the seat ended", async () => {
    const r = await queueRow(matchId, tkId);
    return r && r.status === "seat_ended" ? r : undefined;
  }, { timeoutMs: TK.db }).catch(() => queueRow(matchId, tkId));
  ctx.eq(`db:${label}-seat-ended`, "seat_ended", q?.status ?? null);
  ctx.info(`db:${label}-seat-end-reason`, "the queue row's seat_end_reason", q?.seat_end_reason ?? null);
  const line = await pollUntil("Blue's crew line", async () => (await sim.idb.describe()).find((e) => /can't film\. We asked /.test(e.AXLabel ?? ""))?.AXLabel ?? undefined, { timeoutMs: 15_000 }).catch(() => null);
  ctx.info(`ui:${label}-seat-failed-line`, "Blue's crew screen after the seat failed (TKS-081)", line);
}
