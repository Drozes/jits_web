import type { Scenario, ScenarioCtx } from "../context";
import type { MatchSide } from "../../bot/match-side";
import { MobileOpponent, type Client } from "../../bot/opponent";
import { V2_CAPS } from "./ts00-bot-protocol";
import { cancelSessionMatch } from "@jits/shared/api/mutations";
import { withFlagCancelsAged } from "../../fixtures/timekeeper";
import { lit, queryJson } from "../../lib/psql";
import { HarnessError, pollUntil } from "../../lib/util";
import { T } from "../flows";
import { TKS_STUBS } from "./stubs";
import { TIMEKEEPER_COPY as C } from "../../../../apps/mobile/lib/match-flow/timekeeper-copy";
import { READY_AT } from "./ts01-happy-path";
import { expectOwnWeightMatch, ownWeightMatch, tapInView } from "./ts19-own-weight-happy";
import { blueCancels } from "./ts21-own-weight-flag";

/**
 * TS-26 (plan 7.5, B-42): the flag soft limit, Blue as the challenger in
 * two-athlete own-weight matches. From a clean window (Blue's earlier
 * cancelled flags aged out and put back after, REVIEW-H-r8 m3), Blue flags
 * Red and cancels after Red re-weighs, twice (TS-21's cancel case, the
 * simulator's writes); on the third flag Blue's decision card offers
 * Continue only: no Cancel, and the soft-limit line TKS-N07 in its place;
 * Blue's own raw cancel is refused `flag_cancel_limited` (the server's
 * code, asked with Blue's account through the API). Not covered yet
 * (recorded skipped): the admin read listing the athlete, and a neutral
 * auto-cancel not counted.
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-26")!;

async function rawDecide(client: Client, matchId: string, decision: "cancel" | "continue"): Promise<string | null> {
  const { data, error } = await (client as unknown as { rpc: (n: string, a: unknown) => Promise<{ data: unknown; error: { hint?: string | null; message?: string } | null }> }).rpc("decide_weight_flag", {
    p_match_id: matchId,
    p_decision: decision,
  });
  if (error) return error.hint || error.message || "error";
  const row = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  return row && row.ok === false ? String(row.code ?? "not_ok") : null;
}

async function thirdFlag(ctx: ScenarioCtx, side: MatchSide, matchId: string, red: MobileOpponent): Promise<void> {
  const sim = ctx.sim("blue");
  await expectOwnWeightMatch(ctx, matchId, true);
  await ctx.step("Blue reaches the own-weight face-off (Ready at)", () => sim.idb.waitFor(READY_AT, T.step));
  await ctx.step("Blue questions Red's weight from the opponent card (third flag)", () => tapInView(ctx, { id: "own-weight-flag-link" }, T.step));
  await ctx.step("Blue asks Red to re-weigh", () => tapInView(ctx, { id: "weight-flag-ask", label: "Ask them to re-weigh" }, T.step));
  const blueSeen = (await side.ownWeightState())?.weights.find((w) => w.athleteId === ctx.ids.blue)?.weight ?? null;
  const { error } = await (red.client as unknown as { rpc: (n: string, a: unknown) => Promise<{ error: { message: string } | null }> }).rpc("answer_weight_flag", {
    p_match_id: matchId,
    p_new_weight: 175,
    p_opponent_weight_seen: blueSeen,
  });
  if (error) throw new HarnessError(`Red's answer: ${error.message}`);
  const card = await pollUntil("Blue's decision card", async () => {
    const els = await sim.idb.describe();
    if (!els.some((e) => e.AXUniqueId === "weight-flag-continue")) return undefined;
    return {
      continue: true,
      cancel: els.some((e) => e.AXUniqueId === "weight-flag-cancel"),
      limitLine: els.some((e) => e.AXLabel === C["TKS-N07"]),
    };
  }, { timeoutMs: 15_000 }).catch(() => null);
  ctx.eq("ui:third-flag-offers-continue-only", { continue: true, cancel: false, limitLine: true }, card, "Continue, no Cancel, and TKS-N07 in its place");
  await ctx.frame("P-TKS-04/8", "the soft-limit line");
  // Asked with Blue's own account through the API (a second session; Blue's app stays as it is).
  const blue = new MobileOpponent(ctx.cfg, ctx.identity("blue"), ctx.trace, ctx.password, { capabilities: [...V2_CAPS] });
  try {
    await blue.signIn();
    ctx.eq("server:cancel-refused-at-the-limit", "flag_cancel_limited", await rawDecide(blue.client, matchId, "cancel"));
  } finally {
    await blue.close().catch(() => undefined);
  }
  await ctx.step("Red cancels the match (cleanup)", () => cancelSessionMatch(red.client, matchId));
}

const scenario: Scenario = {
  id: "TS-26",
  tier: "tks",
  title: `${stub.covers} [two cancels then the third flag; the admin read and the neutral auto-cancel not written yet]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  async run(ctx) {
    const role = ctx.castMode?.kind === "single" ? ctx.castMode.role : null;
    if (role !== "challenger") throw new HarnessError(`TS-26 runs with Blue as the challenger (this run: ${role ?? "three simulators"})`);
    ctx.skip("db:admin-read-lists-the-athlete", "admin_list_repeat_flaggers needs an admin account in the run: not written yet");
    ctx.skip("db:neutral-auto-cancel-not-counted", "not written yet");
    // REVIEW-H-r9 m1: recorded, not run, with the reason.
    ctx.skip("db:soft-limit-in-timekeeper-mode", "B-42 in timekeeper mode needs three flag-and-cancel matches each with a seated timekeeper (about 9 minutes); the limit is the same server function (_tk_flag_cancel_limited_until) in both modes: not written yet");
    ctx.skip("db:flagged-side-cancels-never-count", "only the flagger's outcome-cancelled flags count (the function's WHERE flagger_id); a cancel by the flagged athlete needs a flag where Blue is the subject and cancels, then a check that Blue's limit is unchanged: not written yet");
    const harness = [ctx.ids.blue, ctx.ids.red, ctx.ids.green];
    await withFlagCancelsAged(
      ctx.ids.blue,
      harness,
      async () => {
        const before = (await queryJson<{ n: number }>(
          `select count(*)::int as n from public.match_weight_flags where flagger_id = ${lit(ctx.ids.blue)} and outcome = 'cancelled' and closed_at > now() - interval '7 days'`,
        ))[0]?.n;
        ctx.eq("env:no-cancel-in-the-window", 0, before ?? -1, "the aging fixture leaves the window empty");
        await ownWeightMatch(ctx, "challenger", (side, matchId, red) => blueCancels(ctx, side, matchId, red));
        await ownWeightMatch(ctx, "challenger", (side, matchId, red) => blueCancels(ctx, side, matchId, red));
        await ownWeightMatch(ctx, "challenger", (side, matchId, red) => thirdFlag(ctx, side, matchId, red));
      },
      (w, p) => ctx.trace.note("harness", w, p),
    );
  },
};
export default scenario;
