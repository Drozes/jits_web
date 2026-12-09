import type { Scenario, ScenarioCtx } from "../context";
import type { MatchSide } from "../../bot/match-side";
import type { Client, MobileOpponent } from "../../bot/opponent";
import { lit, queryJson } from "../../lib/psql";
import { HarnessError, pace, pollUntil } from "../../lib/util";
import { tkDb } from "../../oracle/tk-db";
import { ARENA_GO_LIVE, ARENA_GO_OFFLINE } from "../../sim/screens";
import { T } from "../flows";
import { TKS_STUBS } from "./stubs";
import { appAbsenceIn, appCallsIn, openGatewayWindow, type GatewayWindow } from "../../lib/kong";
import { READY_AT } from "./ts01-happy-path";
import { blueLeavesTheCancelVerdict, tapInView, finishWithADraw, bothLive, blueTapsReadyAt, expectOwnWeightMatch, ownWeightMatch } from "./ts19-own-weight-happy";

import { withFlagCancelsAged } from "../../fixtures/timekeeper";
import { TIMEKEEPER_COPY as C } from "../../../../apps/mobile/lib/match-flow/timekeeper-copy";
/**
 * TS-21 (plan 7.5): the two-athlete weight flag, Blue on the simulator.
 *  - "blue-keeps": Red flags Blue; Blue answers "My weight is right" (the
 *    simulator's write: the flag row `answered`/`kept`); Red continues; Blue
 *    readies again; the app starts the match.
 *  - "flag-holds-the-start" (REVIEW-H-r4 R4-M1): both ready rows stand while
 *    Blue's own flag waits for Blue's decision; over a window longer than the
 *    app's retry cap the gateway sees no app start_match; Blue continues (the
 *    simulator's write) and the app starts.
 *  - "blue-cancels": Blue flags Red; Red re-weighs in its answer; Blue
 *    cancels: `weight_dispute`, and Red is told.
 * Not covered yet (recorded skipped): re-weigh then continue, the 2:00
 * timeout, the second athlete's flag, Leave during an unanswered flag.
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-21")!;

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
  title: `${stub.covers} [keep and continue; the flag holds the start; flag, re-weigh, cancel; timeout, second flag and Leave not written yet]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  async run(ctx) {
    const role = ctx.castMode?.kind === "single" ? ctx.castMode.role : null;
    if (role !== "challenger" && role !== "challenged") throw new HarnessError(`TS-21 runs with Blue as an athlete (this run: ${role ?? "three simulators"})`);
    await ownWeightMatch(ctx, role, (side, matchId, red) => blueKeeps(ctx, side, matchId, red));
    await ownWeightMatch(ctx, role, (side, matchId, red, gateway) => flagHoldsTheStart(ctx, side, matchId, red, gateway));
    // REVIEW-H-r8 m3: earlier harness runs' cancels would hide Blue's Cancel (B-42's soft limit): aged, then put back.
    await withFlagCancelsAged(ctx.ids.blue, [ctx.ids.blue, ctx.ids.red, ctx.ids.green], () => ownWeightMatch(ctx, role, (side, matchId, red) => blueCancels(ctx, side, matchId, red)), (w, p) => ctx.trace.note("harness", w, p));
    ctx.skip("db:re-weigh-then-continue", "the subject re-weighs in the answer and the flagger continues: not written yet (re-weigh is covered by the cancel case)");
    ctx.skip("db:2-00-timeout-continues", "the 2:00 decision lapse: not written yet");
    ctx.skip("ui:second-athletes-flag", "a second flag by the other athlete: not written yet");
    ctx.skip("ui:leave-during-an-unanswered-flag", "Leave with the flag unanswered: not written yet");
  },
};
export default scenario;

/**
 * Red flags Blue; Blue answers "My weight is right" on the subject panel
 * (the simulator's write); Red continues; Blue readies again if the flag
 * cleared its ready (it does: the flagged athlete's row is deleted); the
 * app starts the match.
 */
async function blueKeeps(ctx: ScenarioCtx, side: MatchSide, matchId: string, red: MobileOpponent): Promise<void> {
  const sim = ctx.sim("blue");
  await expectOwnWeightMatch(ctx, matchId, true);
  await ctx.step("Blue reaches the own-weight face-off (Ready at)", () => sim.idb.waitFor(READY_AT, T.step));
  const flagged = await ctx.step("Red flags Blue's weight (precondition)", () => raw(red.client, "flag_opponent_weight", { p_match_id: matchId }));
  ctx.eq("bot:red-flagged", null, flagged.code);
  await ctx.frameWhen("P-TKS-04/3", { id: "weight-flag-keep" });
  // VISUAL-CONFORMANCE r2-5 (--frames only): the keyboard over the flagged panel's weight field (on the SE).
  if (ctx.opts.frames) {
    // Evidence only: a raw press at the field's centre once scrolled into view (the guard's re-resolution
    // picked another element on the SE, run 184), then the frame with the keyboard up.
    const field = await ctx.idb.waitFor({ id: "weight-flag-answer-input" }, 5_000).catch(() => null);
    if (field) {
      const el = ctx.idb.onScreen(field) ? field : await ctx.idb.scrollTo({ id: "weight-flag-answer-input" });
      await ctx.idb.probeTap(el.frame.x + el.frame.width / 2, el.frame.y + el.frame.height / 2);
      await ctx.frameAfter("P-TKS-04/3", 1_200, "keyboard up");
      await ctx.ui.dismissKeyboard();
    }
  }
  await ctx.step("Blue answers on the subject panel: my weight is right", () => tapInView(ctx, { id: "weight-flag-keep", label: /^My weight is right: \d+\.\d lbs$/ }, T.step));
  const answered = await pollUntil("the flag answered", async () => {
    const f = await flagRow(matchId);
    return f && f.status === "answered" ? f : undefined;
  }, { timeoutMs: T.db }).catch(() => flagRow(matchId));
  ctx.eq("db:blue-kept-the-weight", { subject: ctx.ids.blue, status: "answered", answer: "kept" }, { subject: answered?.subject_id ?? null, status: answered?.status ?? null, answer: answered?.answer ?? null });
  const decided = await ctx.step("Red continues (precondition)", () => raw(red.client, "decide_weight_flag", { p_match_id: matchId, p_decision: "continue" }));
  ctx.eq("bot:red-continued", null, decided.code);
  // The bot never starts: only the app's auto-start can.
  const botRun = side.readyOwnWeight(T.handshake, { tapReady: true, autoStart: false });
  botRun.catch(() => undefined);
  // The kept answer readies the subject again (answer_weight_flag writes Blue's match_ready row), so Blue
  // taps Ready only if its row is not there; Red's ready then lets the app start.
  // REVIEW-H-r5 R7 n-2: the kept answer readies the subject (answer_weight_flag writes Blue's
  // match_ready row; seen on run 2026-12-09T04-33-55-971Z): asserted; the tap only keeps the case going if not.
  const blueRow = (await tkDb.ready(matchId)).includes(ctx.ids.blue);
  ctx.eq("db:the-kept-answer-readies-blue", true, blueRow, "Blue's match_ready row after Blue kept its weight and Red continued");
  if (!blueRow) await blueTapsReadyAt(ctx, "after the flag", true);
  await bothLive(ctx, botRun);
  // Red's own decide wrote this row: a bot: record; the consequence (the start) is the proof.
  const closed = await flagRow(matchId);
  ctx.eq("bot:flag-closed-continued", { status: "closed", outcome: "continued" }, { status: closed?.status ?? null, outcome: closed?.outcome ?? null });
  await finishWithADraw(ctx, side);
}

/** Longer than the app's retry cap after a failed start (PERSISTENT_RETRY_CAP_MS, 8 s) with margin. */
const HOLD_WATCH_MS = 15_000;

/**
 * REVIEW-H-r4 R4-M1: the automatic start never fires while a flag is open.
 * Blue readies first (Red not yet ready, so nothing can start), then Blue
 * flags Red from the opponent card; Red keeps its weight and readies again,
 * so BOTH ready rows stand while the flag waits for Blue's decision and no
 * start call is in flight. Over a window longer than the app's retry cap,
 * the gateway must see NO app `start_match`. Then Blue continues (the
 * simulator's write) and the app starts the match.
 * Probe (request only, `MATCH_LOOP_PROBE=fake-app-start`): one start_match
 * sent with the app's user agent inside the window stands in for a broken
 * app, and `app:no-start-call-while-the-flag-is-open` must then go red.
 */
async function flagHoldsTheStart(ctx: ScenarioCtx, side: MatchSide, matchId: string, red: MobileOpponent, gateway: GatewayWindow): Promise<void> {
  const sim = ctx.sim("blue");
  await expectOwnWeightMatch(ctx, matchId, true);
  await ctx.step("Blue reaches the own-weight face-off (Ready at)", () => sim.idb.waitFor(READY_AT, T.step));
  await blueTapsReadyAt(ctx, "before the flag (Red not ready)", false);
  const blueReady = await pollUntil("Blue's ready row", async () => ((await tkDb.ready(matchId)).includes(ctx.ids.blue) ? true : undefined), { timeoutMs: T.db }).catch(() => false);
  ctx.eq("env:blue-ready-before-the-flag", true, blueReady);
  await ctx.step("Blue questions Red's weight from the opponent card", () => tapInView(ctx, { id: "own-weight-flag-link" }, T.step));
  await ctx.step("Blue asks Red to re-weigh", () => tapInView(ctx, { id: "weight-flag-ask", label: "Ask them to re-weigh" }, T.step));
  const open = await pollUntil("Blue's flag", async () => (await flagRow(matchId)) ?? undefined, { timeoutMs: T.db }).catch(() => null);
  ctx.eq("db:blue-flagged-red", { flagger: ctx.ids.blue, subject: red.me.id, status: "open" }, { flagger: open?.flagger_id ?? null, subject: open?.subject_id ?? null, status: open?.status ?? null });
  const blueSeen = (await side.ownWeightState())?.weights.find((w) => w.athleteId === ctx.ids.blue)?.weight ?? null;
  const kept = await ctx.step("Red keeps its weight (precondition)", () => raw(red.client, "answer_weight_flag", { p_match_id: matchId, p_new_weight: null, p_opponent_weight_seen: blueSeen }));
  ctx.eq("bot:red-kept-its-weight", null, kept.code);
  // The window opens before Red's ready: from here until Blue decides, both readies may stand.
  const watch = await openGatewayWindow(ctx.cfg);
  const readied = await ctx.step("Red readies while the flag waits for Blue's decision (precondition)", () => raw(red.client, "mark_match_ready", { p_match_id: matchId, p_opponent_weight_seen: blueSeen }));
  ctx.eq("bot:red-ready-during-the-flag", null, readied.code);
  const rows = await tkDb.ready(matchId);
  const f = await flagRow(matchId);
  ctx.eq("env:both-ready-with-the-flag-open", { ready: [ctx.ids.blue, red.me.id].sort(), flag: "answered" }, { ready: [...rows].sort(), flag: f?.status ?? null });
  if (process.env.MATCH_LOOP_PROBE === "fake-app-start") {
    const token = (await red.client.auth.getSession()).data.session?.access_token;
    await fetch(`${ctx.cfg.supabaseUrl}/rest/v1/rpc/start_match`, {
      method: "POST",
      headers: { apikey: ctx.cfg.publishableKey, Authorization: `Bearer ${token}`, "Content-Type": "application/json", "User-Agent": "ELORATED/probe CFNetwork/0 Darwin/0" },
      body: JSON.stringify({ p_match_id: matchId }),
    }).catch(() => undefined);
    ctx.info("env:probe-fake-app-start", "PROBE: one start_match with the app's user agent inside the window; this run must be red", true);
  }
  await pace(HOLD_WATCH_MS);
  const absent = await appAbsenceIn(ctx.cfg, watch, "start_match");
  ctx.eq("app:no-start-call-while-the-flag-is-open", 0, absent.calls.length, `the app's start_match at the gateway over ${HOLD_WATCH_MS} ms with both readies standing and the flag open`);
  const still = await tkDb.match(matchId);
  ctx.eq("db:the-match-stays-pending-while-the-flag-is-open", { status: "pending", started: false }, { status: still?.status ?? null, started: !!still?.started_at });

  const botRun = side.readyOwnWeight(T.handshake, { tapReady: false, autoStart: false });
  botRun.catch(() => undefined);
  await ctx.frameWhen("P-TKS-04/5", { id: "weight-flag-continue" }, 15_000, "kept");
  await ctx.step("Blue decides: weight's fine, continue", () => tapInView(ctx, { id: "weight-flag-continue", label: "Weight's fine, continue" }, T.step));
  const closed = await pollUntil("the flag closed", async () => {
    const x = await flagRow(matchId);
    return x && x.status === "closed" ? x : undefined;
  }, { timeoutMs: T.db }).catch(() => flagRow(matchId));
  ctx.eq("db:blue-continued", { status: "closed", outcome: "continued" }, { status: closed?.status ?? null, outcome: closed?.outcome ?? null });
  await bothLive(ctx, botRun);
  const starts = await appCallsIn(ctx.cfg, gateway, "start_match");
  ctx.eq("app:started-after-the-decision", true, starts.includes(200), JSON.stringify(starts));
  await finishWithADraw(ctx, side);
}

export async function blueCancels(ctx: ScenarioCtx, side: MatchSide, matchId: string, red: MobileOpponent): Promise<void> {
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
  await ctx.frameWhen("P-TKS-04/5", { id: "weight-flag-cancel" }, 15_000, "re-weighed");
  await ctx.step("Blue decides: still not right, cancel match", () => tapInView(ctx, { id: "weight-flag-cancel", label: "Still not right, cancel match" }, T.step));
  const m = await tkDb.waitMatch(matchId, "cancelled", (x) => x.status === "cancelled", T.db).catch(() => tkDb.match(matchId));
  const reason = (await queryJson<{ cancel_reason: string | null }>(`select cancel_reason from public.matches where id = ${lit(matchId)}`))[0]?.cancel_reason ?? null;
  ctx.eq("db:cancelled-as-a-weight-dispute", { status: "cancelled", reason: "weight_dispute" }, { status: m?.status ?? null, reason });
  // B-35: the other athlete is told, subject the flagger (Blue), who gets no notice.
  const told = await queryJson<{ recipient_athlete_id: string; subject_athlete_id: string; reason: string | null }>(
    `select recipient_athlete_id, subject_athlete_id, reason from public.social_notifications where match_id = ${lit(matchId)} and kind = 'match_weight_dispute'`,
  );
  ctx.eq("db:the-other-athlete-told-of-the-cancel", [{ recipient: red.me.id, subject: ctx.ids.blue }], told.map((t) => ({ recipient: t.recipient_athlete_id, subject: t.subject_athlete_id })));
  await blueLeavesTheCancelVerdict(ctx, C["TKS-V11"]({ athleteB: "D. Red" }));
}
