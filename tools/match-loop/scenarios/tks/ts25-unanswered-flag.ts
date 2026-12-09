import type { Scenario, ScenarioCtx } from "../context";
import type { MatchSide } from "../../bot/match-side";
import type { MobileOpponent } from "../../bot/opponent";
import { lit, queryJson } from "../../lib/psql";
import { HarnessError, pollUntil } from "../../lib/util";
import { tkDb } from "../../oracle/tk-db";
import { T } from "../flows";
import { TKS_STUBS } from "./stubs";
import { appCallsIn, type GatewayWindow } from "../../lib/kong";
import { recordControlSetting } from "./controls";
import { READY_AT } from "./ts01-happy-path";
import { blueLeavesTheCancelVerdict, expectOwnWeightMatch, ownWeightMatch, tapInView } from "./ts19-own-weight-happy";

import { withFlagCancelsAged } from "../../fixtures/timekeeper";
import { TIMEKEEPER_COPY as C } from "../../../../apps/mobile/lib/match-flow/timekeeper-copy";
/**
 * TS-25 (plan 7.5, B-41, D-9): a two-athlete flag nobody answers. Blue (the
 * simulator) questions Red's weight from the opponent card (the flag row is
 * the simulator's write); Red's bot never answers. After the 2:00 answer
 * time a tick marks the flag `unanswered` (postgres: the control's named
 * oracle). In a two-athlete match only the CLIENT tick serves the flag's
 * deadlines (ACCEPTANCE B-35; the cron never does) and no bot ticks, so the
 * lapse is Blue's app's tick, recorded from the gateway (REVIEW-H-r5 m-2); Red's late answer is refused
 * `flag_answer_lapsed` (the server's typed refusal); Blue's no-answer card
 * offers Continue or Cancel; Blue cancels: the match is cancelled
 * `weight_dispute` with the flag's outcome `cancelled_no_answer`, and Red is
 * told. Not covered yet (recorded skipped): "play anyway" (Continue at {w})
 * and the neutral no-answer cancel when the flagger lets the decision lapse.
 *
 * Negative control (plan 7.5): a scratch backend with the lapse step removed
 * must turn `db:unanswered-flag-lapses` red first.
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-25")!;

/** The answer time (2:00) plus the app's tick interval plus margin. */
const LAPSE_WAIT_MS = 200_000;

const flagRow = async (matchId: string) =>
  (await queryJson<{ flagger_id: string; subject_id: string; status: string; outcome: string | null }>(
    `select flagger_id, subject_id, status, outcome from public.match_weight_flags where match_id = ${lit(matchId)} order by opened_at desc limit 1`,
  ))[0] ?? null;

const scenario: Scenario = {
  id: "TS-25",
  tier: "tks",
  title: `${stub.covers} [lapse, late answer refused, cancel; play anyway and the neutral lapse not written yet]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  negativeControl: stub.negativeControl,
  async run(ctx) {
    const role = ctx.castMode?.kind === "single" ? ctx.castMode.role : null;
    if (role !== "challenger" && role !== "challenged") throw new HarnessError(`TS-25 runs with Blue as an athlete (this run: ${role ?? "three simulators"})`);
    await recordControlSetting(ctx, stub);
    // REVIEW-H-r8 m3: earlier harness runs' cancels would hide Blue's Cancel (B-42's soft limit): aged, then put back.
    await withFlagCancelsAged(ctx.ids.blue, [ctx.ids.blue, ctx.ids.red, ctx.ids.green], () => ownWeightMatch(ctx, role, (side, matchId, red, gateway) => unanswered(ctx, side, matchId, red, gateway)), (w, p) => ctx.trace.note("harness", w, p));
    ctx.skip("ui:play-anyway", "Continue at {w} after the lapse: not written yet");
    ctx.skip("db:neutral-no-answer-cancel", "the flagger lets the decision lapse too (outcome no_answer): not written yet");
  },
};
export default scenario;

async function unanswered(ctx: ScenarioCtx, side: MatchSide, matchId: string, red: MobileOpponent, gateway: GatewayWindow): Promise<void> {
  const sim = ctx.sim("blue");
  void side;
  await expectOwnWeightMatch(ctx, matchId, true);
  await ctx.step("Blue reaches the own-weight face-off (Ready at)", () => sim.idb.waitFor(READY_AT, T.step));
  await ctx.step("Blue questions Red's weight from the opponent card", () => tapInView(ctx, { id: "own-weight-flag-link" }, T.step));
  await ctx.frameWhen("P-TKS-04/2", { id: "weight-flag-ask" });
  await ctx.step("Blue asks Red to re-weigh", () => tapInView(ctx, { id: "weight-flag-ask", label: "Ask them to re-weigh" }, T.step));
  const open = await pollUntil("Blue's flag", async () => (await flagRow(matchId)) ?? undefined, { timeoutMs: T.db }).catch(() => null);
  ctx.eq("db:blue-flagged-red", { flagger: ctx.ids.blue, subject: red.me.id, status: "open" }, { flagger: open?.flagger_id ?? null, subject: open?.subject_id ?? null, status: open?.status ?? null });

  const lapsed = await ctx.step("Red never answers: the answer time lapses (2:00, then the app's tick)", () =>
    pollUntil("the flag unanswered", async () => {
      const f = await flagRow(matchId);
      return f && f.status === "unanswered" ? f : undefined;
    }, { timeoutMs: LAPSE_WAIT_MS }).catch(() => flagRow(matchId)),
  );
  ctx.eq("db:unanswered-flag-lapses", "unanswered", lapsed?.status ?? null, "the control's named oracle");
  const ticks = await appCallsIn(ctx.cfg, gateway, "tick_timekeeper_match");
  ctx.eq("app:ticked-the-lapse", true, ticks.includes(200), `the app's tick calls at the gateway ${JSON.stringify(ticks)}`);
  const late = await ctx.trace.rpc("bot:red", "raw:answer_weight_flag", { late: true }, async () => {
    const { error } = await (red.client as unknown as { rpc: (n: string, a: unknown) => Promise<{ error: { hint?: string | null; message?: string } | null }> }).rpc("answer_weight_flag", {
      p_match_id: matchId,
      p_new_weight: null,
      p_opponent_weight_seen: 170,
    });
    return error ? error.hint || error.message || "error" : null;
  });
  ctx.eq("server:a-late-answer-is-refused", "flag_answer_lapsed", late);

  await ctx.frameWhen("P-TKS-04/8", { id: "weight-flag-cancel" });
  await ctx.step("Blue's no-answer card: cancel the match", () => tapInView(ctx, { id: "weight-flag-cancel", label: "Cancel match" }, T.step));
  const m = await tkDb.waitMatch(matchId, "cancelled", (x) => x.status === "cancelled", T.db).catch(() => tkDb.match(matchId));
  const reason = (await queryJson<{ cancel_reason: string | null }>(`select cancel_reason from public.matches where id = ${lit(matchId)}`))[0]?.cancel_reason ?? null;
  const closed = await flagRow(matchId);
  ctx.eq("db:cancelled-weight-dispute-no-answer", { status: "cancelled", reason: "weight_dispute", outcome: "cancelled_no_answer" }, { status: m?.status ?? null, reason, outcome: closed?.outcome ?? null });
  const told = await queryJson<{ recipient_athlete_id: string }>(
    `select recipient_athlete_id from public.social_notifications where match_id = ${lit(matchId)} and kind = 'match_weight_dispute'`,
  );
  ctx.eq("db:red-told-of-the-cancel", [red.me.id], told.map((t) => t.recipient_athlete_id));
  await ctx.frameWhen("P-TKS-04/7", { label: /^NO CONTEST$/i }, 20_000, "the flagger's phone");
  await blueLeavesTheCancelVerdict(ctx, C["TKS-N16"]({ athleteB: "D. Red" }));
}
