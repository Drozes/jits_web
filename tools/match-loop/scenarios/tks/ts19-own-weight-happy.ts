import type { Scenario, ScenarioCtx } from "../context";
import type { MatchSide } from "../../bot/match-side";
import type { MobileOpponent } from "../../bot/opponent";
import { withAthleteColumns, CONSENT_COLUMNS } from "../../fixtures/timekeeper";
import { lit, queryJson } from "../../lib/psql";
import { HarnessError, pollUntil } from "../../lib/util";
import { onInterrupt } from "../../lib/cleanup";
import { tkDb } from "../../oracle/tk-db";
import { db } from "../../oracle/db";
import { armAtLaunch, clearAtLaunch, DevSim } from "../../sim/dev-sim";
import { matches } from "../../sim/idb";
import { AI_PROCESSING_CONSENT_VERSION } from "@jits/shared/api/moderation";
import { blueChallengesRed, blueEnds, blueRecordsDraw, bothConfirm, checkSummary, exitToArena, prepare, redChallengesBlue, T } from "../flows";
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
          await ctx.step("Blue accepts", () => ctx.ui.acceptPrompt());
          const outcome = await ctx.step("Red is told the match started", () => red.waitOutgoingOutcome(T.prompt));
          if (outcome.kind !== "match_started") throw new HarnessError(`the challenger bot was not told the match started (${outcome.kind})`);
          matchId = outcome.matchId;
          const ms = await db.matchesForChallenge(id);
          ctx.eq("db:the-accept-the-simulator-made-created-the-match", [matchId], ms.map((m) => m.id));
          // PM-TKS-87: the accepter's arena broadcast is judged only when the bot entered by it (a bot
          // that entered by the started UPDATE closes its channel at once); else its path is recorded.
          if (outcome.via === "broadcast") {
            await ctx.expect("bot:match_started-broadcast-received", matchId, async () => {
              const ev = await red.events.waitFor("match_started broadcast", (e) => e.kind === "match_started" && e.challengeId === id, 8_000, 0);
              return (ev as { matchId: string }).matchId;
            });
          } else {
            ctx.info("bot:match_started-entry-path", "how the challenger bot entered the match", outcome.via);
          }
        }
        note("match_rules", (await matchRules(matchId)) ?? null);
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

/**
 * The match's weight rules as the server snapshotted them: `match_weight_rules`
 * (CONTRACT part 1 3.7; no row reads as the legacy rules) joined to the match.
 */
export async function matchRules(matchId: string): Promise<{ own_weight_only: boolean; requires_timekeeper: boolean; countdown_seconds: number | null } | null> {
  return (
    (await queryJson<{ own_weight_only: boolean; requires_timekeeper: boolean; countdown_seconds: number | null }>(
      `select coalesce(r.own_weight_only, false) as own_weight_only, m.requires_timekeeper, r.countdown_seconds
         from public.matches m left join public.match_weight_rules r on r.match_id = m.id where m.id = ${lit(matchId)}`,
    ))[0] ?? null
  );
}

/**
 * The shipped two-athlete finish: Blue ends, records a draw, both confirm,
 * Blue reads DRAW and goes back to the Arena. A dev-build LogBox toast (the
 * interceptor warns when it holds or drops a call) lies over End: it is
 * closed first, as the timekeeper page objects do (SK1's lesson).
 */
export async function finishWithADraw(ctx: ScenarioCtx, side: MatchSide): Promise<void> {
  await ctx.idb.dismissLogBox();
  await blueEnds(ctx, side);
  await blueRecordsDraw(ctx, side);
  await bothConfirm(ctx, side);
  await checkSummary(ctx, "DRAW", null);
  await exitToArena(ctx);
}

/**
 * The start, both sides: the bot follows or wins the race while Blue reaches
 * the live screen. Both are awaited to the end (never a bare Promise.all,
 * whose loser keeps running and records its failure into the NEXT scenario:
 * seen when TS-19@challenged's leftover "Blue reaches the live step" failed
 * inside TS-20's result).
 */
export async function bothLive<R>(ctx: ScenarioCtx, botRun: Promise<R>, label = ""): Promise<R> {
  const sfx = label ? `${label}: ` : "";
  const bot = ctx.step(`${sfx}the bot follows or wins the start race`, () => botRun);
  const blue = ctx.step(`${sfx}Blue reaches the live step`, async () => {
    await ctx.ui.waitStep("live", T.handshake);
    await ctx.ui.waitLiveScreen(T.step + 10_000);
  });
  const [a, b] = await Promise.allSettled([bot, blue]);
  if (a.status === "rejected") throw a.reason;
  if (b.status === "rejected") throw b.reason;
  return a.value;
}

/**
 * Blue taps "Ready at" once the face-off shows it has taken in Red's ready:
 * one screen read in which Red's READY mark is on Blue's plate AND "Ready
 * at" is enabled. A visible state, never a sleep. (Ready is disabled while
 * the face-off has no state yet, while a stale refusal's re-read runs, and
 * while a press is busy: `readyBlocked`, own-weight-faceoff.tsx; a hint's
 * ordinary re-read does not disable it.)
 *
 * TS-19@challenged's first Ready taps were lost: the investigator found
 * them landing on the dev-build LogBox toast, not dropped by the app
 * (PM-TKS-87, tks-handoff/INVESTIGATE-OW-TAP-BROADCAST.md). Every tap now
 * goes through the tap guard (`Idb.guardTap`), which closes that toast and
 * fails loudly if the point stays covered; `db:blue-ready-row-from-the-simulator`
 * still fails if a tap made here does not reach the server.
 */
export async function blueTapsReadyAt(ctx: ScenarioCtx, label: string, opponentReady: boolean): Promise<void> {
  const sim = ctx.sim("blue");
  const button = await ctx.step(`Blue's face-off shows ${opponentReady ? "the opponent READY and " : ""}Ready at enabled (${label})`, () =>
    pollUntil(
      "the face-off settled",
      async () => {
        const els = await sim.idb.describe();
        if (opponentReady && !els.some((e) => e.AXLabel === "READY")) return undefined;
        return els.find((e) => matches(e, { ...READY_AT, enabled: true }));
      },
      { timeoutMs: 15_000 },
    ),
  );
  // The tree at the tap, for the investigation of dropped taps (INVESTIGATE-OW-TAP-BROADCAST.md).
  ctx.trace.note("harness", "ready_tap_tree", (await sim.idb.describe()).map((e) => `${e.type}|${e.AXUniqueId ?? ""}|${e.AXLabel ?? ""}|${JSON.stringify(e.frame ?? null)}`));
  await ctx.step(`Blue taps Ready at (${label})`, () => sim.idb.tap(button));
}

/** The own-weight stamp on the match row (both phones sent `own_weight_v1`): the server's effect, read as postgres. */
export async function expectOwnWeightMatch(ctx: ScenarioCtx, matchId: string, want: boolean): Promise<void> {
  const m = await matchRules(matchId);
  ctx.eq(want ? "db:own-weight-rules-from-both-capabilities" : "db:legacy-rules", { own_weight_only: want, requires_timekeeper: false }, m ? { own_weight_only: m.own_weight_only, requires_timekeeper: m.requires_timekeeper } : null);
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
  await blueTapsReadyAt(ctx, "one tap", true);
  const rows = await pollUntil(
    "both ready rows",
    async () => {
      const r = await queryJson<{ athlete_id: string; ready_at: string }>(`select athlete_id, ready_at from public.match_ready where match_id = ${lit(matchId)}`);
      return r.length >= 2 ? r : undefined;
    },
    { timeoutMs: T.db },
  ).catch(() => [] as { athlete_id: string; ready_at: string }[]);
  ctx.eq("db:blue-ready-row-from-the-simulator", true, rows.some((r) => r.athlete_id === ctx.ids.blue));
  const outcome = await bothLive(ctx, botRun);
  ctx.info("bot:start-outcome", "who started and the countdown's length", { via: outcome.kind === "started" ? outcome.via : outcome.kind, countdownSeconds: outcome.countdownSeconds ?? null, refusals: outcome.refusals });
  const live = await tkDb.match(matchId);
  const second = Math.max(...rows.map((r) => Date.parse(r.ready_at)));
  const gap = live?.started_at ? Date.parse(live.started_at) - second : null;
  ctx.eq("db:start-within-2s-of-the-second-ready", true, gap !== null && gap >= 0 && gap <= 2_000, `started_at minus the second ready_at: ${gap} ms`);
  const checks = await tkDb.athleteChecks(matchId);
  ctx.eq("db:zero-weight-check-rows", 0, checks.length);
  ctx.eq("trace:no-check-opponent-weight-call", 0, ctx.trace.entries.filter((i) => i.name === "checkOpponentWeight" || i.name === "raw:check_opponent_weight").length);
  ctx.skip("ui:interaction-count", "the interaction counter (REVIEW-H-r1 m7) is not built");

  await finishWithADraw(ctx, side);
}
