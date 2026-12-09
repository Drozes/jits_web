import type { Scenario, ScenarioCtx } from "../context";
import type { TimekeeperSide } from "../../bot/timekeeper";
import { touchMatchTimekeeper } from "@jits/shared/api/timekeeper";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { HarnessError, pollUntil } from "../../lib/util";
import { TKS_STUBS } from "./stubs";
import { TIMEKEEPER_COPY as C } from "../../../../apps/mobile/lib/match-flow/timekeeper-copy";
import { escapeRe } from "../../sim/timekeeper-screens";
import { athleteRole } from "./ts01-happy-path";

/**
 * TS-09 (plan 7.5, B-14, B-15): the seated timekeeper's state on the
 * athletes' plate, per athlete role, on TS-01's path before Blue's Ready.
 * Green's bot (seated) drives its own heartbeat: camera not ready, then
 * ready, then backgrounded; Blue's seat footer (`vs-plate-seat`) speaks
 * TKS-A034 (NOT READY), TKS-A040 (READY) and TKS-A042 (AWAY), each within the
 * app's state poll plus one read (PM-TKS-101); after 20 s without a camera Blue's
 * status line reads TKS-166 (can't film, CANT_FILM_AFTER_MS); while away it
 * reads TKS-164 with the countdown. The bot's heartbeat then resumes (camera
 * ready) and the path goes on. Not covered here: the countdown, proven by
 * the three-simulator start (TS-01@three's GO oracles).
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-09")!;

/**
 * PM-TKS-101 (INVESTIGATE-SWAP-NOTICE section 2): seat states reach the athletes through the timekeeper
 * state poll by design (CONTRACT part 2 6.9; B-14 adds no realtime publication), so the bound is the app's
 * TIMEKEEPER_STATE_POLL_MS plus one idb read. The constant is read from the app's source (the hook module
 * imports react-native, which the harness cannot load), never hard-coded here.
 */
function appPollMs(): number {
  const src = readFileSync(resolve(__dirname, "../../../../apps/mobile/lib/match-flow/use-timekeeper-state.ts"), "utf8");
  const m = /export const TIMEKEEPER_STATE_POLL_MS = ([\d_]+);/.exec(src);
  if (!m) throw new HarnessError("TIMEKEEPER_STATE_POLL_MS not found in use-timekeeper-state.ts");
  return Number(m[1].replace(/_/g, ""));
}
const BOUND_MS = appPollMs() + 500;

/** The app's can't-film delay (CANT_FILM_AFTER_MS, own-weight-rules.ts), read from the source like the poll; tolerance one second. */
function appCantFilmMs(): number {
  const src = readFileSync(resolve(__dirname, "../../../../apps/mobile/lib/match-flow/own-weight-rules.ts"), "utf8");
  const m = /export const CANT_FILM_AFTER_MS = ([\d_]+);/.exec(src);
  if (!m) throw new HarnessError("CANT_FILM_AFTER_MS not found in own-weight-rules.ts");
  return Number(m[1].replace(/_/g, ""));
}
const CANT_FILM_MS = appCantFilmMs();
const CANT_FILM_TOLERANCE_MS = 1_000;

async function footerWithin(ctx: ScenarioCtx, want: string, from: number): Promise<number | null> {
  return pollUntil(`the seat footer "${want}"`, async () => ((await ctx.idb.find({ id: "vs-plate-seat" }))?.AXLabel === want ? Date.now() - from : undefined), {
    timeoutMs: 10_000,
    intervalMs: 100,
  }).catch(() => null);
}

async function beat(ctx: ScenarioCtx, tk: TimekeeperSide, matchId: string, what: string, opts: { cameraReady?: boolean; backgrounded?: boolean }): Promise<number> {
  await ctx.step(`Green's bot beats: ${what} (precondition)`, async () => {
    const r = await touchMatchTimekeeper(tk.api, matchId, opts);
    if (!r.ok) throw new Error(`touch_match_timekeeper: ${r.error.code}`);
  });
  return Date.now();
}

const scenario: Scenario = {
  id: "TS-09",
  tier: "tks",
  title: `${stub.covers} [per athlete role: NOT READY, READY, AWAY and can't film on Blue's plate; the countdown is TS-01@three's]`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  notRunRoles: { timekeeper: "the seat states are drawn on the athletes' plates; the timekeeper's own face-off states are TS-01@timekeeper (Start enabled), TS-27 (camera denied) and TS-10@timekeeper (backgrounded)" },
  async run(ctx) {
    const role = ctx.castMode?.kind === "single" ? ctx.castMode.role : null;
    if (role !== "challenger" && role !== "challenged") throw new HarnessError(`TS-09 runs with Blue as an athlete (this run: ${role ?? "three simulators"})`);
    ctx.skip("ui:the-countdown", "proven by the three-simulator start (TS-01@three: the countdown on both athletes, GO within 1 s of the server GO)");
    await athleteRole(ctx, role, undefined, {
      beforeReadyAsAthlete: async ({ matchId, tkSide }) => {
        // The status lines use the short name; the seat footer speaks the full display name
        // (VsPlateSeatFooter gets seat.timekeeper.displayName, own-weight-faceoff.tsx:87).
        const tk = "D. Green";
        const full = "Demo Green";
        tkSide.stopHeartbeat();
        try {
          let t = await beat(ctx, tkSide, matchId, "camera not ready", { cameraReady: false });
          const notReady = await footerWithin(ctx, C["TKS-A034"]({ timekeeper: full }), t);
          ctx.eq("ui:seat-not-ready-on-blues-plate-within-the-state-poll", true, notReady !== null && notReady <= BOUND_MS, `${notReady} ms (bound ${BOUND_MS})`);
          // Can't film: no camera for more than 20 s (CANT_FILM_AFTER_MS, the server's cant_film_since). Watched
          // from the first not-ready beat, so a line that shows too early is seen too (REVIEW-H-r13 m2); the bot
          // keeps beating "not ready" every 10 s so the seat never goes away meanwhile.
          const line = C["TKS-166"]({ timekeeper: tk });
          let lastBeat = Date.now();
          const shownAt = await pollUntil("can't film", async () => {
            if (Date.now() - lastBeat > 10_000) {
              await touchMatchTimekeeper(tkSide.api, matchId, { cameraReady: false });
              lastBeat = Date.now();
            }
            return (await ctx.idb.describe()).some((e) => e.AXLabel === line) ? Date.now() : undefined;
          }, { timeoutMs: 40_000, intervalMs: 250 }).catch(() => null);
          const after = shownAt === null ? null : shownAt - t;
          ctx.eq("ui:cant-film-after-20s-tks-166", true, after !== null && after >= CANT_FILM_MS - CANT_FILM_TOLERANCE_MS && after <= CANT_FILM_MS + BOUND_MS + 5_000, `TKS-166 shown ${after} ms after the first not-ready beat (bounds ${CANT_FILM_MS - CANT_FILM_TOLERANCE_MS} to ${CANT_FILM_MS + BOUND_MS + 5_000})`);
          await ctx.frame("P-TKS-03/5b");
          t = await beat(ctx, tkSide, matchId, "camera ready", { cameraReady: true });
          const ready = await footerWithin(ctx, C["TKS-A040"]({ timekeeper: full }), t);
          ctx.eq("ui:seat-ready-on-blues-plate-within-the-state-poll", true, ready !== null && ready <= BOUND_MS, `${ready} ms (bound ${BOUND_MS})`);
          t = await beat(ctx, tkSide, matchId, "backgrounded", { backgrounded: true });
          const away = await footerWithin(ctx, C["TKS-A042"]({ timekeeper: full }), t);
          ctx.eq("ui:seat-away-on-blues-plate-within-the-state-poll", true, away !== null && away <= BOUND_MS, `${away} ms (bound ${BOUND_MS})`);
          const awayLine = new RegExp(`^${escapeRe(C["TKS-164"]({ timekeeper: tk, m: "0:00" })).replace("0:00", "\\d+:\\d{2}")}$`);
          const counting = await pollUntil("the AWAY line", async () => ((await ctx.idb.describe()).some((e) => awayLine.test(e.AXLabel ?? "")) ? true : undefined), { timeoutMs: 5_000 }).catch(() => false);
          ctx.eq("ui:away-line-with-the-countdown-tks-164", true, counting);
          await ctx.frame("P-TKS-03/5");
        } finally {
          // Back in the foreground with a camera: the heartbeat resumes, so the seat holds for the rest of the path.
          await touchMatchTimekeeper(tkSide.api, matchId, { cameraReady: true, backgrounded: false }).catch(() => undefined);
          tkSide.startHeartbeat();
        }
        const back = await footerWithin(ctx, C["TKS-A040"]({ timekeeper: full }), Date.now());
        ctx.eq("ui:seat-ready-again-after-the-away", true, back !== null);
      },
    });
  },
};
export default scenario;
