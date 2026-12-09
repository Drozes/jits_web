import type { Scenario, ScenarioCtx } from "../context";
import type { Client } from "../../bot/opponent";
import { lit, queryJson } from "../../lib/psql";
import { HarnessError, pollUntil } from "../../lib/util";
import { TKS_STUBS } from "./stubs";
import { TIMEKEEPER_COPY as C } from "../../../../apps/mobile/lib/match-flow/timekeeper-copy";
import { recordControlSetting } from "./controls";
import { athleteRole, READY_AT, timekeeperRole } from "./ts01-happy-path";
import { tapInView } from "./ts19-own-weight-happy";

/**
 * TS-12 (plan 7.5, B-18, B-41): a weight flag in timekeeper mode, on TS-01's
 * path after the seat and before any ready, with the flagger never
 * deciding: after the 2:00 decision time the stack's tick continues the
 * match (`auto_continued`, postgres: the control's named oracle).
 *  - Timekeeper role: Red's bot flags Green; the simulator's face-off holds
 *    Start with TKS-211 under it (`faceoff-hold-line`, R-CF4); Green keeps
 *    its weight; nobody decides.
 *  - Athlete roles: Blue flags Red from the opponent card (the simulator's
 *    write); Red keeps its weight; Blue's decision card shows while the
 *    decision waits; Blue does not decide; the card is gone after the auto
 *    continue (R6-m4).
 * The path then goes on to the readies, the start and the result.
 * Not covered yet (recorded skipped): re-weigh then continue, kept weight
 * then continue by a decision, the cancel, and the three-simulator run.
 *
 * Negative control (plan 7.5): a scratch backend whose decision window
 * never lapses must turn `db:flag-continues-at-2-00` red first.
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-12")!;

/** The decision time (2:00) plus one tick of the cron (1:00) plus margin. */
const DECISION_LAPSE_MS = 200_000;

type Raw = { code: string | null };
async function raw(client: Client, name: string, args: Record<string, unknown>): Promise<Raw> {
  const { data, error } = await (client as unknown as { rpc: (n: string, a: unknown) => Promise<{ data: unknown; error: { hint?: string | null; message?: string } | null }> }).rpc(name, args);
  if (error) return { code: error.hint || error.message || "error" };
  const row = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  return { code: row && row.ok === false ? String(row.code ?? "not_ok") : null };
}

const flagRow = async (matchId: string) =>
  (await queryJson<{ flagger_id: string; subject_id: string; status: string; outcome: string | null }>(
    `select flagger_id, subject_id, status, outcome from public.match_weight_flags where match_id = ${lit(matchId)} order by opened_at desc limit 1`,
  ))[0] ?? null;

async function weightOf(client: Client, matchId: string, athleteId: string): Promise<number | null> {
  const { data } = await (client as unknown as { rpc: (n: string, a: unknown) => Promise<{ data: unknown }> }).rpc("get_timekeeper_match_state", { p_match_id: matchId });
  return ((data as { weights?: { athlete_id: string; weight: number | null }[] } | null)?.weights ?? []).find((w) => w.athlete_id === athleteId)?.weight ?? null;
}

async function autoContinued(ctx: ScenarioCtx, matchId: string): Promise<void> {
  const closed = await ctx.step("nobody decides: the decision time lapses (2:00, then the stack's tick)", () =>
    pollUntil("the flag closed by the tick", async () => {
      const f = await flagRow(matchId);
      return f && f.status === "closed" ? f : undefined;
    }, { timeoutMs: DECISION_LAPSE_MS }).catch(() => flagRow(matchId)),
  );
  ctx.eq("db:flag-continues-at-2-00", { status: "closed", outcome: "auto_continued" }, { status: closed?.status ?? null, outcome: closed?.outcome ?? null }, "the control's named oracle");
}

/** Tap `q` on another simulator once its frame holds still (the three-simulator run). */
async function tapOn(d: import("../../sim/fleet").SimDriver, q: import("../../sim/idb").Query, timeoutMs = 15_000): Promise<void> {
  await d.idb.waitFor(q, timeoutMs);
  const el = (await d.idb.settled(q)) ?? (await d.idb.waitFor(q, timeoutMs));
  await d.idb.tap(d.idb.onScreen(el) ? el : await d.idb.scrollTo(q));
}

/**
 * TS-12 on three simulators: Blue flags Green from its opponent card (UI),
 * Red's face-off holds Start with the hold line (UI read), Green keeps its
 * weight on the subject panel (UI), Blue's decision card shows and nobody
 * decides: the tick continues the match at 2:00 (the control's named
 * oracle); then Blue's card and Red's hold line are gone.
 */
async function flagOnThree(ctx: ScenarioCtx, r: import("./three-sims").ThreeRun): Promise<void> {
  const blueId = ctx.ids[r.ch.account];
  const greenId = ctx.ids[r.cd.account];
  await ctx.frameWhen("P-TKS-04/1", { id: "own-weight-flag-link" }, 15_000, "three simulators", r.ch);
  await ctx.step("Blue questions Green's weight from the opponent card (UI)", () => tapOn(r.ch, { id: "own-weight-flag-link" }));
  await ctx.step("Blue asks Green to re-weigh (UI)", () => tapOn(r.ch, { id: "weight-flag-ask", label: "Ask them to re-weigh" }));
  const open = await pollUntil("Blue's flag", async () => (await flagRow(r.matchId)) ?? undefined, { timeoutMs: 15_000 }).catch(() => null);
  ctx.eq("db:blue-flagged-green", { flagger: blueId, subject: greenId, status: "open" }, { flagger: open?.flagger_id ?? null, subject: open?.subject_id ?? null, status: open?.status ?? null });
  const hold = await pollUntil("Red's hold line under Start", async () => {
    const els = await r.tk.idb.describe();
    const line = els.find((e) => e.AXUniqueId === "faceoff-hold-line");
    return line ? { line: line.AXLabel ?? null, stayInApp: els.some((e) => e.AXLabel === C["TKS-228"]), startDisabled: els.some((e) => e.AXUniqueId === "faceoff-start" && e.enabled === false) } : undefined;
  }, { timeoutMs: 15_000 }).catch(() => null);
  ctx.eq("ui:tks-211-under-start-during-the-hold", { line: C["TKS-211"], stayInApp: false, startDisabled: true }, hold);
  await ctx.frame("P-TKS-04/6", "three simulators", r.tk);
  await ctx.frameWhen("P-TKS-04/3", { id: "weight-flag-keep" }, 15_000, "three simulators", r.cd);
  await ctx.step("Green keeps its weight on the subject panel (UI)", () => tapOn(r.cd, { id: "weight-flag-keep", label: /^My weight is right: \d+\.\d lbs$/ }));
  const answered = await pollUntil("the flag answered", async () => {
    const f = await flagRow(r.matchId);
    return f && f.status !== "open" ? f : undefined;
  }, { timeoutMs: 15_000 }).catch(() => flagRow(r.matchId));
  ctx.eq("db:green-kept-from-the-ui", "answered", answered?.status ?? null);
  const card = await pollUntil("Blue's decision card", async () => ((await r.ch.idb.find({ id: "weight-flag-continue" })) ? true : undefined), { timeoutMs: 15_000 }).catch(() => false);
  ctx.eq("ui:blue-sees-the-decision-card-while-the-flag-waits", true, card);
  await ctx.frame("P-TKS-04/5", "three simulators", r.ch);
  await autoContinued(ctx, r.matchId);
  const after = await pollUntil("the flag gone from Blue's and Red's screens", async () => {
    const [b, t] = await Promise.all([r.ch.idb.describe(), r.tk.idb.describe()]);
    const cardGone = !b.some((e) => e.AXUniqueId === "weight-flag-continue") && b.some((e) => e.AXUniqueId === READY_AT.id);
    const holdGone = !t.some((e) => e.AXUniqueId === "faceoff-hold-line");
    return cardGone && holdGone ? true : undefined;
  }, { timeoutMs: 20_000 }).catch(() => false);
  ctx.eq("ui:no-decision-card-and-no-hold-line-after-the-auto-continue", true, after);
}

const scenario: Scenario = {
  id: "TS-12",
  tier: "tks",
  title: `${stub.covers} [the 2:00 auto continue per role and on three simulators; the other flag branches not written yet]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  threeSims: stub.threeSims ?? false,
  negativeControl: stub.negativeControl,
  async run(ctx) {
    const cast = ctx.requireCast();
    await recordControlSetting(ctx, stub);
    if (ctx.castMode?.kind === "three") {
      const { threeSimPath } = await import("./three-sims");
      await threeSimPath(ctx, { beforeReadies: (r) => flagOnThree(ctx, r) });
      return;
    }
    if (ctx.castMode?.kind !== "single") throw new HarnessError("TS-12 needs a cast");
    ctx.skip("db:re-weigh-then-continue-kept-then-continue-cancel", "the decided branches in timekeeper mode: not written yet (TS-21 covers them two-athlete)");
    if (ctx.castMode.role === "timekeeper") {
      await timekeeperRole(ctx, cast.challenger.account as "red", cast.challenged.account as "green", undefined, {
        beforeReadiesAsTimekeeper: async ({ matchId, ui, challenger, challenged }) => {
          const f = await ctx.step(`${challenger.me.displayName} flags ${challenged.me.displayName}'s weight (precondition)`, () => raw(challenger.client, "flag_opponent_weight", { p_match_id: matchId }));
          ctx.eq("bot:flagged", null, f.code);
          // REVIEW-H-r5 R6-m3: the hold line by its testID (`faceoff-hold-line`, an accessible wrapper since
          // visual-fix 710029af) speaking TKS-211, with TKS-228 (the line outside a hold) absent and Start
          // disabled in the same read.
          const hold = await pollUntil("the hold line under Start", async () => {
            const els = await ui.idb.describe();
            const line = els.find((e) => e.AXUniqueId === "faceoff-hold-line");
            return line ? { line: line.AXLabel ?? null, stayInApp: els.some((e) => e.AXLabel === C["TKS-228"]), startDisabled: els.some((e) => e.AXUniqueId === "faceoff-start" && e.enabled === false) } : undefined;
          }, { timeoutMs: 15_000 }).catch(() => null);
          ctx.eq("ui:tks-211-under-start-during-the-hold", { line: C["TKS-211"], stayInApp: false, startDisabled: true }, hold);
          await ctx.frame("P-TKS-04/6");
          const seen = await weightOf(challenged.client, matchId, challenger.me.id);
          const k = await ctx.step(`${challenged.me.displayName} keeps its weight (precondition)`, () => raw(challenged.client, "answer_weight_flag", { p_match_id: matchId, p_new_weight: null, p_opponent_weight_seen: seen }));
          ctx.eq("bot:kept", null, k.code);
          await autoContinued(ctx, matchId);
        },
      });
      return;
    }
    await athleteRole(ctx, ctx.castMode.role, undefined, {
      beforeReadyAsAthlete: async ({ matchId, other }) => {
        await ctx.frameWhen("P-TKS-04/1", { id: "own-weight-flag-link" });
        await ctx.step("Blue questions Red's weight from the opponent card", () => tapInView(ctx, { id: "own-weight-flag-link" }, 15_000));
        await ctx.frameWhen("P-TKS-04/2", { id: "weight-flag-ask" });
        await ctx.step("Blue asks Red to re-weigh", () => tapInView(ctx, { id: "weight-flag-ask", label: "Ask them to re-weigh" }, 15_000));
        const open = await pollUntil("Blue's flag", async () => (await flagRow(matchId)) ?? undefined, { timeoutMs: 15_000 }).catch(() => null);
        ctx.eq("db:blue-flagged-red", { flagger: ctx.ids.blue, subject: other.me.id, status: "open" }, { flagger: open?.flagger_id ?? null, subject: open?.subject_id ?? null, status: open?.status ?? null });
        const seen = await weightOf(other.client, matchId, ctx.ids.blue);
        const k = await ctx.step("Red keeps its weight (precondition)", () => raw(other.client, "answer_weight_flag", { p_match_id: matchId, p_new_weight: null, p_opponent_weight_seen: seen }));
        ctx.eq("bot:red-kept", null, k.code);
        // REVIEW-H-r5 R6-m4: Blue's own screen tracks the flag: the decision card (Continue) while the
        // decision waits, and no card once the tick continues the match.
        const card = await pollUntil("Blue's decision card", async () => ((await ctx.idb.find({ id: "weight-flag-continue" })) ? true : undefined), { timeoutMs: 15_000 }).catch(() => false);
        ctx.eq("ui:blue-sees-the-decision-card-while-the-flag-waits", true, card);
        await ctx.frame("P-TKS-04/5");
        await autoContinued(ctx, matchId);
        const gone = await pollUntil("the decision card gone", async () => {
          const els = await ctx.idb.describe();
          return !els.some((e) => e.AXUniqueId === "weight-flag-continue") && els.some((e) => e.AXUniqueId === READY_AT.id) ? true : undefined;
        }, { timeoutMs: 20_000 }).catch(() => false);
        ctx.eq("ui:no-decision-card-after-the-auto-continue", true, gone, "the card gone and Ready at back on Blue's face-off");
      },
    });
  },
};
export default scenario;
