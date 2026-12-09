import type { Scenario, ScenarioCtx } from "../context";
import { HarnessError, pollUntil } from "../../lib/util";
import { ARENA_GO_LIVE, ARENA_GO_OFFLINE } from "../../sim/screens";
import { T } from "../flows";
import { TKS_STUBS } from "./stubs";
import { V2_CAPS } from "./ts00-bot-protocol";
import { READY_AT } from "./ts01-happy-path";
import { expectOwnWeightMatch, LEGACY_CHECK_IDS, ownWeightMatch } from "./ts19-own-weight-happy";

/**
 * TS-22 (plan 7.5): the capability mix in two-athlete mode, TS-19's
 * control. Flag OFF; Blue is the simulator's own-weight build; Red's bot
 * sends, in turn:
 *  - nothing (a legacy client): the match keeps the legacy rules and Blue
 *    sees the legacy weigh-in and check plate;
 *  - `timekeeper_v1,timekeeper_v2` without `own_weight_v1`: legacy too;
 *  - `timekeeper_v1,timekeeper_v2,own_weight_v1`: own-weight rules, and
 *    Blue sees "Ready at" with no legacy control.
 * The scenario fails if the legacy controls show in the own-weight case or
 * are missing in a legacy case. Each case ends with Red's bot cancelling the
 * match before the start. Not covered here (recorded skipped): the flag-ON
 * `timekeeper_v2` case (a timekeeper match, TS-01's ground) and the
 * pre-reset invite booking.
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-22")!;

const CASES: { name: string; caps: string[]; ownWeight: boolean }[] = [
  { name: "legacy-client", caps: [], ownWeight: false },
  { name: "timekeeper-v2-without-own-weight", caps: ["timekeeper_v1", "timekeeper_v2"], ownWeight: false },
  { name: "own-weight-client", caps: [...V2_CAPS], ownWeight: true },
];

/** What Blue's face-off shows first: the legacy weigh-in or check plate, or "Ready at". */
async function faceoffKind(ctx: ScenarioCtx): Promise<{ legacy: string[]; readyAt: boolean }> {
  return pollUntil(
    "Blue's face-off",
    async () => {
      const els = await ctx.idb.describe();
      const legacy = els.map((e) => e.AXUniqueId ?? "").filter((id) => (LEGACY_CHECK_IDS as readonly string[]).includes(id));
      const readyAt = els.some((e) => e.AXUniqueId === READY_AT.id && READY_AT.label.test(e.AXLabel ?? ""));
      return legacy.length > 0 || readyAt ? { legacy, readyAt } : undefined;
    },
    { timeoutMs: T.step + 10_000 },
  );
}

const scenario: Scenario = {
  id: "TS-22",
  tier: "tks",
  title: `${stub.covers}: legacy, timekeeper_v2-only and own-weight bots, flag off`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  async run(ctx) {
    const role = ctx.castMode?.kind === "single" ? ctx.castMode.role : null;
    if (role !== "challenger" && role !== "challenged") throw new HarnessError(`TS-22 runs with Blue as an athlete (this run: ${role ?? "three simulators"})`);
    for (const c of CASES) {
      await ownWeightMatch(
        ctx,
        role,
        async (side, matchId) => {
          await expectOwnWeightMatch(ctx, matchId, c.ownWeight);
          const seen = await ctx.step(`${c.name}: Blue's face-off`, () => faceoffKind(ctx));
          if (c.ownWeight) {
            ctx.eq(`ui:${c.name}:ready-at-and-no-legacy-control`, { legacy: [], readyAt: true }, seen);
          } else {
            ctx.eq(`ui:${c.name}:legacy-weigh-in-shown`, true, seen.legacy.length > 0 && !seen.readyAt, JSON.stringify(seen));
          }
          await ctx.step(`${c.name}: Red's bot cancels before the start`, () => side.cancelReady());
          await ctx.step(`${c.name}: Blue is back on the Arena`, () => ctx.idb.waitAny([ARENA_GO_LIVE, ARENA_GO_OFFLINE], T.step));
        },
        { redCaps: c.caps },
      );
    }
    ctx.skip("ui:timekeeper-v2-flag-on-is-a-timekeeper-match", "flag-ON timekeeper_v2 is TS-01's ground (a timekeeper match); not repeated here");
    ctx.skip("ui:pre-reset-invite-booking-is-legacy", "needs an invite booking made before the reset; not built");
    ctx.skip("server:legacy-refusals-opponent-not-checked-and-weight-recheck-pending", "the legacy re-weigh and recheck refusals (REVIEW-H-r3 m9) need the legacy recheck flow driven to them: not written yet");
    ctx.skip("db:legacy-match-completes", "each legacy case cancels before the start (the capability read is the point): not written yet");
  },
};
export default scenario;
