import type { Scenario, ScenarioCtx } from "../context";
import type { MatchSide } from "../../bot/match-side";
import { HarnessError, pace, pollUntil, run } from "../../lib/util";
import { T } from "../flows";
import { TKS_STUBS } from "./stubs";
import { queryJson } from "../../lib/psql";
import { cancelSessionMatch } from "@jits/shared/api/mutations";
import { tkDb } from "../../oracle/tk-db";
import { FILM_ON, filmCardSettled, READY_AT } from "./ts01-happy-path";
import { finishWithADraw, bothLive, blueTapsReadyAt, expectOwnWeightMatch, matchRules, ownWeightMatch, pressSwitchInView, tapInView } from "./ts19-own-weight-happy";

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
    if (process.env.MATCH_LOOP_PROBE === "switch-back-on") {
      // PROBE: the film card OFF then back ON with the harness's switch method; the time to ON (read up to 8 s).
      await ownWeightMatch(ctx, role, async (_side, matchId, red) => {
        const sim = ctx.sim("blue");
        await ctx.step("PROBE: Blue reaches the own-weight face-off", () => sim.idb.waitFor(READY_AT, T.step));
        ctx.info("probe:card-before", "", await filmCardSettled(sim.idb));
        const label = async () => (await sim.idb.find({ id: FILM_ON.id }))?.AXLabel ?? null;
        // One OFF press, then one ON press read for 20 s as a timeline (label every ~150 ms), then a
        // second ON press only if the first never showed ON.
        await pressSwitchInView(ctx, { id: FILM_ON.id });
        const t0 = Date.now();
        const off = await pollUntil("OFF", async () => ((await label()) !== FILM_ON.label ? Date.now() - t0 : undefined), { timeoutMs: 8_000, intervalMs: 150 }).catch(() => null);
        ctx.info("probe:off-ms", "ms from the OFF press to the OFF label", off);
        await pace(2_000);
        const timeline: string[] = [];
        const watchOn = async (n: number) => {
          await pressSwitchInView(ctx, { id: FILM_ON.id });
          const t1 = Date.now();
          let at: number | null = null;
          while (Date.now() - t1 < 20_000) {
            const l = await label();
            timeline.push(`${n}:${Date.now() - t1}:${l === FILM_ON.label ? "on" : l === null ? "gone" : "off"}`);
            if (l === FILM_ON.label) {
              at = Date.now() - t1;
              break;
            }
            await pace(150);
          }
          return at;
        };
        const first = await watchOn(1);
        ctx.info("probe:on-ms-first-press", "ms from the first ON press to the ON label (null: not ON within 20 s)", first);
        if (first === null) ctx.info("probe:on-ms-second-press", "the same after a second press", await watchOn(2));
        ctx.info("probe:on-timeline", "press:ms:state", timeline.filter((_, i) => i % 4 === 0 || i === timeline.length - 1).join(" "));
        ctx.info("probe:screen-after", "", JSON.stringify((await ctx.ui.screen()).slice(0, 40)));
        await ctx.step("Red cancels the probe match", () => cancelSessionMatch(red.client, matchId));
      });
      ctx.eq("env:probe-run-is-red", false, true, "a probe run never counts");
      return;
    }
    if (process.env.MATCH_LOOP_PROBE === "switch-methods" || process.env.MATCH_LOOP_PROBE === "switch-methods-legacy") {
      await switchMethodsProbe(ctx, role);
      return;
    }
    await ownWeightMatch(ctx, role, (side, matchId) => countdownCase(ctx, side, matchId, true));
    await ownWeightMatch(ctx, role, (side, matchId) => countdownCase(ctx, side, matchId, false));
    ctx.skip("db:legacy-countdown-3s", "a legacy match has no rules row; its 3 s is the shipped countdown (core tiers): not re-checked here");
    ctx.skip("ui:clock-0-00-at-go", "the live clock's container is not in idb's tree: not written yet");
  },
};
export default scenario;

/**
 * PROBE (`MATCH_LOOP_PROBE=switch-methods`, INVESTIGATE-FILM-SWITCH section
 * 4): which idb press turns a native Switch, on the own-weight film card
 * (bot not ready) and on the legacy face-off's record toggle (a legacy
 * match). Each method: read, press, wait 2 s, read; a method that flips the
 * switch is used again to flip it back. Results are info; the run is red by
 * design (`env:probe-run-is-red`).
 */
async function switchMethodsProbe(ctx: ScenarioCtx, role: "challenger" | "challenged"): Promise<void> {
  const sim = ctx.sim("blue");
  const rt = (await run("xcrun", ["simctl", "list", "runtimes"])).stdout.split("\n").filter((l) => /iOS/.test(l)).join("; ");
  ctx.info("env:simulator-runtimes", "xcrun simctl list runtimes (the harness host)", rt);
  type Method = { name: string; press: (f: { x: number; y: number; width: number; height: number }) => Promise<void> };
  const cy = (f: { y: number; height: number }) => f.y + f.height / 2;
  const METHODS: Method[] = [
    { name: "plain tap (centre)", press: (f) => sim.idb.probeTap(f.x + f.width / 2, cy(f)) },
    { name: "tap --duration 0.15 (centre)", press: (f) => sim.idb.probeTap(f.x + f.width / 2, cy(f), 0.15) },
    { name: "tap --duration 0.4 (centre)", press: (f) => sim.idb.probeTap(f.x + f.width / 2, cy(f), 0.4) },
    { name: "tap thumb side (right)", press: (f) => sim.idb.probeTap(f.x + f.width - 10, cy(f)) },
    { name: "tap track side (left)", press: (f) => sim.idb.probeTap(f.x + 10, cy(f)) },
    { name: "swipe right to left 0.3 s", press: (f) => sim.idb.swipe(f.x + f.width - 8, cy(f), f.x + 8, cy(f), 0.3) },
    { name: "swipe left to right 0.3 s", press: (f) => sim.idb.swipe(f.x + 8, cy(f), f.x + f.width - 8, cy(f), 0.3) },
  ];
  const tryAll = async (id: string, read: (e: { AXLabel: string | null; AXValue: string | null }) => string | null) => {
    const out: Record<string, { before: string | null; after: string | null; flipped: boolean; flippedBack?: boolean }> = {};
    for (const m of METHODS) {
      const el = await sim.idb.waitFor({ id }, 10_000);
      const target = sim.idb.onScreen(el) ? el : await sim.idb.scrollTo({ id });
      const before = read(target);
      await m.press(target.frame);
      await pace(2_000);
      const afterEl = await sim.idb.find({ id });
      const after = afterEl ? read(afterEl) : null;
      const flipped = after !== before;
      out[m.name] = { before, after, flipped };
      if (flipped && afterEl) {
        await m.press(afterEl.frame);
        await pace(2_000);
        const back = await sim.idb.find({ id });
        out[m.name].flippedBack = back ? read(back) === before : false;
      }
      ctx.trace.note("harness", "switch_probe", { id, method: m.name, ...out[m.name] });
    }
    return out;
  };
  if (process.env.MATCH_LOOP_PROBE === "switch-methods") await ownWeightMatch(ctx, role, async (_side, matchId, red) => {
    await ctx.step("PROBE: Blue reaches the own-weight face-off (Ready at), the bot not ready", () => sim.idb.waitFor(READY_AT, T.step));
    ctx.info("probe:film-card-settled", "the card before the probe", await filmCardSettled(sim.idb));
    ctx.info("probe:film-switch-methods", "per method: the switch's label before and 2 s after, flipped, flipped back", await tryAll(FILM_ON.id, (e) => e.AXLabel));
    await ctx.step("Red cancels the probe match", () => cancelSessionMatch(red.client, matchId));
  });
  await ownWeightMatch(
    ctx,
    role,
    async (side, matchId, red) => {
      // The legacy face-off is the weigh-in first; the record toggle is on the ready step after both weigh in.
      await ctx.step("PROBE: Blue weighs in (legacy, UI)", () => tapInView(ctx, { id: "weight-confirm" }, T.step + 10_000));
      await ctx.step("PROBE: the legacy bot confirms the weights", () => side.confirmWeights());
      await ctx.step("PROBE: Blue confirms Red's weight (legacy check plate, UI)", () => tapInView(ctx, { id: "weight-check-confirm" }, T.step));
      await ctx.step("PROBE: Blue's legacy ready step shows the record toggle", async () => {
        await sim.idb.waitAny([{ id: "faceoff-record-toggle" }, { id: "ready-button" }], T.step + 10_000);
        return sim.idb.scrollTo({ id: "faceoff-record-toggle" }, 6);
      });
      ctx.info("probe:legacy-record-toggle-methods", "per method: AXValue before and 2 s after, flipped, flipped back", await tryAll("faceoff-record-toggle", (e) => e.AXValue));
      await ctx.step("Red cancels the probe match", () => cancelSessionMatch(red.client, matchId));
    },
    { redCaps: [] },
  );
  ctx.eq("env:probe-run-is-red", false, true, "a probe run never counts");
}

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
      await ctx.step(`${tag}: Blue turns the film card OFF${n > 1 ? " (second press, after a missed first press)" : ""}`, () => pressSwitchInView(ctx, { id: FILM_ON.id }, 10_000));
      return pollUntil("the card OFF", async () => {
        const l = (await sim.idb.find({ id: FILM_ON.id }))?.AXLabel;
        return l && l !== FILM_ON.label ? l : undefined;
      }, { timeoutMs: 5_000 }).catch(() => "still on");
    };
    let off = await turnOff(1);
    // Ruling (coordinator, 2026-12-09, after INVESTIGATE-FILM-SWITCH section 4): the first press with the
    // harness's switch method (a held press, Idb.pressSwitch) must turn it OFF; a miss is a possible app defect.
    ctx.eq("ui:film-switch-first-tap", true, off !== "still on", "the first press with the harness's switch method (held 0.15 s) turned it OFF (see the film_switch_at_tap trace note)");
    if (off === "still on") off = await turnOff(2);
    ctx.eq(`ui:${tag}:film-card-off`, "Film from your phone too", off);
    // Coordinator ruling 2026-12-09 (probe runs 154 and 155: the first press back ON did nothing for 20 s, a
    // second press turned it ON in about 200 ms): the first press back ON must show ON within 2 s (10x the
    // measured press-to-label time). Red until the app fix lands. Then the card goes OFF again for this case.
    const label = async () => (await sim.idb.find({ id: FILM_ON.id }))?.AXLabel ?? null;
    await ctx.step(`${tag}: Blue turns the film card back ON (first press)`, () => pressSwitchInView(ctx, { id: FILM_ON.id }, 10_000));
    const onAt = Date.now();
    const backOn = await pollUntil("the card back ON", async () => ((await label()) === FILM_ON.label ? Date.now() - onAt : undefined), { timeoutMs: 2_000, intervalMs: 150 }).catch(() => null);
    ctx.eq("ui:film-card-back-on-first-press", true, backOn !== null, `ON ${backOn} ms after the first press (bound 2 s)`);
    if (backOn !== null) {
      await ctx.step(`${tag}: Blue turns the film card OFF again`, () => pressSwitchInView(ctx, { id: FILM_ON.id }, 10_000));
      const offAgain = await pollUntil("the card OFF again", async () => ((await label()) !== FILM_ON.label ? true : undefined), { timeoutMs: 5_000 }).catch(() => false);
      ctx.eq(`ui:${tag}:film-card-off-again`, true, offAgain);
    } else {
      // The card stays OFF (the first press did nothing): give the late effect, if any, time to land, then re-read.
      await pace(3_000);
      ctx.info(`ui:${tag}:card-after-the-missed-press`, "the card 3 s after the missed first press", await label());
    }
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
