import type { Scenario, ScenarioCtx } from "../context";
import type { MatchSide } from "../../bot/match-side";
import { HarnessError, pollUntil } from "../../lib/util";
import { T } from "../flows";
import { TKS_STUBS } from "./stubs";
import { queryJson } from "../../lib/psql";
import { tkDb } from "../../oracle/tk-db";
import { FILM_ON, filmCardSettled, READY_AT } from "./ts01-happy-path";
import { finishWithADraw, bothLive, blueTapsReadyAt, expectOwnWeightMatch, matchRules, ownWeightMatch, tapInView } from "./ts19-own-weight-happy";

/**
 * TS-28 (plan 7.5, B-45, CONTRACT part 2 section 7): the countdown's length
 * in a two-athlete own-weight match, per athlete role.
 *  - Blue's film card ON (simulated camera, consent seeded current): the
 *    server snapshots 10 s (`match_weight_rules.countdown_seconds`, read as
 *    postgres) and Blue's countdown shows the phone-down line (TKS-176).
 *  - Blue turns the card OFF and the bot never films: 3 s, and no line.
 * Not covered yet (recorded skipped): the legacy 3 s (no rules row; the
 * shipped countdown) and the clock reading 0:00 at GO.
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-28")!;

const PHONE_DOWN = /^SET YOUR PHONE DOWN FACING THE MAT$/i;

const scenario: Scenario = {
  id: "TS-28",
  tier: "tks",
  title: `${stub.covers} [10 s with Blue filming, 3 s with both cards off; legacy and 0:00 at GO not written yet]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  async run(ctx) {
    const role = ctx.castMode?.kind === "single" ? ctx.castMode.role : null;
    if (role !== "challenger" && role !== "challenged") throw new HarnessError(`TS-28 runs with Blue as an athlete (this run: ${role ?? "three simulators"})`);
    await ownWeightMatch(ctx, role, (side, matchId) => countdownCase(ctx, side, matchId, true));
    await ownWeightMatch(ctx, role, (side, matchId) => countdownCase(ctx, side, matchId, false));
    ctx.skip("db:legacy-countdown-3s", "a legacy match has no rules row; its 3 s is the shipped countdown (core tiers): not re-checked here");
    ctx.skip("ui:clock-0-00-at-go", "the live clock's container is not in idb's tree: not written yet");
  },
};
export default scenario;

async function countdownCase(ctx: ScenarioCtx, side: MatchSide, matchId: string, filming: boolean): Promise<void> {
  const sim = ctx.sim("blue");
  const tag = filming ? "blue-films" : "both-cards-off";
  await expectOwnWeightMatch(ctx, matchId, true);
  await ctx.step(`${tag}: Blue reaches the own-weight face-off (Ready at)`, () => sim.idb.waitFor(READY_AT, T.step));
  const card = await filmCardSettled(sim.idb);
  ctx.eq(`env:${tag}:film-card-arrives-on`, FILM_ON.label, card);
  if (!filming) {
    // Run 2026-12-09T04-33-55-971Z: a tap on the switch's centre left it ON (the app kept broadcasting
    // recording true). Ruling (coordinator, 2026-12-09): a missed first tap FAILS its own oracle; the
    // retry only lets the rest of the case be judged. The screen tree and the switch's frame at tap
    // time are recorded for every tap.
    const turnOff = async (n: number): Promise<string> => {
      const tree = await sim.idb.describe();
      const el = tree.find((e) => e.AXUniqueId === FILM_ON.id);
      ctx.trace.note("harness", "film_switch_at_tap", {
        n,
        label: el?.AXLabel ?? null,
        enabled: el?.enabled ?? null,
        frame: el?.frame ?? null,
        tree: tree.map((e) => `${e.type}|${e.AXUniqueId ?? ""}|${e.AXLabel ?? ""}|${e.enabled === false ? "disabled" : ""}|${JSON.stringify(e.frame)}`),
      });
      await ctx.step(`${tag}: Blue turns the film card OFF${n > 1 ? " (second tap, after a missed first tap)" : ""}`, () => tapInView(ctx, { id: FILM_ON.id }, 10_000));
      return pollUntil("the card OFF", async () => {
        const l = (await sim.idb.find({ id: FILM_ON.id }))?.AXLabel;
        return l && l !== FILM_ON.label ? l : undefined;
      }, { timeoutMs: 5_000 }).catch(() => "still on");
    };
    let off = await turnOff(1);
    ctx.eq("ui:film-switch-first-tap", true, off !== "still on", "the first tap on the film switch turned it OFF (a miss is a possible app defect: see the film_switch_at_tap trace note)");
    if (off === "still on") off = await turnOff(2);
    ctx.eq(`ui:${tag}:film-card-off`, "Film from your phone too", off);
  }
  ctx.eq(`bot:${tag}:red-ready`, null, await side.markReadyOwnWeight());
  // The bot never starts (REVIEW-H-r3 MJ1): the app's auto-start starts the match.
  const botRun = side.readyOwnWeight(T.handshake, { tapReady: false, autoStart: false });
  botRun.catch(() => undefined);
  await blueTapsReadyAt(ctx, tag, true);
  // REVIEW-H-r3 MJ2: measure the countdown Blue actually waits, from the server's started_at to the
  // first read that shows the live screen's End (mounted at GO), reading as fast as idb allows;
  // the phone-down line (keyed on the length, not the wait) is recorded on the way.
  const watch = (async () => {
    let line = false;
    const t0 = Date.now();
    for (;;) {
      const els = await sim.idb.describe().catch(() => []);
      if (!line && els.some((e) => PHONE_DOWN.test(e.AXLabel ?? ""))) {
        line = true;
        // --frames only (it costs one screenshot inside the measured wait; the bound allows 1.5 s).
        await ctx.frame("P-TKS-03/7");
      }
      if (els.some((e) => e.AXUniqueId === "live-end")) return { liveAt: Date.now(), line };
      if (Date.now() - t0 > T.handshake) return { liveAt: null as number | null, line };
      await new Promise((r) => setTimeout(r, 120));
    }
  })();
  const outcome = await bothLive(ctx, botRun, tag);
  const w = await watch;
  ctx.eq(`bot:${tag}:followed-the-apps-start`, "reconciler", outcome.kind === "started" ? outcome.via : outcome.kind);
  const started = await tkDb.match(matchId);
  const len = filming ? 10 : 3;
  // REVIEW-H-r4 m-1: started_at is on the database's clock, liveAt on the host's: calibrate once
  // (the database's clock read halfway through a round trip) and put started_at on the host clock.
  const t0 = Date.now();
  const dbNow = Number((await queryJson<{ ms: number }>(`select (extract(epoch from clock_timestamp()) * 1000)::float8 as ms`))[0]?.ms);
  const skew = (t0 + Date.now()) / 2 - dbNow;
  ctx.info(`env:${tag}:host-minus-db-clock-ms`, "the clock skew subtracted from the measurement", Math.round(skew));
  const waited = w.liveAt !== null && started?.started_at ? w.liveAt - (Date.parse(started.started_at) + skew) : null;
  ctx.info(`ui:${tag}:countdown-waited-ms`, "started_at to the first read showing the live screen", waited);
  ctx.eq(`ui:${tag}:countdown-is-${len}s`, true, waited !== null && waited >= len * 1000 - 500 && waited <= len * 1000 + 1_500, `waited ${waited} ms; bound ${len * 1000 - 500} to ${len * 1000 + 1_500} (idb read interval)`);
  const rules = await matchRules(matchId);
  ctx.eq(`db:${tag}:countdown-seconds`, len, rules?.countdown_seconds ?? null, "match_weight_rules.countdown_seconds, the server's snapshot at the start");
  ctx.eq(`ui:${tag}:phone-down-line`, filming, w.line);
  await finishWithADraw(ctx, side);
}
