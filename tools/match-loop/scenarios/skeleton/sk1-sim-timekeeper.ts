import type { Scenario } from "../context";
import { TIMEKEEPER_CAP, type Client } from "../../bot/opponent";
import { CONSENT_COLUMNS, withAthleteColumns, withFlags, withFriendships } from "../../fixtures/timekeeper";
import { tkDb } from "../../oracle/tk-db";
import { armAtLaunch, clearAtLaunch, DevSim, sendLive } from "../../sim/dev-sim";
import { PAUSE_LABEL, TimekeeperRoleScreens } from "../../sim/timekeeper-role-screens";
import { onInterrupt } from "../../lib/cleanup";
import { HarnessError, pace, pollUntil } from "../../lib/util";
import { cancelSessionMatch } from "@jits/shared/api/mutations";
import { prepare } from "../flows";
import { tkCreationFlags, TK } from "../timekeeper/tk-flows";

/**
 * SK1 (harness skeleton proof, plan 7.5 stage 1; the spike's manual run
 * `run-1796477597463` made repeatable): the SHIPPED timekeeper flow with the
 * simulator as the timekeeper. Bots play both athletes (Red challenges
 * Green). Proves the three skeleton mechanisms on a real screen:
 *  - `--sim-role timekeeper`: the cast puts Blue's simulator in the seat;
 *  - the dev hook armed AT LAUNCH (the `devSim` user default; the app logs
 *    the config it read), so the simulated camera passes the camera gate;
 *  - the request interceptor armed LIVE (realtime broadcast): Pause is
 *    dropped for the simulator's client only, the server keeps
 *    `paused_at` NULL, and the same tap without the fault reaches the
 *    server (the paired control: the drop was the interceptor, not a
 *    broken button).
 *
 * Every oracle that proves a step reads a write the SIMULATOR made (the
 * seat, Start, the pause, the result), as postgres; the bots' writes (the
 * request, both readies, both confirms) are preconditions only.
 *
 * Retired by TS-T1 and TS-29 once slices A to D and the backend land.
 */
const scenario: Scenario = {
  id: "SK1",
  tier: "skeleton",
  title: "Skeleton: the shipped timekeeper flow with the simulator as the timekeeper (simulated camera at launch, live pause drop)",
  needs: ["M2", "M3", "M4", "M5", "M8"],
  simRoles: ["timekeeper"],
  async run(ctx) {
    const cast = ctx.requireCast();
    const tkAcct = cast.timekeeper.account;
    const sim = ctx.sim(tkAcct);
    const ui = new TimekeeperRoleScreens(sim.idb);
    const note = (what: string, payload: unknown) => ctx.trace.note("harness", what, payload);
    const tkId = ctx.ids[tkAcct];
    const challengerKey = cast.challenger.account;
    const challengedKey = cast.challenged.account;
    if (challengerKey === "blue" || challengedKey === "blue") throw new HarnessError("SK1 needs both athletes to be bots (single simulator in the timekeeper role)");

    // An interrupt clears the launch default AND closes the app, which keeps the config it read.
    const unhookDevSim = onInterrupt("sk1-clear-dev-sim", async () => {
      await clearAtLaunch(sim.udid, ctx.cfg.bundleId);
      await sim.simctl.terminate();
    });
    let matchId = null as string | null;
    let finished = false as boolean;
    /** A signed-in bot client that sends the live dev-sim configs (any account may). */
    let control = null as Client | null;
    try {
      await ctx.step("arm the simulated camera at launch (devSim user default), then close the app", async () => {
        await armAtLaunch(sim.udid, ctx.cfg.bundleId, DevSim.cameraReady);
        await sim.simctl.terminate();
      });
      // The timekeeper's AI consent is cleared for the scenario (and put back after), so the
      // accept must show the consent sheet and the consent row is the simulator's own write.
      await withAthleteColumns(
        [tkId],
        CONSENT_COLUMNS,
        async () => {
          // prepare relaunches the closed app AFTER the clear: it reads the launch default and
          // holds no cached consent (spike trap 4).
          await prepare(ctx, { blueLive: false, tab: "Home" });
          await ctx.expect("logs:dev-sim-armed-at-launch", true, async () =>
            pollUntil("the app's [dev-sim] config line with camera ready", () => (/\[dev-sim\] config \{"camera":"ready"/.test(ctx.metro.slice(ctx.metroStart)) ? true : undefined), {
              timeoutMs: 10_000,
            }),
          );
          return withFriendships(
            [ctx.ids.blue, ctx.ids.red, ctx.ids.green],
            async () => {
              ctx.eq("env:no-consent-before-the-ask", false, await tkDb.consented(tkId), "the harness's own fixture: a precondition, not a proof");
              const challenger = await ctx.bot(challengerKey, { capabilities: [TIMEKEEPER_CAP] });
              const challenged = await ctx.bot(challengedKey, { capabilities: [TIMEKEEPER_CAP] });
              control = challenger.client;
              await ctx.step("both athlete bots go live", async () => {
                await challenged.goLive();
                await challenger.goLive();
              });
              const challengeId = await ctx.step(`${challenger.me.displayName} challenges ${challenged.me.displayName}`, () => challenger.challenge(challenged.me.id));
              await ctx.step(`${challenged.me.displayName} receives it`, () => challenged.waitForIncoming(TK.prompt, challenger.me.id));
              matchId = await ctx.step("the challenged bot accepts (timekeeper_role on for the match's creation only, no weight check)", () =>
                withFlags(tkCreationFlags(false), () => challenged.accept(challengeId), note),
              );
              const mid = matchId;
              const challengerSide = ctx.tkAthleteSide(challenger, mid, challenged.me.id, "challenger");
              const challengedSide = ctx.tkAthleteSide(challenged, mid, challenger.me.id, "opponent");

              const asked = await ctx.step(`${challenger.me.displayName} asks the simulator to timekeep`, () => challengerSide.requestTimekeeper(tkId));
              ctx.eq("bot:request-ok", true, asked.ok, asked.ok ? undefined : `${asked.error.code} ${asked.error.message}`);

              await ctx.step("the asked person's sheet opens by itself on the simulator", () => ui.waitSheet(TK.request));
              const accepted = await ctx.step("the simulator accepts (and allows filming on the consent sheet)", () => ui.accept());
              ctx.eq("ui:accept-one-press-reaches-the-face-off", "faceoff", accepted.reached, `consent sheet shown: ${accepted.consent}`);
              ctx.eq("ui:consent-sheet-shown-after-reset", true, accepted.consent, "consent cleared for the scenario, then the app relaunched");
              const seated = await tkDb.waitMatch(mid, "the simulator seated", (m) => m.timekeeper_id === tkId, TK.db).catch(() => tkDb.match(mid));
              ctx.eq("db:simulator-seated-as-timekeeper", tkId, seated?.timekeeper_id ?? null);
              ctx.eq("db:consent-recorded-by-simulator", true, await tkDb.consented(tkId));

              await ctx.step("both athlete bots tap ready (precondition)", async () => {
                const a = await challengerSide.markReady();
                const b = await challengedSide.markReady();
                if (!a.ok || !b.ok) throw new Error(`markReady: ${a.ok ? "ok" : a.error.code} / ${b.ok ? "ok" : b.error.code}`);
              });
              await ctx.step("Start is enabled on the simulator's face-off", () => sim.idb.waitFor({ id: "faceoff-start", enabled: true }, TK.start));
              const state = await ui.startState();
              ctx.eq("ui:simulated-preview-ready", true, /READY/i.test(state.simulatedPreview ?? "") && !/NOT READY/i.test(state.simulatedPreview ?? ""), state.simulatedPreview ?? "no dev-sim-preview on screen");
              await ctx.step("the simulator taps Start", () => ui.startWhenEnabled(5_000));
              const started = await tkDb.waitMatch(mid, "in progress", (m) => m.status === "in_progress" && !!m.started_at, TK.db).catch(() => tkDb.match(mid));
              ctx.eq("db:started-by-simulator", "in_progress", started?.status ?? null);
              await ctx.step("the live screen shows (Hold to end)", () => ui.waitLive(20_000));
              await pace(2_500);

              // The request interceptor, armed live for the simulator's client only.
              await ctx.step("arm the interceptor live: drop the next pause_match", () => sendLive(challenger.client, tkId, DevSim.drop("pause_match")));
              await pace(800);
              await ctx.step("the simulator taps Pause (dropped)", () => ui.tapPause());
              await pace(3_000);
              const afterDrop = await tkDb.match(mid);
              ctx.eq("db:dropped-pause-never-reached-the-server", null, afterDrop?.paused_at ?? null);
              await ctx.expect("ui:pause-rolled-back", PAUSE_LABEL.running, () =>
                pollUntil("the pause toggle back to Pause", async () => ((await ui.pauseLabel()) === PAUSE_LABEL.running ? PAUSE_LABEL.running : undefined), { timeoutMs: 8_000 }),
              );
              ctx.eq("logs:interceptor-dropped-pause", true, /\[dev-sim\] dropped rpc pause_match/.test(ctx.metro.slice(ctx.metroStart)));
              await ctx.step("disarm the interceptor live (rpc=off)", () => sendLive(challenger.client, tkId, DevSim.rpcOff));
              await pace(800);
              await ctx.step("the simulator taps Pause again (no fault)", () => ui.tapPause());
              const paused = await tkDb.waitMatch(mid, "paused", (m) => !!m.paused_at, TK.db).catch(() => tkDb.match(mid));
              ctx.eq("db:control-pause-reaches-the-server", true, !!paused?.paused_at);
              await pace(1_500);
              await ctx.step("the simulator resumes", () => ui.tapPause());
              const resumed = await tkDb.waitMatch(mid, "resumed", (m) => !m.paused_at, TK.db).catch(() => tkDb.match(mid));
              ctx.eq("db:resume-reaches-the-server", null, resumed ? resumed.paused_at : "no match row");
              await pace(2_000);

              const holds = await ctx.step("the simulator holds to end", () => ui.holdToEnd(2));
              ctx.oracle("ui:end-holds", true, "1 (informational: spike trap 2 saw a first hold miss)", holds, holds > 1 ? "a second hold was needed" : undefined);
              await ctx.step("the simulator records a draw", () => ui.recordDraw());
              const done = await tkDb.waitMatch(mid, "completed", (m) => m.status === "completed", TK.db).catch(() => tkDb.match(mid));
              ctx.eq("db:result-recorded-by-simulator", { status: "completed", result: "draw" }, { status: done?.status ?? null, result: done?.result ?? null });
              finished = true;
              await ctx.step("both athlete bots confirm (old backend; leaves no open result)", async () => {
                await challengerSide.confirm();
                await challengedSide.confirm();
              });
              await pace(2_000);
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
      if (control) await sendLive(control, tkId, DevSim.reset).catch(() => undefined);
      const removed = await clearAtLaunch(sim.udid, ctx.cfg.bundleId).catch(() => "clear failed");
      note("dev_sim_default_cleared", { removed });
      unhookDevSim();
      if (matchId && !finished) {
        const row = await tkDb.match(matchId).catch(() => null);
        if (row && row.status === "pending" && control) {
          const r = await cancelSessionMatch(control, matchId).catch(() => null);
          note("cleanup_cancel", { matchId, ok: r?.ok ?? false });
        }
      }
      // The app still holds the simulated camera in memory: close it, so the next launch reads no default.
      await sim.simctl.terminate();
    }
  },
};
export default scenario;

