import type { Scenario } from "../context";
import type { Client } from "../../bot/opponent";
import { lit, queryJson } from "../../lib/psql";
import { HarnessError, pollUntil } from "../../lib/util";
import { TKS_STUBS } from "./stubs";
import { athleteRole } from "./ts01-happy-path";
import { tapInView } from "./ts19-own-weight-happy";

import { TIMEKEEPER_COPY as C } from "../../../../apps/mobile/lib/match-flow/timekeeper-copy";
import { escapeRe } from "../../sim/timekeeper-screens";
/**
 * TS-32 (plan 7.5, PM-TKS-20): NO ANSWER re-ask. On TS-03's path (the first
 * pick, Gold, lets its ask lapse; the next pick is asked), Blue adds Gold
 * again from the crew screen (Queue D. Gold, then Add): the queue holds Gold
 * once more, as a re-ask (the simulator's write, read as postgres); a second
 * re-add of Gold (Red's bot, through the API) is refused `already_asked`.
 * Not covered yet (recorded skipped): Gold actually asked again when its
 * turn comes (the runner seats the next pick).
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-32")!;

async function rawAdd(client: Client, matchId: string, inviteeId: string): Promise<string | null> {
  const { error } = await (client as unknown as { rpc: (n: string, a: unknown) => Promise<{ error: { hint?: string | null; message?: string } | null }> }).rpc("add_timekeeper_to_queue", {
    p_match_id: matchId,
    p_invitee_id: inviteeId,
  });
  return error ? error.hint || error.message || "error" : null;
}

const scenario: Scenario = {
  id: "TS-32",
  tier: "tks",
  title: `${stub.covers} [the re-add and its refusal; the re-ask turn not written yet]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  async run(ctx) {
    const role = ctx.castMode?.kind === "single" ? ctx.castMode.role : null;
    if (role !== "challenger" && role !== "challenged") throw new HarnessError(`TS-32 runs with Blue as an athlete (this run: ${role ?? "three simulators"})`);
    await athleteRole(ctx, role, { first: "lapse" }, {
      afterFirstPickAsAthlete: async ({ matchId, goldId, other }) => {
        await ctx.step("Blue picks Gold again on the crew screen", () => tapInView(ctx, { id: `crew-pick-${goldId}` }, 15_000));
        // REVIEW-H-r5 R7 n-1: the primary's label by deck id: "Add D. Gold" (TKS-068) or "Ask D. Gold + {n}" (TKS-040).
        const addOrAsk = new RegExp(`^(?:${escapeRe(C["TKS-068"]({ hereNow: "D. Gold" }))}|${escapeRe(C["TKS-040"]({ timekeeper: "D. Gold", n: "0" })).replace(/0$/, "\\d+")})$`);
        await ctx.step("Blue adds Gold", () => tapInView(ctx, { id: "crew-ask", label: addOrAsk }, 10_000));
        const rows = await pollUntil("Gold queued again", async () => {
          const r = await queryJson<{ status: string; source: string }>(
            `select status, source from public.match_timekeeper_queue where match_id = ${lit(matchId)} and invitee_id = ${lit(goldId)} order by position`,
          );
          return r.length >= 2 ? r : undefined;
        }, { timeoutMs: 15_000 }).catch(() => [] as { status: string; source: string }[]);
        ctx.eq("db:the-lapsed-pick-is-queued-again-as-a-reask", true, rows.some((r) => r.source === "reask"), JSON.stringify(rows));
        ctx.eq("server:a-second-re-add-is-refused-already-asked", "already_asked", await rawAdd(other.client, matchId, goldId));
      },
    });
    ctx.skip("db:the-reask-is-asked-once-at-its-turn", "the runner seats the next pick, so Gold's turn never comes: not written yet");
  },
};
export default scenario;
