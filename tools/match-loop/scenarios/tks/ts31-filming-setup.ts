import type { Scenario } from "../context";
import { lit, queryJson } from "../../lib/psql";
import { HarnessError, pollUntil } from "../../lib/util";
import { TKS_STUBS } from "./stubs";
import { athleteRole } from "./ts01-happy-path";
import { tapInView } from "./ts19-own-weight-happy";

/**
 * TS-31 (plan 7.5, P-TKS-01 frame 3c, P-TKS-03 frame 1b): the one-time
 * filming setup on "Who's timing?", per athlete role, on TS-01's path.
 * Blue is a first-time athlete (recording consent not current; the camera
 * simulated on the dev simulator): the finder offers "Film your matches
 * too" (`crew-filming-setup`); Blue taps Set up filming, the shipped "Before
 * you film" sheet asks, Blue allows (the simulator's write: Blue's
 * `ai_processing_consent_at`, read as postgres); the offer goes; the
 * face-off's film card then arrives ON with no tap (the runner's
 * `ui:film-card-on-with-no-tap`). Not covered yet (recorded skipped): the
 * interaction count (REVIEW-H-r1 m7) and "Not now".
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-31")!;

const scenario: Scenario = {
  id: "TS-31",
  tier: "tks",
  title: `${stub.covers} [per athlete role; the counted variant and Not now not written yet]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  async run(ctx) {
    const role = ctx.castMode?.kind === "single" ? ctx.castMode.role : null;
    if (role !== "challenger" && role !== "challenged") throw new HarnessError(`TS-31 runs with Blue as an athlete (this run: ${role ?? "three simulators"})`);
    ctx.skip("ui:interaction-count", "the interaction counter (REVIEW-H-r1 m7) is not built");
    ctx.skip("ui:not-now-puts-the-offer-away", "not written yet");
    // REVIEW-H-r9 round 12 m2: the OS prompts are simulated by the dev build's camera hook (devSim), never shown here.
    ctx.skip("ui:os-camera-prompt", "the iOS camera permission prompt: simulated on the dev simulator (devSim camera=ready); a device check item");
    ctx.skip("ui:os-microphone-prompt", "the iOS microphone permission prompt: simulated on the dev simulator (devSim mic=granted); a device check item");
    await athleteRole(ctx, role, undefined, {
      blueConsentNotCurrent: true,
      onCrewAsAthlete: async () => {
        const blueId = ctx.ids.blue;
        const before = (await queryJson<{ c: boolean }>(`select ai_processing_consent_at is not null as c from public.athletes where id = ${lit(blueId)}`))[0]?.c ?? null;
        ctx.eq("env:blue-consent-not-current", false, before, "a first-time athlete");
        const offered = await ctx.idb.waitFor({ id: "crew-filming-setup-run" }, 15_000).then(() => true, () => false);
        ctx.eq("ui:the-finder-offers-the-filming-setup", true, offered);
        await ctx.frame("P-TKS-01/3c");
        await ctx.step("Blue taps Set up filming on the finder", () => tapInView(ctx, { id: "crew-filming-setup-run" }));
        await ctx.step("Blue allows on the Before you film sheet", () => tapInView(ctx, { id: "ai-consent-allow" }));
        const consent = await pollUntil("Blue's consent recorded", async () => {
          const r = (await queryJson<{ c: boolean }>(`select ai_processing_consent_at is not null as c from public.athletes where id = ${lit(blueId)}`))[0]?.c;
          return r ? true : undefined;
        }, { timeoutMs: 15_000 }).catch(() => false);
        ctx.eq("db:the-setup-recorded-blues-consent", true, consent);
        const gone = await pollUntil("the offer gone", async () => ((await ctx.idb.find({ id: "crew-filming-setup-run" })) ? undefined : true), { timeoutMs: 10_000 }).catch(() => false);
        ctx.eq("ui:the-offer-goes-once-done", true, gone);
      },
    });
  },
};
export default scenario;
