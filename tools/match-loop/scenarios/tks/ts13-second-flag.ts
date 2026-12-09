import type { Scenario } from "../context";
import type { Client } from "../../bot/opponent";
import { lit, queryJson } from "../../lib/psql";
import { tkDb } from "../../oracle/tk-db";
import { HarnessError, pollUntil } from "../../lib/util";
import { TKS_STUBS } from "./stubs";
import { athleteRole } from "./ts01-happy-path";
import { TIMEKEEPER_COPY as C } from "../../../../apps/mobile/lib/match-flow/timekeeper-copy";
import { tapInView } from "./ts19-own-weight-happy";

/**
 * TS-13 (plan 7.5, B-18): the second athlete's flag in timekeeper mode, per
 * athlete role, on TS-01's path before the readies. Blue flags Red from the
 * opponent card (the simulator's write), Red keeps, Blue continues (UI);
 * then Red's bot flags Blue (each athlete has one flag): Blue's subject panel
 * offers "My weight is right", Blue keeps (UI), Red's bot continues; both
 * flags are closed `continued` (postgres) and Blue's own flag link is gone
 * once used. Not covered yet (recorded skipped): the hold at the face-off
 * timeout (a flag open when the face-off window ends needs the window
 * backdated past its deadline).
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-13")!;

async function raw(client: Client, name: string, args: Record<string, unknown>): Promise<string | null> {
  const { data, error } = await (client as unknown as { rpc: (n: string, a: unknown) => Promise<{ data: unknown; error: { hint?: string | null; message?: string } | null }> }).rpc(name, args);
  if (error) return error.hint || error.message || "error";
  const row = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  return row && row.ok === false ? String(row.code ?? "not_ok") : null;
}

const flagBy = async (matchId: string, flagger: string) =>
  (await queryJson<{ status: string; outcome: string | null; answer: string | null }>(
    `select status, outcome, answer from public.match_weight_flags where match_id = ${lit(matchId)} and flagger_id = ${lit(flagger)}`,
  ))[0] ?? null;

const scenario: Scenario = {
  id: "TS-13",
  tier: "tks",
  title: `${stub.covers} [per athlete role: the second athlete's flag; the hold at the face-off timeout not written yet]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  notRunRoles: { timekeeper: "the timekeeper's view of a flag (TKS-211 under a disabled Start) is TS-12@timekeeper and TS-12@three; the second flag's panels are the athletes' screens" },
  async run(ctx) {
    const role = ctx.castMode?.kind === "single" ? ctx.castMode.role : null;
    if (role !== "challenger" && role !== "challenged") throw new HarnessError(`TS-13 runs with Blue as an athlete (this run: ${role ?? "three simulators"})`);
    ctx.skip("db:hold-at-the-faceoff-timeout", "a flag open when the face-off window ends needs that window backdated past its deadline: not written yet");
    await athleteRole(ctx, role, undefined, {
      beforeReadyAsAthlete: async ({ matchId, other }) => {
        const blueId = ctx.ids.blue;
        // REVIEW-H-r13 m3: the link is proven present first, so its absence at the end means something.
        const linkThere = await ctx.idb.waitFor({ id: "own-weight-flag-link" }, 15_000).then(() => true, () => false);
        ctx.eq("ui:blues-flag-link-present-before-the-flag", true, linkThere);
        await ctx.step("Blue questions Red's weight from the opponent card", () => tapInView(ctx, { id: "own-weight-flag-link" }));
        await ctx.step("Blue asks Red to re-weigh", () => tapInView(ctx, { id: "weight-flag-ask", label: "Ask them to re-weigh" }));
        const opened = await pollUntil("Blue's flag", async () => (await flagBy(matchId, blueId)) ?? undefined, { timeoutMs: 15_000 }).catch(() => null);
        ctx.eq("db:blue-flagged-red", "open", opened?.status ?? null);
        // Red's answer carries Blue's weight as Red's state shows it (as TS-12's bots answer).
        const { data } = await (other.client as unknown as { rpc: (n: string, a: unknown) => Promise<{ data: unknown }> }).rpc("get_timekeeper_match_state", { p_match_id: matchId });
        const seen = ((data as { weights?: { athlete_id: string; weight: number | null }[] } | null)?.weights ?? []).find((w) => w.athlete_id === blueId)?.weight ?? null;
        ctx.eq("bot:red-kept", null, await ctx.step("Red keeps its weight (precondition)", () => raw(other.client, "answer_weight_flag", { p_match_id: matchId, p_new_weight: null, p_opponent_weight_seen: seen })));
        await ctx.step("Blue continues (UI)", () => tapInView(ctx, { id: "weight-flag-continue" }));
        const first = await pollUntil("Blue's flag closed", async () => {
          const f = await flagBy(matchId, blueId);
          return f && f.status === "closed" ? f : undefined;
        }, { timeoutMs: 15_000 }).catch(() => flagBy(matchId, blueId));
        ctx.eq("db:blues-flag-closed-continued", { status: "closed", outcome: "continued" }, { status: first?.status ?? null, outcome: first?.outcome ?? null });
        ctx.eq("bot:red-flagged-blue", null, await ctx.step("Red's bot flags Blue (the second athlete's flag)", () => raw(other.client, "flag_opponent_weight", { p_match_id: matchId })));
        await ctx.step("Blue keeps its weight on the subject panel (UI)", () => tapInView(ctx, { id: "weight-flag-keep", label: /^My weight is right: \d+\.\d lbs$/ }));
        const answered = await pollUntil("Red's flag answered", async () => {
          const f = await flagBy(matchId, other.me.id);
          return f && f.answer === "kept" ? f : undefined;
        }, { timeoutMs: 15_000 }).catch(() => flagBy(matchId, other.me.id));
        ctx.eq("db:blue-kept-on-the-second-flag", "kept", answered?.answer ?? null);
        // The kept answer readies the subject (as in TS-21): Blue's ready row stands without a tap.
        const blueReady = await pollUntil("Blue's ready row", async () => ((await tkDb.ready(matchId)).includes(blueId) ? true : undefined), { timeoutMs: 10_000 }).catch(() => false);
        ctx.eq("db:the-kept-answer-readies-blue", true, blueReady);
        ctx.eq("bot:red-continued", null, await ctx.step("Red's bot continues (precondition)", () => raw(other.client, "decide_weight_flag", { p_match_id: matchId, p_decision: "continue" })));
        // REVIEW-H-r13 m3: the close is the bot's own write, so it is info; the proof is the APP leaving the
        // flag: Blue's face-off drops the subject's waiting panel and offers Ready at again (or Blue is ready).
        const second = await flagBy(matchId, other.me.id);
        ctx.info("db:the-second-flag-closed", "Red's flag after Red's own continue (the bot's write: info only)", { status: second?.status ?? null, outcome: second?.outcome ?? null });
        const panelGone = await pollUntil("the flag gone from Blue's face-off", async () => {
          const els = await ctx.idb.describe();
          const flagUi = els.some((e) => ["weight-flag-keep", "weight-flag-submit", "weight-flag-continue"].includes(e.AXUniqueId ?? "") || (e.AXLabel ?? "").includes(C["TKS-209"]));
          return !flagUi && els.some((e) => e.AXUniqueId === "match-step-ready") ? true : undefined;
        }, { timeoutMs: 15_000 }).catch(() => false);
        ctx.eq("ui:blues-face-off-leaves-the-second-flag", true, panelGone, "no flag panel and no hold line on Blue's face-off after Red continues");
        const linkGone = await pollUntil("Blue's flag link gone", async () => ((await ctx.idb.find({ id: "own-weight-flag-link" })) ? undefined : true), { timeoutMs: 10_000 }).catch(() => false);
        ctx.eq("ui:blues-flag-link-gone-once-used", true, linkGone);
      },
    });
  },
};
export default scenario;
