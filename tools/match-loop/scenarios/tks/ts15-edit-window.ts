import type { Scenario, ScenarioCtx } from "../context";
import { MobileOpponent, type Client } from "../../bot/opponent";
import { lit, psql, queryJson } from "../../lib/psql";
import { HarnessError, pollUntil } from "../../lib/util";
import { tkDb } from "../../oracle/tk-db";
import { TKS_STUBS } from "./stubs";
import { recordControlSetting } from "./controls";
import { V2_CAPS } from "./ts00-bot-protocol";
import { athleteRole, timekeeperRole } from "./ts01-happy-path";
import type { Query } from "../../sim/idb";

/**
 * TS-15 (plan 7.5, R17, PM19): the timekeeper's result edit window, per
 * role, on TS-01's path once the draw is recorded.
 *  - Inside 30 minutes the edit is accepted: the result changes, the edit
 *    count is 1, `completed_at` is unchanged (postgres), and both athletes
 *    are told (`timekeeper_result_edited`, one row each).
 *  - Timekeeper role: the simulator edits on its done screen (Edit result,
 *    Red wins by the first finish, Save changes). Athlete roles: Green's bot
 *    edits to Blue's win and Blue's verdict follows to YOU WON.
 *  - After 30 minutes (completed_at backdated 31 minutes as postgres, a
 *    fixture write on this test match) the server refuses an edit
 *    `edit_window_closed`.
 *
 * Negative control (plan 7.5): a scratch backend whose edit window is
 * shorter than the wait must turn `db:edit-inside-30-min-accepted` red first;
 * the inside edit waits until the match has been complete 5 s (the
 * control's window is 1 s), so an edit can never pass by beating the window.
 */
const stub = TKS_STUBS.find((s) => s.id === "TS-15")!;

async function rawEdit(client: Client, matchId: string, editCount: number): Promise<string | null> {
  const { error } = await (client as unknown as { rpc: (n: string, a: unknown) => Promise<{ error: { hint?: string | null; message?: string } | null }> }).rpc("edit_match_result", {
    p_match_id: matchId,
    p_result: "draw",
    p_winner_id: null,
    p_submission_type_code: null,
    p_finish_time_seconds: null,
    p_expected_edit_count: editCount,
  });
  return error ? error.hint || error.message || "error" : null;
}

/**
 * The inside edit is made at least this long after `completed_at` (the database's clock), so the
 * control's 1 s window is shorter than the wait and the accepted edit is not one that only beat it.
 */
const INSIDE_EDIT_AGE_S = 5;

async function agedPastTheControlWindow(ctx: ScenarioCtx, matchId: string): Promise<void> {
  const age = await ctx.step(`the match has been complete ${INSIDE_EDIT_AGE_S} s (database clock) before the inside edit`, () =>
    pollUntil("completed long enough", async () => {
      const r = (await queryJson<{ age: number | null }>(
        `select extract(epoch from clock_timestamp() - completed_at)::float8 as age from public.matches where id = ${lit(matchId)}`,
      ))[0];
      return r?.age != null && r.age >= INSIDE_EDIT_AGE_S ? r.age : undefined;
    }, { timeoutMs: 30_000 }),
  );
  ctx.info("db:inside-edit-age", "seconds from completed_at to the start of the inside edit", Math.round(age * 10) / 10);
}

async function insideWindow(ctx: ScenarioCtx, matchId: string, completedBefore: string | null, athletes: string[]): Promise<void> {
  const after = await tkDb.waitMatch(matchId, "edited", (m) => (m.result_edit_count ?? 0) >= 1, 20_000).catch(() => tkDb.match(matchId));
  ctx.eq("db:edit-inside-30-min-accepted", { result_edit_count: 1, completed_at_unchanged: true }, {
    result_edit_count: after?.result_edit_count ?? null,
    completed_at_unchanged: !!completedBefore && after?.completed_at === completedBefore,
  });
  const told = await queryJson<{ recipient_athlete_id: string }>(
    `select recipient_athlete_id from public.social_notifications where match_id = ${lit(matchId)} and kind = 'timekeeper_result_edited' order by recipient_athlete_id`,
  );
  ctx.eq("db:both-athletes-told", [...athletes].sort(), told.map((t) => t.recipient_athlete_id));
}

async function outsideWindow(ctx: ScenarioCtx, matchId: string, edit: () => Promise<string | null>): Promise<void> {
  await ctx.step("completed_at backdated 31 minutes (fixture write on this test match)", () =>
    psql(`update public.matches set completed_at = completed_at - interval '31 minutes' where id = ${lit(matchId)}`),
  );
  ctx.eq("server:edit-after-30-min-refused", "edit_window_closed", await edit());
}

const scenario: Scenario = {
  id: "TS-15",
  tier: "tks",
  title: `${stub.covers}: per role on TS-01's path`,
  needs: stub.needs,
  simRoles: stub.simRoles,
  negativeControl: stub.negativeControl,
  async run(ctx) {
    const cast = ctx.requireCast();
    if (ctx.castMode?.kind !== "single") throw new HarnessError("TS-15 on three simulators is not written yet");
    await recordControlSetting(ctx, stub);
    ctx.skip("db:dispute-window-restarts-from-the-edit", "under the 30-minute dispute override only, the dispute window restarts from the edit (REVIEW-H-r4 m-3): not written yet");
    if (ctx.castMode.role === "timekeeper") {
      await timekeeperRole(ctx, cast.challenger.account as "red", cast.challenged.account as "green", undefined, {
        afterRecordAsTimekeeper: async ({ matchId, ui, challenger, challenged }) => {
          const before = (await tkDb.match(matchId))?.completed_at ?? null;
          // REVIEW-H-r4 R4-M2: the UI edit runs outside ctx.step, so a control that closes the window
          // (Edit result gone) cannot record a red before the named DB oracle; its failure is recorded after.
          let uiError: unknown = null;
          await agedPastTheControlWindow(ctx, matchId);
          const inView = async (q: Query) => {
            const el = await ui.idb.waitFor(q, 10_000);
            await ui.idb.tap(ui.idb.onScreen(el) ? el : await ui.idb.scrollTo(q));
          };
          try {
            await inView({ id: "result-edit-open" });
            await ctx.frameAfter("P-TKS-07/10", 1_000);
            await inView({ id: `result-winner-${challenger.me.id}` });
            // A finish chip from the form's own grid (the common finishes), then a finish time inside the match.
            const chip = (await ui.idb.describe()).find((e) => (e.AXUniqueId ?? "").startsWith("result-submission-"));
            if (!chip) throw new HarnessError("no finish chip on the edit form");
            await inView({ id: chip.AXUniqueId! });
            await ctx.ui.fillField("result-finish-time", "0:01");
            await ctx.ui.dismissKeyboard();
            await inView({ id: "result-record", label: "Save changes", enabled: true });
          } catch (e) {
            uiError = e;
          }
          await insideWindow(ctx, matchId, before, [challenger.me.id, challenged.me.id]);
          ctx.eq("ui:the-simulator-edited-the-result", true, uiError === null, uiError instanceof Error ? uiError.message.slice(0, 300) : undefined);
          const edited = await tkDb.match(matchId);
          const winner = (await queryJson<{ athlete_id: string }>(`select athlete_id from public.match_participants where match_id = ${lit(matchId)} and outcome = 'win'`))[0]?.athlete_id ?? null;
          ctx.eq("db:the-edit-the-simulator-made", { result: "submission", winner: challenger.me.id }, { result: edited?.result ?? null, winner });
          // The server's refusal of a late edit, asked with the simulator's own account through the API.
          const blue = new MobileOpponent(ctx.cfg, ctx.identity("blue"), ctx.trace, ctx.password, { capabilities: [...V2_CAPS] });
          try {
            await blue.signIn();
            await outsideWindow(ctx, matchId, () => rawEdit(blue.client, matchId, edited?.result_edit_count ?? 1));
          } finally {
            await blue.close().catch(() => undefined);
          }
        },
      });
      return;
    }
    await athleteRole(ctx, ctx.castMode.role, undefined, {
      afterVerdictAsAthlete: async ({ matchId, tkSide, other }) => {
        const before = (await tkDb.match(matchId))?.completed_at ?? null;
        await agedPastTheControlWindow(ctx, matchId);
        const r = await ctx.step("Green's bot edits the result to Blue's win (precondition)", () =>
          tkSide.edit({ result: "submission", winnerId: ctx.ids.blue, submissionCode: "armbar", finishTimeSeconds: 1 }, 0),
        );
        // REVIEW-H-r4 R4-M2: the bot's own reply is info; the named DB oracle below is the proof.
        ctx.info("bot:green-edit-reply", "Green's edit as the server answered it", r.ok ? "ok" : `${r.error.code} ${r.error.message}`);
        await insideWindow(ctx, matchId, before, [ctx.ids.blue, other.me.id]);
        const verdict = await pollUntil("Blue's verdict follows the edit", async () => {
          const v = (await ctx.ui.readSummary()).verdict?.toUpperCase();
          return v === "YOU WON" ? v : undefined;
        }, { timeoutMs: 20_000 }).catch(async () => (await ctx.ui.readSummary()).verdict);
        ctx.eq("ui:blue-verdict-follows-the-edit", "YOU WON", verdict);
        await ctx.frame("P-TKS-07/4");
        // The server's own refusal code (raw), never the wrapper's mapped message.
        await outsideWindow(ctx, matchId, () => rawEdit(tkSide.api, matchId, 1));
      },
    });
  },
};
export default scenario;
