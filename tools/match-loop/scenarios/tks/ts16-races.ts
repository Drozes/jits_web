import type { Scenario, ScenarioCtx } from "../context";
import { MobileOpponent, type Client } from "../../bot/opponent";
import { cancelSessionMatch } from "@jits/shared/api/mutations";
import { lit, queryJson } from "../../lib/psql";
import { HarnessError } from "../../lib/util";
import { resetFixtures } from "../../fixtures/reset";
import { T } from "../flows";
import { TKS_STUBS } from "./stubs";
import { matchRules } from "./ts19-own-weight-happy";
import { V2_CAPS } from "./ts00-bot-protocol";

/**
 * TS-16 (plan 7.5): races, each run N times (20 by default,
 * `MATCH_LOOP_RACE_RUNS` to change), bots only through PostgREST as real
 * users, judged by the database (never a bot's reply). Two-athlete own-weight
 * matches (flag off, both bots `own_weight_v1`), a fresh match per run:
 *  - "auto start": both athletes call start_match at once after both are
 *    ready: the match is started exactly once (one started_at, no error left
 *    in a non-pending state);
 *  - "ready against an edit": Red readies while Green edits its weight at
 *    the same moment: no ready row may stand on a weight it did not see (a
 *    ready row for Red exists only if Red's ready came after the edit, i.e.
 *    the server never keeps a ready that the edit should have cleared);
 *  - "auto start against an edit": both ready, then a start and an edit at
 *    once: either the match started and the edit was refused, or the edit
 *    won and the match is still pending with both readies cleared.
 * Not covered yet (recorded skipped): the timekeeper-mode races (Start
 * against flag, edit, Leave; record against the no-contest tick; accept
 * against the lapse; two adds against the cap) and the flag races.
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-16")!;

type Raw = { code: string | null; data: unknown };
async function raw(client: Client, name: string, args: Record<string, unknown>): Promise<Raw> {
  const { data, error } = await (client as unknown as { rpc: (n: string, a: unknown) => Promise<{ data: unknown; error: { hint?: string | null; message?: string } | null }> }).rpc(name, args);
  if (error) return { code: error.hint || error.message || "error", data: null };
  const row = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  return { code: row && row.ok === false ? String(row.code ?? "not_ok") : null, data };
}

async function weightsOf(client: Client, matchId: string): Promise<Record<string, number | null>> {
  const r = await raw(client, "get_timekeeper_match_state", { p_match_id: matchId });
  const out: Record<string, number | null> = {};
  for (const w of ((r.data as { weights?: { athlete_id: string; weight: number | null }[] } | null)?.weights ?? [])) out[w.athlete_id] = w.weight;
  return out;
}

const scenario: Scenario = {
  id: "TS-16",
  tier: "tks",
  title: `${stub.covers} [two-athlete races; timekeeper-mode races not written yet]`,
  needs: stub.needs,
  simRoles: [],
  async run(ctx) {
    const runs = Number(process.env.MATCH_LOOP_RACE_RUNS ?? 20);
    if (!(runs > 0)) throw new HarnessError(`bad MATCH_LOOP_RACE_RUNS ${process.env.MATCH_LOOP_RACE_RUNS}`);
    const flag = (await queryJson<{ enabled: boolean }>(`select enabled from public.feature_flags where key = 'timekeeper_role'`))[0]?.enabled ?? false;
    ctx.eq("env:timekeeper-role-off", false, flag, "two-athlete own-weight matches");
    await ctx.step("reset fixtures", async () => ctx.trace.note("harness", "reset", await resetFixtures(ctx.ids, {})));
    const made: MobileOpponent[] = [];
    const bot = async (key: "red" | "green") => {
      const b = new MobileOpponent(ctx.cfg, ctx.identity(key), ctx.trace, ctx.password, { capabilities: [...V2_CAPS] });
      made.push(b);
      await b.signIn();
      await b.ready();
      return b;
    };
    try {
      const red = await bot("red");
      const green = await bot("green");
      await red.goLive();
      await green.goLive();
      // REVIEW-H-r5 m-3: every race runs on a proven own-weight match with proven readies, so a
      // race never passes vacuously on a legacy match or a ready that did not land.
      const fresh = async (): Promise<string> => {
        const id = await red.challenge(green.me.id);
        await green.waitForIncoming(T.prompt, red.me.id);
        const matchId = await green.accept(id);
        await red.waitOutgoingOutcome(T.prompt).catch(() => undefined);
        const rules = await matchRules(matchId);
        if (!rules?.own_weight_only) throw new HarnessError(`race match ${matchId} is not own-weight (${JSON.stringify(rules)})`);
        return matchId;
      };
      const readyBoth = async (matchId: string) => {
        const w = await weightsOf(red.client, matchId);
        const a = await raw(red.client, "mark_match_ready", { p_match_id: matchId, p_opponent_weight_seen: w[green.me.id] });
        const b = await raw(green.client, "mark_match_ready", { p_match_id: matchId, p_opponent_weight_seen: w[red.me.id] });
        const rows = await queryJson<{ athlete_id: string }>(`select athlete_id from public.match_ready where match_id = ${lit(matchId)}`);
        if (rows.length !== 2) throw new HarnessError(`both readies did not land on ${matchId}: ${a.code} / ${b.code}, rows ${rows.length}`);
      };
      const close = async (matchId: string) => {
        const m = (await queryJson<{ status: string }>(`select status from public.matches where id = ${lit(matchId)}`))[0];
        if (m?.status === "pending") await cancelSessionMatch(red.client, matchId).catch(() => undefined);
        if (m?.status === "in_progress") {
          await raw(red.client, "record_match_result", { p_match_id: matchId, p_result: "draw" });
        }
      };

      const tallies = { autoStart: { ok: 0, bad: [] as string[] }, readyEdit: { ok: 0, bad: [] as string[] }, startEdit: { started: 0, edited: 0, bad: [] as string[] } };
      const loserCodes: Record<string, number> = {};
      for (let i = 0; i < runs; i++) {
        // Auto start: both start at once.
        let mid = await fresh();
        await readyBoth(mid);
        const [a, b] = await Promise.all([raw(red.client, "start_match", { p_match_id: mid }), raw(green.client, "start_match", { p_match_id: mid })]);
        const m1 = (await queryJson<{ status: string; started: boolean }>(`select status, started_at is not null as started from public.matches where id = ${lit(mid)}`))[0];
        for (const c of [a.code, b.code]) if (c !== null) loserCodes[c] = (loserCodes[c] ?? 0) + 1;
        if (m1?.status === "in_progress" && m1.started && (a.code === null || b.code === null)) tallies.autoStart.ok++;
        else tallies.autoStart.bad.push(JSON.stringify({ i, m1, a: a.code, b: b.code }));
        await close(mid);

        // Ready against an edit.
        mid = await fresh();
        const w = await weightsOf(red.client, mid);
        const newLbs = 171.37 + (i % 5) / 100;
        const [r, e] = await Promise.all([
          raw(red.client, "mark_match_ready", { p_match_id: mid, p_opponent_weight_seen: w[green.me.id] }),
          raw(green.client, "reweigh_for_match", { p_match_id: mid, p_weight: newLbs }),
        ]);
        const rows = await queryJson<{ athlete_id: string }>(`select athlete_id from public.match_ready where match_id = ${lit(mid)}`);
        const now = await weightsOf(red.client, mid);
        const redReady = rows.some((x) => x.athlete_id === red.me.id);
        // A standing ready for Red must have seen Green's CURRENT weight: only if Red's ready came after the edit.
        const consistent = !redReady || (r.code === null && Math.abs((now[green.me.id] ?? 0) - (w[green.me.id] ?? 0)) < 0.005);
        // Red's ready either landed or was refused as stale; any other refusal is a broken race, not a pass.
        const readyOutcomeOk = r.code === null || r.code === "weight_changed";
        if (consistent && e.code === null && readyOutcomeOk) tallies.readyEdit.ok++;
        else tallies.readyEdit.bad.push(JSON.stringify({ i, ready: r.code, edit: e.code, redReady, seen: w[green.me.id], now: now[green.me.id] }));
        await close(mid);

        // Auto start against an edit.
        mid = await fresh();
        await readyBoth(mid);
        const [s, ed] = await Promise.all([raw(red.client, "start_match", { p_match_id: mid }), raw(green.client, "reweigh_for_match", { p_match_id: mid, p_weight: 172.41 })]);
        const m3 = (await queryJson<{ status: string; started: boolean }>(`select status, started_at is not null as started from public.matches where id = ${lit(mid)}`))[0];
        const left = await queryJson<{ athlete_id: string }>(`select athlete_id from public.match_ready where match_id = ${lit(mid)}`);
        if (m3?.status === "in_progress" && s.code === null && ed.code !== null) tallies.startEdit.started++;
        else if (m3?.status === "pending" && ed.code === null && s.code !== null && left.length === 0) tallies.startEdit.edited++;
        else tallies.startEdit.bad.push(JSON.stringify({ i, m3, start: s.code, edit: ed.code, readies: left.length }));
        await close(mid);
      }
      ctx.eq("db:auto-start-starts-once", { ok: runs, bad: [] }, tallies.autoStart, `${runs} runs`);
      ctx.eq("db:no-ready-stands-on-an-unseen-weight", { ok: runs, bad: [] }, tallies.readyEdit, `${runs} runs`);
      ctx.eq("db:start-against-an-edit-is-one-or-the-other", { bad: [] }, { bad: tallies.startEdit.bad }, `${runs} runs`);
      ctx.info("db:start-against-an-edit-split", "which side won the race, over the runs", { started: tallies.startEdit.started, edited: tallies.startEdit.edited });
      // REVIEW-H-r5 R6 n-1: the loser's refusal is asserted: start_match refuses a match that is no longer
      // pending with HINT invalid_status (jr_be 20261203100250_tks_two_athlete_weights.sql, "Match is not in a
      // startable status"); no other code may come back from the start that lost.
      const unexpected = Object.keys(loserCodes).filter((c) => c !== "invalid_status");
      ctx.eq("server:auto-start-loser-refused-invalid-status", [], unexpected, `loser codes over ${runs} runs: ${JSON.stringify(loserCodes)}`);
      await red.goOffline();
      await green.goOffline();
    } finally {
      for (const m of made.reverse()) await m.close().catch(() => undefined);
    }
    ctx.skip("db:timekeeper-mode-races", "Start against flag, edit and Leave; record against the no-contest tick; accept against the lapse; two adds against the cap: not written yet");
    ctx.skip("db:two-athlete-auto-start-against-a-flag", "not written yet");
  },
};
export default scenario;
