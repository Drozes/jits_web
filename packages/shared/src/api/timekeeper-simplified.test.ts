/**
 * Timekeeper mode, simplified (CONTRACT.md part 2 section 2, frozen
 * 2026-12-05): the new state shape, the new wrappers with the contract's
 * argument names, and one DomainError code per typed refusal of part 1.
 */
import { describe, it, expect, vi } from "vitest";
import { domainErrorFromHint, mapPostgrestError } from "./errors";
import {
  addTimekeeperToQueue,
  adminListRepeatFlaggers,
  answerWeightFlag,
  cancelTimekeeperSearch,
  declineTimekeeperStandby,
  decideWeightFlag,
  extendTimekeeperSearch,
  flagOpponentWeight,
  fullTimekeeperState,
  getChallengeTimekeeperCandidates,
  getChallengeTimekeeperPicks,
  getMyTimekeeperStandby,
  getMyTimekeeping,
  getMyTimekeepingMatch,
  getMyTimekeepingStats,
  getTimekeeperCandidateSections,
  getTimekeeperMatchState,
  mapTimekeeperError,
  markReady,
  markTimekeeperRequestOpened,
  parseTimekeeperMatchState,
  pauseMatchAt,
  releaseTimekeeperSeat,
  removeFromTimekeeperQueue,
  reweighOwnWeight,
  searchTimekeeperCandidates,
  setChallengeTimekeeperPicks,
  swapMatchTimekeeper,
  tickTimekeeperMatch,
  touchMatchTimekeeper,
} from "./timekeeper";

function rpcClient(result: { data?: unknown; error?: unknown }) {
  const rpc = vi.fn(() => Promise.resolve({ data: result.data ?? null, error: result.error ?? null }));
  return { client: { rpc } as never, rpc };
}
const raised = (hint: string, code = "P0001") => ({ code, hint, message: `raised ${hint}`, details: "" });

/** An athlete's state in a timekeeper-mode match, every key of part 1 3.1. */
const ATHLETE_STATE = {
  ok: true,
  mode: "timekeeper",
  viewer_role: "challenger",
  status: "pending",
  server_now: "2026-12-05T10:00:00Z",
  ready: [{ athlete_id: "a", ready_at: "2026-12-05T09:59:00Z" }],
  weights: [
    { athlete_id: "a", weight: 172.5 },
    { athlete_id: "b", weight: 171.38 },
  ],
  weight_updates: [{ athlete_id: "b", at: "2026-12-05T09:58:00Z", source: "reweigh" }],
  under_profile_lbs: 8,
  my_ready_edits_left: 2,
  flag: {
    status: "answered",
    flagger_id: "a",
    subject_id: "b",
    opened_at: "O",
    answer_by: null,
    answered_at: "A",
    answer: "reweighed",
    decide_by: "D",
    before: 171.4,
    after: 173,
    my_flag_used: true,
    cancel_allowed: false,
  },
  queue: [
    {
      entry_id: 7,
      position: 1,
      athlete_id: "c",
      display_name: "Jo Cruz",
      avatar_url: null,
      status: "asking",
      source: "prepick",
      added_by: "a",
      request_id: "q1",
      asked_at: "S",
      opened_at: null,
      expires_at: "E",
      standby_until: null,
      timed_for_challenger_count: 4,
      timed_for_opponent_count: 0,
      friend_of: "challenger",
      same_gym: true,
      picked_by: "challenger",
      closed_at: null,
      seat_end_reason: null,
    },
    {
      entry_id: 8,
      position: 2,
      athlete_id: "d",
      display_name: "Sam Lee",
      status: "declined",
      source: "manual",
      added_by: "b",
      closed_at: "2026-12-05T09:57:00Z",
      seat_end_reason: null,
    },
  ],
  seat: null,
  standby: null,
  swap_available: true,
  find: { deadline_at: "F", extension_used: false, decision_deadline_at: null },
  start_blockers: ["timekeeper_required", "athletes_not_ready"],
  timeout_at: null,
  no_contest_at: null,
  review_pending: false,
  edit_open: false,
  edit_closes_at: null,
  dispute_closes_at: null,
  countdown_seconds: null,
};

describe("the new state (part 1 3.1)", () => {
  it("shapes every new key", () => {
    const s = parseTimekeeperMatchState(ATHLETE_STATE, 123);
    expect(s).toMatchObject({
      mode: "timekeeper",
      viewerRole: "challenger",
      status: "pending",
      serverNow: "2026-12-05T10:00:00Z",
      readAt: 123,
      weights: [
        { athleteId: "a", weight: 172.5 },
        // Two decimals, as the ready must send it (PM-TKS-38).
        { athleteId: "b", weight: 171.38 },
      ],
      weightUpdates: [{ athleteId: "b", at: "2026-12-05T09:58:00Z", source: "reweigh" }],
      underProfileLbs: 8,
      myReadyEditsLeft: 2,
      flag: {
        status: "answered",
        flaggerId: "a",
        subjectId: "b",
        answer: "reweighed",
        decideBy: "D",
        before: 171.4,
        after: 173,
        myFlagUsed: true,
        cancelAllowed: false,
        outcome: null,
      },
      swapAvailable: true,
      find: { deadlineAt: "F", extensionUsed: false, decisionDeadlineAt: null },
      startBlockers: ["timekeeper_required", "athletes_not_ready"],
      countdownSeconds: null,
    });
    expect(s?.queue?.[0]).toEqual({
      entryId: 7,
      position: 1,
      athleteId: "c",
      displayName: "Jo Cruz",
      avatarUrl: null,
      status: "asking",
      source: "prepick",
      addedBy: "a",
      requestId: "q1",
      askedAt: "S",
      openedAt: null,
      expiresAt: "E",
      standbyUntil: null,
      timedForChallengerCount: 4,
      timedForOpponentCount: 0,
      friendOf: "challenger",
      sameGym: true,
      pickedBy: "challenger",
      closedAt: null,
      seatEndReason: null,
    });
  });

  it("derives the shipped fields from the new keys until the cleanup commit", () => {
    const s = parseTimekeeperMatchState(ATHLETE_STATE);
    expect(s?.openRequest).toEqual({ id: "q1", invitee: { id: "c", displayName: "Jo Cruz" }, requestedBy: "a", expiresAt: "E" });
    expect(s?.lastRequestOutcome).toEqual({ status: "declined", inviteeName: "Sam Lee", at: "2026-12-05T09:57:00Z" });
    expect(s?.athleteChecks).toEqual([]);
    expect(s?.timekeeperChecks).toEqual([]);
    expect(s?.presence).toBeNull();
    const away = parseTimekeeperMatchState({
      ...ATHLETE_STATE,
      seat: {
        timekeeper: { id: "c", display_name: "Jo Cruz", avatar_url: null },
        state: "away",
        seated_at: "T0",
        away_since: "T1",
        seat_fail_at: "T2",
        cant_film_since: null,
      },
    });
    expect(away?.seat).toEqual({
      timekeeper: { id: "c", displayName: "Jo Cruz", avatarUrl: null },
      state: "away",
      seatedAt: "T0",
      awaySince: "T1",
      seatFailAt: "T2",
      cantFilmSince: null,
    });
    expect([away?.presence, away?.offlineSince]).toEqual(["offline", "T1"]);
  });

  it("reads the timekeeper's document (no weights, flag status only) and a two-athlete one", () => {
    const tk = parseTimekeeperMatchState({ ok: true, mode: "timekeeper", viewer_role: "timekeeper", flag: { status: "open" }, ready: [] });
    expect(tk?.weights).toEqual([]);
    expect(tk?.flag).toMatchObject({ status: "open", flaggerId: null, before: null, myFlagUsed: false });
    const two = parseTimekeeperMatchState({ ok: true, mode: "two_athlete", status: "in_progress", countdown_seconds: 10 });
    expect([two?.mode, two?.countdownSeconds, two?.queue, two?.seat]).toEqual(["two_athlete", 10, null, null]);
  });

  it("reads the closing flag of a weight_dispute cancel (outcome)", () => {
    const s = parseTimekeeperMatchState({ ok: true, flag: { status: "closed", flagger_id: "a", subject_id: "b", outcome: "cancelled_no_answer" } });
    expect(s?.flag).toMatchObject({ status: "closed", outcome: "cancelled_no_answer" });
  });

  it("fullTimekeeperState fills a shipped-shape fixture with this build's empty values", () => {
    const shipped = {
      ready: [],
      athleteChecks: [],
      timekeeperChecks: [],
      openRequest: null,
      lastRequestOutcome: null,
      presence: null,
      offlineSince: null,
      noContestAt: null,
      reviewPending: false,
      timeoutAt: null,
      weights: [],
      editOpen: false,
      editClosesAt: null,
      startBlockers: [],
    };
    expect(fullTimekeeperState(shipped)).toMatchObject({
      mode: "timekeeper",
      flag: { status: "none", cancelAllowed: true },
      queue: null,
      seat: null,
      weightUpdates: [],
      countdownSeconds: null,
    });
  });

  it("getTimekeeperMatchState stays null for a legacy match", async () => {
    const legacy = await getTimekeeperMatchState(rpcClient({ data: { ok: false, code: "not_timekeeper_mode" } }).client, "M1");
    expect(legacy).toEqual({ ok: true, data: null });
  });
});

describe("face-off and weights (part 1 2.1)", () => {
  it("markReady sends the raw opponent weight and never the shipped boolean", async () => {
    const { client, rpc } = rpcClient({ data: ATHLETE_STATE });
    const r = await markReady(client, "M1", 171.38);
    expect(r.ok && r.data.mode).toBe("timekeeper");
    expect(rpc).toHaveBeenCalledWith("mark_match_ready", { p_match_id: "M1", p_opponent_weight_seen: 171.38 });
    await markReady(client, "M1", null);
    // A null weight seen is sent as no argument (the SQL default is NULL; the generated types have no null there).
    expect(rpc).toHaveBeenLastCalledWith("mark_match_ready", { p_match_id: "M1" });
  });

  it("the face-off writes call their RPCs and return the state", async () => {
    const { client, rpc } = rpcClient({ data: ATHLETE_STATE });
    expect((await reweighOwnWeight(client, "M1", 170.2)).ok).toBe(true);
    expect(rpc).toHaveBeenLastCalledWith("reweigh_for_match", { p_match_id: "M1", p_weight: 170.2 });
    expect((await flagOpponentWeight(client, "M1")).ok).toBe(true);
    expect(rpc).toHaveBeenLastCalledWith("flag_opponent_weight", { p_match_id: "M1" });
    expect((await answerWeightFlag(client, "M1", null, 171.44)).ok).toBe(true);
    // PM-TKS-56: the answer carries the flagger's raw rated weight as seen.
    expect(rpc).toHaveBeenLastCalledWith("answer_weight_flag", { p_match_id: "M1", p_opponent_weight_seen: 171.44 });
    expect((await answerWeightFlag(client, "M1", 168.5, null)).ok).toBe(true);
    expect(rpc).toHaveBeenLastCalledWith("answer_weight_flag", { p_match_id: "M1", p_new_weight: 168.5 });
    expect((await decideWeightFlag(client, "M1", "cancel")).ok).toBe(true);
    expect(rpc).toHaveBeenLastCalledWith("decide_weight_flag", { p_match_id: "M1", p_decision: "cancel" });
  });

  it("adminListRepeatFlaggers shapes the list", async () => {
    const { client, rpc } = rpcClient({
      data: [{ athlete_id: "a", display_name: "Mina Park", cancels: 2, last_cancel_at: "L", limited_until: "U" }],
    });
    expect(await adminListRepeatFlaggers(client)).toEqual({
      ok: true,
      data: [{ athleteId: "a", displayName: "Mina Park", cancels: 2, lastCancelAt: "L", limitedUntil: "U" }],
    });
    expect(rpc).toHaveBeenCalledWith("admin_list_repeat_flaggers", { p_days: 7 });
  });
});

describe("queue, picks and seat (part 1 2.3)", () => {
  it("each write calls its RPC with the contract's names", async () => {
    const { client, rpc } = rpcClient({ data: { ok: true, entry_id: 9, asked: true, deadline_at: "D", opened_at: "O" } });
    expect(await addTimekeeperToQueue(client, "M1", "c")).toEqual({ ok: true, data: { entryId: 9, asked: true } });
    expect(rpc).toHaveBeenLastCalledWith("add_timekeeper_to_queue", { p_match_id: "M1", p_invitee_id: "c" });
    expect(await removeFromTimekeeperQueue(client, "M1", "c")).toEqual({ ok: true, data: undefined });
    expect(rpc).toHaveBeenLastCalledWith("remove_from_timekeeper_queue", { p_match_id: "M1", p_invitee_id: "c" });
    expect(await markTimekeeperRequestOpened(client, "q1")).toEqual({ ok: true, data: { openedAt: "O" } });
    expect(rpc).toHaveBeenLastCalledWith("mark_timekeeper_request_opened", { p_request_id: "q1" });
    expect((await declineTimekeeperStandby(client, "M1")).ok).toBe(true);
    expect(rpc).toHaveBeenLastCalledWith("decline_timekeeper_standby", { p_match_id: "M1" });
    expect((await swapMatchTimekeeper(client, "M1")).ok).toBe(true);
    expect(rpc).toHaveBeenLastCalledWith("swap_match_timekeeper", { p_match_id: "M1" });
    expect(await extendTimekeeperSearch(client, "M1")).toEqual({ ok: true, data: { deadlineAt: "D" } });
    expect(rpc).toHaveBeenLastCalledWith("extend_timekeeper_search", { p_match_id: "M1" });
    expect((await cancelTimekeeperSearch(client, "M1")).ok).toBe(true);
    expect(rpc).toHaveBeenLastCalledWith("cancel_timekeeper_search", { p_match_id: "M1" });
  });

  it("setChallengeTimekeeperPicks returns the picks; invalid_pick names the athlete", async () => {
    const { client, rpc } = rpcClient({ data: { ok: true, picks: [{ position: 1, athlete_id: "c", display_name: "Jo Cruz" }] } });
    expect(await setChallengeTimekeeperPicks(client, "C1", ["c"])).toEqual({
      ok: true,
      data: [{ position: 1, athleteId: "c", displayName: "Jo Cruz" }],
    });
    expect(rpc).toHaveBeenCalledWith("set_challenge_timekeeper_picks", { p_challenge_id: "C1", p_invitee_ids: ["c"] });
    const bad = await setChallengeTimekeeperPicks(
      rpcClient({ data: { ok: false, code: "invalid_pick", athlete_id: "z" } }).client,
      "C1",
      ["z"],
    );
    expect(!bad.ok && [bad.error.code, bad.error.athleteId]).toEqual(["INVALID_PICK", "z"]);
  });

  it("getChallengeTimekeeperPicks reads the table through the named foreign key", async () => {
    const order = vi.fn(() => Promise.resolve({ data: [{ position: 2, invitee_id: "d", invitee: { display_name: "Sam Lee" } }], error: null }));
    const eq = vi.fn(() => ({ order }));
    const select = vi.fn(() => ({ eq }));
    const from = vi.fn(() => ({ select }));
    const r = await getChallengeTimekeeperPicks({ from } as never, "C1");
    expect(r).toEqual({ ok: true, data: [{ position: 2, athleteId: "d", displayName: "Sam Lee" }] });
    expect(from).toHaveBeenCalledWith("challenge_timekeeper_picks");
    expect(select).toHaveBeenCalledWith(
      "position, invitee_id, invitee:athletes!challenge_timekeeper_picks_invitee_id_fkey(display_name)",
    );
    expect(eq).toHaveBeenCalledWith("challenge_id", "C1");
  });

  it("releaseTimekeeperSeat reads the superset return; after the start it is REASON_NOT_ALLOWED", async () => {
    const { client, rpc } = rpcClient({ data: { ok: true, match_id: "M1", left: true, status: "pending", reason: "camera_denied" } });
    expect(await releaseTimekeeperSeat(client, "M1", "camera_denied")).toEqual({
      ok: true,
      data: { status: "pending", reason: "camera_denied" },
    });
    expect(rpc).toHaveBeenCalledWith("release_timekeeper_seat", { p_match_id: "M1", p_reason: "camera_denied" });
    const late = await releaseTimekeeperSeat(rpcClient({ error: raised("reason_not_allowed") }).client, "M1", "consent_refused");
    expect(!late.ok && late.error.code).toBe("REASON_NOT_ALLOWED");
  });

  it("getMyTimekeeperStandby is null or the standby entry", async () => {
    expect(await getMyTimekeeperStandby(rpcClient({ data: null }).client)).toEqual({ ok: true, data: null });
    const r = await getMyTimekeeperStandby(
      rpcClient({
        data: {
          match_id: "M1",
          athletes: [{ athlete_id: "a", display_name: "Mina Park" }],
          asked_by: { id: "a", display_name: "Mina Park" },
          seated: { id: "c", display_name: "Jo Cruz" },
          until: "U",
          server_now: "N",
        },
      }).client,
    );
    expect(r.ok && r.data).toMatchObject({ matchId: "M1", seated: { id: "c" }, until: "U", serverNow: "N" });
  });
});

describe("presence, pause, tick (part 1 2.4)", () => {
  it("touchMatchTimekeeper sends the camera and background only when given", async () => {
    const { client, rpc } = rpcClient({ data: { ok: true, seen_at: "T", seat_state: "not_ready" } });
    expect(await touchMatchTimekeeper(client, "M1", { cameraReady: false })).toEqual({
      ok: true,
      data: { seenAt: "T", seatState: "not_ready" },
    });
    expect(rpc).toHaveBeenLastCalledWith("touch_match_timekeeper", { p_match_id: "M1", p_camera_ready: false });
    await touchMatchTimekeeper(client, "M1", { backgrounded: true });
    expect(rpc).toHaveBeenLastCalledWith("touch_match_timekeeper", { p_match_id: "M1", p_backgrounded: true });
  });

  it("pauseMatchAt reads paused_at from the superset return", async () => {
    const { client, rpc } = rpcClient({ data: { ok: true, success: true, match_id: "M1", paused_at: "P" } });
    expect(await pauseMatchAt(client, "M1", "2026-12-05T10:00:00.000Z")).toEqual({ ok: true, data: { pausedAt: "P" } });
    expect(rpc).toHaveBeenCalledWith("pause_match_at", { p_match_id: "M1", p_tapped_at: "2026-12-05T10:00:00.000Z" });
  });

  it("tickTimekeeperMatch returns the applied steps; RATE_LIMITED is a code", async () => {
    expect(await tickTimekeeperMatch(rpcClient({ data: { ok: true, applied: ["request_lapse"] } }).client, "M1")).toEqual({
      ok: true,
      data: { applied: ["request_lapse"] },
    });
    const limited = await tickTimekeeperMatch(rpcClient({ data: { ok: false, code: "rate_limited" } }).client, "M1");
    expect(!limited.ok && limited.error.code).toBe("RATE_LIMITED");
  });
});

describe("candidates, search, own match, stats (part 1 2.5, 3.3, 3.5)", () => {
  const CARD = {
    athlete_id: "c",
    display_name: "Jo Cruz",
    avatar_url: null,
    is_live: true,
    distance_band: "on_the_mat",
    friend_of: "both",
    same_gym: false,
    timed_for_challenger_count: 4,
    timed_for_opponent_count: 1,
    picked_by: null,
    busy_as: null,
    queue_status: null,
    current_elo: 1500,
  };
  const CARD_OUT = {
    athleteId: "c",
    displayName: "Jo Cruz",
    // CARD has no profile_photo_url (a backend before 20261212100200): null.
    profilePhotoUrl: null,
    avatarUrl: null,
    isLive: true,
    distanceBand: "on_the_mat",
    friendOf: "both",
    sameGym: false,
    timedForChallengerCount: 4,
    timedForOpponentCount: 1,
    pickedBy: null,
    busyAs: null,
    queueStatus: null,
  };

  it("the three sections, for a match and for a pending challenge; no rating is read (X-02)", async () => {
    const data = { ok: true, recent: [CARD], here_now: [], friends: [] };
    const m = rpcClient({ data });
    expect(await getTimekeeperCandidateSections(m.client, "M1")).toEqual({ ok: true, data: { recent: [CARD_OUT], hereNow: [], friends: [] } });
    expect(m.rpc).toHaveBeenCalledWith("get_timekeeper_candidates", { p_match_id: "M1" });
    const c = rpcClient({ data });
    expect((await getChallengeTimekeeperCandidates(c.client, "C1")).ok).toBe(true);
    expect(c.rpc).toHaveBeenCalledWith("get_challenge_timekeeper_candidates", { p_challenge_id: "C1" });
    const closed = await getChallengeTimekeeperCandidates(rpcClient({ data: { ok: false, code: "challenge_not_pending" } }).client, "C1");
    expect(!closed.ok && closed.error.code).toBe("CHALLENGE_NOT_PENDING");
  });

  it("search returns the cards; a short query is QUERY_TOO_SHORT", async () => {
    const { client, rpc } = rpcClient({ data: { ok: true, results: [{ ...CARD, busy_as: "timekeeper" }] } });
    const r = await searchTimekeeperCandidates(client, "M1", "jo c");
    expect(r.ok && r.data[0].busyAs).toBe("timekeeper");
    expect(rpc).toHaveBeenCalledWith("search_timekeeper_candidates", { p_match_id: "M1", p_query: "jo c" });
    const short = await searchTimekeeperCandidates(rpcClient({ data: { ok: false, code: "query_too_short" } }).client, "M1", "jo");
    expect(!short.ok && short.error.code).toBe("QUERY_TOO_SHORT");
  });

  it("an ended seat without an in-flight match: the shipped read is null, the new read carries the reason", async () => {
    const data = {
      match_id: null,
      ended_seat: { match_id: "M1", reason: "away_prestart", ended_at: "E", athletes: [{ athlete_id: "a", display_name: "Mina Park" }] },
    };
    expect(await getMyTimekeepingMatch(rpcClient({ data }).client)).toEqual({ ok: true, data: null });
    expect(await getMyTimekeeping(rpcClient({ data }).client)).toEqual({
      ok: true,
      data: {
        match: null,
        endedSeat: { matchId: "M1", reason: "away_prestart", endedAt: "E", athletes: [{ athleteId: "a", displayName: "Mina Park" }] },
      },
    });
    expect(await getMyTimekeeping(rpcClient({ data: null }).client)).toEqual({ ok: true, data: { match: null, endedSeat: null } });
  });

  it("getMyTimekeepingStats", async () => {
    const { client, rpc } = rpcClient({ data: { timed_matches: 3 } });
    expect(await getMyTimekeepingStats(client)).toEqual({ ok: true, data: { timedMatches: 3 } });
    expect(rpc).toHaveBeenCalledWith("get_my_timekeeping_stats");
  });
});

describe("one DomainError code per typed refusal (part 2 2.4)", () => {
  const CODES: [string, string][] = [
    ["weight_seen_required", "WEIGHT_SEEN_REQUIRED"],
    ["match_started", "MATCH_STARTED"],
    ["weight_edit_limit", "WEIGHT_EDIT_LIMIT"],
    ["own_weight_rules", "OWN_WEIGHT_RULES"],
    ["flag_used", "FLAG_USED"],
    ["flag_in_progress", "FLAG_IN_PROGRESS"],
    ["flag_not_open", "FLAG_NOT_OPEN"],
    ["flag_answer_lapsed", "FLAG_ANSWER_LAPSED"],
    ["flag_not_answered", "FLAG_NOT_ANSWERED"],
    ["flag_cancel_limited", "FLAG_CANCEL_LIMITED"],
    ["invalid_arguments", "INVALID_ARGUMENTS"],
    ["already_queued", "ALREADY_QUEUED"],
    ["already_asked", "ALREADY_ASKED"],
    ["queue_full", "QUEUE_FULL"],
    ["queue_adder_limit", "QUEUE_ADDER_LIMIT"],
    ["not_found", "NOT_FOUND"],
    ["not_yours", "NOT_YOURS"],
    ["not_removable", "NOT_REMOVABLE"],
    ["challenge_not_pending", "CHALLENGE_NOT_PENDING"],
    ["too_many_picks", "TOO_MANY_PICKS"],
    ["invalid_pick", "INVALID_PICK"],
    ["update_required", "UPDATE_REQUIRED"],
    ["not_standby", "NOT_STANDBY"],
    ["swap_used", "SWAP_USED"],
    ["not_in_decision", "NOT_IN_DECISION"],
    ["extension_used", "EXTENSION_USED"],
    ["reason_not_allowed", "REASON_NOT_ALLOWED"],
    ["already_paused", "ALREADY_PAUSED"],
    ["pause_too_late", "PAUSE_TOO_LATE"],
    ["rate_limited", "RATE_LIMITED"],
    ["query_too_short", "QUERY_TOO_SHORT"],
  ];

  it.each(CODES)("%s maps to %s, raised (any SQLSTATE) and returned", async (hint, code) => {
    expect(mapTimekeeperError(raised(hint) as never).code).toBe(code);
    expect(mapTimekeeperError(raised(hint, "22023") as never).code).toBe(code);
    const returned = await removeFromTimekeeperQueue(rpcClient({ data: { ok: false, code: hint } }).client, "M1", "c");
    expect(!returned.ok && returned.error.code).toBe(code);
  });

  it("no fallback message has an em dash or an exclamation mark", () => {
    for (const [hint] of CODES) {
      const { message } = mapTimekeeperError(raised(hint) as never);
      expect(message).not.toMatch(new RegExp(`[${String.fromCharCode(0x2014)}!]`));
    }
  });

  it("the two-athlete start's athletes_not_ready maps through the shared table; a legacy hint is unchanged", () => {
    expect(mapPostgrestError(raised("athletes_not_ready") as never).code).toBe("ATHLETES_NOT_READY");
    expect(domainErrorFromHint("weight_check_pending").code).toBe("WEIGHT_CHECK_PENDING");
    // `not_found` keeps its shipped shared mapping; only the timekeeper wrappers read NOT_FOUND.
    expect(domainErrorFromHint("not_found").code).toBe("UNKNOWN");
  });
});
