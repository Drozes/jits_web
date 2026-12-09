import type { Scenario, ScenarioCtx } from "../context";
import type { MatchSide } from "../../bot/match-side";
import type { MobileOpponent } from "../../bot/opponent";
import { withAthleteColumns, CONSENT_COLUMNS } from "../../fixtures/timekeeper";
import { lit, queryJson } from "../../lib/psql";
import { HarnessError, pollUntil } from "../../lib/util";
import { onInterrupt } from "../../lib/cleanup";
import { tkDb } from "../../oracle/tk-db";
import { armAtLaunch, clearAtLaunch, DevSim } from "../../sim/dev-sim";
import { AI_PROCESSING_CONSENT_VERSION } from "@jits/shared/api/moderation";
import { blueAccepts, blueChallengesRed, blueEnds, blueRecordsDraw, bothConfirm, checkSummary, exitToArena, prepare, redChallengesBlue, T } from "../flows";
import { TKS_STUBS } from "./stubs";
import { V2_CAPS } from "./ts00-bot-protocol";
import { FILM_ON, filmCardSettled, READY_AT } from "./ts01-happy-path";

/**
 * TS-19 (plan 7.5): the two-athlete own-weight happy path. Flag OFF; the
 * simulator's build and the bot both send `own_weight_v1`, so the server
 * stamps the match `own_weight_only` (a two-athlete match, no timekeeper).
 * One Ready tap each at the opponent's weight on screen, no check plate at
 * any point, zero `match_weight_checks` rows and zero `check_opponent_weight`
 * calls, the start within 2 s of the second ready row, the film card ON with
 * no tap (simulated camera, consent seeded current), then the shipped
 * two-athlete end, record and confirm. Run per athlete role.
 *
 * Proof: Blue's ready row and the start are server writes read as postgres
 * (Blue's row is the simulator's write; the start is whichever phone won
 * the race, the bot's own reply is never the proof of it); the absence of
 * the plate is read off Blue's screen. The interaction count (REVIEW-H-r1
 * m7) is not built: recorded skipped. TS-22 is this scenario's control.
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-19")!;

/** The plate and the controls of the legacy weigh-in, none of which an own-weight face-off may show. */
export const LEGACY_CHECK_IDS = ["faceoff-weight-check-plate", "weight-check-confirm", "weight-check-flag", "weight-confirm"] as const;

export async function legacyCheckOnScreen(ctx: ScenarioCtx): Promise<string[]> {
  const els = await ctx.idb.describe();
  return els.map((e) => e.AXUniqueId ?? "").filter((id) => (LEGACY_CHECK_IDS as readonly string[]).includes(id));
}

const scenario: Scenario = {
  id: "TS-19",
  tier: "tks",
  title: `${stub.covers}: per athlete role, flag off, a v2 bot`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  async run(ctx) {
    const role = ctx.castMode?.kind === "single" ? ctx.castMode.role : null;
    if (role !== "challenger" && role !== "challenged") throw new HarnessError(`TS-19 runs with Blue as an athlete (this run: ${role ?? "three simulators"})`);
    await ownWeightMatch(ctx, role, async (side, matchId) => {
      await happyPath(ctx, side, matchId);
    });
  },
};
export default scenario;

/**
 * The shared frame of the two-athlete own-weight scenarios (TS-19 to TS-21):
 * the simulated camera armed at launch, Blue's athlete consent seeded
 * current, Blue live on the Arena, a v2 Red bot, the handshake in `role`,
 * the own-weight stamp proven, then `body` with Red's bot side. Cleans up
 * the launch default and closes the app.
 */
export async function ownWeightMatch(
  ctx: ScenarioCtx,
  role: "challenger" | "challenged",
  body: (side: MatchSide, matchId: string, red: MobileOpponent) => Promise<void>,
  opts: { redCaps?: string[] } = {},
): Promise<void> {
  const sim = ctx.sim("blue");
  const note = (what: string, payload: unknown) => ctx.trace.note("harness", what, payload);
  const unhook = onInterrupt("ts-ow-clear-dev-sim", async () => {
    await clearAtLaunch(sim.udid, ctx.cfg.bundleId);
    await sim.simctl.terminate();
  });
  try {
    const flag = (await queryJson<{ enabled: boolean }>(`select enabled from public.feature_flags where key = 'timekeeper_role'`))[0]?.enabled ?? false;
    ctx.eq("env:timekeeper-role-off", false, flag, "a two-athlete match");
    await ctx.step("arm the simulated camera at launch (devSim), then close the app", async () => {
      await armAtLaunch(sim.udid, ctx.cfg.bundleId, DevSim.cameraReady);
      await sim.simctl.terminate();
    });
    await withAthleteColumns(
      [ctx.ids.blue],
      CONSENT_COLUMNS,
      async () => {
        await prepare(ctx);
        const red = await ctx.bot("red", { capabilities: opts.redCaps ?? [...V2_CAPS] });
        await ctx.step("Red goes live", () => red.goLive());
        let matchId: string;
        if (role === "challenger") {
          matchId = (await blueChallengesRed(ctx, red)).matchId;
        } else {
          const id = await redChallengesBlue(ctx, red);
          matchId = (await blueAccepts(ctx, red, id)).matchId;
        }
        const m = (await queryJson<{ own_weight_only: boolean; requires_timekeeper: boolean }>(
          `select own_weight_only, requires_timekeeper from public.matches where id = ${lit(matchId)}`,
        ))[0];
        note("match_rules", m ?? null);
        const side = await ctx.matchSide(red, matchId);
        await body(side, matchId, red);
      },
      { ai_processing_consent_at: new Date().toISOString(), ai_processing_consent_version: AI_PROCESSING_CONSENT_VERSION },
      undefined,
      note,
    );
  } finally {
    const removed = await clearAtLaunch(sim.udid, ctx.cfg.bundleId).catch(() => "clear failed");
    note("dev_sim_default_cleared", { removed });
    unhook();
  }
}

/** The own-weight stamp on the match row (both phones sent `own_weight_v1`): the server's effect, read as postgres. */
export async function expectOwnWeightMatch(ctx: ScenarioCtx, matchId: string, want: boolean): Promise<void> {
  const m = (await queryJson<{ own_weight_only: boolean; requires_timekeeper: boolean }>(
    `select own_weight_only, requires_timekeeper from public.matches where id = ${lit(matchId)}`,
  ))[0];
  ctx.eq(want ? "db:own-weight-rules-from-both-capabilities" : "db:legacy-rules", { own_weight_only: want, requires_timekeeper: false }, m ?? null);
}

async function happyPath(ctx: ScenarioCtx, side: MatchSide, matchId: string): Promise<void> {
  const sim = ctx.sim("blue");
  await expectOwnWeightMatch(ctx, matchId, true);
  await ctx.step("Blue reaches the own-weight face-off (Ready at)", () => sim.idb.waitFor(READY_AT, T.step));
  ctx.eq("ui:no-check-plate-at-the-face-off", [], await legacyCheckOnScreen(ctx));
  ctx.eq("ui:film-card-on-with-no-tap", FILM_ON.label, await filmCardSettled(sim.idb), "simulated camera, consent seeded current");

  // Red readies first (its row is a precondition); Blue's tap is the second ready row.
  const redReady = await ctx.step("Red taps Ready at (precondition)", () => side.markReadyOwnWeight());
  ctx.eq("bot:red-ready", null, redReady);
  const botRun = side.readyOwnWeight(T.handshake, { tapReady: false });
  botRun.catch(() => undefined);
  await ctx.step("Blue taps Ready at (one tap)", () => sim.idb.tapQ({ ...READY_AT, enabled: true }, 10_000));
  const rows = await pollUntil(
    "both ready rows",
    async () => {
      const r = await queryJson<{ athlete_id: string; ready_at: string }>(`select athlete_id, ready_at from public.match_ready where match_id = ${lit(matchId)}`);
      return r.length >= 2 ? r : undefined;
    },
    { timeoutMs: T.db },
  ).catch(() => [] as { athlete_id: string; ready_at: string }[]);
  ctx.eq("db:blue-ready-row-from-the-simulator", true, rows.some((r) => r.athlete_id === ctx.ids.blue));
  const [outcome] = await Promise.all([
    ctx.step("the bot follows or wins the start race", () => botRun),
    ctx.step("Blue reaches the live step", async () => {
      await ctx.ui.waitStep("live", T.handshake);
      await ctx.ui.waitLiveScreen(T.step + 10_000);
    }),
  ]);
  ctx.info("bot:start-outcome", "who started and the countdown's length", { via: outcome.kind === "started" ? outcome.via : outcome.kind, countdownSeconds: outcome.countdownSeconds ?? null, refusals: outcome.refusals });
  const live = await tkDb.match(matchId);
  const second = Math.max(...rows.map((r) => Date.parse(r.ready_at)));
  const gap = live?.started_at ? Date.parse(live.started_at) - second : null;
  ctx.eq("db:start-within-2s-of-the-second-ready", true, gap !== null && gap >= 0 && gap <= 2_000, `started_at minus the second ready_at: ${gap} ms`);
  const checks = await tkDb.athleteChecks(matchId);
  ctx.eq("db:zero-weight-check-rows", 0, checks.length);
  ctx.eq("trace:no-check-opponent-weight-call", 0, ctx.trace.entries.filter((i) => i.name === "checkOpponentWeight" || i.name === "raw:check_opponent_weight").length);
  ctx.skip("ui:interaction-count", "the interaction counter (REVIEW-H-r1 m7) is not built");

  await blueEnds(ctx, side);
  await blueRecordsDraw(ctx, side);
  await bothConfirm(ctx, side);
  await checkSummary(ctx, "DRAW", null);
  await exitToArena(ctx);
}
