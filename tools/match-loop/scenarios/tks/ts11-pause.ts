import type { FrameSource, Scenario, ScenarioCtx } from "../context";
import { MobileOpponent, type Client } from "../../bot/opponent";
import { lit, psql, queryJson } from "../../lib/psql";
import { HarnessError, pace, pollUntil } from "../../lib/util";
import { tkDb } from "../../oracle/tk-db";
import { DevSim, sendLive } from "../../sim/dev-sim";
import { PAUSE_LABEL, type TimekeeperRoleScreens } from "../../sim/timekeeper-role-screens";
import { TKS_STUBS } from "./stubs";
import { recordControlSetting } from "./controls";
import { V2_CAPS } from "./ts00-bot-protocol";
import { athleteRole, timekeeperRole } from "./ts01-happy-path";

/**
 * TS-11 (plan 7.5, B-16): the pause, on TS-01's path once live.
 * Timekeeper role (the simulator taps Pause):
 *  - synced: the tap reaches the server (`paused_at`, the simulator's write);
 *  - not synced: the interceptor drops `pause_match_at`, the server keeps
 *    `paused_at` null and the toggle rolls back to "Pause match clock";
 *  - syncing: the interceptor delays `pause_match_at` 2 s (inside the 3 s tap
 *    grace) and the pause still lands at the tap.
 * Every role: after full time (`started_at` backdated as postgres, a fixture
 * write on this test match, before the tick's auto end) a pause is refused
 * `match_not_live` (the control's named oracle; asked as the timekeeper
 * through the API). Athlete roles: Green's bot pauses and resumes; Blue's
 * screen is recorded. The match then auto-ends and is recorded.
 *
 * Negative control (plan 7.5): a scratch backend that accepts a pause after
 * full time must turn `server:pause-refused-after-time-up` red first.
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-11")!;

async function rawPauseAt(ctx: ScenarioCtx, client: Client, matchId: string, actor: string): Promise<string | null> {
  return ctx.trace.rpc(actor, "raw:pause_match_at", { matchId }, async () => {
    const { error } = await (client as unknown as { rpc: (n: string, a: unknown) => Promise<{ error: { hint?: string | null; message?: string } | null }> }).rpc("pause_match_at", {
      p_match_id: matchId,
      p_tapped_at: new Date().toISOString(),
    });
    return error ? error.hint || error.message || "error" : null;
  });
}

/**
 * The delayed pause (B-16: the server takes the TAP time although the call
 * arrives about 2 s later), judged on a take whose idb tap command was
 * quick. REVIEW-H-r9 m3: a tap command over 300 ms is a harness measurement
 * failure, not an app result, so the step is retaken (pause, resume) up to
 * two more times, each take logged; the oracle fails only when every take
 * was slow or a quick take missed the 1 s bound.
 */
async function delayedPauseTakes(
  ctx: ScenarioCtx,
  p: { ui: TimekeeperRoleScreens; matchId: string; who: string; arm: () => Promise<void>; frameOn?: FrameSource },
): Promise<void> {
  const takes: string[] = [];
  for (let take = 1; take <= 3; take++) {
    await ctx.step(`arm the interceptor live: delay pause_match_at 2 s (take ${take})`, p.arm);
    await pace(800);
    // Calibrate the database clock against the host's (half a round trip).
    const c0 = Date.now();
    const dbNow = Number((await queryJson<{ ms: number }>(`select (extract(epoch from clock_timestamp()) * 1000)::float8 as ms`))[0]?.ms);
    const skew = (c0 + Date.now()) / 2 - dbNow;
    const tapAt = Date.now();
    await ctx.step(`${p.who} taps Pause (delayed, take ${take})`, () => p.ui.tapPause());
    const tapDone = Date.now();
    const tap = p.ui.idb.lastTap && p.ui.idb.lastTap.issuedAt >= tapAt ? p.ui.idb.lastTap : null;
    if (take === 1) {
      // --frames only: inside the held 2 s, before the SYNCING read (that read is info).
      await ctx.frame("P-TKS-06/2", p.frameOn ? "three simulators" : undefined, p.frameOn);
      const syncing = await pollUntil("PAUSED · SYNCING", async () => ((await p.ui.idb.describe()).some((e) => /PAUSED · SYNCING/.test(e.AXLabel ?? "")) ? true : undefined), { timeoutMs: 1_800 }).catch(() => false);
      ctx.info("ui:paused-syncing-shown-while-held", "the band's PAUSED · SYNCING (TKS-242) while the call is held (a 2 s window, read at idb's pace)", syncing);
    }
    const late = await tkDb.waitMatch(p.matchId, "paused", (m) => !!m.paused_at, 15_000).catch(() => tkDb.match(p.matchId));
    if (take === 1) ctx.eq("db:a-delayed-pause-lands", true, !!late?.paused_at);
    const verdict = judgeTapTake(late?.paused_at ? Date.parse(late.paused_at) + skew : null, tap);
    const [, why] = tapTimeCheck(late?.paused_at ?? null, skew, tap, tapAt, tapDone);
    takes.push(`take ${take}: ${verdict === "inconclusive" ? "tap command slow (inconclusive), retaken" : verdict === "at_tap" ? "at the tap" : "missed the bound"} (${why})`);
    ctx.trace.note("harness", "delayed_pause_take", { take, verdict, why });
    await pace(1_500);
    await ctx.step(`${p.who} resumes (take ${take})`, () => p.ui.tapPause());
    await tkDb.waitMatch(p.matchId, "resumed", (m) => !m.paused_at, 15_000).catch(() => undefined);
    // REVIEW-H-r10 m1: only an inconclusive take (a slow tap command and paused_at inside its widened window)
    // is retaken; a take whose own numbers prove a miss fails at once, slow or not.
    if (verdict !== "inconclusive") {
      ctx.eq("db:the-delayed-pause-takes-the-tap-time", true, verdict === "at_tap", takes.join(" | "));
      return;
    }
  }
  ctx.eq("db:the-delayed-pause-takes-the-tap-time", true, false, `every take's tap command took over ${TAP_COMMAND_MAX_MS} ms (a harness measurement failure, not an app result): ${takes.join(" | ")}`);
}

/**
 * One delayed-pause take, judged (pure, for tests; REVIEW-H-r8 m2, r9 m3,
 * r10 m1). `pausedAt` is the server's paused_at on the host clock, `tap` the
 * idb tap command (issued to returned). Outside the tap command ±1 s the app
 * missed the tap time whatever the tap's own length ("missed"); inside it, a
 * quick command (300 ms or less) proves the pause landed at the tap
 * ("at_tap"), and a slow one cannot tell ("inconclusive": retaken). No
 * paused_at is a miss; no tap record is inconclusive (nothing was measured).
 */
export function judgeTapTake(pausedAt: number | null, tap: { issuedAt: number; doneAt: number } | null): "at_tap" | "missed" | "inconclusive" {
  if (tap === null) return "inconclusive";
  if (pausedAt === null) return "missed";
  if (pausedAt < tap.issuedAt - 1_000 || pausedAt > tap.doneAt + 1_000) return "missed";
  return tap.doneAt - tap.issuedAt <= TAP_COMMAND_MAX_MS ? "at_tap" : "inconclusive";
}

/** The longest an idb tap command may take for the tap-time check to judge it (REVIEW-H-r8 m2). */
const TAP_COMMAND_MAX_MS = 300;

/**
 * Whether `paused_at` is the TAP time (B-16), on the host clock: within 1 s
 * of the idb tap command itself (`Idb.lastTap`: issued to returned), never
 * the call's arrival, which the interceptor holds 2 s after the tap. Run
 * 140 timed it from the start of the tap step, which took about 10 s under
 * load (the guard's reads), so a pause that landed at the tap looked 6.6 s
 * late. With no tap record, or a tap command over 300 ms, the check fails.
 */
function tapTimeCheck(pausedAt: string | null, skew: number, tap: { issuedAt: number; doneAt: number } | null, stepAt: number, stepDone: number): [boolean, string] {
  const at = pausedAt ? Date.parse(pausedAt) + skew : null;
  // REVIEW-H-r8 m2: the window is capped, not widened: a tap command that itself took over 300 ms fails the check.
  const tapShort = tap !== null && tap.doneAt - tap.issuedAt <= TAP_COMMAND_MAX_MS;
  const ok = at !== null && tap !== null && tapShort && at >= tap.issuedAt - 1_000 && at <= tap.doneAt + 1_000;
  return [ok, `paused_at on the host clock ${at === null || !tap ? null : Math.round(at - tap.issuedAt)} ms after the tap command (returned after ${tap ? tap.doneAt - tap.issuedAt : null} ms; the tap step ran ${stepDone - stepAt} ms); the held call arrives about 2 s after the tap; skew ${Math.round(skew)} ms`];
}

/** Backdate started_at past full time (duration + countdown + 5 s), as postgres, before the tick ends it. */
async function pastFullTime(ctx: ScenarioCtx, matchId: string): Promise<void> {
  await ctx.step("started_at backdated past full time (fixture write on this test match)", () =>
    psql(
      `update public.matches set started_at = started_at - make_interval(secs => duration_seconds + coalesce(total_paused_duration, 0) + public._match_countdown_seconds() + 5) where id = ${lit(matchId)} and ended_at is null`,
    ),
  );
}

async function timeUpRefused(ctx: ScenarioCtx, matchId: string, tkClient: Client, actor: string): Promise<void> {
  await pastFullTime(ctx, matchId);
  const before = await tkDb.match(matchId);
  ctx.eq("env:still-in-progress-at-the-tap", { status: "in_progress", ended: false }, { status: before?.status ?? null, ended: !!before?.ended_at });
  ctx.eq("server:pause-refused-after-time-up", "match_not_live", await rawPauseAt(ctx, tkClient, matchId, actor), "the control's named oracle");
}

/**
 * TS-11 on three simulators (plan 7.5): Red (the timekeeper's UI) pauses and
 * resumes, both athletes' screens show the pause within the cross-screen
 * bound; the dropped and delayed pauses through Red's interceptor; the
 * time-up refusal asked with Red's account through the API; the auto end
 * and Red's draw (UI).
 */
async function pauseOnThree(ctx: ScenarioCtx, r: import("./three-sims").ThreeRun): Promise<"stop"> {
  const { CROSS_SCREEN_MS } = await import("./three-sims");
  const tkId = ctx.ids[r.tk.account];
  const ui = r.tkUi;
  const pausedOn = async (d: typeof r.ch, t0: number) =>
    pollUntil(`${d.account} paused`, async () => ((await d.idb.describe()).some((e) => /^PAUSED$|^Paused, /.test(e.AXLabel ?? "")) ? Date.now() - t0 : undefined), { timeoutMs: 8_000, intervalMs: 100 }).catch(() => null);
  await pace(2_500);
  const t0 = Date.now();
  await ctx.step("Red taps Pause (UI)", () => ui.tapPause());
  const [a, b] = await Promise.all([pausedOn(r.ch, t0), pausedOn(r.cd, t0)]);
  const paused = await tkDb.waitMatch(r.matchId, "paused", (m) => !!m.paused_at, 15_000).catch(() => tkDb.match(r.matchId));
  ctx.eq("db:a-synced-pause-red-made", true, !!paused?.paused_at);
  ctx.eq("ui:both-athletes-see-the-pause-within-2s", true, a !== null && b !== null && a <= CROSS_SCREEN_MS && b <= CROSS_SCREEN_MS, `ms from Red's tap: ${r.ch.account} ${a}, ${r.cd.account} ${b} (bound ${CROSS_SCREEN_MS})`);
  await ctx.frame("P-TKS-06/3", "three simulators", r.tk);
  await pace(1_500);
  await ctx.step("Red resumes (UI)", () => ui.tapPause());
  await tkDb.waitMatch(r.matchId, "resumed", (m) => !m.paused_at, 15_000).catch(() => undefined);
  const probe = new MobileOpponent(ctx.cfg, ctx.identity(r.tk.account as "red"), ctx.trace, ctx.password, { capabilities: [...V2_CAPS] });
  try {
    await probe.signIn();
    try {
      await pace(1_500);
      await ctx.step("arm Red's interceptor live: drop the next pause_match_at", () => sendLive(probe.client, tkId, DevSim.drop("pause_match_at")));
      await pace(800);
      await ctx.step("Red taps Pause (dropped)", () => ui.tapPause());
      await pace(3_000);
      ctx.eq("db:a-dropped-pause-never-reached-the-server", null, (await tkDb.match(r.matchId))?.paused_at ?? null);
      await ctx.expect("ui:the-pause-toggle-rolls-back", PAUSE_LABEL.running, () =>
        pollUntil("the toggle back to Pause", async () => ((await ui.pauseLabel()) === PAUSE_LABEL.running ? PAUSE_LABEL.running : undefined), { timeoutMs: 8_000 }),
      );
      await delayedPauseTakes(ctx, { ui, matchId: r.matchId, who: "Red", arm: () => sendLive(probe.client, tkId, DevSim.delay("pause_match_at", 2_000)), frameOn: r.tk });
    } finally {
      await sendLive(probe.client, tkId, DevSim.rpcOff).catch(() => undefined);
    }
    await timeUpRefused(ctx, r.matchId, probe.client, "probe:red-api");
  } finally {
    await probe.close().catch(() => undefined);
  }
  await ctx.step("the tick ends the match at full time; Red records a draw (UI)", async () => {
    await ui.idb.waitFor({ id: "result-outcome-draw" }, 100_000);
    await ui.recordDraw();
  });
  return "stop";
}

const scenario: Scenario = {
  id: "TS-11",
  tier: "tks",
  title: `${stub.covers} [per one-simulator role and on three simulators]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  threeSims: stub.threeSims ?? false,
  negativeControl: stub.negativeControl,
  async run(ctx) {
    const cast = ctx.requireCast();
    await recordControlSetting(ctx, stub);
    if (ctx.castMode?.kind === "three") {
      const { threeSimPath } = await import("./three-sims");
      await threeSimPath(ctx, { duringLive: (r) => pauseOnThree(ctx, r) });
      return;
    }
    if (ctx.castMode?.kind !== "single") throw new HarnessError("TS-11 needs a cast");
    if (ctx.castMode.role === "timekeeper") {
      await timekeeperRole(ctx, cast.challenger.account as "red", cast.challenged.account as "green", undefined, {
        duringLiveAsTimekeeper: async ({ matchId, ui, challenger }) => {
          const blueId = ctx.ids.blue;
          await pace(2_500);
          // Synced.
          await ctx.step("the simulator taps Pause", () => ui.tapPause());
          const paused = await tkDb.waitMatch(matchId, "paused", (m) => !!m.paused_at, 15_000).catch(() => tkDb.match(matchId));
          ctx.eq("db:a-synced-pause-the-simulator-made", true, !!paused?.paused_at);
          await ctx.frame("P-TKS-06/3");
          await pace(1_500);
          await ctx.step("the simulator resumes", () => ui.tapPause());
          const resumed = await tkDb.waitMatch(matchId, "resumed", (m) => !m.paused_at, 15_000).catch(() => tkDb.match(matchId));
          ctx.eq("db:the-resume-the-simulator-made", null, resumed ? resumed.paused_at : "no match row");
          await pace(1_500);
          try {
            // Not synced: dropped, rolled back.
            await ctx.step("arm the interceptor live: drop the next pause_match_at", () => sendLive(challenger.client, blueId, DevSim.drop("pause_match_at")));
            await pace(800);
            await ctx.step("the simulator taps Pause (dropped)", () => ui.tapPause());
            await ctx.frameAfter("P-TKS-06/4", 800);
            await pace(3_000);
            ctx.eq("db:a-dropped-pause-never-reached-the-server", null, (await tkDb.match(matchId))?.paused_at ?? null);
            await ctx.expect("ui:the-pause-toggle-rolls-back", PAUSE_LABEL.running, () =>
              pollUntil("the toggle back to Pause", async () => ((await ui.pauseLabel()) === PAUSE_LABEL.running ? PAUSE_LABEL.running : undefined), { timeoutMs: 8_000 }),
            );
            ctx.eq("logs:interceptor-dropped-pause_match_at", true, /\[dev-sim\] dropped rpc pause_match_at/.test(ctx.metro.slice(ctx.metroStart)));
            // Syncing: delayed inside the 3 s tap grace, then lands at the tap.
            await delayedPauseTakes(ctx, { ui, matchId, who: "the simulator", arm: () => sendLive(challenger.client, blueId, DevSim.delay("pause_match_at", 2_000)) });
          } finally {
            await sendLive(challenger.client, blueId, DevSim.rpcOff).catch(() => undefined);
          }
          // After full time, asked as the simulator's account through the API.
          const blue = new MobileOpponent(ctx.cfg, ctx.identity("blue"), ctx.trace, ctx.password, { capabilities: [...V2_CAPS] });
          try {
            await blue.signIn();
            await timeUpRefused(ctx, matchId, blue.client, "probe:blue-api");
          } finally {
            await blue.close().catch(() => undefined);
          }
          await ctx.step("the tick ends the match at full time; the simulator records a draw", async () => {
            await ui.idb.waitFor({ id: "result-outcome-draw" }, 100_000);
            await ctx.frame("P-TKS-07/2");
            await ui.recordDraw();
          });
          const done = await tkDb.waitMatch(matchId, "completed", (m) => m.status === "completed", 20_000).catch(() => tkDb.match(matchId));
          ctx.eq("db:recorded-after-the-auto-end", "completed", done?.status ?? null);
          await pace(1_500);
          await ctx.step("the simulator leaves the done screen", () => ui.exitDone());
          return "stop";
        },
      });
      return;
    }
    await athleteRole(ctx, ctx.castMode.role, undefined, {
      duringLiveAsAthlete: async ({ matchId, tkSide }) => {
        await pace(2_500);
        await ctx.step("Green's bot pauses (precondition)", () => tkSide.pause());
        // REVIEW-H-r5 R6-m2: Blue's live screen shows the pause within 2 s (the clock slab's PAUSED, or its "Paused, " label).
        const screen = await pollUntil("Blue's screen paused", async () => {
          const els = await ctx.idb.describe();
          const hit = els.filter((e) => /^PAUSED$|^Paused, /.test(e.AXLabel ?? "")).map((e) => e.AXLabel);
          return hit.length > 0 ? hit : undefined;
        }, { timeoutMs: 2_000 }).catch(() => null);
        ctx.eq("ui:blue-sees-the-pause-within-2s", true, screen !== null, JSON.stringify(screen));
        await pace(1_500);
        await ctx.step("Green's bot resumes (precondition)", () => tkSide.resume());
        await timeUpRefused(ctx, matchId, tkSide.api, "bot:green");
        await tkDb.waitMatch(matchId, "ended", (m) => !!m.ended_at, 100_000).catch(() => undefined);
        await ctx.step("Green's bot records a draw after the auto end", async () => {
          const r = await tkSide.record({ result: "draw" });
          if (!r.ok) throw new Error(`record: ${r.code} ${r.error}`);
        });
        await ctx.step("Blue reaches the verdict", () => ctx.ui.waitStep("summary", 30_000));
        await ctx.step("Blue leaves the verdict", () => ctx.ui.exitSummary());
        return "stop";
      },
    });
  },
};
export default scenario;
