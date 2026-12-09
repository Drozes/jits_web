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
 *    face-off (Edit, the new weight, "Save and ready": the simulator's
 *    write); the server keeps Blue's new weight and clears Red's ready
 *    (D-12 on the other phone, postgres) while Blue's save readies Blue; a change over 5.0 lbs asks to confirm (the big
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

/**
 * Blue edits its weight on the face-off through the edit sheet; `big` confirms the over-5-lbs step,
 * and `beforeConfirm` runs between the first Save and the confirm (REVIEW-H-r8 m5: nothing saved yet).
 */
async function blueEdits(ctx: ScenarioCtx, to: number, big: boolean, beforeConfirm?: () => Promise<void>): Promise<boolean> {
  await ctx.step("Blue opens Edit on the face-off", () => tapInView(ctx, { id: "own-weight-edit" }));
  await ctx.step(`Blue types ${to.toFixed(1)}`, async () => {
    await ctx.ui.fillField("own-weight-edit-input", to.toFixed(1));
    await ctx.ui.dismissKeyboard();
  });
  await ctx.step("Blue saves", () => tapInView(ctx, { id: "own-weight-edit-save", enabled: true }));
  if (!big) return false;
  const asked = await ctx.idb.waitFor({ id: "own-weight-edit-confirm-big" }, 10_000).then(() => true, () => false);
  if (asked) {
    await beforeConfirm?.();
    await ctx.frame("P-TKS-01/2b", "at the face-off");
    await ctx.step(`Blue confirms the big change (${C["TKS-047"]({ w: to.toFixed(1) })})`, () => tapInView(ctx, { id: "own-weight-edit-confirm-big" }));
  }
  return asked;
}

/**
 * TS-06 on three simulators: Blue taps Ready (UI); Green edits its own
 * weight on its face-off ("Save and ready", UI); the server clears Blue's
 * ready and keeps Green's; within the cross-screen bound Blue's opponent
 * card speaks TKS-160 (`own-weight-updated`) and Red's Start reason reads
 * TKS-230 ("D. GREEN UPDATED WEIGHT · ASK D. BLUE TO TAP READY").
 */
async function editOnThree(ctx: ScenarioCtx, r: import("./three-sims").ThreeRun): Promise<void> {
  const { CROSS_SCREEN_MS, tapOn } = await import("./three-sims");
  const blueId = ctx.ids[r.ch.account];
  const greenId = ctx.ids[r.cd.account];
  await ctx.step("Blue taps Ready at (UI)", () => tapOn(r.ch, { id: "ready-button", enabled: true }));
  await pollUntil("Blue's ready row", async () => ((await tkDb.ready(r.matchId)).includes(blueId) ? true : undefined), { timeoutMs: 10_000 }).catch(() => undefined);
  // Green's own weight from its "Ready at {w} lbs" (the label shows MY weight, TKS-142), read before the sheet covers it.
  const greenWas = Number(/(\d+\.\d) lbs$/.exec((await r.cd.idb.find({ id: "ready-button" }))?.AXLabel ?? "")?.[1] ?? NaN);
  await ctx.step("Green opens Edit on its face-off (UI)", () => tapOn(r.cd, { id: "own-weight-edit" }));
  const to = Number.isFinite(greenWas) ? Math.round((greenWas + 1.4) * 10) / 10 : 171.4;
  await ctx.step(`Green types ${to.toFixed(1)} (UI)`, async () => {
    await r.cd.ui.fillField("own-weight-edit-input", to.toFixed(1));
    await r.cd.ui.dismissKeyboard();
  });
  await ctx.step("Green taps Save and ready (UI)", () => tapOn(r.cd, { id: "own-weight-edit-save", enabled: true }));
  const savedAt = Date.now();
  const rows = await pollUntil("the readies after Green's edit", async () => {
    const x = await tkDb.ready(r.matchId);
    return !x.includes(blueId) && x.includes(greenId) ? x : undefined;
  }, { timeoutMs: 10_000 }).catch(() => tkDb.ready(r.matchId));
  ctx.eq("db:greens-edit-cleared-blues-ready", [greenId], [...rows].sort(), "D-12, then Green's Save and ready (TKS-N44)");
  const line = C["TKS-160"]({ athleteB: "D. Green", lbs: to.toFixed(1) });
  const reason = C["TKS-230"]({ athleteB: "D. Green", athleteA: "D. Blue" });
  const [blueAt, redAt] = await Promise.all([
    pollUntil("Blue's UPDATED", async () => ((await r.ch.idb.find({ id: "own-weight-updated" }))?.AXLabel === line ? Date.now() - savedAt : undefined), { timeoutMs: 10_000, intervalMs: 100 }).catch(() => null),
    pollUntil("Red's Start reason", async () => {
      const els = await r.tk.idb.describe();
      const l = els.find((e) => e.AXUniqueId === "faceoff-start-reason")?.AXLabel ?? els.find((e) => e.AXLabel === reason)?.AXLabel;
      return l === reason ? Date.now() - savedAt : undefined;
    }, { timeoutMs: 10_000, intervalMs: 100 }).catch(() => null),
  ]);
  ctx.eq("ui:blue-sees-updated-within-2s", true, blueAt !== null && blueAt <= CROSS_SCREEN_MS, `${blueAt} ms after Green's save (bound ${CROSS_SCREEN_MS})`);
  ctx.eq("ui:red-sees-tks-230-within-2s", true, redAt !== null && redAt <= CROSS_SCREEN_MS, `${redAt} ms after Green's save (bound ${CROSS_SCREEN_MS})`);
  await ctx.frame("P-TKS-05/2", "three simulators", r.tk);
}

const scenario: Scenario = {
  id: "TS-06",
  tier: "tks",
  title: `${stub.covers} [per one-simulator role and on three simulators, at the face-off; the finder edit not written yet]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  threeSims: stub.threeSims ?? false,
  async run(ctx) {
    const cast = ctx.requireCast();
    // REVIEW-H-r9 m2: the editor's own ready cleared by its edit is not observable here (the face-off's
    // button is "Save and ready", which readies the editor again); TS-20 (two-athlete D-12, a bot edits
    // while both are ready) and TS-24 (each edit after ready clears both) prove it.
    ctx.skip("db:the-editors-own-ready-cleared", "covered by TS-20 and TS-24: here the face-off's Save and ready readies the editor again");
    if (ctx.castMode?.kind === "three") {
      const { threeSimPath } = await import("./three-sims");
      await threeSimPath(ctx, { beforeReadies: (r) => editOnThree(ctx, r) });
      return;
    }
    if (ctx.castMode?.kind !== "single") throw new HarnessError("TS-06 needs a cast");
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
        // D-12: an own edit clears both readies; the face-off's button is "Save and ready" (TKS-N44), so Blue's
        // own ready comes back with the save (run 160) and only Red's is gone.
        const left = await pollUntil("the readies after Blue's edit", async () => {
          const r = await tkDb.ready(matchId);
          return !r.includes(other.me.id) ? r : undefined;
        }, { timeoutMs: 10_000 }).catch(() => tkDb.ready(matchId));
        ctx.eq("db:blue-edit-cleared-reds-ready", [blueId], [...left].sort(), "D-12, then Blue's Save and ready (TKS-N44)");
        const big = Math.round((small + 6) * 10) / 10;
        const asked = await blueEdits(ctx, big, true, async () => {
          // REVIEW-H-r8 m5: the first Save of a big change only asks; the server still has the small edit.
          const held = await weights(other.client, matchId);
          ctx.eq("db:the-first-save-of-a-big-change-writes-nothing", small, held[blueId] ?? null);
        });
        ctx.eq("ui:big-change-asks-to-confirm", true, asked);
        const w2 = await pollUntil("Blue's big change on the server", async () => {
          const w = await weights(other.client, matchId);
          return w[blueId] === big ? w : undefined;
        }, { timeoutMs: 10_000 }).catch(() => weights(other.client, matchId));
        ctx.eq("db:big-change-saved-after-confirm", big, w2[blueId] ?? null);
        const redTo = Math.round(((w2[other.me.id] ?? 170) + 0.8) * 10) / 10;
        const edit = await ctx.step(`Red edits its weight to ${redTo} (precondition)`, () => raw(other.client, "reweigh_for_match", { p_match_id: matchId, p_weight: redTo }));
        const editedAt = Date.now();
        ctx.eq("bot:red-edited", null, edit.code);
        // REVIEW-H-r8 m1: the UPDATED block by its testID (`own-weight-updated`, accessible since cb9bd79b),
        // speaking TKS-160 with Red's new weight, within 2 s of Red's edit.
        const line = C["TKS-160"]({ athleteB: "D. Red", lbs: redTo.toFixed(1) });
        const shown = await pollUntil("UPDATED on Blue's opponent card", async () => ((await ctx.idb.find({ id: "own-weight-updated" }))?.AXLabel === line ? Date.now() - editedAt : undefined), {
          timeoutMs: 10_000,
          intervalMs: 150,
        }).catch(() => null);
        ctx.eq("ui:updated-on-blues-opponent-card-within-2s", true, shown !== null && shown <= 2_000, `own-weight-updated speaking "${line}" ${shown} ms after Red's edit (bound 2 s)`);
        ctx.info("ui:trace-tag", "the trace tag on Blue's opponent card (own-weight-trace), if drawn", (await ctx.idb.find({ id: "own-weight-trace" }))?.AXLabel ?? null);
        await ctx.frame("P-TKS-03/4", "timekeeper mode");
      },
    });
  },
};
export default scenario;
