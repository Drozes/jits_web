import type { Scenario, ScenarioCtx } from "../context";
import type { Client } from "../../bot/opponent";
import { markReady } from "@jits/shared/api/timekeeper";
import { HarnessError, pollUntil } from "../../lib/util";
import { tkDb } from "../../oracle/tk-db";
import { TKS_STUBS } from "./stubs";
import { TIMEKEEPER_COPY as C } from "../../../../apps/mobile/lib/match-flow/timekeeper-copy";
import { athleteRole, timekeeperRole } from "./ts01-happy-path";
import { tapInView } from "./ts19-own-weight-happy";

/**
 * TS-06 (plan 7.5, D-12): an own-weight edit at the face-off in timekeeper
 * mode, per one-simulator role, on TS-01's path before the start.
 *  - Athlete roles: Red's bot is ready; Blue edits its own weight on the
 *    face-off (Edit, the new weight, Save: the simulator's write); the
 *    server keeps Blue's new weight and clears Red's ready (D-12 on the
 *    other phone, postgres); a change over 5.0 lbs asks to confirm (the big
 *    kicker, then TKS-047's confirm) before it saves; when Red's bot edits,
 *    Blue's opponent card shows UPDATED.
 *  - Timekeeper role: both bots ready, Green's bot edits and readies again;
 *    the simulator's Start reason reads TKS-230 ("D. GREEN UPDATED WEIGHT ·
 *    ASK D. RED TO TAP READY") with Start disabled.
 * Not covered yet (recorded skipped): the edit at the finder and the three
 * simulators.
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-06")!;

type Raw = { code: string | null };
async function raw(client: Client, name: string, args: Record<string, unknown>): Promise<Raw> {
  const { data, error } = await (client as unknown as { rpc: (n: string, a: unknown) => Promise<{ data: unknown; error: { hint?: string | null; message?: string } | null }> }).rpc(name, args);
  if (error) return { code: error.hint || error.message || "error" };
  const row = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  return { code: row && row.ok === false ? String(row.code ?? "not_ok") : null };
}

/** The server's weights for the match (`get_timekeeper_match_state`, any participant's read). */
async function weights(client: Client, matchId: string): Promise<Record<string, number | null>> {
  const { data } = await (client as unknown as { rpc: (n: string, a: unknown) => Promise<{ data: unknown }> }).rpc("get_timekeeper_match_state", { p_match_id: matchId });
  const out: Record<string, number | null> = {};
  for (const w of ((data as { weights?: { athlete_id: string; weight: number | null }[] } | null)?.weights ?? [])) out[w.athlete_id] = w.weight;
  return out;
}

/** Blue edits its weight on the face-off through the edit sheet; `big` confirms the over-5-lbs step. */
async function blueEdits(ctx: ScenarioCtx, to: number, big: boolean): Promise<boolean> {
  await ctx.step("Blue opens Edit on the face-off", () => tapInView(ctx, { id: "own-weight-edit" }));
  await ctx.step(`Blue types ${to.toFixed(1)}`, async () => {
    await ctx.ui.fillField("own-weight-edit-input", to.toFixed(1));
    await ctx.ui.dismissKeyboard();
  });
  await ctx.step("Blue saves", () => tapInView(ctx, { id: "own-weight-edit-save", enabled: true }));
  if (!big) return false;
  const asked = await ctx.idb.waitFor({ id: "own-weight-edit-confirm-big" }, 10_000).then(() => true, () => false);
  if (asked) {
    await ctx.frame("P-TKS-01/2b", "at the face-off");
    await ctx.step(`Blue confirms the big change (${C["TKS-047"]({ w: to.toFixed(1) })})`, () => tapInView(ctx, { id: "own-weight-edit-confirm-big" }));
  }
  return asked;
}

const scenario: Scenario = {
  id: "TS-06",
  tier: "tks",
  title: `${stub.covers} [per one-simulator role at the face-off; the finder edit and three simulators not written yet]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  threeSims: stub.threeSims ?? false,
  async run(ctx) {
    const cast = ctx.requireCast();
    if (ctx.castMode?.kind !== "single") throw new HarnessError("TS-06 on three simulators is not written yet");
    ctx.skip("ui:edit-at-the-finder", "the own-weight edit on the finder's weight card: not written yet");
    if (ctx.castMode.role === "timekeeper") {
      await timekeeperRole(ctx, cast.challenger.account as "red", cast.challenged.account as "green", undefined, {
        beforeReadiesAsTimekeeper: async ({ matchId, ui, challenger, challenged }) => {
          for (const [side, opp] of [
            [challenger, challenged],
            [challenged, challenger],
          ] as const) {
            const w = await weights(side.client, matchId);
            const r = await markReady(side.client, matchId, w[opp.me.id] ?? null);
            if (!r.ok) throw new HarnessError(`markReady ${side.me.displayName}: ${r.error.code}`);
          }
          const before = await weights(challenged.client, matchId);
          const to = Math.round(((before[challenged.me.id] ?? 170) + 1.3) * 10) / 10;
          ctx.eq("bot:green-edited", null, (await ctx.step(`Green edits its weight to ${to} (precondition)`, () => raw(challenged.client, "reweigh_for_match", { p_match_id: matchId, p_weight: to }))).code);
          const after = await weights(challenged.client, matchId);
          const again = await markReady(challenged.client, matchId, after[challenger.me.id] ?? null);
          if (!again.ok) throw new HarnessError(`Green's ready again: ${again.error.code}`);
          const want = C["TKS-230"]({ athleteB: "D. Green", athleteA: "D. Red" });
          const seen = await pollUntil("the Start reason TKS-230", async () => {
            const els = await ui.idb.describe();
            const line = els.find((e) => e.AXUniqueId === "faceoff-start-reason")?.AXLabel ?? els.find((e) => e.AXLabel === want)?.AXLabel;
            return line === want ? { line, startDisabled: els.some((e) => e.AXUniqueId === "faceoff-start" && e.enabled === false) } : undefined;
          }, { timeoutMs: 15_000 }).catch(() => null);
          ctx.eq("ui:timekeeper-asks-red-to-tap-ready-tks-230", { line: want, startDisabled: true }, seen);
          await ctx.frame("P-TKS-05/2");
        },
      });
      return;
    }
    await athleteRole(ctx, ctx.castMode.role, undefined, {
      beforeReadyAsAthlete: async ({ matchId, other }) => {
        const blueId = ctx.ids.blue;
        const w0 = await weights(other.client, matchId);
        const r = await markReady(other.client, matchId, w0[blueId] ?? null);
        if (!r.ok) throw new HarnessError(`Red's ready: ${r.error.code}`);
        ctx.eq("env:red-ready-before-blue-edits", true, (await tkDb.ready(matchId)).includes(other.me.id));
        const small = Math.round(((w0[blueId] ?? 170) + 1.2) * 10) / 10;
        await blueEdits(ctx, small, false);
        const w1 = await pollUntil("Blue's new weight on the server", async () => {
          const w = await weights(other.client, matchId);
          return w[blueId] === small ? w : undefined;
        }, { timeoutMs: 10_000 }).catch(() => weights(other.client, matchId));
        ctx.eq("db:blue-edit-saved", small, w1[blueId] ?? null);
        ctx.eq("db:blue-edit-cleared-reds-ready", [], await tkDb.ready(matchId), "D-12: an own edit clears both readies");
        const big = Math.round((small + 6) * 10) / 10;
        const asked = await blueEdits(ctx, big, true);
        ctx.eq("ui:big-change-asks-to-confirm", true, asked);
        const w2 = await pollUntil("Blue's big change on the server", async () => {
          const w = await weights(other.client, matchId);
          return w[blueId] === big ? w : undefined;
        }, { timeoutMs: 10_000 }).catch(() => weights(other.client, matchId));
        ctx.eq("db:big-change-saved-after-confirm", big, w2[blueId] ?? null);
        const redTo = Math.round(((w2[other.me.id] ?? 170) + 0.8) * 10) / 10;
        ctx.eq("bot:red-edited", null, (await ctx.step(`Red edits its weight to ${redTo} (precondition)`, () => raw(other.client, "reweigh_for_match", { p_match_id: matchId, p_weight: redTo }))).code);
        const updated = await pollUntil("UPDATED on Blue's opponent card", async () => ((await ctx.idb.find({ id: "own-weight-updated" })) ? true : undefined), { timeoutMs: 10_000 }).catch(() => false);
        ctx.eq("ui:updated-on-blues-opponent-card", true, updated);
        ctx.info("ui:trace-tag", "the trace tag on Blue's opponent card (own-weight-trace), if drawn", (await ctx.idb.find({ id: "own-weight-trace" }))?.AXLabel ?? null);
        await ctx.frame("P-TKS-03/4", "timekeeper mode");
      },
    });
  },
};
export default scenario;
