import type { Scenario, ScenarioCtx } from "../context";
import type { Client, MobileOpponent } from "../../bot/opponent";
import { TimekeeperBot } from "../../bot/timekeeper";
import { markReady } from "@jits/shared/api/timekeeper";
import { cancelSessionMatch } from "@jits/shared/api/mutations";
import { CONSENT_COLUMNS, ensureFourthAccount, withAthleteColumns, withFlags, withFriendships } from "../../fixtures/timekeeper";
import { lit, queryJson } from "../../lib/psql";
import { HarnessError, pollUntil } from "../../lib/util";
import { onInterrupt } from "../../lib/cleanup";
import { tkDb } from "../../oracle/tk-db";
import { armAtLaunch, clearAtLaunch, DevSim } from "../../sim/dev-sim";
import { TimekeeperRoleScreens } from "../../sim/timekeeper-role-screens";
import { prepare } from "../flows";
import { tkCreationFlags, TK } from "../timekeeper/tk-flows";
import { TKS_STUBS } from "./stubs";
import { armedControl, recordControlSetting } from "./controls";
import { V2_CAPS } from "./ts00-bot-protocol";
import { queueShape } from "./ts01-happy-path";

/**
 * TS-27 (plan 7.5, PM-TKS-28): the settings trap, the simulator as the
 * timekeeper with the camera DENIED (simulated, no re-ask). Red challenges
 * Green (v2 bots), Red pre-picks the simulator's account then Demo Gold; the
 * simulator accepts and is seated; both athletes are ready (bots). On the
 * face-off the denied camera must release the seat AT ONCE with
 * `camera_denied` (the simulator's own write, read as postgres: the queue
 * row `seat_ended`), keep both readies, and ask Gold next; the reasoned exit
 * offers Open Settings only once the seat is released.
 * Not covered yet (recorded skipped): the athlete roles and the away and
 * camera-not-ready reasons.
 *
 * Negative control (plan 7.5): a client that skips the release must turn
 * `db:seat-released-camera-denied` red first. With nc.sh's marker
 * `env:client-skips-the-release` armed, the normal Debug build's dev-only
 * interceptor drops every `release_timekeeper_seat` call (launch config
 * `SKIP_THE_RELEASE`); the interceptor's own log line proves the drop.
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-27")!;

const scenario: Scenario = {
  id: "TS-27",
  tier: "tks",
  title: `${stub.covers} [the timekeeper role; athlete roles not written yet]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  negativeControl: stub.negativeControl,
  async run(ctx) {
    const cast = ctx.requireCast();
    if (ctx.castMode?.kind !== "single" || ctx.castMode.role !== "timekeeper") {
      throw new HarnessError(`TS-27 has the timekeeper role only (stubs.ts: its athlete side is TS-05); this run: ${ctx.castMode?.kind === "single" ? ctx.castMode.role : "three simulators"}`);
    }
    await recordControlSetting(ctx, stub);
    // The control's client break (coordinator ruling, 2026-12-09): the normal Debug build's dev-only
    // interceptor drops EVERY release_timekeeper_seat call, standing in for a client that skips the
    // release. Armed only when nc.sh marks the stack env:client-skips-the-release.
    const skipRelease = (await armedControl()) === stub.control?.settingActive;
    await simulatorSeated(
      ctx,
      { challenger: cast.challenger.account as "red", challenged: cast.challenged.account as "green" },
      { config: skipRelease ? SKIP_THE_RELEASE : DevSim.cameraDenied, label: skipRelease ? "a DENIED camera with every release_timekeeper_seat dropped (the control)" : "a DENIED camera", seatedOracle: "camera" },
      (seated) => afterCameraDenied(ctx, seated, skipRelease),
    );
    ctx.skip("db:away-and-camera-not-ready-reasons", "the away and camera-not-ready reasons: not written yet");
  },
};
export default scenario;

/** The client break of TS-27's control: every release_timekeeper_seat call fails as a network error. */
export const SKIP_THE_RELEASE = `${DevSim.cameraDenied},${DevSim.drop("release_timekeeper_seat", true)}`;

/** The seated simulator's run, handed to the body once both athletes are ready (bots). */
export interface SeatedSim {
  /** Demo Gold's timekeeper bot (the second pick), listening. */
  gold: TimekeeperBot;
  mid: string;
  tkId: string;
  goldId: string;
  challenger: MobileOpponent;
  challenged: MobileOpponent;
  ui: TimekeeperRoleScreens;
  name: (id: string) => string;
}

/**
 * The simulator seated as the timekeeper (Red challenges Green, v2 bots; Red
 * pre-picks the simulator's account then Demo Gold; the simulator accepts
 * with one tap), both athletes ready (bots, preconditions); then `body`
 * makes the seat fail and judges it. The launch config arms the dev hooks.
 * Shared by TS-27 (camera denied) and TS-05's timekeeper role (Leave).
 */
export async function simulatorSeated(
  ctx: ScenarioCtx,
  keys: { challenger: "red" | "green"; challenged: "red" | "green" },
  launch: { config: string; label: string; seatedOracle: "camera" | "leave" },
  body: (s: SeatedSim) => Promise<void>,
): Promise<void> {
  const challengerKey = keys.challenger;
  const challengedKey = keys.challenged;
  const sim = ctx.sim("blue");
  const note = (what: string, payload: unknown) => ctx.trace.note("harness", what, payload);
  const tkId = ctx.ids.blue;
  const unhook = onInterrupt("ts27-clear-dev-sim", async () => {
    await clearAtLaunch(sim.udid, ctx.cfg.bundleId);
    await sim.simctl.terminate();
  });
  const made: { close(): Promise<void> }[] = [];
  let matchId = null as string | null;
  let control = null as Client | null;
  try {
    await ctx.step(`arm ${launch.label} at launch (devSim), then close the app`, async () => {
      await armAtLaunch(sim.udid, ctx.cfg.bundleId, launch.config);
      await sim.simctl.terminate();
    });
    await withAthleteColumns(
      [tkId],
      CONSENT_COLUMNS,
      async () => {
        await prepare(ctx, { blueLive: false, tab: "Home" });
        const goldId = await ctx.step("the fourth account exists (Demo Gold)", () => ensureFourthAccount(ctx.cfg, ctx.password));
        ctx.fourthId = goldId;
        const names: Record<string, string> = { [tkId]: "blue", [ctx.ids.red]: "red", [ctx.ids.green]: "green", [goldId]: "gold" };
        const name = (id: string) => names[id] ?? id.slice(0, 8);
        await withFriendships(
          [tkId, ctx.ids.red, ctx.ids.green, goldId],
          async () => {
            const gold = new TimekeeperBot(ctx.cfg, await ctx.bot("gold" as "red", { capabilities: [...V2_CAPS] }), ctx.trace);
            made.push(gold);
            await gold.listen();
            const challenger = await ctx.bot(challengerKey, { capabilities: [...V2_CAPS] });
            const challenged = await ctx.bot(challengedKey, { capabilities: [...V2_CAPS] });
            control = challenger.client;
            await ctx.step("both athlete bots go live", async () => {
              await challenged.goLive();
              await challenger.goLive();
            });
            const challengeId = await ctx.step("Red challenges Green", () => challenger.challenge(challenged.me.id));
            await ctx.step("Green receives it", () => challenged.waitForIncoming(TK.prompt, challenger.me.id));
            const rpc = (c: MobileOpponent, n: string, a: Record<string, unknown>) =>
              (c.client as unknown as { rpc: (n: string, a: unknown) => Promise<{ data: unknown; error: { message: string } | null }> }).rpc(n, a);
            const picks = await rpc(challenger, "set_challenge_timekeeper_picks", { p_challenge_id: challengeId, p_invitee_ids: [tkId, goldId] });
            if (picks.error) throw new HarnessError(`picks: ${picks.error.message}`);
            matchId = await ctx.step("Green accepts (timekeeper_role on for the match's creation only)", () => withFlags(tkCreationFlags(false), () => challenged.accept(challengeId), note));
            const mid = matchId;
            await ctx.step("the tick asks the simulator", () => rpc(challenger, "tick_timekeeper_match", { p_match_id: mid }));
            const ui = new TimekeeperRoleScreens(sim.idb);
            await ctx.step("the asked person's sheet opens by itself on the simulator", () => ui.waitSheet(TK.request));
            await ctx.frameWhen("P-TKS-02/1", { id: "timekeep-consent" }, 3_000, launch.label);
            await ctx.step("the simulator accepts (one tap)", () => sim.idb.tapQ({ id: "timekeep-accept" }, 10_000));
            const seated = await tkDb.waitMatch(mid, "the simulator seated", (m) => m.timekeeper_id === tkId, TK.db).catch(() => tkDb.match(mid));
            if (launch.seatedOracle === "camera") ctx.eq("env:simulator-seated-before-the-denied-camera", tkId, seated?.timekeeper_id ?? null);
            else ctx.eq("env:simulator-seated-before-leaving", tkId, seated?.timekeeper_id ?? null);
            // Both athletes ready (bots, preconditions), as fast as the seat allows.
            for (const [side, opp] of [
              [challenger, challenged],
              [challenged, challenger],
            ] as [MobileOpponent, MobileOpponent][]) {
              const st = await rpc(side, "get_timekeeper_match_state", { p_match_id: mid });
              const seen = ((st.data as { weights?: { athlete_id: string; weight: number | null }[] } | null)?.weights ?? []).find((w) => w.athlete_id === opp.me.id)?.weight ?? null;
              const r = await markReady(side.client, mid, seen);
              note("athlete_ready", { who: side.me.displayName, ok: r.ok });
            }
            await body({ gold, mid, tkId, goldId, challenger, challenged, ui, name });
          },
          note,
        );
      },
      { ai_processing_consent_at: null, ai_processing_consent_version: null },
      undefined,
      note,
    );
  } finally {
    for (const m of made.reverse()) await m.close().catch(() => undefined);
    await clearAtLaunch(sim.udid, ctx.cfg.bundleId).catch(() => undefined);
    unhook();
    if (matchId && control) {
      const row = await tkDb.match(matchId).catch(() => null);
      if (row && row.status === "pending") await cancelSessionMatch(control, matchId).catch(() => null);
    }
    await sim.simctl.terminate();
  }
}

/** TS-27's judgement once both are ready: the denied camera releases the seat at once (the app's own call). */
async function afterCameraDenied(ctx: ScenarioCtx, s: SeatedSim, skipRelease: boolean): Promise<void> {
  const sim = ctx.sim("blue");
  const { mid, tkId, challenger, challenged, name } = s;
  // REVIEW-H-r4 m-2: watch the face-off from now: Open Settings must not show before the
  // queue row is seat_ended, and the release must come "at once" (bounded from the seat).
  const seatedAt = Date.now();
  let settingsBeforeRelease = false;
  // The screen is read FIRST, then the queue row: Settings on screen while the row read after
  // it is still not seat_ended is Settings before the release (never the other way round).
  const ended = await pollUntil("the simulator's seat released", async () => {
    const settings = !!(await sim.idb.find({ id: "faceoff-open-settings" }));
    const r = (await queryJson<{ status: string; seat_end_reason: string | null }>(
      `select status, seat_end_reason from public.match_timekeeper_queue where match_id = ${lit(mid)} and invitee_id = ${lit(tkId)}`,
    ))[0];
    if (r && r.status === "seat_ended") return r;
    if (settings) settingsBeforeRelease = true;
    return undefined;
  }, { timeoutMs: 20_000 }).catch(() => null);
  const releaseMs = ended ? Date.now() - seatedAt : null;
  // REVIEW-H-r5 R5-M1: the control's named oracle first (judged from the same poll), then the bound
  // and the Settings ordering, which the same break would also turn red.
  ctx.eq("db:seat-released-camera-denied", { status: "seat_ended", seat_end_reason: "camera_denied" }, ended ?? null);
  // REVIEW-H-r5 R7-m1: under the control the drop is a hard oracle (and the control's mustPass).
  if (skipRelease) ctx.eq("logs:interceptor-dropped-release_timekeeper_seat", true, /\[dev-sim\] dropped rpc release_timekeeper_seat/.test(ctx.metro.slice(ctx.metroStart)), "the control's client break took effect");
  ctx.eq("db:released-within-8s-of-the-seat", true, releaseMs !== null && releaseMs <= 8_000, `${releaseMs} ms from the seat read to seat_ended (bound 8 s: the face-off mounts after the accept)`);
  ctx.eq("ui:no-open-settings-before-the-release", false, settingsBeforeRelease);
  ctx.skip("app:no-open-settings-call-while-seated", "the app's openSettings call is not observable from the harness (no interceptor or dev log for it): not written yet");
  const rows = await tkDb.ready(mid);
  ctx.eq("db:readies-stay-after-camera-denied", [challenger.me.id, challenged.me.id].sort(), [...rows].sort());
  const q = await pollUntil("Gold asked next", async () => {
    const s = await queueShape(mid, name);
    return s.some((x) => x.startsWith("2:gold:asking")) ? s : undefined;
  }, { timeoutMs: TK.db }).catch(() => queueShape(mid, name));
  ctx.eq("db:the-next-name-is-asked", true, q.some((x) => x.startsWith("2:gold:asking")), JSON.stringify(q));
  const settings = await pollUntil("the reasoned exit", async () => ((await sim.idb.find({ id: "faceoff-open-settings" })) ? true : undefined), { timeoutMs: 10_000 }).catch(() => false);
  ctx.eq("ui:open-settings-offered-after-the-release", true, settings);
  await ctx.frame("P-TKS-05/5");
  await ctx.step("the simulator goes back Home", () => sim.idb.tapQ({ id: "faceoff-back-home" }, 10_000));
  const cancel = await ctx.step("Red cancels the match (cleanup)", () => cancelSessionMatch(challenger.client, mid));
  ctx.eq("bot:red-cancelled", true, cancel.ok);
}
