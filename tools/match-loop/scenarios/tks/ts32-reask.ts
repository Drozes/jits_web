import type { Scenario } from "../context";
import type { Client } from "../../bot/opponent";
import { lit, queryJson } from "../../lib/psql";
import { HarnessError, pollUntil } from "../../lib/util";
import { TKS_STUBS } from "./stubs";
import { athleteRole } from "./ts01-happy-path";
import { tapInView } from "./ts19-own-weight-happy";

import { TIMEKEEPER_COPY as C } from "../../../../apps/mobile/lib/match-flow/timekeeper-copy";
/**
 * TS-32 (plan 7.5, PM-TKS-20): NO ANSWER re-ask. On TS-03's path (the first
 * pick, Gold, lets its ask lapse; the next pick is asked), Blue adds Gold
 * again from the queue card (its row's "Ask D. Gold again", TKS-A015): the queue holds Gold
 * once more, as a re-ask (the simulator's write, read as postgres); a second
 * re-add of Gold (Red's bot, through the API) is refused `already_asked`.
 * Not covered yet (recorded skipped): Gold actually asked again when its
 * turn comes (the runner seats the next pick).
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-32")!;

/** The server's refusal code of an add, raised (HINT) or returned (`{ ok: false, code }`, run 160), or null when accepted. */
async function rawAdd(client: Client, matchId: string, inviteeId: string): Promise<string | null> {
  const { data, error } = await (client as unknown as { rpc: (n: string, a: unknown) => Promise<{ data: unknown; error: { hint?: string | null; message?: string } | null }> }).rpc("add_timekeeper_to_queue", {
    p_match_id: matchId,
    p_invitee_id: inviteeId,
  });
  if (error) return error.hint || error.message || "error";
  const row = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  return row && row.ok === false ? String(row.code ?? "not_ok") : null;
}

const scenario: Scenario = {
  id: "TS-32",
  tier: "tks",
  title: `${stub.covers} [the re-add and the open re-ask's refusal; the re-ask turn and already_asked not written yet]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  async run(ctx) {
    const role = ctx.castMode?.kind === "single" ? ctx.castMode.role : null;
    if (role !== "challenger" && role !== "challenged") throw new HarnessError(`TS-32 runs with Blue as an athlete (this run: ${role ?? "three simulators"})`);
    await athleteRole(ctx, role, { first: "lapse" }, {
      afterFirstPickAsAthlete: async ({ matchId, goldId, other }) => {
        // The lapsed row's own re-ask (P-TKS-01 frame 3b, TKS-A015 "Ask {bench} again", 44 pt secondary), on
        // the queue card since the fe6bea1e build (run 140: Gold was no longer offered in the crew list).
        await ctx.frame("P-TKS-01/3b", "ask again");
        await ctx.step("Blue taps Ask D. Gold again on the queue row", () =>
          tapInView(ctx, { id: `crew-queue-${goldId}-ask-again`, label: C["TKS-A015"]({ bench: "D. Gold" }) }, 15_000),
        );
        const rows = await pollUntil("Gold queued again", async () => {
          const r = await queryJson<{ status: string; source: string }>(
            `select status, source from public.match_timekeeper_queue where match_id = ${lit(matchId)} and invitee_id = ${lit(goldId)} order by position`,
          );
          return r.length >= 2 ? r : undefined;
        }, { timeoutMs: 15_000 }).catch(() => [] as { status: string; source: string }[]);
        ctx.eq("db:the-lapsed-pick-is-queued-again-as-a-reask", true, rows.some((r) => r.source === "reask"), JSON.stringify(rows));
        // add_timekeeper_to_queue (B-49): while the re-ask entry is open (queued or asking) a second add is
        // refused already_queued; already_asked needs the re-ask closed (its turn never comes here, skipped below).
        ctx.eq("server:a-second-re-add-while-the-re-ask-is-open-is-refused-already-queued", "already_queued", await rawAdd(other.client, matchId, goldId));
      },
    });
    ctx.skip("db:the-reask-is-asked-once-at-its-turn", "the runner seats the next pick, so Gold's turn never comes: not written yet");
    ctx.skip("server:a-re-add-after-the-re-ask-closed-is-refused-already-asked", "needs the re-ask asked and closed first (its turn never comes here): not written yet");
  },
};
export default scenario;
