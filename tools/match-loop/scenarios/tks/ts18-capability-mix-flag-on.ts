import type { Scenario } from "../context";
import { withFlags } from "../../fixtures/timekeeper";
import { HarnessError, pollUntil } from "../../lib/util";
import { ARENA_GO_LIVE, ARENA_GO_OFFLINE } from "../../sim/screens";
import { T } from "../flows";
import { tkCreationFlags } from "../timekeeper/tk-flows";
import { TKS_STUBS } from "./stubs";
import { READY_AT } from "./ts01-happy-path";
import {
  expectOwnWeightMatch,
  LEGACY_CHECK_IDS,
  ownWeightMatch,
} from "./ts19-own-weight-happy";

/**
 * TS-18 (plan 7.5, B-25): the capability mix with `timekeeper_role` ON.
 * Blue (the app: timekeeper_v2 and own_weight_v1) and Red's bot as a
 * timekeeper_v1-only client: the match is two-athlete under the legacy check
 * rules (requires_timekeeper false, no own-weight rules, postgres) and Blue's
 * face-off shows the legacy weigh-in, never "Ready at". Not covered yet
 * (recorded skipped): the v1 asked person refused `update_required` with the
 * next name asked (respond_timekeeper_request's gate is pgTAP's; the harness
 * run needs a v1 timekeeper bot in a queue: not written yet).
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-18")!;

const scenario: Scenario = {
  id: "TS-18",
  tier: "tks",
  title: `${stub.covers} [the v1 + v2 match with the flag on, per athlete role; the update_required ask not written yet]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  async run(ctx) {
    const role = ctx.castMode?.kind === "single" ? ctx.castMode.role : null;
    if (role !== "challenger" && role !== "challenged")
      throw new HarnessError(
        `TS-18 runs with Blue as an athlete (this run: ${role ?? "three simulators"})`,
      );
    ctx.skip(
      "server:a-v1-asked-person-is-refused-update-required",
      "respond_timekeeper_request's timekeeper_v2 gate (B-25) needs a v1 timekeeper bot in a queue: not written yet (pgTAP covers the gate)",
    );
    // The flag is on, so Blue's sent challenge may show the challenge-sent screen (the strip or the screen).
    const was = ctx.ui.sentScreenExpected;
    ctx.ui.sentScreenExpected = true;
    try {
      await withFlags(
        tkCreationFlags(false),
        () =>
          ownWeightMatch(
            ctx,
            role,
            async (side, matchId) => {
              await expectOwnWeightMatch(ctx, matchId, false);
              const seen = await ctx.step("Blue's face-off", () =>
                pollUntil(
                  "Blue's face-off",
                  async () => {
                    const els = await ctx.idb.describe();
                    const legacy = els
                      .map((e) => e.AXUniqueId ?? "")
                      .filter((id) =>
                        (LEGACY_CHECK_IDS as readonly string[]).includes(id),
                      );
                    const readyAt = els.some(
                      (e) =>
                        e.AXUniqueId === READY_AT.id &&
                        READY_AT.label.test(e.AXLabel ?? ""),
                    );
                    return legacy.length > 0 || readyAt
                      ? { legacy, readyAt }
                      : undefined;
                  },
                  { timeoutMs: T.step + 10_000 },
                ),
              );
              ctx.eq(
                "ui:v1-and-v2-with-the-flag-on-is-the-legacy-weigh-in",
                true,
                seen.legacy.length > 0 && !seen.readyAt,
                JSON.stringify(seen),
              );
              await ctx.step("Red's bot cancels before the start", () =>
                side.cancelReady(),
              );
              await ctx.step("Blue is back on the Arena", () =>
                ctx.idb.waitAny([ARENA_GO_LIVE, ARENA_GO_OFFLINE], T.step),
              );
            },
            { redCaps: ["timekeeper_v1"], flagOn: true },
          ),
        (w, p) => ctx.trace.note("harness", w, p),
      );
    } finally {
      ctx.ui.sentScreenExpected = was;
    }
  },
};
export default scenario;
