import type { Scenario, ScenarioCtx } from "../context";
import type { Client } from "../../bot/opponent";
import { cancelSessionMatch } from "@jits/shared/api/mutations";
import { lit, queryJson } from "../../lib/psql";
import { HarnessError, pollUntil } from "../../lib/util";
import { tkDb } from "../../oracle/tk-db";
import { DevSim } from "../../sim/dev-sim";
import { tkCreationFlags, TK } from "../timekeeper/tk-flows";
import { withFlags } from "../../fixtures/timekeeper";
import { TKS_STUBS } from "./stubs";
import { TIMEKEEPER_COPY as C } from "../../../../apps/mobile/lib/match-flow/timekeeper-copy";
import { requestOf } from "./ts01-happy-path";
import { simulatorSeated, type SeatedSim } from "./ts27-camera-denied";

/**
 * TS-07 (plan 7.5): the swap, with the simulator as the seated timekeeper
 * (TS-27's seat: Red challenges Green, the simulator then Demo Gold
 * pre-picked; both athletes ready). Red's bot swaps the timekeeper
 * (`swap_match_timekeeper`): the simulator's seat ends `swapped` (postgres)
 * with both readies kept, Gold is asked next, and the simulator's screen
 * shows the released notice (TKS-110 "Not needed this time"). Gold accepts
 * and is seated; Green's bot then swaps again and is refused `swap_used`
 * (the server's code: one swap per match). Not covered yet (recorded
 * skipped): the swap from the athlete's own face-off (the "Ask someone else
 * instead" control is drawn only while the timekeeper is away or cannot film).
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-07")!;

async function rawSwap(client: Client, matchId: string): Promise<string | null> {
  const { data, error } = await (client as unknown as { rpc: (n: string, a: unknown) => Promise<{ data: unknown; error: { hint?: string | null; message?: string } | null }> }).rpc("swap_match_timekeeper", { p_match_id: matchId });
  if (error) return error.hint || error.message || "error";
  const row = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  return row && row.ok === false ? String(row.code ?? "not_ok") : null;
}

async function swapTwice(ctx: ScenarioCtx, s: SeatedSim): Promise<void> {
  const sim = ctx.sim("blue");
  // The released notice may be brief (a toast): watch for it from the swap on, in parallel with the seat read.
  // The wizard's exit toast (TK-K17, one line for a swap by design) comes first, on the face-off's exit.
  const toast = pollUntil("the exit toast", async () => ((await sim.idb.describe()).some((e) => e.AXLabel === C["TK-K17"]) ? true : undefined), {
    timeoutMs: 15_000,
    intervalMs: 100,
  }).catch(() => false);
  ctx.eq("bot:red-swapped", null, await ctx.step("Red's bot swaps the timekeeper (precondition)", () => rawSwap(s.challenger.client, s.mid)));
  const ended = await pollUntil("the simulator's seat ended", async () => {
    const r = (await queryJson<{ status: string; seat_end_reason: string | null }>(
      `select status, seat_end_reason from public.match_timekeeper_queue where match_id = ${lit(s.mid)} and invitee_id = ${lit(s.tkId)}`,
    ))[0];
    return r && r.status === "seat_ended" ? r : undefined;
  }, { timeoutMs: 15_000 }).catch(() => null);
  ctx.eq("db:the-swap-ends-the-seat-swapped", { status: "seat_ended", seat_end_reason: "swapped" }, ended);
  ctx.eq("db:readies-kept-after-the-swap", [s.challenger.me.id, s.challenged.me.id].sort(), [...(await tkDb.ready(s.mid))].sort());
  ctx.eq("ui:the-exit-toast-tk-k17", true, await toast, `TK-K17 "${C["TK-K17"]}"`);
  // The release lands as Home's banner (components/dashboard/timekeeper-banners.tsx; drawn only while
  // timekeeper_role is on, which this scenario holds): the simulator opens Home.
  await ctx.step("the simulator opens Home", () => ctx.ui.tab("Home"));
  const released = await pollUntil("the released banner", async () => ((await sim.idb.describe()).some((e) => e.AXLabel === C["TKS-110"]) ? true : undefined), { timeoutMs: 15_000 }).catch(() => false);
  const told = await queryJson<{ kind: string }>(`select kind from public.social_notifications where match_id = ${lit(s.mid)} and recipient_athlete_id = ${lit(s.tkId)} order by created_at`);
  ctx.info("db:the-simulators-notices", "the notices the server wrote to the simulator's account for this match", told.map((t) => t.kind));
  ctx.eq("ui:the-simulator-sees-not-needed-this-time", true, released, `TKS-110 "${C["TKS-110"]}" on Home's banner`);
  await ctx.frame("P-TKS-02/2c", "swapped");
  const req = await ctx.step("Gold is asked next", () => requestOf(s.mid, s.goldId));
  await ctx.step("Gold accepts and is seated (precondition)", () => s.gold.acceptAndSeat(req, [s.challenger.me.id, s.challenged.me.id]));
  const seated = await tkDb.waitMatch(s.mid, "Gold seated", (m) => m.timekeeper_id === s.goldId, TK.db).catch(() => tkDb.match(s.mid));
  ctx.eq("env:gold-seated", s.goldId, seated?.timekeeper_id ?? null);
  ctx.eq("server:a-second-swap-is-refused-swap-used", "swap_used", await rawSwap(s.challenged.client, s.mid));
  await ctx.step("Red cancels the match (cleanup)", () => cancelSessionMatch(s.challenger.client, s.mid));
}

const scenario: Scenario = {
  id: "TS-07",
  tier: "tks",
  title: `${stub.covers} [the timekeeper role: the swap, the release, the second swap refused; the athlete's own swap control not written yet]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  notRunRoles: { challenger: "the athletes see a swap only as the seat change, asserted on the server in TS-07@timekeeper (seat_ended swapped, readies kept, next name asked, swap_used); the athlete's own swap control needs the away or can't-film state (TS-09) and is recorded skipped", challenged: "the athletes see a swap only as the seat change, asserted on the server in TS-07@timekeeper (seat_ended swapped, readies kept, next name asked, swap_used); the athlete's own swap control needs the away or can't-film state (TS-09) and is recorded skipped" },
  async run(ctx) {
    const cast = ctx.requireCast();
    if (ctx.castMode?.kind !== "single" || ctx.castMode.role !== "timekeeper") throw new HarnessError("TS-07 is written for --sim-role timekeeper");
    ctx.skip("ui:the-athletes-own-swap-control", "\"Ask someone else instead\" is drawn only while the timekeeper is away or cannot film: not written yet");
    // INVESTIGATE-SWAP-NOTICE: Home draws no timekeeper banner while timekeeper_role is off, so the flag is
    // held ON for the whole run (TS-27's seat turns it on for the match's creation only).
    await withFlags(
      tkCreationFlags(false),
      () =>
        simulatorSeated(
          ctx,
          { challenger: cast.challenger.account as "red", challenged: cast.challenged.account as "green" },
          { config: DevSim.cameraReady, label: "the simulated camera", seatedOracle: "leave" },
          (seated) => swapTwice(ctx, seated),
        ),
      (w, p) => ctx.trace.note("harness", w, p),
    );
  },
};
export default scenario;
