import type { Scenario, ScenarioCtx } from "../context";
import { MobileOpponent, type Client } from "../../bot/opponent";
import { TimekeeperBot, type TimekeeperSide } from "../../bot/timekeeper";
import { CONSENT_COLUMNS, ensureFourthAccount, withAthleteColumns, withFlags, withFriendships } from "../../fixtures/timekeeper";
import { resetFixtures } from "../../fixtures/reset";
import { lit, queryJson } from "../../lib/psql";
import { HarnessError, pace, pollUntil } from "../../lib/util";
import { tkDb } from "../../oracle/tk-db";
import { db } from "../../oracle/db";
import { tkCreationFlags } from "../timekeeper/tk-flows";
import { T } from "../flows";
import { TKS_STUBS } from "./stubs";

/**
 * TS-00 (plan 7.5, 7.4): the bot-only protocol of the new timekeeper RPCs
 * through PostgREST as real users, on a stack with this build's migrations
 * (the integration stack, PM-TKS-73). No simulator.
 *
 * Cast: Red challenges Green (both sending `timekeeper_v1,timekeeper_v2,
 * own_weight_v1`, the new client's capabilities); Red pre-picks Blue then
 * Gold; Blue declines, Gold timekeeps. Every call is made raw through the
 * bot's own PostgREST client (`rpcRaw`), so the oracle sees the server's
 * exact HINT or `code`, never a wrapper's mapping.
 *
 * Oracle rule (plan 7.5): no oracle proves a step with the row the acting
 * bot itself wrote. Proof is a server-computed effect read as postgres (the
 * queue the tick seeded from the picks, the advance after a decline, the
 * readies a re-weigh cleared, the counts), or the state document as ANOTHER
 * actor reads it, or the server's typed refusal. A bot's own success reply is
 * recorded as `bot:` (a precondition), never as proof.
 *
 * Not covered in this first version (listed in SLICE-H.md): standby and
 * "Not now", swap, extend and cancel of the search (they need the find
 * decision's deadline), a successful seat release, remove from the queue,
 * update_required, the two-athlete own-weight start and flag lapse (TS-19
 * to TS-25), admin reads.
 */
export const V2_CAPS = ["timekeeper_v1", "timekeeper_v2", "own_weight_v1"] as const;

const stub = TKS_STUBS.find((s) => s.id === "TS-00")!;

interface Raw {
  data: unknown;
  /** The refusal: a raised error's HINT, or a payload's `code` when `ok` is false. Null on success. */
  code: string | null;
  sqlstate: string | null;
}

async function rpcRaw(ctx: ScenarioCtx, actor: string, client: Client, name: string, args: Record<string, unknown>): Promise<Raw> {
  return ctx.trace.rpc(actor, `raw:${name}`, args, async () => {
    const { data, error } = await (client as unknown as { rpc: (n: string, a: unknown) => Promise<{ data: unknown; error: { hint?: string | null; code?: string | null; message?: string } | null }> }).rpc(name, args);
    if (error) return { data: null, code: error.hint || error.message || "error", sqlstate: error.code ?? null, ok: false };
    const row = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
    if (row && row.ok === false) return { data, code: typeof row.code === "string" ? row.code : "not_ok", sqlstate: null, ok: false };
    return { data, code: null, sqlstate: null, ok: true };
  });
}

interface QueueRow {
  position: number;
  invitee_id: string;
  status: string;
  source: string;
  has_request: boolean;
  request_id: string | null;
}

const queueOf = (matchId: string) =>
  queryJson<QueueRow>(
    `select position, invitee_id, status, source, request_id is not null as has_request, request_id
       from public.match_timekeeper_queue where match_id = ${lit(matchId)} order by position`,
  );

const shape = (rows: QueueRow[], name: (id: string) => string) => rows.map((r) => `${r.position}:${name(r.invitee_id)}:${r.status}:${r.source}`);

const scenario: Scenario = {
  id: "TS-00",
  tier: "tks",
  title: `${stub.covers}: bots only, raw PostgREST calls, database oracles`,
  needs: stub.needs,
  simRoles: [],
  async run(ctx) {
    const note = (what: string, payload: unknown) => ctx.trace.note("harness", what, payload);
    await ctx.step("reset fixtures (ratings, weights 170, open matches)", async () => note("reset", await resetFixtures(ctx.ids, {})));
    const goldId = await ctx.step("the fourth account exists (Demo Gold)", () => ensureFourthAccount(ctx.cfg, ctx.password));
    ctx.fourthId = goldId;
    const ids = { blue: ctx.ids.blue, red: ctx.ids.red, green: ctx.ids.green, gold: goldId };
    const name = (id: string) => (Object.entries(ids).find(([, v]) => v === id)?.[0] ?? id.slice(0, 8));

    const made: { close(): Promise<void> }[] = [];
    const v2 = async (key: "blue" | "red" | "green" | "gold") => {
      const b = new MobileOpponent(ctx.cfg, ctx.identity(key), ctx.trace, ctx.password, { capabilities: [...V2_CAPS] });
      made.push(b);
      await b.signIn();
      await b.ready();
      return b;
    };
    try {
      await withAthleteColumns(
        [ids.blue, goldId],
        CONSENT_COLUMNS,
        () =>
          withFriendships(
            [ids.blue, ids.red, ids.green, goldId],
            async () => {
              const red = await v2("red");
              const green = await v2("green");
              const blueBot = await v2("blue");
              const goldBot = await v2("gold");
              const gold = new TimekeeperBot(ctx.cfg, goldBot, ctx.trace);
              made.push(gold);
              await gold.listen();
              const blueTk = new TimekeeperBot(ctx.cfg, blueBot, ctx.trace);
              made.push(blueTk);
              await blueTk.listen();
              await protocol(ctx, { red, green, blue: blueTk, gold }, ids, name);
            },
            note,
          ),
        { ai_processing_consent_at: null, ai_processing_consent_version: null },
        undefined,
        note,
      );
    } finally {
      for (const m of made.reverse()) await m.close().catch(() => undefined);
    }
  },
};
export default scenario;

async function protocol(
  ctx: ScenarioCtx,
  b: { red: MobileOpponent; green: MobileOpponent; blue: TimekeeperBot; gold: TimekeeperBot },
  ids: { blue: string; red: string; green: string; gold: string },
  name: (id: string) => string,
): Promise<void> {
  const { red, green } = b;
  const note = (what: string, payload: unknown) => ctx.trace.note("harness", what, payload);

  // --- the challenge, the stamps, the pre-pick list and the picks -------------------------------
  await ctx.step("Red and Green go live", async () => {
    await green.goLive();
    await red.goLive();
  });
  const challengeId = await ctx.step("Red challenges Green", () => red.challenge(ids.green));
  await ctx.step("Green receives it", () => green.waitForIncoming(T.prompt, ids.red));
  const stamped = (await queryJson<Record<string, boolean>>(
    `select challenger_tk2_capable, challenger_ow_capable from public.challenges where id = ${lit(challengeId)}`,
  ))[0];
  ctx.eq("db:challenger-stamped-v2-and-own-weight", { challenger_tk2_capable: true, challenger_ow_capable: true }, stamped ?? null, "the stamp triggers read Red's header (A-3)");

  const cands = await rpcRaw(ctx, "bot:red", red.client, "get_challenge_timekeeper_candidates", { p_challenge_id: challengeId });
  const listed = new Set<string>();
  for (const k of ["recent", "here_now", "friends"]) {
    for (const c of ((cands.data as Record<string, { athlete_id: string }[]> | null)?.[k] ?? [])) listed.add(c.athlete_id);
  }
  ctx.eq("server:pre-pick-list-holds-the-friends-not-the-athletes", { blue: true, gold: true, red: false, green: false }, {
    blue: listed.has(ids.blue),
    gold: listed.has(ids.gold),
    red: listed.has(ids.red),
    green: listed.has(ids.green),
  });
  const noElo = JSON.stringify(cands.data ?? {}).includes("current_elo");
  ctx.eq("server:candidate-cards-carry-no-rating", false, noElo, "X-02");
  const byGreen = await rpcRaw(ctx, "bot:green", green.client, "set_challenge_timekeeper_picks", { p_challenge_id: challengeId, p_invitee_ids: [ids.blue] });
  ctx.eq("server:only-the-challenger-picks", "not_participant", byGreen.code);
  const bad = await rpcRaw(ctx, "bot:red", red.client, "set_challenge_timekeeper_picks", { p_challenge_id: challengeId, p_invitee_ids: [ids.green] });
  ctx.eq("server:a-side-of-the-challenge-is-no-pick", "invalid_pick", bad.code);
  const picks = await rpcRaw(ctx, "bot:red", red.client, "set_challenge_timekeeper_picks", { p_challenge_id: challengeId, p_invitee_ids: [ids.blue, ids.gold] });
  ctx.eq("bot:picks-set", null, picks.code);

  // --- the match: timekeeper mode from the v2 stamps ---------------------------------------------
  const matchId = await ctx.step("Green accepts (timekeeper_role on for the match's creation only)", () =>
    withFlags(tkCreationFlags(false), () => green.accept(challengeId), note),
  );
  const both = (await queryJson<Record<string, boolean>>(
    `select challenger_tk2_capable, opponent_tk2_capable, challenger_ow_capable, opponent_ow_capable from public.challenges where id = ${lit(challengeId)}`,
  ))[0];
  ctx.eq("db:both-sides-stamped", { challenger_tk2_capable: true, opponent_tk2_capable: true, challenger_ow_capable: true, opponent_ow_capable: true }, both ?? null);
  const created = await tkDb.match(matchId);
  ctx.eq("db:timekeeper-mode-match", { requires_timekeeper: true, status: "pending", timekeeper_id: null }, {
    requires_timekeeper: created?.requires_timekeeper,
    status: created?.status,
    timekeeper_id: created?.timekeeper_id,
  });

  // --- the tick seeds the queue from the picks (PM-TKS-30) ---------------------------------------
  const tick = await rpcRaw(ctx, "bot:red", red.client, "tick_timekeeper_match", { p_match_id: matchId });
  note("tick_applied", tick.data);
  const seeded = await pollUntil("the seeded queue", async () => {
    const q = await queueOf(matchId);
    return q.length >= 2 ? q : undefined;
  }, { timeoutMs: T.db }).catch(() => queueOf(matchId));
  ctx.eq("db:tick-seeded-the-queue-from-the-picks", ["1:blue:asking:prepick", "2:gold:queued:prepick"], shape(seeded, name));
  ctx.eq("db:the-ask-has-a-request", true, seeded[0]?.has_request ?? false);
  const again = await rpcRaw(ctx, "bot:green", green.client, "tick_timekeeper_match", { p_match_id: matchId });
  note("second_tick", again.data);
  ctx.eq("db:a-second-tick-changes-nothing", shape(seeded, name), shape(await queueOf(matchId), name));

  // --- the asked person: the request read, opened, the search, then a decline that advances ---------
  const blueReq = seeded[0]?.request_id;
  if (!blueReq) throw new HarnessError("no request for Blue's ask");
  const req = await rpcRaw(ctx, "bot:blue", b.blue.client, "get_timekeeper_request", { p_request_id: blueReq });
  const reqRow = (req.data ?? {}) as Record<string, unknown>;
  ctx.eq("server:request-carries-the-new-keys", { opened_at: null, queue_position: 1, has_server_now: true, has_consent_current: true, no_weight: true }, {
    opened_at: reqRow.opened_at ?? null,
    queue_position: reqRow.queue_position ?? null,
    has_server_now: typeof reqRow.server_now === "string",
    has_consent_current: typeof reqRow.consent_current === "boolean",
    no_weight: !/weight|current_elo/.test(JSON.stringify(reqRow)),
  });
  await rpcRaw(ctx, "bot:blue", b.blue.client, "mark_timekeeper_request_opened", { p_request_id: blueReq });
  const redView = await rpcRaw(ctx, "bot:red", red.client, "get_timekeeper_match_state", { p_match_id: matchId });
  const redQueue = ((redView.data as { queue?: { athlete_id: string; opened_at: string | null }[] } | null)?.queue ?? []);
  ctx.eq("server:red-sees-blue-opened-the-ask", true, !!redQueue.find((q) => q.athlete_id === ids.blue)?.opened_at, "SEEN on the athletes' finder (B-13)");

  const short = await rpcRaw(ctx, "bot:red", red.client, "search_timekeeper_candidates", { p_match_id: matchId, p_query: "Go" });
  ctx.eq("server:search-needs-3-letters", "query_too_short", short.code);
  const found = await rpcRaw(ctx, "bot:red", red.client, "search_timekeeper_candidates", { p_match_id: matchId, p_query: "Demo Gold" });
  const results = ((found.data as { results?: { athlete_id: string }[] } | null)?.results ?? []).map((r) => r.athlete_id);
  ctx.eq("server:search-finds-gold", true, results.includes(ids.gold));

  const competitor = await rpcRaw(ctx, "bot:red", red.client, "add_timekeeper_to_queue", { p_match_id: matchId, p_invitee_id: ids.green });
  ctx.eq("server:a-competitor-is-never-queued", "timekeeper_is_competitor", competitor.code);
  const dup = await rpcRaw(ctx, "bot:green", green.client, "add_timekeeper_to_queue", { p_match_id: matchId, p_invitee_id: ids.gold });
  ctx.eq("server:a-live-entry-is-not-queued-twice", "already_queued", dup.code);

  const declined = await rpcRaw(ctx, "bot:blue", b.blue.client, "respond_timekeeper_request", { p_request_id: blueReq, p_accept: false });
  ctx.eq("bot:blue-declined", null, declined.code);
  const advanced = await pollUntil("the advance to Gold", async () => {
    const q = await queueOf(matchId);
    return q.find((r) => r.invitee_id === ids.gold)?.status === "asking" ? q : undefined;
  }, { timeoutMs: T.db }).catch(() => queueOf(matchId));
  ctx.eq("db:decline-advances-to-the-next-name", ["1:blue:declined:prepick", "2:gold:asking:prepick"], shape(advanced, name));
  const declinedPush = await queryJson<{ n: number }>(
    `select count(*)::int as n from public.social_notifications where match_id = ${lit(matchId)} and kind = 'timekeeper_declined'`,
  );
  ctx.eq("db:no-declined-push-while-the-queue-has-a-name", 0, declinedPush[0]?.n ?? -1, "PM-TKS-20");
  const reask = await rpcRaw(ctx, "bot:red", red.client, "add_timekeeper_to_queue", { p_match_id: matchId, p_invitee_id: ids.blue });
  ctx.eq("server:a-decline-is-not-asked-again", "already_asked", reask.code);

  // --- Gold accepts and is seated --------------------------------------------------------------
  const goldReq = advanced.find((r) => r.invitee_id === ids.gold)?.request_id;
  if (!goldReq) throw new HarnessError("no request for Gold's ask");
  const side: TimekeeperSide = await ctx.step("Gold accepts (consent first) and is seated", () => b.gold.acceptAndSeat(goldReq, [ids.red, ids.green]));
  const seatedRow = await tkDb.waitMatch(matchId, "seated", (m) => m.timekeeper_id === ids.gold, T.db).catch(() => tkDb.match(matchId));
  ctx.eq("db:gold-seated", ids.gold, seatedRow?.timekeeper_id ?? null);
  ctx.eq("db:queue-shows-the-seat", "seated", (await queueOf(matchId)).find((r) => r.invitee_id === ids.gold)?.status ?? null);

  // B-19: the timekeeper's document carries no weight, no edits left, no flag detail, no queue.
  const tkView = await rpcRaw(ctx, "bot:gold", b.gold.client, "get_timekeeper_match_state", { p_match_id: matchId });
  const tv = (tkView.data ?? {}) as Record<string, unknown>;
  ctx.eq("server:timekeeper-document-hides-weights", { weights: false, under_profile_lbs: false, my_ready_edits_left: false, flag_keys: ["status"], queue: null, find: null }, {
    weights: "weights" in tv,
    under_profile_lbs: "under_profile_lbs" in tv,
    my_ready_edits_left: "my_ready_edits_left" in tv,
    flag_keys: Object.keys((tv.flag as object) ?? {}).sort(),
    queue: tv.queue ?? null,
    find: tv.find ?? null,
  });

  // The heartbeat: Gold's camera ready shows on the athletes' seat.
  await rpcRaw(ctx, "bot:gold", b.gold.client, "touch_match_timekeeper", { p_match_id: matchId, p_camera_ready: true, p_backgrounded: false });
  const seatSeen = await pollUntil("Red sees the seat READY", async () => {
    const s = await rpcRaw(ctx, "bot:red", red.client, "get_timekeeper_match_state", { p_match_id: matchId });
    const st = (s.data as { seat?: { state?: string } } | null)?.seat?.state;
    return st === "ready" ? st : undefined;
  }, { timeoutMs: T.db }).catch(() => "not ready");
  ctx.eq("server:red-sees-the-seat-ready", "ready", seatSeen);

  // --- weights: the flag, the answer with the weight seen, the decision ----------------------------
  const weightsOf = async (client: Client, actor: string) =>
    ((await rpcRaw(ctx, actor, client, "get_timekeeper_match_state", { p_match_id: matchId })).data as { weights?: { athlete_id: string; weight: number | null }[] } | null)?.weights ?? [];
  const wRed0 = (await weightsOf(red.client, "bot:red")).find((w) => w.athlete_id === ids.red)?.weight ?? null;
  const wGreen0 = (await weightsOf(red.client, "bot:red")).find((w) => w.athlete_id === ids.green)?.weight ?? null;
  note("rated_weights", { red: wRed0, green: wGreen0 });
  const flag = await rpcRaw(ctx, "bot:green", green.client, "flag_opponent_weight", { p_match_id: matchId });
  ctx.eq("bot:green-flagged", null, flag.code);
  const redSeesFlag = (await rpcRaw(ctx, "bot:red", red.client, "get_timekeeper_match_state", { p_match_id: matchId })).data as { flag?: { status: string; subject_id: string | null }; start_blockers?: string[] } | null;
  ctx.eq("server:red-sees-the-open-flag-on-red", { status: "open", subject: "red", holdsStart: true }, {
    status: redSeesFlag?.flag?.status ?? null,
    subject: redSeesFlag?.flag?.subject_id ? name(redSeesFlag.flag.subject_id) : null,
    holdsStart: (redSeesFlag?.start_blockers ?? []).includes("weight_flagged"),
  });
  const second = await rpcRaw(ctx, "bot:red", red.client, "flag_opponent_weight", { p_match_id: matchId });
  ctx.eq("server:one-flag-at-a-time", "flag_in_progress", second.code);
  const noSeen = await rpcRaw(ctx, "bot:red", red.client, "answer_weight_flag", { p_match_id: matchId, p_new_weight: null });
  ctx.eq("server:an-answer-needs-the-weight-seen", "weight_seen_required", noSeen.code, "Revision 4, PM-TKS-56 (the shared answerWeightFlag wrapper does not send it yet: SLICE-H finding)");
  const answered = await rpcRaw(ctx, "bot:red", red.client, "answer_weight_flag", { p_match_id: matchId, p_new_weight: null, p_opponent_weight_seen: wGreen0 });
  ctx.eq("bot:red-kept-its-weight", null, answered.code);
  const greenSees = (await rpcRaw(ctx, "bot:green", green.client, "get_timekeeper_match_state", { p_match_id: matchId })).data as { flag?: { status: string; answer: string | null } } | null;
  ctx.eq("server:green-sees-the-answer", { status: "answered", answer: "kept" }, { status: greenSees?.flag?.status ?? null, answer: greenSees?.flag?.answer ?? null });
  await rpcRaw(ctx, "bot:green", green.client, "decide_weight_flag", { p_match_id: matchId, p_decision: "continue" });
  const flagRow = (await queryJson<{ status: string; outcome: string | null }>(`select status, outcome from public.match_weight_flags where match_id = ${lit(matchId)}`))[0];
  ctx.eq("db:flag-closed-continued", { status: "closed", outcome: "continued" }, flagRow ?? null);

  // --- readies with the weight seen; a re-weigh clears both and a stale ready is refused ----------
  const own = await rpcRaw(ctx, "bot:red", red.client, "check_opponent_weight", { p_match_id: matchId, p_verdict: "confirmed", p_weight_seen: wGreen0 });
  ctx.eq("server:no-opponent-check-under-own-weight-rules", "own_weight_rules", own.code);
  const readyNoSeen = await rpcRaw(ctx, "bot:red", red.client, "mark_match_ready", { p_match_id: matchId, p_confirm_opponent_weight: false });
  ctx.eq("server:ready-needs-the-weight-seen", "weight_seen_required", readyNoSeen.code);
  await rpcRaw(ctx, "bot:red", red.client, "mark_match_ready", { p_match_id: matchId, p_confirm_opponent_weight: false, p_opponent_weight_seen: wGreen0 });
  await rpcRaw(ctx, "bot:green", green.client, "mark_match_ready", { p_match_id: matchId, p_confirm_opponent_weight: false, p_opponent_weight_seen: wRed0 });
  const readyForTk = ((await rpcRaw(ctx, "bot:gold", b.gold.client, "get_timekeeper_match_state", { p_match_id: matchId })).data as { ready?: { athlete_id: string }[] } | null)?.ready ?? [];
  ctx.eq("server:timekeeper-sees-both-ready", ["green", "red"], readyForTk.map((r) => name(r.athlete_id)).sort());
  const reweigh = await rpcRaw(ctx, "bot:red", red.client, "reweigh_for_match", { p_match_id: matchId, p_weight: 171 });
  ctx.eq("bot:red-reweighed", null, reweigh.code);
  ctx.eq("db:a-reweigh-clears-both-readies", [], await tkDb.ready(matchId));
  const stale = await rpcRaw(ctx, "bot:green", green.client, "mark_match_ready", { p_match_id: matchId, p_confirm_opponent_weight: false, p_opponent_weight_seen: wRed0 });
  ctx.eq("server:a-stale-ready-is-refused", "weight_changed", stale.code, "D-12");
  ctx.eq("db:the-stale-ready-wrote-nothing", [], await tkDb.ready(matchId));
  const trace = await queryJson<{ source: string; after_ready: boolean }>(
    `select source, after_ready from public.match_weight_trace where match_id = ${lit(matchId)} and athlete_id = ${lit(ids.red)} order by created_at`,
  );
  ctx.eq("db:the-reweigh-is-traced-after-ready", true, trace.some((t) => t.source === "reweigh" && t.after_ready), JSON.stringify(trace));
  await rpcRaw(ctx, "bot:green", green.client, "mark_match_ready", { p_match_id: matchId, p_confirm_opponent_weight: false, p_opponent_weight_seen: 171 });
  await rpcRaw(ctx, "bot:red", red.client, "mark_match_ready", { p_match_id: matchId, p_confirm_opponent_weight: false, p_opponent_weight_seen: wGreen0 });
  const blockers = ((await rpcRaw(ctx, "bot:gold", b.gold.client, "get_timekeeper_match_state", { p_match_id: matchId })).data as { start_blockers?: string[] } | null)?.start_blockers ?? ["unread"];
  ctx.eq("server:nothing-blocks-the-start", [], blockers);

  // --- start, pause at the tap, resume, end, record ------------------------------------------------
  const started = await ctx.step("Gold starts the match", () => side.startMatch());
  ctx.eq("bot:gold-started", true, started.ok, started.ok ? undefined : started.error.code);
  const live = await tkDb.match(matchId);
  ctx.eq("db:in-progress", "in_progress", live?.status ?? null);
  await pace(2_000);
  const tap = new Date(Date.now() - 1_000).toISOString();
  await rpcRaw(ctx, "bot:gold", b.gold.client, "pause_match_at", { p_match_id: matchId, p_tapped_at: tap });
  const paused = await tkDb.waitMatch(matchId, "paused", (m) => !!m.paused_at, T.db).catch(() => tkDb.match(matchId));
  const drift = paused?.paused_at ? Math.abs(Date.parse(paused.paused_at) - Date.parse(tap)) : null;
  ctx.eq("db:pause-takes-the-tap-time", true, drift !== null && drift < 1_500, `paused_at ${paused?.paused_at} vs tap ${tap}`);
  const twice = await rpcRaw(ctx, "bot:gold", b.gold.client, "pause_match_at", { p_match_id: matchId, p_tapped_at: new Date().toISOString() });
  ctx.eq("server:already-paused", "already_paused", twice.code);
  await ctx.step("Gold resumes", () => side.resume());
  const resumed = await tkDb.waitMatch(matchId, "resumed", (m) => !m.paused_at, T.db).catch(() => tkDb.match(matchId));
  ctx.eq("db:resumed", null, resumed ? resumed.paused_at : "no row");
  const late = await rpcRaw(ctx, "bot:gold", b.gold.client, "pause_match_at", { p_match_id: matchId, p_tapped_at: new Date(Date.now() - 120_000).toISOString() });
  ctx.eq("server:a-tap-before-the-resume-is-too-late", "pause_too_late", late.code);
  // The match clock runs only after the countdown and outside pauses: end it once it shows at least 3 s,
  // so the 0:01 finish of the edit below is inside the match (run 140: ended at clock 0, invalid_finish_time).
  await ctx.step("the match clock has run 3 s (database clock)", () =>
    pollUntil("the clock at 3 s", async () => {
      const r = (await queryJson<{ clock: number | null }>(
        `select extract(epoch from clock_timestamp() - started_at)::float8 - public._match_countdown_seconds() - coalesce(total_paused_duration, 0) as clock from public.matches where id = ${lit(matchId)}`,
      ))[0];
      return r?.clock != null && r.clock >= 3 ? r.clock : undefined;
    }, { timeoutMs: 30_000 }),
  );
  const end = await ctx.step("Gold ends the clock", () => side.endClock());
  note("ended", end);
  const rec = await ctx.step("Gold records a draw", () => side.record({ result: "draw" }));
  ctx.eq("bot:gold-recorded", { ok: true }, rec);
  const done = await tkDb.waitMatch(matchId, "completed", (m) => m.status === "completed", T.db).catch(() => tkDb.match(matchId));
  ctx.eq("db:completed-draw", { status: "completed", result: "draw" }, { status: done?.status ?? null, result: done?.result ?? null });
  ctx.eq("db:no-athlete-confirmation", [], (await db.confirmations(matchId)).map((c) => c.athlete_id), "D-8");

  // --- after the record: the stats, the edit, the seat release refusal ---------------------------
  const stats = await rpcRaw(ctx, "bot:gold", b.gold.client, "get_my_timekeeping_stats", {});
  const counted = (await queryJson<{ n: number }>(
    `select count(*)::int as n from public.matches where timekeeper_id = ${lit(ids.gold)} and requires_timekeeper and status = 'completed'`,
  ))[0]?.n;
  ctx.eq("server:timed-matches-is-the-completed-count", counted ?? -1, (stats.data as { timed_matches?: number } | null)?.timed_matches ?? null, "B-46");
  const badReason = await rpcRaw(ctx, "bot:gold", b.gold.client, "release_timekeeper_seat", { p_match_id: matchId, p_reason: "bored" });
  ctx.eq("server:release-takes-two-reasons-only", "invalid_arguments", badReason.code);
  const edit = await ctx.step("Gold corrects the result inside the window", () => side.edit({ result: "submission", winnerId: ids.red, submissionCode: "armbar", finishTimeSeconds: 1 }, 0));
  ctx.eq("bot:edit-ok", true, edit.ok, edit.ok ? undefined : `${edit.error.code} ${edit.error.message}`);
  const edited = await tkDb.match(matchId);
  ctx.eq("db:edited-once-completed-at-unchanged", { result_edit_count: 1, completed_at: done?.completed_at ?? null }, {
    result_edit_count: edited?.result_edit_count ?? null,
    completed_at: edited?.completed_at ?? null,
  });
  await ctx.step("Red and Green go offline", async () => {
    await red.goOffline();
    await green.goOffline();
  });
}
