import type { Scenario, ScenarioCtx } from "../context";
import type { Client } from "../../bot/opponent";
import { cancelSessionMatch } from "@jits/shared/api/mutations";
import { withFlags } from "../../fixtures/timekeeper";
import { lit, queryJson } from "../../lib/psql";
import { HarnessError, pollUntil } from "../../lib/util";
import { DevSim } from "../../sim/dev-sim";
import { tkCreationFlags } from "../timekeeper/tk-flows";
import { TKS_STUBS } from "./stubs";
import { simulatorSeated, type SeatedSim } from "./ts27-camera-denied";
import { tapInView } from "./ts19-own-weight-happy";

/**
 * TS-29 (plan 7.5), the parts the simulator can reach, with the simulator as
 * the timekeeper NOT live going in (TS-27's seat, the flag held on for the
 * whole run): released by a swap (Red's bot), Home's notice offers Go live
 * (`home-tk-notice-go-live`, by its testID only) and the tap takes Blue live through
 * the shipped go-live rules (Blue's live flag, postgres); Profile's TIMED row
 * speaks "Timed {n} matches" with n the completed timekeeper-mode matches
 * Blue timed (postgres). Not covered (recorded skipped): Go live after a
 * 100% upload (a device-check item: the simulated camera makes no file), the
 * live-going-in variant, and the row hidden at 0.
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-29")!;

async function rawSwap(client: Client, matchId: string): Promise<string | null> {
  const { data, error } = await (client as unknown as { rpc: (n: string, a: unknown) => Promise<{ data: unknown; error: { hint?: string | null; message?: string } | null }> }).rpc("swap_match_timekeeper", { p_match_id: matchId });
  if (error) return error.hint || error.message || "error";
  const row = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  return row && row.ok === false ? String(row.code ?? "not_ok") : null;
}

async function releasedThenGoLive(ctx: ScenarioCtx, s: SeatedSim): Promise<void> {
  ctx.eq("bot:red-swapped", null, await ctx.step("Red's bot swaps the timekeeper (precondition)", () => rawSwap(s.challenger.client, s.mid)));
  await ctx.step("Red cancels the match (cleanup)", () => cancelSessionMatch(s.challenger.client, s.mid));
  await ctx.step("the simulator opens Home", () => ctx.ui.tab("Home"));
  const offered = await pollUntil("Go live on the released notice", async () => ((await ctx.idb.find({ id: "home-tk-notice-go-live" })) ? true : undefined), { timeoutMs: 15_000 }).catch(() => false);
  ctx.eq("ui:not-live-going-in-the-notice-offers-go-live", true, offered, "the notice's own Go live control (home-tk-notice-go-live), never the Arena toggle's label");
  await ctx.frame("P-TKS-02/2c", "not live going in");
  await ctx.step("the simulator taps Go live on the notice", () => tapInView(ctx, { id: "home-tk-notice-go-live" }));
  const live = await pollUntil("Blue live", async () => {
    const r = (await queryJson<{ l: boolean }>(`select looking_for_ranked as l from public.athletes where id = ${lit(ctx.ids.blue)}`))[0];
    return r?.l ? true : undefined;
  }, { timeoutMs: 20_000 }).catch(() => false);
  ctx.eq("db:go-live-from-the-released-notice", true, live, "Blue's looking_for_ranked, the shipped go-live rules");
  await ctx.step("Blue goes offline again (cleanup, UI)", async () => {
    await ctx.ui.openArena();
    await ctx.ui.ensureOffline();
  });
  const n = (await queryJson<{ n: number }>(
    `select count(*)::int as n from public.matches where timekeeper_id = ${lit(ctx.ids.blue)} and requires_timekeeper and status = 'completed'`,
  ))[0]?.n ?? 0;
  await ctx.step("the simulator opens Profile", () => ctx.ui.tab("Profile"));
  const row = await pollUntil("Profile's TIMED row", async () => (await ctx.idb.describe()).find((e) => /^Timed \d+ matches$/.test(e.AXLabel ?? ""))?.AXLabel ?? undefined, {
    timeoutMs: 10_000,
  }).catch(() => null);
  ctx.eq("ui:profile-timed-n-matches", `Timed ${n} matches`, row, "n: the completed timekeeper-mode matches Blue timed (postgres)");
  await ctx.frame("P-TKS-07/8b", "Profile TIMED row");
}

const scenario: Scenario = {
  id: "TS-29",
  tier: "tks",
  title: `${stub.covers} [the timekeeper role: not live going in, Go live on the released notice, Profile Timed N; the upload part is a device check]`,
  needs: stub.needs,
  simRoles: ["timekeeper"],
  async run(ctx) {
    const cast = ctx.requireCast();
    if (ctx.castMode?.kind !== "single" || ctx.castMode.role !== "timekeeper") throw new HarnessError("TS-29 is written for --sim-role timekeeper");
    ctx.skip("ui:go-live-after-100-percent-upload", "a device-check item: the simulated camera makes no file, so no upload reaches 100%");
    ctx.skip("ui:live-going-in-no-go-live-and-still-live", "not written yet");
    ctx.skip("ui:profile-row-hidden-at-0", "the demo account has timed matches: not written yet");
    await withFlags(
      tkCreationFlags(false),
      () =>
        simulatorSeated(
          ctx,
          { challenger: cast.challenger.account as "red", challenged: cast.challenged.account as "green" },
          { config: DevSim.cameraReady, label: "the simulated camera", seatedOracle: "leave" },
          (seated) => releasedThenGoLive(ctx, seated),
        ),
      (w, p) => ctx.trace.note("harness", w, p),
    );
  },
};
export default scenario;
