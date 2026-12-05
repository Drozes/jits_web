import type { Scenario } from "../context";
import { checkSummary, exitToArena } from "../flows";
import { db } from "../../oracle/db";
import { recipientsOf, tkDb } from "../../oracle/tk-db";
import { TK_UI } from "../../sim/timekeeper-screens";
import { pollUntil } from "../../lib/util";
import {
  blueAsks,
  checkTkDone,
  finishWithin,
  seat,
  tkBlueChallengesRed,
  tkBothOnVerdict,
  tkEnd,
  tkFaceoffToLive,
  tkRecord,
  tkScenario,
  TK,
} from "./tk-flows";

/**
 * T9 (TEST-PLAN 4.2), Blue the challenger: the timekeeper records the WRONG
 * winner (Red), then edits it within the 30-minute window (A24). The result
 * is Blue's win, the rating is replayed once (two `elo_history` rows for the
 * match, never four) and TK-N9 goes to both athletes. Since D-8 (Timekeeper
 * mode, simplified) no athlete confirms: Blue stays on the verdict through
 * the edit, and the TK-RC1 notice of the old confirm step is slice D's to
 * place.
 */
const scenario: Scenario = {
  id: "T9",
  tier: "timekeeper",
  title: "Result edit: wrong winner recorded, the timekeeper edits it inside the window, rating replayed once, both athletes told (D-8: no confirm)",
  needs: ["M2", "M3", "M4", "M5", "M8"],
  async run(ctx) {
    await tkScenario(ctx, {}, async (cast) => {
      const m = await tkBlueChallengesRed(ctx, cast);
      const req = await blueAsks(ctx, cast, cast.green, m);
      const side = await seat(ctx, cast.green, req, m);
      await tkFaceoffToLive(ctx, cast, m, cast.green, side);
      const { finalElapsedS } = await tkEnd(ctx, m, side);
      const finish = finishWithin(finalElapsedS);
      await tkRecord(ctx, cast, m, cast.green, side, { result: "submission", winnerId: ctx.ids.red, submissionCode: "armbar", finishTimeSeconds: finish });
      // D-8: Blue is on the verdict with nothing to confirm, so no early confirmation exists to be undone.
      ctx.eq("db:no-confirmation-before-the-edit", [], (await db.confirmations(m.matchId)).map((r) => r.athlete_id));
      const edit = await ctx.step("the timekeeper corrects the winner", () =>
        side.edit({ result: "submission", winnerId: ctx.ids.blue, submissionCode: "armbar", finishTimeSeconds: finish }, 0),
      );
      ctx.eq("bot:edit-ok", { ok: true, resultEditCount: 1 }, edit.ok ? { ok: true, resultEditCount: edit.data.resultEditCount } : { ok: false, resultEditCount: edit.error.code });
      const row = await tkDb.match(m.matchId);
      ctx.eq("db:edited", { result_edit_count: 1, edited: true, status: "completed" }, { result_edit_count: row?.result_edit_count, edited: !!row?.result_edited_at, status: row?.status });
      ctx.eq("db:corrected-winner", { winner_id: ctx.ids.blue, loser_id: ctx.ids.red }, await db.submission(m.matchId).then((s) => s && { winner_id: s.winner_id, loser_id: s.loser_id }));
      ctx.eq("db:rating-replayed-once", 2, (await db.eloHistory(m.matchId)).length, "replay rewrites the match's two rows, never adds two more");
      const n = await pollUntil("TK-N9", async () => {
        const rows = await tkDb.notifications(m.matchId);
        return recipientsOf(rows, "timekeeper_result_edited").length >= 2 ? rows : undefined;
      }, { timeoutMs: 5_000 }).catch(() => tkDb.notifications(m.matchId));
      ctx.eq("db:athletes-told-edited", [...m.athletes].sort(), recipientsOf(n, "timekeeper_result_edited"), "TK-N9");
      // D-8: the A8 move back to confirm is gone; Blue stays on the verdict. TK-RC1 was drawn on
      // the confirm step; how the verdict shows an edit is slice D's (P-TKS-07).
      ctx.skip("ui:changed-the-result-tk-rc1", "TK-RC1 was drawn on the athlete confirm step, which D-8 removed; slice D places the edit notice");
      await tkBothOnVerdict(ctx, m);
      await checkSummary(ctx, "YOU WON", { matchId: m.matchId, stake: null });
      await checkTkDone(ctx, m, cast.green, side, { winner: ctx.ids.blue, loser: ctx.ids.red, code: "armbar", finish });
      await exitToArena(ctx);
    });
  },
};
export default scenario;
