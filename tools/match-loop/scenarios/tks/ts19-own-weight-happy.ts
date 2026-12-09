import type { Scenario, ScenarioCtx } from "../context";
import type { MatchSide } from "../../bot/match-side";
import { withAthleteColumns, CONSENT_COLUMNS } from "../../fixtures/timekeeper";
import { lit, queryJson } from "../../lib/psql";
import { HarnessError, pollUntil } from "../../lib/util";
import { onInterrupt } from "../../lib/cleanup";
import { tkDb } from "../../oracle/tk-db";
import { appAbsenceIn, appCallsIn, openGatewayWindow, type GatewayWindow } from "../../lib/kong";
import { db } from "../../oracle/db";
import { armAtLaunch, clearAtLaunch, DevSim, sendLive } from "../../sim/dev-sim";
import { ARENA_GO_LIVE, ARENA_GO_OFFLINE } from "../../sim/screens";
import { MobileOpponent } from "../../bot/opponent";
import { matches, type Query } from "../../sim/idb";
import { AI_PROCESSING_CONSENT_VERSION } from "@jits/shared/api/moderation";
import { blueChallengesRed, blueEnds, blueRecordsDraw, bothConfirm, checkSummary, exitToArena, prepare, redChallengesBlue, T } from "../flows";
import { TKS_STUBS } from "./stubs";
import { V2_CAPS } from "./ts00-bot-protocol";
import { FILM_ON, filmCardSettled, READY_AT } from "./ts01-happy-path";

import { TIMEKEEPER_COPY as C } from "../../../../apps/mobile/lib/match-flow/timekeeper-copy";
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

/** Red's rated weight for TS-19: two decimals whose one-decimal label (172.4) differs (REVIEW-H-r3 MJ5). */
const RED_RAW_LBS = 172.37;

/** The trace's own calls of an RPC by the bots (wrapper or raw), to subtract from the gateway's count. */
export function botCalls(ctx: ScenarioCtx, rpc: string): number {
  const wrappers: Record<string, string[]> = {
    start_match: ["startMatch", "startMatchAsTimekeeper"],
    check_opponent_weight: ["checkOpponentWeight"],
    mark_match_ready: ["markReady", "markMatchReady"],
  };
  const names = new Set([...(wrappers[rpc] ?? []), `raw:${rpc}`]);
  return ctx.trace.entries.filter((e) => e.kind === "rpc" && names.has(e.name)).length;
}

/**
 * Watch Blue's screen for the legacy check controls on every read until
 * stopped (REVIEW-H-r3 m9); resolves the ids seen. Only buttons: the plate's
 * container testID is not in idb's tree.
 */
export function watchLegacyControls(ctx: ScenarioCtx): { stop: () => Promise<string[]> } {
  const seen = new Set<string>();
  let on = true;
  let reads = 0;
  const loop = (async () => {
    while (on) {
      const els = await ctx.sim("blue").idb.describe().catch(() => null);
      if (els) {
        reads++;
        for (const e of els) if ((LEGACY_CHECK_IDS as readonly string[]).includes(e.AXUniqueId ?? "")) seen.add(e.AXUniqueId!);
      }
      await new Promise((r) => setTimeout(r, 600));
    }
  })();
  return {
    stop: async () => {
      on = false;
      await loop;
      // REVIEW-H-r4 n-1: a watcher that never read the screen proves nothing.
      if (reads === 0) throw new HarnessError("the legacy-controls watcher never read the screen");
      return [...seen].sort();
    },
  };
}

/** The plate and the controls of the legacy weigh-in, none of which an own-weight face-off may show. */
export const LEGACY_CHECK_IDS = ["weight-check-confirm", "weight-check-flag", "weight-confirm"] as const;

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
    await ownWeightMatch(ctx, role, async (side, matchId, red, gateway) => {
      await happyPath(ctx, side, matchId, red, gateway);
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
  body: (side: MatchSide, matchId: string, red: MobileOpponent, gateway: GatewayWindow) => Promise<void>,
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
        // The gateway window opens before the handshake, so the face-off's mount is inside it (REVIEW-H-r4 m-K2).
        const gateway = await openGatewayWindow(ctx.cfg);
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
          // REVIEW-H-r3 m6: the accepter's arena broadcast, always judged (the bot keeps the topic
          // open for a 2 s grace window after it enters); the entry path is recorded alongside.
          ctx.info("bot:match_started-entry-path", "how the challenger bot entered the match", outcome.via);
          await ctx.expect("bot:match_started-broadcast-received", matchId, async () => {
            const ev = await red.events.waitFor("match_started broadcast", (e) => e.kind === "match_started" && e.challengeId === id, 8_000, 0);
            return (ev as { matchId: string }).matchId;
          });
        }
        note("match_rules", (await matchRules(matchId)) ?? null);
        const side = await ctx.matchSide(red, matchId);
        await body(side, matchId, red, gateway);
      },
      { ai_processing_consent_at: new Date().toISOString(), ai_processing_consent_version: AI_PROCESSING_CONSENT_VERSION },
      undefined,
      note,
    );
  } finally {
    const removed = await clearAtLaunch(sim.udid, ctx.cfg.bundleId).catch(() => "clear failed");
    note("dev_sim_default_cleared", { removed });
    unhook();
    // A running app keeps the simulated camera and any live interceptor fault it was sent: close it.
    await sim.simctl.terminate();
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
 * The flag soft limit (B-42, `_tk_flag_cancel_limited_until`): two flags
 * Blue cancelled within 7 days hide Blue's Cancel on every flag for the rest
 * of the window, so the harness's own earlier cancels (TS-21, run to run)
 * would block TS-21 and TS-25 (run 140: TS-25's no-answer card showed the
 * soft-limit line instead of Cancel). A fixture step on the harness's
 * accounts: Blue's `cancelled` flags of the last 7 days are aged out of the
 * window (closed_at moved back 8 days, as postgres), so a run starts with
 * Blue's Cancel allowed. The rule itself is pgTAP's.
 */
export async function clearBlueFlagCancelLimit(ctx: ScenarioCtx): Promise<void> {
  const aged = await ctx.step("fixture: Blue's recent cancelled flags aged out of the 7-day soft-limit window", () =>
    queryJson<{ n: number }>(
      `with u as (update public.match_weight_flags set closed_at = closed_at - interval '8 days' where flagger_id = ${lit(ctx.ids.blue)} and outcome = 'cancelled' and closed_at > now() - interval '8 days' returning 1) select count(*)::int as n from u`,
    ),
  );
  ctx.trace.note("harness", "flag_cancel_limit_cleared", { aged: aged[0]?.n ?? 0 });
}

/**
 * After a weight-dispute cancel Blue's match ends on the NO CONTEST verdict
 * ("MATCH CANCELLED", the reason line, Back to Arena), seen on the integ
 * build: read its verdict, then leave by its exit to the Arena.
 */
export async function blueLeavesTheCancelVerdict(ctx: ScenarioCtx, line: string): Promise<void> {
  // REVIEW-H-r5 R7 n-1: copy by deck id: the heading is TK-NC1's title (drawn in caps), the line the caller's deck line.
  const heading = C["TK-NC1"]("").title.toUpperCase();
  const seen = await pollUntil("the NO CONTEST verdict", async () => {
    const els = await ctx.idb.describe();
    const verdict = els.some((e) => (e.AXLabel ?? "").toUpperCase() === heading);
    const reason = els.find((e) => e.AXLabel === line)?.AXLabel;
    return verdict && reason ? reason : undefined;
  }, { timeoutMs: 20_000 }).catch(() => null);
  ctx.eq("ui:blue-sees-no-contest-after-cancelling", true, seen !== null, seen ?? JSON.stringify((await ctx.ui.screen()).slice(0, 12)));
  // The weight-dispute NO CONTEST screen's own exit (`weight-dispute-exit`, weight-dispute-no-contest.tsx), not the verdict's summary-exit.
  await ctx.step("Blue leaves the verdict (Back to Arena)", () => tapInView(ctx, { id: "weight-dispute-exit" }));
  await ctx.step("Blue is back on the Arena", () => ctx.idb.waitAny([ARENA_GO_LIVE, ARENA_GO_OFFLINE], T.step + 10_000));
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
        if (opponentReady && !els.some((e) => e.AXUniqueId === "vs-plate-right-readiness" && e.AXLabel === "READY")) return undefined;
        return els.find((e) => matches(e, { ...READY_AT, enabled: true }));
      },
      { timeoutMs: 15_000 },
    ),
  );
  // The tree at the tap, for the investigation of dropped taps (INVESTIGATE-OW-TAP-BROADCAST.md).
  ctx.trace.note("harness", "ready_tap_tree", (await sim.idb.describe()).map((e) => `${e.type}|${e.AXUniqueId ?? ""}|${e.AXLabel ?? ""}|${JSON.stringify(e.frame ?? null)}`));
  await ctx.step(`Blue taps Ready at (${label})`, async () => sim.idb.tap(sim.idb.onScreen(button) ? button : await sim.idb.scrollTo({ ...READY_AT, enabled: true })));
}

/**
 * Wait for a control, scroll it into view when it sits below the fold (the
 * face-off's flag panels push their buttons off screen: TS-21's first keep
 * tap landed at y 964 on an 874 pt screen), then tap it once.
 */
export async function tapInView(ctx: ScenarioCtx, q: Query, timeoutMs = 15_000): Promise<void> {
  const sim = ctx.sim("blue");
  await sim.idb.waitFor(q, timeoutMs);
  // Tap only once the frame holds still (negative-control run of TS-25: "Ask them to re-weigh" was
  // tapped while the question sheet slid up, the tap missed and the sheet stayed open).
  const el = (await sim.idb.settled(q)) ?? (await sim.idb.waitFor(q, timeoutMs));
  await sim.idb.tap(sim.idb.onScreen(el) ? el : await sim.idb.scrollTo(q));
}

/** The own-weight stamp on the match row (both phones sent `own_weight_v1`): the server's effect, read as postgres. */
export async function expectOwnWeightMatch(ctx: ScenarioCtx, matchId: string, want: boolean): Promise<void> {
  const m = await matchRules(matchId);
  if (want) ctx.eq("db:own-weight-rules-from-both-capabilities", { own_weight_only: want, requires_timekeeper: false }, m ? { own_weight_only: m.own_weight_only, requires_timekeeper: m.requires_timekeeper } : null);
  else ctx.eq("db:legacy-rules", { own_weight_only: want, requires_timekeeper: false }, m ? { own_weight_only: m.own_weight_only, requires_timekeeper: m.requires_timekeeper } : null);
}

async function happyPath(ctx: ScenarioCtx, side: MatchSide, matchId: string, red: MobileOpponent, gateway: GatewayWindow): Promise<void> {
  const sim = ctx.sim("blue");
  await expectOwnWeightMatch(ctx, matchId, true);
  await ctx.step("Blue reaches the own-weight face-off (Ready at)", () => sim.idb.waitFor(READY_AT, T.step));
  // REVIEW-H-r3 m9: the legacy check controls are watched on every read until live, not once.
  const plate = watchLegacyControls(ctx);
  ctx.eq("ui:film-card-on-with-no-tap", FILM_ON.label, await filmCardSettled(sim.idb), "simulated camera, consent seeded current");
  await ctx.frame("P-TKS-03/1", "two-athlete");

  // REVIEW-H-r3 MJ5 (PM-TKS-38): Red's rated weight on a two-decimal value whose one-decimal label
  // differs (an edit while not ready, not counted), so a ready that sends the drawn label instead of
  // the raw weight is refused weight_changed and Blue's ready row never appears.
  ctx.eq("bot:red-weight-on-two-decimals", null, await ctx.step(`Red edits its weight to ${RED_RAW_LBS} (precondition)`, () => side.reweighOwnWeight(RED_RAW_LBS)));
  // TA-12 freshness (REVIEW-H-r4 m-5): Blue's face-off shows Red's new weight within 2 s, before Blue's tap.
  const shown = await pollUntil("Blue's face-off shows Red's new weight", async () => ((await sim.idb.describe()).some((e) => (e.AXLabel ?? "").includes(`${RED_RAW_LBS.toFixed(1)} LBS`) || (e.AXLabel ?? "").includes(`${RED_RAW_LBS.toFixed(1)} lbs`)) ? true : undefined), { timeoutMs: 2_000 }).catch(() => false);
  ctx.eq("ui:red-new-weight-on-blue-face-off", true, shown, `drawn ${RED_RAW_LBS.toFixed(1)} within 2 s`);
  // The control for that proof, in place: the server refuses a ready carrying the DRAWN label at
  // this weight (asked as Blue through the API, a refusal writes no row), so Blue's accepted ready
  // below can only have carried the raw weight.
  const blueApi = new MobileOpponent(ctx.cfg, ctx.identity("blue"), ctx.trace, ctx.password, { capabilities: [...V2_CAPS] });
  try {
    await blueApi.signIn();
    const label = Number(RED_RAW_LBS.toFixed(1));
    const r = await ctx.trace.rpc("probe:blue-api", "raw:mark_match_ready", { seen: label }, async () => {
      const { error } = await (blueApi.client as unknown as { rpc: (n: string, a: unknown) => Promise<{ error: { hint?: string | null; message?: string } | null }> }).rpc("mark_match_ready", { p_match_id: matchId, p_opponent_weight_seen: label });
      return error ? error.hint || error.message || "error" : null;
    });
    ctx.eq("server:a-ready-with-the-drawn-label-is-refused", "weight_changed", r, `${label} sent against Red's rated ${RED_RAW_LBS}`);
  } finally {
    await blueApi.close().catch(() => undefined);
  }
  // A negative control of the app-start proof (REVIEW-H-r3 MJ1), run on request only: the
  // interceptor drops every start_match of the app, and TS-19 must then go red.
  if (process.env.MATCH_LOOP_PROBE === "drop-app-start") {
    await sendLive(red.client, ctx.ids.blue, DevSim.drop("start_match", true));
    ctx.info("env:probe-drop-app-start", "PROBE: the app's start_match calls are dropped; this run must be red", true);
  }

  // Red readies first (its row is a precondition); Blue's tap is the second ready row. The bot
  // never starts (REVIEW-H-r3 MJ1): only the app's own auto-start can start this match.
  const redReady = await ctx.step("Red taps Ready at (precondition)", () => side.markReadyOwnWeight());
  ctx.eq("bot:red-ready", null, redReady);
  const botRun = side.readyOwnWeight(T.handshake, { tapReady: false, autoStart: false });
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
  ctx.eq("db:blue-ready-accepted-at-the-raw-two-decimal-weight", true, rows.some((r) => r.athlete_id === ctx.ids.blue), `Red rated at ${RED_RAW_LBS}, drawn ${RED_RAW_LBS.toFixed(1)}`);
  const outcome = await bothLive(ctx, botRun);
  ctx.eq("bot:followed-the-apps-start", "reconciler", outcome.kind === "started" ? outcome.via : outcome.kind, "the bot made no start_match call");
  ctx.info("bot:countdown-seconds", "the countdown's length the bot followed", outcome.countdownSeconds ?? null);
  const live = await tkDb.match(matchId);
  const second = Math.max(...rows.map((r) => Date.parse(r.ready_at)));
  const gap = live?.started_at ? Date.parse(live.started_at) - second : null;
  ctx.eq("db:start-within-2s-of-the-second-ready", true, gap !== null && gap >= 0 && gap <= 2_000, `started_at minus the second ready_at: ${gap} ms`);
  const starts = await appCallsIn(ctx.cfg, gateway, "start_match");
  ctx.eq("app:started-the-match", true, starts.includes(200), `the app's start_match statuses at the gateway ${JSON.stringify(starts)}; the bot made ${botCalls(ctx, "start_match")}`);
  ctx.eq("ui:no-check-plate-at-any-point", [], await plate.stop());
  const checks = await tkDb.athleteChecks(matchId);
  ctx.eq("db:zero-weight-check-rows", 0, checks.length);
  const absent = await appAbsenceIn(ctx.cfg, gateway, "check_opponent_weight");
  ctx.eq("app:no-check-opponent-weight-call", 0, absent.calls.length, "the app's calls at the stack's gateway since before the handshake (user agent ELORATED/...), REVIEW-H-r3 MJ3");
  ctx.info("app:agents-in-the-window", "the distinct app user agents the window saw (REVIEW-H-r4 m-K3)", absent.agents);
  ctx.skip("ui:interaction-count", "the interaction counter (REVIEW-H-r1 m7) is not built");

  await finishWithADraw(ctx, side);
}
