import type { FrameSource, Scenario, ScenarioCtx } from "../context";
import type { Client, MobileOpponent } from "../../bot/opponent";
import { markReady } from "@jits/shared/api/timekeeper";
import { cancelSessionMatch } from "@jits/shared/api/mutations";
import { ensureFourthAccount, withAthleteColumns, withFlags, withFriendships, CONSENT_COLUMNS } from "../../fixtures/timekeeper";
import { lit, queryJson } from "../../lib/psql";
import { HarnessError, pace, pollUntil } from "../../lib/util";
import { onInterrupt } from "../../lib/cleanup";
import { tkDb } from "../../oracle/tk-db";
import { db } from "../../oracle/db";
import { armAtLaunch, clearAtLaunch, DevSim } from "../../sim/dev-sim";
import { TimekeeperRoleScreens } from "../../sim/timekeeper-role-screens";
import type { Idb } from "../../sim/idb";
import { TimekeeperBot, type TimekeeperSide } from "../../bot/timekeeper";
import { AI_PROCESSING_CONSENT_VERSION } from "@jits/shared/api/moderation";
import { prepare } from "../flows";
import { tkCreationFlags, TK } from "../timekeeper/tk-flows";
import { TKS_STUBS } from "./stubs";
import { armedControl, recordControlSetting } from "./controls";
import { appCallsIn, openGatewayWindow } from "../../lib/kong";
import { V2_CAPS } from "./ts00-bot-protocol";

/**
 * TS-01 (plan 7.5): the happy path with a pre-pick, played once per role.
 *
 * Written so far: the TIMEKEEPER role (`--sim-role timekeeper`): Red
 * challenges Green (bots sending the new client's capabilities), Red
 * pre-picks the simulator's account, Green accepts (timekeeper mode from the
 * v2 stamps), the tick asks the pick; on the simulator the asked person's
 * sheet opens by itself, the accept seats it, Start starts the clock, Hold
 * to end and Draw then Record finish the match. The challenger and
 * challenged roles and the three-simulator run are not written yet: they
 * fail as harness errors (never a pass, never silently skipped).
 *
 * Oracle rule: every proof is a write the SIMULATOR made, read as postgres
 * (the seat, `started_at`, the result) or the server's effect of it (the
 * queue row seated); the bots' writes (the challenge, the picks, the
 * readies) are preconditions. The interaction count of the plan (14) needs
 * the counter of REVIEW-H-r1 m7, not built: it is recorded as skipped.
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-01")!;

/**
 * A queue in front of the timekeeper (TS-02, TS-03): Demo Gold, a v2
 * timekeeper bot, is the FIRST pick and is asked first; it declines
 * (`decline`) or never answers until its ask lapses (`lapse`, 1:00, then the
 * harness runs the tick as the athletes' finder does); the queue must then
 * ask the next pick by itself. Absent (TS-01): the one pick is asked first.
 */
export interface QueuePlan {
  first: "decline" | "lapse";
}

/**
 * Steps a scenario adds to TS-01's path once the draw is recorded (TS-15's
 * edit window): with the simulator as the timekeeper on its done screen, or
 * with the simulator as an athlete on its verdict.
 */
export interface RoleHooks {
  afterRecordAsTimekeeper?: (h: { matchId: string; ui: TimekeeperRoleScreens; challenger: MobileOpponent; challenged: MobileOpponent }) => Promise<void>;
  afterVerdictAsAthlete?: (h: { matchId: string; tkSide: TimekeeperSide; other: MobileOpponent; tkId: string }) => Promise<void>;
  /** Athlete roles with a queue plan, once the first pick fell and the next is asked (TS-32). */
  afterFirstPickAsAthlete?: (h: { matchId: string; goldId: string; other: MobileOpponent; nextId: string }) => Promise<void>;
  /** Once seated, before any ready (TS-12): the timekeeper on its face-off, or the athlete on "Ready at". */
  beforeReadiesAsTimekeeper?: (h: { matchId: string; ui: TimekeeperRoleScreens; challenger: MobileOpponent; challenged: MobileOpponent }) => Promise<void>;
  beforeReadyAsAthlete?: (h: { matchId: string; tkSide: TimekeeperSide; other: MobileOpponent; tkId: string }) => Promise<void>;
  /** Once live (TS-10): "stop" ends the path there (the hook finished the match its own way). */
  duringLiveAsTimekeeper?: (h: { matchId: string; ui: TimekeeperRoleScreens; challenger: MobileOpponent; challenged: MobileOpponent }) => Promise<"stop" | void>;
  duringLiveAsAthlete?: (h: { matchId: string; tkSide: TimekeeperSide; other: MobileOpponent; tkId: string }) => Promise<"stop" | void>;
  /** Athlete roles: on Blue's finder, once the pick is asked and before it is seated (TS-31). */
  onCrewAsAthlete?: (h: { matchId: string; other: MobileOpponent }) => Promise<void>;
  /** Athlete roles: leave Blue's recording consent NOT current (a first-time athlete, TS-31); seeded current otherwise. */
  blueConsentNotCurrent?: boolean;
}

/** How long an ask waits for its answer before it lapses (plan 5.2, 1:00), plus margin. */
const ASK_LAPSE_MS = 62_000;

/** The queue as postgres has it, as `position:name:status:source`. */
export async function queueShape(matchId: string, name: (id: string) => string): Promise<string[]> {
  const rows = await queryJson<{ position: number; invitee_id: string; status: string; source: string }>(
    `select position, invitee_id, status, source from public.match_timekeeper_queue where match_id = ${lit(matchId)} order by position`,
  );
  return rows.map((r) => `${r.position}:${name(r.invitee_id)}:${r.status}:${r.source}`);
}

export async function requestOf(matchId: string, inviteeId: string): Promise<string> {
  return pollUntil(
    "the ask's request",
    async () => {
      const r = await queryJson<{ request_id: string | null; status: string }>(
        `select request_id, status from public.match_timekeeper_queue where match_id = ${lit(matchId)} and invitee_id = ${lit(inviteeId)}`,
      );
      return r[0]?.status === "asking" && r[0].request_id ? r[0].request_id : undefined;
    },
    { timeoutMs: TK.db },
  );
}

/**
 * Gold, asked first, declines or lets the ask lapse; then the queue must ask
 * `nextId` by itself. Records the plan's advance oracle (the control's
 * named one, plan 7.5) as postgres. `tick` runs the tick as an athlete bot.
 */
async function firstPickFalls(
  ctx: ScenarioCtx,
  plan: QueuePlan,
  matchId: string,
  gold: TimekeeperBot,
  goldId: string,
  nextId: string,
  name: (id: string) => string,
  tick: () => Promise<unknown>,
  /** The simulator is an athlete: its finder ticks (and the cron is the backstop), never the harness (REVIEW-H-r3 m8). */
  appTicks = false,
): Promise<void> {
  const gw = await openGatewayWindow(ctx.cfg);
  const goldReq = await ctx.step("Gold, the first pick, is asked first", () => requestOf(matchId, goldId));
  ctx.eq("db:the-first-pick-is-asked-first", [`1:${name(goldId)}:asking:prepick`, `2:${name(nextId)}:queued:prepick`], await queueShape(matchId, name));
  if (plan.first === "decline") {
    const r = await ctx.step("Gold declines (precondition)", () => gold.respond(goldReq, false));
    ctx.eq("bot:gold-declined", true, r.ok, r.ok ? undefined : `${r.error.code} ${r.error.message}`);
  } else {
    await ctx.step(appTicks ? "Gold never answers: the ask lapses after 1:00 (the app's finder or the cron ticks)" : "Gold never answers: the ask lapses after 1:00, then the bot finder ticks", async () => {
      await pace(ASK_LAPSE_MS);
      if (!appTicks) await tick();
    });
  }
  const want = [`1:${name(goldId)}:${plan.first === "decline" ? "declined" : "no_answer"}:prepick`, `2:${name(nextId)}:asking:prepick`];
  const got = await pollUntil(
    "the advance",
    async () => {
      const q = await queueShape(matchId, name);
      return q[1]?.includes(":asking:") ? q : undefined;
    },
    { timeoutMs: appTicks ? 90_000 : TK.db },
  ).catch(() => queueShape(matchId, name));
  // Literal ids (REVIEW-H-r5 R6-m1: the ordering self-test reads only literal oracle ids).
  if (plan.first === "decline") ctx.eq("db:decline-advances-to-the-next-name", want, got);
  else ctx.eq("db:lapse-advances-to-the-next-name", want, got);
  if (appTicks && plan.first === "lapse") {
    const ticks = await appCallsIn(ctx.cfg, gw, "tick_timekeeper_match");
    ctx.info("app:who-ticked-the-lapse", "the app's tick calls at the gateway since the ask (else the cron ticked)", ticks.length);
  }
  // R4-10: no notice to the athletes on a decline or a lapse while the queue still has a name.
  const notices = await queryJson<{ kind: string }>(
    `select kind from public.social_notifications where match_id = ${lit(matchId)} and kind in ('timekeeper_declined', 'timekeeper_expired')`,
  );
  ctx.eq("db:no-notice-while-the-queue-has-a-name", [], notices.map((n) => n.kind), "R4-10");
  ctx.skip("db:refill-of-a-freed-place", "the refill needs a fifth account (the four seeded accounts are all cast): not written yet");
}

/** The opponent's rated weight as this athlete's state document shows it (what "Ready at" sends). */
async function opponentWeightSeen(client: Client, matchId: string, opponentId: string): Promise<number | null> {
  const { data } = await (client as unknown as { rpc: (n: string, a: unknown) => Promise<{ data: unknown }> }).rpc("get_timekeeper_match_state", { p_match_id: matchId });
  const weights = (data as { weights?: { athlete_id: string; weight: number | null }[] } | null)?.weights ?? [];
  return weights.find((w) => w.athlete_id === opponentId)?.weight ?? null;
}

const scenario: Scenario = {
  id: "TS-01",
  tier: "tks",
  title: `${stub.covers} [per one-simulator role and on three simulators]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  threeSims: stub.threeSims ?? false,
  async run(ctx) {
    const cast = ctx.requireCast();
    if (ctx.castMode?.kind === "three") {
      // Imported at run time: three-sims.ts imports this module's helpers.
      const { threeSimPath } = await import("./three-sims");
      await threeSimPath(ctx);
      return;
    }
    if (ctx.castMode?.kind !== "single") throw new HarnessError("TS-01 needs a cast");
    if (ctx.castMode.role === "timekeeper") await timekeeperRole(ctx, cast.challenger.account as "red", cast.challenged.account as "green");
    else await athleteRole(ctx, ctx.castMode.role);
  },
};
export default scenario;

/** A TS scenario that plays TS-01's path per role with a queue plan in front (TS-02, TS-03). */
export function queuedHappyPath(id: string, plan: QueuePlan): Scenario {
  const row = TKS_STUBS.find((s) => s.id === id)!;
  return {
    id,
    tier: "tks",
    title: `${row.covers} [per one-simulator role; the refill and the three-simulator run not written yet]`,
    needs: row.needs,
    simRoles: row.simRoles,
    negativeControl: row.negativeControl,
    async run(ctx) {
      const cast = ctx.requireCast();
      if (ctx.castMode?.kind !== "single") throw new HarnessError(`${id} on three simulators is not written yet`);
      await recordControlSetting(ctx, row);
      if (ctx.castMode.role === "timekeeper") await timekeeperRole(ctx, cast.challenger.account as "red", cast.challenged.account as "green", plan);
      else await athleteRole(ctx, ctx.castMode.role, plan);
    },
  };
}

export async function timekeeperRole(ctx: ScenarioCtx, challengerKey: "red" | "green", challengedKey: "red" | "green", plan?: QueuePlan, hooks: RoleHooks = {}): Promise<void> {
  const tkAcct = ctx.requireCast().timekeeper.account;
  const sim = ctx.sim(tkAcct);
  const ui = new TimekeeperRoleScreens(sim.idb);
  const note = (what: string, payload: unknown) => ctx.trace.note("harness", what, payload);
  const tkId = ctx.ids[tkAcct];

  const unhook = onInterrupt("ts01-clear-dev-sim", async () => {
    await clearAtLaunch(sim.udid, ctx.cfg.bundleId);
    await sim.simctl.terminate();
  });
  let matchId = null as string | null;
  let finished = false as boolean;
  let control = null as Client | null;
  try {
    await ctx.step("arm the simulated camera at launch (devSim), then close the app", async () => {
      await armAtLaunch(sim.udid, ctx.cfg.bundleId, DevSim.cameraReady);
      await sim.simctl.terminate();
    });
    await withAthleteColumns(
      [tkId],
      CONSENT_COLUMNS,
      async () => {
        await prepare(ctx, { blueLive: false, tab: "Home" });
        const goldId = plan ? await ctx.step("the fourth account exists (Demo Gold)", () => ensureFourthAccount(ctx.cfg, ctx.password)) : null;
        if (goldId) ctx.fourthId = goldId;
        const names: Record<string, string> = { [ctx.ids.blue]: "blue", [ctx.ids.red]: "red", [ctx.ids.green]: "green", ...(goldId ? { [goldId]: "gold" } : {}) };
        const name = (id: string) => names[id] ?? id.slice(0, 8);
        return withFriendships(
          [ctx.ids.blue, ctx.ids.red, ctx.ids.green, ...(goldId ? [goldId] : [])],
          async () => {
            const gold = goldId ? new TimekeeperBot(ctx.cfg, await ctx.bot("gold" as "red", { capabilities: [...V2_CAPS] }), ctx.trace) : null;
            if (gold) await gold.listen();
            const challenger = await ctx.bot(challengerKey, { capabilities: [...V2_CAPS] });
            const challenged = await ctx.bot(challengedKey, { capabilities: [...V2_CAPS] });
            control = challenger.client;
            await ctx.step("both athlete bots go live", async () => {
              await challenged.goLive();
              await challenger.goLive();
            });
            const challengeId = await ctx.step(`${challenger.me.displayName} challenges ${challenged.me.displayName}`, () => challenger.challenge(challenged.me.id));
            await ctx.step(`${challenged.me.displayName} receives it`, () => challenged.waitForIncoming(TK.prompt, challenger.me.id));
            await ctx.step(`${challenger.me.displayName} pre-picks ${goldId ? "Demo Gold, then the simulator's account" : "the simulator's account"}`, async () => {
              const { error } = await (challenger.client as unknown as { rpc: (n: string, a: unknown) => Promise<{ error: { message: string } | null }> }).rpc("set_challenge_timekeeper_picks", {
                p_challenge_id: challengeId,
                p_invitee_ids: goldId ? [goldId, tkId] : [tkId],
              });
              if (error) throw new Error(`set_challenge_timekeeper_picks: ${error.message}`);
            });
            matchId = await ctx.step("the challenged bot accepts (timekeeper_role on for the match's creation only)", () =>
              withFlags(tkCreationFlags(false), () => challenged.accept(challengeId), note),
            );
            const mid = matchId;
            const created = await tkDb.match(mid);
            ctx.eq("env:timekeeper-mode-match", true, created?.requires_timekeeper ?? null, "the v2 stamps on both sides (a precondition)");
            const tick = () => (challenger.client as unknown as { rpc: (n: string, a: unknown) => Promise<unknown> }).rpc("tick_timekeeper_match", { p_match_id: mid });
            await ctx.step("the tick asks the pick (a bot drives the tick, as the athletes' finder does)", tick);
            if (plan && gold && goldId) await firstPickFalls(ctx, plan, mid, gold, goldId, tkId, name, tick);

            const sheet = await ctx.step("the asked person's sheet opens by itself on the simulator", () => ui.waitSheet(TK.request));
            await ctx.frameWhen("P-TKS-02/1", { id: "timekeep-consent" }, 3_000);
            // Slice A: consent is inline; with no current timekeeper consent the one button reads
            // "Accept and film" (TKS-106) and records it, then accepts (one tap).
            ctx.eq("ui:accept-and-film-when-consent-is-not-current", "Accept and film", sheet.AXLabel ?? null, "consent cleared for the scenario");
            const accepted = await ctx.step("the simulator accepts (one tap)", () => ui.accept());
            ctx.eq("ui:accept-reaches-the-face-off", "faceoff", accepted.reached, `consent shown: ${accepted.consent}`);
            const seated = await tkDb.waitMatch(mid, "the simulator seated", (m) => m.timekeeper_id === tkId, TK.db).catch(() => tkDb.match(mid));
            ctx.eq("db:simulator-seated-as-timekeeper", tkId, seated?.timekeeper_id ?? null);
            const q = await queryJson<{ status: string; source: string }>(
              `select status, source from public.match_timekeeper_queue where match_id = ${lit(mid)} and invitee_id = ${lit(tkId)}`,
            );
            ctx.eq("db:the-pick-is-the-seat", [{ status: "seated", source: "prepick" }], q);

            await ctx.frameWhen("P-TKS-05/1", { id: "faceoff-start" });
            await hooks.beforeReadiesAsTimekeeper?.({ matchId: mid, ui, challenger, challenged });
            await ctx.step("both athlete bots tap Ready at the opponent's weight (precondition)", async () => {
              for (const [side, opp] of [
                [challenger, challenged],
                [challenged, challenger],
              ] as [MobileOpponent, MobileOpponent][]) {
                const seen = await opponentWeightSeen(side.client, mid, opp.me.id);
                const r = await ctx.trace.rpc(`bot:${side.me.displayName}`, "markReady", { matchId: mid, seen }, () => markReady(side.client, mid, seen));
                if (!r.ok) throw new Error(`markReady ${side.me.displayName}: ${r.error.code} ${r.error.message}`);
              }
            });
            await ctx.step("Start is enabled on the simulator's face-off", () => sim.idb.waitFor({ id: "faceoff-start", enabled: true }, TK.start));
            await ctx.frame("P-TKS-05/3");
            const state = await ui.startState();
            ctx.eq("ui:simulated-camera-ready", true, /READY/i.test(state.simulatedPreview ?? "") && !/NOT READY/i.test(state.simulatedPreview ?? ""), state.simulatedPreview ?? "no simulated preview on screen");
            await ctx.step("the simulator taps Start", () => ui.startWhenEnabled(5_000));
            const started = await tkDb.waitMatch(mid, "in progress", (m) => m.status === "in_progress" && !!m.started_at, TK.db).catch(() => tkDb.match(mid));
            ctx.eq("db:started-by-simulator", "in_progress", started?.status ?? null);
            await ctx.step("the live screen shows", () => ui.waitLive(20_000));
            await ctx.frame("P-TKS-06/1");
            if ((await hooks.duringLiveAsTimekeeper?.({ matchId: mid, ui, challenger, challenged })) === "stop") {
              finished = true;
              return;
            }
            await pace(4_000);
            const holds = await ctx.step("the simulator holds to end", () => ui.holdToEnd(2));
            ctx.info("ui:end-holds", "Hold to end presses made", holds);
            await ctx.frameWhen("P-TKS-07/1", { id: "result-record" }, 20_000);
            const editWindowClosed = (await armedControl()) === "env:edit-window-shorter-than-the-wait";
            await ctx.step("the simulator records a draw", () => ui.recordDraw(20_000, editWindowClosed));
            const done = await tkDb.waitMatch(mid, "completed", (m) => m.status === "completed", TK.db).catch(() => tkDb.match(mid));
            ctx.eq("db:result-recorded-by-simulator", { status: "completed", result: "draw" }, { status: done?.status ?? null, result: done?.result ?? null });
            ctx.eq("db:no-athlete-confirmation", [], (await db.confirmations(mid)).map((c) => c.athlete_id), "D-8");
            finished = true;
            ctx.skip("ui:interaction-count-14", "the interaction counter (REVIEW-H-r1 m7) is not built");
            await doneFrame(ctx);
            await hooks.afterRecordAsTimekeeper?.({ matchId: mid, ui, challenger, challenged });
            await pace(1_500);
            await ctx.step("the simulator leaves the done screen", () => ui.exitDone());
            await ctx.step("both athlete bots go offline", async () => {
              await challenger.goOffline();
              await challenged.goOffline();
            });
          },
          note,
        );
      },
      { ai_processing_consent_at: null, ai_processing_consent_version: null },
      undefined,
      note,
    );
  } finally {
    const removed = await clearAtLaunch(sim.udid, ctx.cfg.bundleId).catch(() => "clear failed");
    note("dev_sim_default_cleared", { removed });
    unhook();
    if (matchId && !finished && control) {
      const row = await tkDb.match(matchId).catch(() => null);
      if (row && row.status === "pending") {
        const r = await cancelSessionMatch(control, matchId).catch(() => null);
        note("cleanup_cancel", { matchId, ok: r?.ok ?? false });
      }
    }
    await sim.simctl.terminate();
  }
}


/**
 * Blue sets the pre-picks on the challenge-sent screen to exactly `wanted`,
 * in order. The rows are checkboxes the app may pre-tick (recent timekeepers
 * who are live, `defaultPrePicks`), and the tick's order text is a Text whose
 * testID idb does not list, so the state is read from the picks the app
 * saved (`challenge_timekeeper_picks`, the app's own write, as postgres):
 * every saved pick is unticked first, then each wanted row is tapped once in
 * order, each tap waited for in the saved picks. Returns the saved picks.
 */
export async function setPrePicks(ctx: ScenarioCtx, challengeId: string, wanted: string[], name: (id: string) => string): Promise<string[]> {
  const sim = ctx.sim("blue");
  const saved = async () =>
    (await queryJson<{ invitee_id: string }>(`select invitee_id from public.challenge_timekeeper_picks where challenge_id = ${lit(challengeId)} order by position`)).map((r) => r.invitee_id);
  for (const id of wanted) await ctx.step(`the challenge-sent screen lists ${name(id)} to pre-pick`, () => sim.idb.waitFor({ id: `arena-pre-pick-row-${id}` }, 25_000));
  // The app's default pre-picks land with the first candidates read: give them a moment to save.
  await pace(1_500);
  const pre = await saved();
  ctx.info("ui:default-pre-picks", "the picks the app saved by itself before any tap", pre.map(name));
  for (const id of pre) {
    await ctx.step(`Blue unticks the default pick ${name(id)}`, () => sim.idb.tapQ({ id: `arena-pre-pick-row-${id}` }, 10_000));
    await pollUntil(`${name(id)} unticked`, async () => (!(await saved()).includes(id) ? true : undefined), { timeoutMs: TK.db });
  }
  for (const id of wanted) {
    await ctx.step(`Blue ticks ${name(id)}`, () => sim.idb.tapQ({ id: `arena-pre-pick-row-${id}` }, 10_000));
    await pollUntil(`${name(id)} saved`, async () => ((await saved()).includes(id) ? true : undefined), { timeoutMs: TK.db });
  }
  return saved();
}

/** The own-weight face-off's Ready (slice B, TKS-142): "Ready at {w.d} lbs". */
export const READY_AT = { id: "ready-button", label: /^Ready at \d+\.\d lbs$/ };
/** The film card's switch when ON (TKS-A041). */
/**
 * The timekeeper's done screen as a board frame (`--frames` only): mid-upload
 * (KEEP ELO RATED OPEN, frame 7) or the film up (frame 8b), read from the
 * screen; neither is saved when the done screen is not up.
 */
export async function doneFrame(ctx: ScenarioCtx, on?: FrameSource): Promise<void> {
  if (!ctx.opts.frames) return;
  const els = await (on?.idb ?? ctx.idb).describe();
  const has = (id: string) => els.some((e) => e.AXUniqueId === id);
  if (has("timekeeper-done-keep-open") || has("timekeeper-done-still-uploading")) await ctx.frame("P-TKS-07/7", undefined, on);
  else if (has("timekeeper-done-film-up")) await ctx.frame("P-TKS-07/8b", undefined, on);
  else await ctx.frameWhen("P-TKS-07/7", { id: "timekeeper-done-exit" }, 5_000, "no upload on screen", on);
}

export const FILM_ON = { id: "own-weight-film-switch", label: "Film from your phone too, on" };

/** The film card's label once its inputs are in (`own-weight-film-settling` gone), or why not. */
export async function filmCardSettled(idb: Idb): Promise<string> {
  return pollUntil(
    "the film card settled",
    async () => {
      const els = await idb.describe();
      if (els.some((e) => e.AXUniqueId === "own-weight-film-settling")) return undefined;
      return els.find((e) => e.AXUniqueId === FILM_ON.id)?.AXLabel ?? els.find((e) => e.AXUniqueId === "own-weight-film-locked")?.AXLabel ?? "no film card";
    },
    { timeoutMs: 15_000 },
  ).catch(() => "still settling");
}

/**
 * The athlete roles: Blue is the challenger (Blue challenges Red from the
 * Arena and pre-picks Green on the challenge-sent screen) or the challenged
 * athlete (Red challenges Blue with Green pre-picked; Blue accepts the
 * prompt). Green, a timekeeper bot, is asked by the tick, seated, starts,
 * ends and records a draw. Proof is the simulator's writes as postgres (the
 * pick or the accept, Blue's ready row) and Blue's own screens (the film card
 * ON with no tap, the verdict with no confirm step).
 */
export async function athleteRole(ctx: ScenarioCtx, role: "challenger" | "challenged", plan?: QueuePlan, hooks: RoleHooks = {}): Promise<void> {
  const cast = ctx.requireCast();
  const otherKey = (role === "challenger" ? cast.challenged.account : cast.challenger.account) as "red";
  const tkKey = cast.timekeeper.account as "green";
  const sim = ctx.sim("blue");
  const note = (what: string, payload: unknown) => ctx.trace.note("harness", what, payload);
  const blueId = ctx.ids.blue;
  const unhook = onInterrupt("ts01-clear-dev-sim", async () => {
    await clearAtLaunch(sim.udid, ctx.cfg.bundleId);
    await sim.simctl.terminate();
  });
  let matchId = null as string | null;
  let finished = false as boolean;
  let control = null as Client | null;
  const made: { close(): Promise<void> }[] = [];
  try {
    // The flag is held ON for the whole run: the app reads it at launch and on foreground.
    await withFlags(
      tkCreationFlags(false),
      async () => {
        await ctx.step("arm the simulated camera at launch (devSim), then close the app", async () => {
          await armAtLaunch(sim.udid, ctx.cfg.bundleId, DevSim.cameraReady);
          await sim.simctl.terminate();
        });
        // Blue's athlete consent is seeded current, so the film card can arrive ON with no tap.
        await withAthleteColumns(
          [blueId],
          CONSENT_COLUMNS,
          async () => {
            await prepare(ctx, { blueLive: true, tab: "Arena" });
            const goldId = plan ? await ctx.step("the fourth account exists (Demo Gold)", () => ensureFourthAccount(ctx.cfg, ctx.password)) : null;
            if (goldId) ctx.fourthId = goldId;
            const names: Record<string, string> = { [ctx.ids.blue]: "blue", [ctx.ids.red]: "red", [ctx.ids.green]: "green", ...(goldId ? { [goldId]: "gold" } : {}) };
            const name = (id: string) => names[id] ?? id.slice(0, 8);
            await withFriendships(
              [ctx.ids.blue, ctx.ids.red, ctx.ids.green, ...(goldId ? [goldId] : [])],
              async () => {
                const gold = goldId ? new TimekeeperBot(ctx.cfg, await ctx.bot("gold" as "red", { capabilities: [...V2_CAPS] }), ctx.trace) : null;
                if (gold) {
                  made.push(gold);
                  await gold.listen();
                }
                const other = await ctx.bot(otherKey, { capabilities: [...V2_CAPS] });
                const tkBase = await ctx.bot(tkKey, { capabilities: [...V2_CAPS] });
                const tk = new TimekeeperBot(ctx.cfg, tkBase, ctx.trace);
                made.push(tk);
                await tk.listen();
                control = other.client;
                await ctx.step(`${other.me.displayName} and ${tkBase.me.displayName} go live`, async () => {
                  await other.goLive();
                  await tkBase.goLive();
                });
                const since = new Date(Date.now() - 2_000).toISOString();
                let challengeId: string;
                if (role === "challenger") {
                  await ctx.step(`Blue challenges ${other.me.displayName} from the Arena`, () => ctx.ui.challenge(other.me.displayName));
                  const row = await ctx.step(`${other.me.displayName} receives it`, () => other.waitForIncoming(TK.prompt, blueId));
                  challengeId = row.id;
                  // Blue sets the picks in order (Gold first when a queue plan puts it in front).
                  const wanted = goldId ? [goldId, tkBase.me.id] : [tkBase.me.id];
                  await ctx.frame("P-TKS-01/1");
                  const picks = await setPrePicks(ctx, challengeId, wanted, name);
                  ctx.eq("db:the-pick-the-simulator-saved", wanted.map(name), picks.map(name));
                  matchId = await ctx.step(`${other.me.displayName} accepts`, () => other.accept(challengeId));
                } else {
                  challengeId = await ctx.step(`${other.me.displayName} challenges Blue`, () => other.challenge(blueId));
                  await ctx.step(`${other.me.displayName} pre-picks ${tkBase.me.displayName} (precondition)`, async () => {
                    const { error } = await (other.client as unknown as { rpc: (n: string, a: unknown) => Promise<{ error: { message: string } | null }> }).rpc("set_challenge_timekeeper_picks", {
                      p_challenge_id: challengeId,
                      p_invitee_ids: goldId ? [goldId, tkBase.me.id] : [tkBase.me.id],
                    });
                    if (error) throw new Error(`set_challenge_timekeeper_picks: ${error.message}`);
                  });
                  await ctx.step("Blue sees the incoming prompt", () => ctx.ui.waitPrompt(TK.prompt));
                  await ctx.frame("P-TKS-02/5");
                  await ctx.step("Blue accepts", () => ctx.ui.acceptPrompt());
                  const ms = await pollUntil("the match Blue's accept created", async () => {
                    const r = await db.matchesForChallenge(challengeId);
                    return r.length > 0 ? r : undefined;
                  }, { timeoutMs: TK.db }).catch(() => []);
                  ctx.eq("db:the-accept-the-simulator-made-created-the-match", 1, ms.length);
                  matchId = ms[0]?.id ?? null;
                  if (!matchId) throw new HarnessError("no match after Blue's accept");
                }
                note("challenge", { challengeId, since });
                const mid = matchId;
                const created = await tkDb.match(mid);
                ctx.eq("env:timekeeper-mode-match", true, created?.requires_timekeeper ?? null, "the v2 stamps on both sides (a precondition)");
                const tickNow = () => (other.client as unknown as { rpc: (n: string, a: unknown) => Promise<unknown> }).rpc("tick_timekeeper_match", { p_match_id: mid });
                await ctx.step("the tick asks the pick", tickNow);
                await ctx.frameAfter("P-TKS-01/3", 2_000);
                await hooks.onCrewAsAthlete?.({ matchId: mid, other });
                if (plan && gold && goldId) {
                  await firstPickFalls(ctx, plan, mid, gold, goldId, tkBase.me.id, name, tickNow, true);
                  // Blue's crew card shows what happened to the first ask (TKS-062 SAID NO, NO ANSWER).
                  const mark = plan.first === "decline" ? "SAID NO" : "NO ANSWER";
                  const seen = await pollUntil(`Blue's crew card marks Gold ${mark}`, async () => ((await sim.idb.describe()).some((e) => (e.AXLabel ?? "").toUpperCase() === mark) ? true : undefined), { timeoutMs: 15_000 }).catch(() => false);
                  if (plan.first === "decline") ctx.eq("ui:crew-marks-the-first-pick-said-no", true, seen);
                  else ctx.eq("ui:crew-marks-the-first-pick-no-answer", true, seen);
                  await ctx.frame("P-TKS-01/3b", plan.first === "decline" ? "said no" : "no answer");
                  await hooks.afterFirstPickAsAthlete?.({ matchId: mid, goldId, other, nextId: tkBase.me.id });
                }
                const requestId = await pollUntil("the pick's request", async () => {
                  const r = await queryJson<{ request_id: string | null }>(`select request_id from public.match_timekeeper_queue where match_id = ${lit(mid)} and invitee_id = ${lit(tkBase.me.id)}`);
                  return r[0]?.request_id ?? undefined;
                }, { timeoutMs: TK.db });
                const side = await ctx.step(`${tkBase.me.displayName} accepts and is seated (precondition)`, () => tk.acceptAndSeat(requestId, [blueId, other.me.id]));

                // Blue's face-off: Ready at the rated weight, the film card ON with no tap.
                await ctx.step("Blue reaches the own-weight face-off (Ready at)", () => sim.idb.waitFor(READY_AT, 45_000));
                await hooks.beforeReadyAsAthlete?.({ matchId: mid, tkSide: side, other, tkId: tkBase.me.id });
                const film = await filmCardSettled(sim.idb);
                ctx.eq("ui:film-card-on-with-no-tap", FILM_ON.label, film, "simulated camera, consent seeded current");
                ctx.eq("ui:no-weight-check-plate", false, !!(await sim.idb.find({ id: "faceoff-weight-check-plate" })));
                await ctx.frame("P-TKS-03/1");
                // A hook may have readied Blue already (TS-13: a kept answer readies the subject): no second tap then.
                if (!(await tkDb.ready(mid)).includes(blueId)) await ctx.step("Blue taps Ready at", () => sim.idb.tapQ({ ...READY_AT, enabled: true }, 10_000));
                else ctx.trace.note("harness", "blue_already_ready", { by: "the hook" });
                const blueReady = await pollUntil("Blue's ready row", async () => ((await tkDb.ready(mid)).includes(blueId) ? true : undefined), { timeoutMs: TK.db }).catch(() => false);
                ctx.eq("db:the-ready-the-simulator-made", true, blueReady);
                await ctx.frameAfter("P-TKS-03/2", 1_000);
                await ctx.step(`${other.me.displayName} taps Ready at (precondition)`, async () => {
                  const seen = await opponentWeightSeen(other.client, mid, blueId);
                  const r = await ctx.trace.rpc(`bot:${other.me.displayName}`, "markReady", { matchId: mid, seen }, () => markReady(other.client, mid, seen));
                  if (!r.ok) throw new Error(`markReady: ${r.error.code} ${r.error.message}`);
                });
                await ctx.frameAfter("P-TKS-03/3", 1_500);
                await ctx.step(`${tkBase.me.displayName} starts the match`, async () => {
                  await (tkBase.client as unknown as { rpc: (n: string, a: unknown) => Promise<unknown> }).rpc("touch_match_timekeeper", { p_match_id: mid, p_camera_ready: true, p_backgrounded: false });
                  const r = await pollUntil("start accepted", async () => {
                    const x = await side.startMatch();
                    return x.ok ? x : undefined;
                  }, { timeoutMs: 15_000 });
                  note("started", r);
                });
                await ctx.step("Blue goes live", () => ctx.ui.waitStep("live", 20_000));
                await ctx.frame("P-TKS-06/7");
                if ((await hooks.duringLiveAsAthlete?.({ matchId: mid, tkSide: side, other, tkId: tkBase.me.id })) === "stop") {
                  finished = true;
                  return;
                }
                await pace(4_000);
                await ctx.step(`${tkBase.me.displayName} ends and records a draw`, async () => {
                  await side.endClock();
                  const rec = await side.record({ result: "draw" });
                  if (!rec.ok) throw new Error(`record: ${rec.code} ${rec.error}`);
                });
                await ctx.step("Blue reaches the verdict with no confirm step", () => ctx.ui.waitStep("summary", 30_000));
                const view = await ctx.ui.readSummary();
                ctx.eq("ui:verdict-draw", "DRAW", view.verdict);
                ctx.eq("db:no-athlete-confirmation", [], (await db.confirmations(mid)).map((c) => c.athlete_id), "D-8");
                finished = true;
                ctx.skip("ui:interaction-count-14", "the interaction counter (REVIEW-H-r1 m7) is not built");
                await hooks.afterVerdictAsAthlete?.({ matchId: mid, tkSide: side, other, tkId: tkBase.me.id });
                await ctx.step("Blue leaves the verdict", () => ctx.ui.exitSummary());
                await ctx.step("the bots go offline", async () => {
                  await other.goOffline();
                  await tkBase.goOffline();
                });
              },
              note,
            );
          },
          hooks.blueConsentNotCurrent
            ? { ai_processing_consent_at: null, ai_processing_consent_version: null }
            : { ai_processing_consent_at: new Date().toISOString(), ai_processing_consent_version: AI_PROCESSING_CONSENT_VERSION },
          undefined,
          note,
        );
      },
      note,
    );
  } finally {
    for (const m of made.reverse()) await m.close().catch(() => undefined);
    const removed = await clearAtLaunch(sim.udid, ctx.cfg.bundleId).catch(() => "clear failed");
    note("dev_sim_default_cleared", { removed });
    unhook();
    if (matchId && !finished && control) {
      const row = await tkDb.match(matchId).catch(() => null);
      if (row && row.status === "pending") {
        const r = await cancelSessionMatch(control, matchId).catch(() => null);
        note("cleanup_cancel", { matchId, ok: r?.ok ?? false });
      }
    }
    await sim.simctl.terminate();
  }
}
