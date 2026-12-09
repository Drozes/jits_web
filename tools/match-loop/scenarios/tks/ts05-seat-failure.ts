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
import { queueShape, READY_AT, requestOf, setPrePicks } from "./ts01-happy-path";
import { simulatorSeated, type SeatedSim } from "./ts27-camera-denied";
import { TIMEKEEPER_COPY as C } from "../../../../apps/mobile/lib/match-flow/timekeeper-copy";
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
  title: `${stub.covers} [athlete roles: camera_denied and left; timekeeper role: the simulator leaves; away, camera not ready and consent refused not written yet]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  negativeControl: stub.negativeControl,
  async run(ctx) {
    const role = ctx.castMode?.kind === "single" ? ctx.castMode.role : null;
    if (role !== "challenger" && role !== "challenged" && role !== "timekeeper") throw new HarnessError("TS-05 runs one simulator per role");
    await recordControlSetting(ctx, stub);
    if (role === "timekeeper") {
      const cast = ctx.requireCast();
      await simulatorSeated(
        ctx,
        { challenger: cast.challenger.account as "red", challenged: cast.challenged.account as "green" },
        { config: DevSim.cameraReady, label: "the simulated camera", seatedOracle: "leave" },
        (seated) => simulatorLeaves(ctx, seated),
      );
      ctx.skip("db:the-simulators-other-causes", "the simulator's camera_denied is TS-27; away, camera not ready and consent refused from the simulator: not written yet");
      return;
    }
    await seatFailures(ctx, role);
    ctx.skip("db:away-and-camera-not-ready-causes", "the away and camera-not-ready causes need the sweeps' time: not written yet");
    ctx.skip("db:consent-refused-cause", "consent_refused needs a third timekeeper account: not written yet");
  },
};
export default scenario;

/**
 * TS-05 with the simulator as the timekeeper: seated, both athletes ready
 * (bots), the simulator taps Leave on its face-off and confirms TK-K14's
 * Leave (the simulator's write, `leave_match_as_timekeeper`). Both readies
 * must survive (postgres, the control's named oracle), the seat end as
 * `left_prestart`, and Gold is asked next.
 */
async function simulatorLeaves(ctx: ScenarioCtx, s: SeatedSim): Promise<void> {
  const sim = ctx.sim("blue");
  const leave = C["TK-K14"]({ a: "D. Red", b: "D. Green" });
  await ctx.step("the simulator taps Leave on its face-off", () => sim.idb.tapQ({ id: "faceoff-leave" }, 10_000));
  await ctx.step(`the simulator confirms "${leave.confirm}" (TK-K14)`, () => sim.idb.tapQ({ label: leave.confirm, type: "Button" }, 10_000));
  const ended = await pollUntil("the simulator's seat ended", async () => {
    const r = (await queryJson<{ status: string; seat_end_reason: string | null }>(
      `select status, seat_end_reason from public.match_timekeeper_queue where match_id = ${lit(s.mid)} and invitee_id = ${lit(s.tkId)}`,
    ))[0];
    return r && r.status === "seat_ended" ? r : undefined;
  }, { timeoutMs: 20_000 }).catch(() => null);
  const rows = await tkDb.ready(s.mid);
  ctx.eq("db:readies-survive-the-seat-failure", [s.challenger.me.id, s.challenged.me.id].sort(), [...rows].sort(), "the control's named oracle");
  ctx.eq("db:the-simulator-left-prestart", { status: "seat_ended", seat_end_reason: "left_prestart" }, ended);
  const q = await pollUntil("Gold asked next", async () => {
    const shape = await queueShape(s.mid, s.name);
    return shape.some((x) => x.startsWith("2:gold:asking")) ? shape : undefined;
  }, { timeoutMs: TK.db }).catch(() => queueShape(s.mid, s.name));
  ctx.eq("db:the-next-name-is-asked", true, q.some((x) => x.startsWith("2:gold:asking")), JSON.stringify(q));
  const home = await pollUntil("the simulator off the match", async () => ((await sim.idb.describe()).some((e) => e.AXUniqueId === "header-elo") ? true : undefined), { timeoutMs: 15_000 }).catch(() => false);
  ctx.eq("ui:the-simulator-is-back-on-a-tab", true, home);
  const cancel = await ctx.step("Red cancels the match (cleanup)", () => cancelSessionMatch(s.challenger.client, s.mid));
  ctx.eq("bot:red-cancelled", true, cancel.ok);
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

async function afterFailure(ctx: ScenarioCtx, matchId: string, red: MobileOpponent, tkId: string, label: "first" | "second", reason: string): Promise<void> {
  const sim = ctx.sim("blue");
  const both = [ctx.ids.blue, red.me.id].sort();
  // The server rule first (the control's named oracle on the first failure): the unseat kept both readies.
  const rows = await tkDb.ready(matchId);
  if (label === "first") ctx.eq("db:readies-survive-the-seat-failure", both, [...rows].sort());
  else ctx.eq("db:readies-survive-the-second-seat-failure", both, [...rows].sort());
  const q = await pollUntil("the seat ended", async () => {
    const r = await queueRow(matchId, tkId);
    return r && r.status === "seat_ended" ? r : undefined;
  }, { timeoutMs: TK.db }).catch(() => queueRow(matchId, tkId));
  // REVIEW-H-r4 R4-M3: the reason the server computed, as a real oracle.
  ctx.eq(`db:${label}-seat-ended-${reason}`, { status: "seat_ended", seat_end_reason: reason }, q ? { status: q.status, seat_end_reason: q.seat_end_reason } : null);
  if (label === "first") {
    // The athletes' finder line (TKS-081): "{timekeeper} can't film. We asked {bench}."
    const line = await pollUntil("Blue's crew line", async () => (await sim.idb.describe()).find((e) => /can't film\. We asked /.test(e.AXLabel ?? ""))?.AXLabel ?? undefined, { timeoutMs: 15_000 }).catch(() => null);
    ctx.eq("ui:first-seat-failed-line-tks-081", true, !!line && /We asked D\. Gold\.$/.test(line), line ?? "no TKS-081 line on Blue's crew screen");
    await ctx.frame("P-TKS-01/5");
  } else {
    const screen = (await sim.idb.describe()).map((e) => e.AXLabel ?? "").filter(Boolean).slice(0, 20);
    ctx.info("ui:second-seat-failed-screen", "Blue's crew screen once the last pick left (no name left to ask)", screen);
  }
  // Once Blue's app has reacted (its screen above), the readies are still there: the app did not clear its own.
  const after = await tkDb.ready(matchId);
  ctx.eq(`db:${label}-readies-still-there-after-the-app-reacted`, both, [...after].sort());
}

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
                await afterFailure(ctx, mid, red, greenBase.me.id, "first", "camera_denied");
                void side1;
                const goldReq = await ctx.step("Gold, the next pick, is asked", () => requestOf(mid, goldId));
                // And once more just before the next pick is seated (REVIEW-H-r4 R4-M3).
                ctx.eq("db:readies-still-there-before-the-next-seat", [blueId, red.me.id].sort(), [...(await tkDb.ready(mid))].sort());
                const side2: TimekeeperSide = await ctx.step("Gold accepts and is seated", () => gold.acceptAndSeat(goldReq, [blueId, red.me.id]));
                const l = await ctx.step("Gold leaves before Start", () => raw(goldBase.client, "leave_match_as_timekeeper", { p_match_id: mid }));
                ctx.eq("bot:gold-left", null, l.code);
                await afterFailure(ctx, mid, red, goldId, "second", "left_prestart");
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

  /** Blue picks Green then Gold on the challenge-sent screen (the simulator's write, read back as postgres). */
  async function setPicks(challengeId: string): Promise<void> {
    const gold = ctx.fourthId!;
    const green = ctx.ids.green;
    const name = (id: string) => (id === gold ? "gold" : id === green ? "green" : id.slice(0, 8));
    const picks = await setPrePicks(ctx, challengeId, [green, gold], name);
    ctx.eq("db:the-picks-the-simulator-saved", ["green", "gold"], picks.map(name));
  }
}

