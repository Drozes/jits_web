import type { Scenario, ScenarioCtx } from "../context";
import type { MatchSide } from "../../bot/match-side";
import type { Client, MobileOpponent } from "../../bot/opponent";
import { lit, queryJson } from "../../lib/psql";
import { HarnessError, pace, pollUntil } from "../../lib/util";
import { tkDb } from "../../oracle/tk-db";
import { ARENA_GO_LIVE, ARENA_GO_OFFLINE } from "../../sim/screens";
import { DevSim, sendLive } from "../../sim/dev-sim";
import { T } from "../flows";
import { TKS_STUBS } from "./stubs";
import { READY_AT } from "./ts01-happy-path";
import { tapInView, finishWithADraw, bothLive, blueTapsReadyAt, expectOwnWeightMatch, ownWeightMatch } from "./ts19-own-weight-happy";

/**
 * TS-21 (plan 7.5): the two-athlete weight flag, Blue on the simulator.
 *  - Case "blue-keeps": Red's bot flags Blue's weight; Blue answers "My
 *    weight is right" on the subject panel (the simulator's write: the flag
 *    row `answered`/`kept`); with both ready rows and the flag still open the
 *    match does not start by itself; Red continues and the match starts.
 *  - Case "blue-cancels": Blue flags Red from the opponent card (the
 *    simulator's write: an open flag, flagger Blue); Red's bot re-weighs in
 *    its answer; Blue taps "Still not right, cancel match": the match is
 *    cancelled with reason `weight_dispute`.
 * Not covered yet (recorded skipped): the 2:00 timeout that continues, the
 * second athlete's flag, Leave during an unanswered flag.
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-21")!;
/** How long the interceptor holds Blue's start_match while the flag lands. */
const HOLD_MS = 12_000;

type Raw = { code: string | null };
async function raw(client: Client, name: string, args: Record<string, unknown>): Promise<Raw> {
  const { data, error } = await (client as unknown as { rpc: (n: string, a: unknown) => Promise<{ data: unknown; error: { hint?: string | null; message?: string } | null }> }).rpc(name, args);
  if (error) return { code: error.hint || error.message || "error" };
  const row = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  return { code: row && row.ok === false ? String(row.code ?? "not_ok") : null };
}

const flagRow = async (matchId: string) =>
  (await queryJson<{ flagger_id: string; subject_id: string; status: string; outcome: string | null; answer: string | null }>(
    `select flagger_id, subject_id, status, outcome, answer from public.match_weight_flags where match_id = ${lit(matchId)} order by opened_at desc limit 1`,
  ))[0] ?? null;

const scenario: Scenario = {
  id: "TS-21",
  tier: "tks",
  title: `${stub.covers} [keep and continue; flag, re-weigh, cancel; timeout, second flag and Leave not written yet]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  async run(ctx) {
    const role = ctx.castMode?.kind === "single" ? ctx.castMode.role : null;
    if (role !== "challenger" && role !== "challenged") throw new HarnessError(`TS-21 runs with Blue as an athlete (this run: ${role ?? "three simulators"})`);
    await ownWeightMatch(ctx, role, (side, matchId, red) => blueKeeps(ctx, side, matchId, red));
    await ownWeightMatch(ctx, role, (side, matchId, red) => blueCancels(ctx, side, matchId, red));
    ctx.skip("db:re-weigh-then-continue", "the subject re-weighs in the answer and the flagger continues: not written yet (re-weigh is covered by the cancel case)");
    ctx.skip("db:2-00-timeout-continues", "the 2:00 decision lapse: not written yet");
    ctx.skip("ui:second-athletes-flag", "a second flag by the other athlete: not written yet");
    ctx.skip("ui:leave-during-an-unanswered-flag", "Leave with the flag unanswered: not written yet");
  },
};
export default scenario;

async function blueKeeps(ctx: ScenarioCtx, side: MatchSide, matchId: string, red: MobileOpponent): Promise<void> {
  const sim = ctx.sim("blue");
  await expectOwnWeightMatch(ctx, matchId, true);
  await ctx.step("Blue reaches the own-weight face-off (Ready at)", () => sim.idb.waitFor(READY_AT, T.step));
  // Both ready with Blue's start held (interceptor, the simulator's client only), then the flag lands
  // before the held start: the start must not happen while the flag is open.
  try {
    await ctx.step(`arm the interceptor live: hold Blue's start_match ${HOLD_MS} ms`, () => sendLive(red.client, ctx.ids.blue, DevSim.delay("start_match", HOLD_MS, true)));
    await pace(800);
    ctx.eq("bot:red-ready", null, await side.markReadyOwnWeight());
    await blueTapsReadyAt(ctx, "before the flag", true);
    await pollUntil("both ready rows", async () => ((await tkDb.ready(matchId)).length >= 2 ? true : undefined), { timeoutMs: T.db }).catch(() => false);
    const heldAt = Date.now();
    const flagged = await ctx.step("Red flags Blue's weight (precondition)", () => raw(red.client, "flag_opponent_weight", { p_match_id: matchId }));
    ctx.eq("bot:red-flagged", null, flagged.code);
    // REVIEW-H-r3 MJ1: from here until Red decides, the app must make NO start call. The
    // interceptor stays armed and logs every attempt ("[dev-sim] delaying rpc start_match");
    // the call held before the flag logged its line before this offset.
    const flagOffset = ctx.metro.offset();
    await ctx.step("Blue answers on the subject panel: my weight is right", () => tapInView(ctx, { id: "weight-flag-keep", label: /^My weight is right: \d+\.\d lbs$/ }, T.step));
    const answered = await pollUntil("the flag answered", async () => {
      const f = await flagRow(matchId);
      return f && f.status === "answered" ? f : undefined;
    }, { timeoutMs: T.db }).catch(() => flagRow(matchId));
    ctx.eq("db:blue-kept-the-weight", { subject: ctx.ids.blue, status: "answered", answer: "kept" }, { subject: answered?.subject_id ?? null, status: answered?.status ?? null, answer: answered?.answer ?? null });
    await pace(Math.max(0, heldAt + HOLD_MS + 3_000 - Date.now()));
    const held = await tkDb.match(matchId);
    ctx.eq("db:the-match-stays-pending-while-the-flag-is-open", { status: "pending", started: false }, { status: held?.status ?? null, started: !!held?.started_at });
    const attempts = (ctx.metro.slice(flagOffset).match(/\[dev-sim\] delaying rpc start_match/g) ?? []).length;
    ctx.eq("app:no-start-call-while-the-flag-is-open", 0, attempts, "the interceptor's log of the app's start_match attempts since the flag opened");
  } finally {
    await sendLive(red.client, ctx.ids.blue, DevSim.rpcOff).catch(() => undefined);
  }
  ctx.info("db:ready-rows-after-the-flag", "who is still ready once the flag is answered", await tkDb.ready(matchId));

  const botRun = side.readyOwnWeight(T.handshake, { tapReady: true });
  botRun.catch(() => undefined);
  const decided = await ctx.step("Red continues (precondition)", () => raw(red.client, "decide_weight_flag", { p_match_id: matchId, p_decision: "continue" }));
  ctx.eq("bot:red-continued", null, decided.code);
  // Blue taps Ready again only if the flag cleared Blue's row (the button is back).
  const again = await pollUntil("Ready at offered again", async () => ((await sim.idb.find({ ...READY_AT, enabled: true })) ? true : undefined), { timeoutMs: 5_000 }).catch(() => false);
  if (again) await blueTapsReadyAt(ctx, "after the flag", false);
  ctx.info("ui:blue-ready-again-needed", "whether Blue had to tap Ready again after the flag", again);
  await bothLive(ctx, botRun);
  // Red's own decide wrote this row: a bot: record; the consequence (the start) is the proof.
  const closed = await flagRow(matchId);
  ctx.eq("bot:flag-closed-continued", { status: "closed", outcome: "continued" }, { status: closed?.status ?? null, outcome: closed?.outcome ?? null });
  await finishWithADraw(ctx, side);
}

async function blueCancels(ctx: ScenarioCtx, side: MatchSide, matchId: string, red: MobileOpponent): Promise<void> {
  const sim = ctx.sim("blue");
  await expectOwnWeightMatch(ctx, matchId, true);
  await ctx.step("Blue reaches the own-weight face-off (Ready at)", () => sim.idb.waitFor(READY_AT, T.step));
  await ctx.step("Blue questions Red's weight from the opponent card", () => tapInView(ctx, { id: "own-weight-flag-link" }, T.step));
  await ctx.step("Blue asks Red to re-weigh", () => tapInView(ctx, { id: "weight-flag-ask", label: "Ask them to re-weigh" }, T.step));
  const open = await pollUntil("Blue's flag", async () => {
    const f = await flagRow(matchId);
    return f ? f : undefined;
  }, { timeoutMs: T.db }).catch(() => null);
  ctx.eq("db:blue-flagged-red", { flagger: ctx.ids.blue, subject: red.me.id, status: "open" }, { flagger: open?.flagger_id ?? null, subject: open?.subject_id ?? null, status: open?.status ?? null });

  const blueSeen = (await side.ownWeightState())?.weights.find((w) => w.athleteId === ctx.ids.blue)?.weight ?? null;
  const answered = await ctx.step("Red re-weighs in its answer (precondition)", () => raw(red.client, "answer_weight_flag", { p_match_id: matchId, p_new_weight: 175, p_opponent_weight_seen: blueSeen }));
  ctx.eq("bot:red-answered-with-a-new-weight", null, answered.code);
  await ctx.step("Blue decides: still not right, cancel match", () => tapInView(ctx, { id: "weight-flag-cancel", label: "Still not right, cancel match" }, T.step));
  const m = await tkDb.waitMatch(matchId, "cancelled", (x) => x.status === "cancelled", T.db).catch(() => tkDb.match(matchId));
  const reason = (await queryJson<{ cancel_reason: string | null }>(`select cancel_reason from public.matches where id = ${lit(matchId)}`))[0]?.cancel_reason ?? null;
  ctx.eq("db:cancelled-as-a-weight-dispute", { status: "cancelled", reason: "weight_dispute" }, { status: m?.status ?? null, reason });
  // B-35: the other athlete is told, subject the flagger (Blue), who gets no notice.
  const told = await queryJson<{ recipient_athlete_id: string; subject_athlete_id: string; reason: string | null }>(
    `select recipient_athlete_id, subject_athlete_id, reason from public.social_notifications where match_id = ${lit(matchId)} and kind = 'match_weight_dispute'`,
  );
  ctx.eq("db:the-other-athlete-told-of-the-cancel", [{ recipient: red.me.id, subject: ctx.ids.blue }], told.map((t) => ({ recipient: t.recipient_athlete_id, subject: t.subject_athlete_id })));
  await ctx.step("Blue is back on the Arena", () => ctx.idb.waitAny([ARENA_GO_LIVE, ARENA_GO_OFFLINE], T.step + 10_000));
}
