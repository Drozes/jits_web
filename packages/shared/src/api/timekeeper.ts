import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "../types/database";
import {
  domainErrorFromHint,
  mapPostgrestError,
  type DomainError,
  type DomainErrorCode,
} from "./errors";

type Client = SupabaseClient<Database>;

// ---------------------------------------------------------------------------
// HAND-WRITTEN RPC TYPES (timekeeper mode, simplified; CONTRACT.md part 1
// Revision 3, frozen 2026-12-05). The backend is built in parallel, so
// `types/database.ts` does not know these functions or their new arguments
// yet. When the orchestrator regenerates the types from a stack holding M1
// to M10b, delete this whole block, the `TksDatabase` cast and `tks()`, and
// call `supabase.rpc` directly: the generated types then carry the same
// names and arguments.
// ---------------------------------------------------------------------------

type TksFn<A, R = Json> = { Args: A; Returns: R };
type TksFunctions = {
  mark_match_ready: TksFn<{ p_match_id: string; p_confirm_opponent_weight?: boolean; p_opponent_weight_seen?: number | null }>;
  reweigh_for_match: TksFn<{ p_match_id: string; p_weight: number }>;
  flag_opponent_weight: TksFn<{ p_match_id: string }>;
  answer_weight_flag: TksFn<{ p_match_id: string; p_new_weight?: number | null; p_opponent_weight_seen?: number | null }>;
  decide_weight_flag: TksFn<{ p_match_id: string; p_decision: string }>;
  admin_list_repeat_flaggers: TksFn<{ p_days?: number }>;
  add_timekeeper_to_queue: TksFn<{ p_match_id: string; p_invitee_id: string }>;
  remove_from_timekeeper_queue: TksFn<{ p_match_id: string; p_invitee_id: string }>;
  set_challenge_timekeeper_picks: TksFn<{ p_challenge_id: string; p_invitee_ids: string[] }>;
  get_challenge_timekeeper_candidates: TksFn<{ p_challenge_id: string }>;
  mark_timekeeper_request_opened: TksFn<{ p_request_id: string }>;
  get_my_timekeeper_standby: TksFn<Record<string, never>>;
  decline_timekeeper_standby: TksFn<{ p_match_id: string }>;
  swap_match_timekeeper: TksFn<{ p_match_id: string }>;
  extend_timekeeper_search: TksFn<{ p_match_id: string }>;
  cancel_timekeeper_search: TksFn<{ p_match_id: string }>;
  release_timekeeper_seat: TksFn<{ p_match_id: string; p_reason: string }>;
  touch_match_timekeeper: TksFn<{ p_match_id: string; p_camera_ready?: boolean | null; p_backgrounded?: boolean }>;
  pause_match_at: TksFn<{ p_match_id: string; p_tapped_at: string }>;
  tick_timekeeper_match: TksFn<{ p_match_id: string }>;
  search_timekeeper_candidates: TksFn<{ p_match_id: string; p_query: string }>;
  get_my_timekeeping_stats: TksFn<Record<string, never>>;
};
type TksDatabase = Omit<Database, "public"> & {
  public: Omit<Database["public"], "Functions"> & {
    Functions: Omit<Database["public"]["Functions"], keyof TksFunctions> & TksFunctions;
  };
};
/** The client typed with the hand-written functions above (delete with the block). */
const tks = (supabase: Client) => supabase as unknown as SupabaseClient<TksDatabase>;

/**
 * Typed wrappers for the timekeeper-mode RPCs (jits_web specs/timekeeper-mode
 * ARCHITECTURE 2.4; backend contract jr_be specs/024-timekeeper-mode sections
 * 4 and 5). Every timekeeper-mode read and write goes through here (clean-code
 * rule M-R7); none of it is reached by a two-athlete (flag-OFF) match.
 *
 * Errors: a guard failure RAISEs with a HINT, a business outcome of the
 * request RPCs returns `{ok:false, code}`. Both become a `DomainError` with
 * one code per server refusal (`TK_CODES` below, then the shared hint table),
 * so a screen branches on `error.code` and shows the copy deck string for it
 * (spec 14.9 X1, ARCHITECTURE M-R4). The `message` is the deck's own string
 * where the deck has one for that refusal on its own (TK-T6, TK-T8, TK-ED7,
 * TK-P8, TK-P9, TK-K9, TK-RC4; pinned to `timekeeper-copy.ts` by the mobile
 * test `timekeeper-copy.test.ts`), else a plain fallback that no
 * timekeeper-mode screen renders (the mobile guard
 * `timekeeper-mode-guard.test.ts`, "M-R4").
 */

/** A `DomainError` from these wrappers, with the extra detail some refusals carry. */
export interface TimekeeperDomainError extends DomainError {
  /** `timekeeper_busy` on a request or an accept: what the person is busy as (TK-P8, TK-P9). */
  busyAs?: "timekeeper" | "competitor";
  /** `request_already_open`: the request that is open (TK-P20). */
  requestId?: string;
  /** `invalid_pick`: the athlete the server refused as a pick. */
  athleteId?: string;
}

export type TkResult<T> = { ok: true; data: T } | { ok: false; error: TimekeeperDomainError };

/**
 * The copy deck strings a refusal's `message` carries (COPY-DECK.md; the same
 * words as `TIMEKEEPER_COPY` in the app's `lib/match-flow/timekeeper-copy.ts`,
 * which this package cannot import). Exported for that pinning test only.
 */
export const TIMEKEEPER_DECK_MESSAGES = {
  /** TK-T6: a request that is no longer open. */
  requestClosed: "This request is no longer open.",
  /** TK-T8: consent missing (D12). */
  consentRequired: "You need to allow recording to timekeep.",
  /** TK-ED7: an edit refused or failed. */
  editRefused: "Couldn't change the result",
  /** TK-P8: busy, timekeeping another match. */
  busyTimekeeping: "Timekeeping another match",
  /** TK-P9: busy, competing in their own match. */
  busyCompeting: "Running their own match",
  /** TK-K9: the timekeeper always records. */
  mustRecord: "Timekeepers always record this match.",
  /** TK-RC4 (title): the result changed under a confirm. */
  resultChanged: "The result just changed",
} as const;

const DECK = TIMEKEEPER_DECK_MESSAGES;

/**
 * Timekeeper-mode refusals, by the server's HINT or `{ok:false, code}`. A
 * message is a deck string where the deck has one for that refusal on its own
 * (`DECK`); the others are plain fallbacks a timekeeper-mode screen never
 * renders: it shows the deck string for the code, with its names.
 */
const TK_CODES: Record<string, { code: DomainErrorCode; message: string }> = {
  not_timekeeper_mode: { code: "NOT_TIMEKEEPER_MODE", message: "This match has no timekeeper." },
  not_timekeeper: { code: "NOT_TIMEKEEPER", message: "Only the timekeeper can do that." },
  timekeeper_required: { code: "TIMEKEEPER_REQUIRED", message: "This match needs a timekeeper first." },
  timekeeper_already_seated: { code: "TIMEKEEPER_ALREADY_SEATED", message: "This match already has a timekeeper." },
  timekeeper_is_competitor: { code: "TIMEKEEPER_IS_COMPETITOR", message: "An athlete in the match can't timekeep it." },
  timekeeper_unavailable: { code: "TIMEKEEPER_UNAVAILABLE", message: "That person can't timekeep this match." },
  // TK-P8; `busy_as: competitor` reads TK-P9 (`fromCode`).
  timekeeper_busy: { code: "TIMEKEEPER_BUSY", message: DECK.busyTimekeeping },
  athlete_in_timekeeper_match: { code: "ATHLETE_IN_TIMEKEEPER_MATCH", message: DECK.busyCompeting },
  timekeeper_not_recording: { code: "TIMEKEEPER_NOT_RECORDING", message: "The timekeeper's camera is not recording." },
  timekeeper_must_record: { code: "TIMEKEEPER_MUST_RECORD", message: DECK.mustRecord },
  athletes_not_ready: { code: "ATHLETES_NOT_READY", message: "Both athletes need to be ready." },
  request_already_open: { code: "REQUEST_ALREADY_OPEN", message: "Someone has already been asked." },
  request_closed: { code: "REQUEST_CLOSED", message: DECK.requestClosed },
  not_requested: { code: "NOT_REQUESTED", message: "This request was not sent to you." },
  consent_required: { code: "CONSENT_REQUIRED", message: DECK.consentRequired },
  match_cancelled: { code: "MATCH_CANCELLED", message: "This match was cancelled." },
  match_not_pending: { code: "MATCH_NOT_PENDING", message: "This match has already started." },
  match_not_live: { code: "MATCH_NOT_LIVE", message: "The match clock is not running." },
  match_not_in_progress: { code: "MATCH_NOT_IN_PROGRESS", message: "The match is not in progress." },
  result_owed: { code: "RESULT_OWED", message: "Record the result before you leave." },
  result_changed: { code: "RESULT_CHANGED", message: DECK.resultChanged },
  edit_window_closed: { code: "EDIT_WINDOW_CLOSED", message: DECK.editRefused },
  edit_closed_disputed: { code: "EDIT_CLOSED_DISPUTED", message: DECK.editRefused },
  edit_closed_confirmed: { code: "EDIT_CLOSED_CONFIRMED", message: DECK.editRefused },
  edit_closed_admin: { code: "EDIT_CLOSED_ADMIN", message: DECK.editRefused },
  weight_check_not_required: { code: "WEIGHT_CHECK_NOT_REQUIRED", message: "This match has no timekeeper weight check." },
  not_available_in_timekeeper_mode: {
    code: "NOT_AVAILABLE_IN_TIMEKEEPER_MODE",
    message: "That is not available in a timekeeper match.",
  },
  use_end_match_clock: { code: "USE_END_MATCH_CLOCK", message: "Only the timekeeper ends the clock." },
  no_open_review: { code: "NO_OPEN_REVIEW", message: "This match is no longer waiting for review." },
  // Timekeeper mode, simplified (CONTRACT.md part 2 section 2.4). Plain
  // fallbacks: a timekeeper-mode screen shows the deck string for the code.
  weight_seen_required: { code: "WEIGHT_SEEN_REQUIRED", message: "Check their weight again." },
  match_started: { code: "MATCH_STARTED", message: "The match has started." },
  weight_edit_limit: { code: "WEIGHT_EDIT_LIMIT", message: "Your weight is locked for this match." },
  own_weight_rules: { code: "OWN_WEIGHT_RULES", message: "Each athlete confirms only their own weight in this match." },
  flag_used: { code: "FLAG_USED", message: "You have used your weight check." },
  flag_in_progress: { code: "FLAG_IN_PROGRESS", message: "One weight check at a time." },
  flag_not_open: { code: "FLAG_NOT_OPEN", message: "There is no open weight check." },
  flag_answer_lapsed: { code: "FLAG_ANSWER_LAPSED", message: "The time to answer has passed." },
  flag_not_answered: { code: "FLAG_NOT_ANSWERED", message: "The weight check has not been answered yet." },
  flag_cancel_limited: { code: "FLAG_CANCEL_LIMITED", message: "You can't cancel on a weight check this week." },
  invalid_arguments: { code: "INVALID_ARGUMENTS", message: "That request was not valid." },
  already_queued: { code: "ALREADY_QUEUED", message: "That person is already in the queue." },
  already_asked: { code: "ALREADY_ASKED", message: "That person was already asked." },
  queue_full: { code: "QUEUE_FULL", message: "The queue is full." },
  queue_adder_limit: { code: "QUEUE_ADDER_LIMIT", message: "You have added your two picks." },
  not_found: { code: "NOT_FOUND", message: "That is no longer there." },
  not_yours: { code: "NOT_YOURS", message: "Only the athlete who added them can remove them." },
  not_removable: { code: "NOT_REMOVABLE", message: "They have already been asked." },
  challenge_not_pending: { code: "CHALLENGE_NOT_PENDING", message: "This challenge is no longer pending." },
  too_many_picks: { code: "TOO_MANY_PICKS", message: "Pick up to two." },
  invalid_pick: { code: "INVALID_PICK", message: "That person can't timekeep this match." },
  update_required: { code: "UPDATE_REQUIRED", message: "Update the app to timekeep." },
  not_standby: { code: "NOT_STANDBY", message: "You are not on standby for this match." },
  swap_used: { code: "SWAP_USED", message: "The timekeeper was already swapped once." },
  not_in_decision: { code: "NOT_IN_DECISION", message: "The search is still running." },
  extension_used: { code: "EXTENSION_USED", message: "The search was already extended." },
  reason_not_allowed: { code: "REASON_NOT_ALLOWED", message: "The match has started." },
  already_paused: { code: "ALREADY_PAUSED", message: "The clock is already paused." },
  pause_too_late: { code: "PAUSE_TOO_LATE", message: "The pause reached the server too late." },
  rate_limited: { code: "RATE_LIMITED", message: "Too many requests. Try again in a moment." },
  query_too_short: { code: "QUERY_TOO_SHORT", message: "Type at least 3 letters." },
};

function fromCode(code: unknown, extra: Record<string, unknown> = {}): TimekeeperDomainError {
  const key = typeof code === "string" ? code : "";
  const mapped = Object.prototype.hasOwnProperty.call(TK_CODES, key) ? TK_CODES[key] : null;
  const error: TimekeeperDomainError = mapped ? { ...mapped } : domainErrorFromHint(key, key || null);
  if (extra.busy_as === "timekeeper" || extra.busy_as === "competitor") {
    error.busyAs = extra.busy_as;
    // TK-P8 or TK-P9, the picker row's own words for each.
    error.message = extra.busy_as === "timekeeper" ? DECK.busyTimekeeping : DECK.busyCompeting;
  }
  if (typeof extra.request_id === "string") error.requestId = extra.request_id;
  if (typeof extra.athlete_id === "string") error.athleteId = extra.athlete_id;
  return error;
}

/** A raised refusal: the timekeeper-mode HINT first (whatever its SQLSTATE), then the shared mapping. */
export function mapTimekeeperError(error: PostgrestError): TimekeeperDomainError {
  const hint = error.hint ?? "";
  if (Object.prototype.hasOwnProperty.call(TK_CODES, hint)) return { ...TK_CODES[hint], raw: error };
  const shared = domainErrorFromHint(hint, null);
  if (shared.code !== "UNKNOWN") return { ...shared, raw: error };
  return mapPostgrestError(error);
}

const UNEXPECTED: TimekeeperDomainError = { code: "UNKNOWN", message: "Unexpected timekeeper response." };

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const num = (v: unknown): number | null => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};
const rows = (v: unknown): Row[] => (Array.isArray(v) ? v.filter(isRow) : []);
function oneOf<T extends string>(v: unknown, allowed: readonly T[]): T | null {
  return typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : null;
}

/**
 * Run an RPC and shape its payload. A raised error maps through
 * `mapTimekeeperError`; a payload with `ok: false` maps its `code`; a payload
 * the parser cannot read is UNKNOWN.
 */
async function call<T>(
  run: () => PromiseLike<{ data: unknown; error: PostgrestError | null }>,
  parse: (data: unknown) => T | null,
): Promise<TkResult<T>> {
  const { data, error } = await run();
  if (error) return { ok: false, error: mapTimekeeperError(error) };
  if (isRow(data) && data.ok === false) return { ok: false, error: fromCode(data.code, data) };
  const parsed = parse(data);
  if (parsed === null) return { ok: false, error: { ...UNEXPECTED } };
  return { ok: true, data: parsed };
}

// ---------------------------------------------------------------------------
// Match state (get_timekeeper_match_state, jr_be 024 5.2)
// ---------------------------------------------------------------------------

export type AthleteCheckStatus = "pending" | "confirmed" | "flagged" | "recheck";
export type TimekeeperCheckStatus = "confirmed" | "flagged" | "recheck";

/**
 * Why the timekeeper's Start is disabled, in the server's order
 * (`_tk_start_blockers`, the one `start_match` uses). An unknown code reads
 * as `other`, so a newer server's blocker still keeps Start disabled.
 */
export type TimekeeperStartBlocker =
  | "timekeeper_required"
  | "athletes_not_ready"
  | "weight_flagged"
  | "weight_recheck_pending"
  | "weight_check_pending"
  | "timekeeper_not_recording"
  | "other";

const START_BLOCKERS: readonly TimekeeperStartBlocker[] = [
  "timekeeper_required",
  "athletes_not_ready",
  "weight_flagged",
  "weight_recheck_pending",
  "weight_check_pending",
  "timekeeper_not_recording",
];

export type TimekeeperStateMode = "timekeeper" | "two_athlete";
export type StateViewerRole = "challenger" | "opponent" | "timekeeper";

export type WeightFlagStatus = "none" | "open" | "answered" | "unanswered" | "closed";
export type WeightFlagOutcome =
  | "continued"
  | "auto_continued"
  | "cancelled"
  | "cancelled_no_answer"
  | "no_answer"
  | "faceoff_timeout"
  | "match_ended";

/**
 * The weight flag (`flag`, Part 1 3.1). The timekeeper's has only `status`;
 * every other key reads null or false for them (B-19). On a match cancelled
 * for `weight_dispute` an athlete's flag is the one that closed it, with
 * `status: "closed"` and its `outcome`.
 */
export interface WeightFlagView {
  status: WeightFlagStatus;
  flaggerId: string | null;
  subjectId: string | null;
  openedAt: string | null;
  answerBy: string | null;
  answeredAt: string | null;
  answer: "reweighed" | "kept" | null;
  decideBy: string | null;
  /** The subject's rated weight at the flag and after the answer, lbs, two decimals. */
  before: number | null;
  after: number | null;
  myFlagUsed: boolean;
  cancelAllowed: boolean;
  outcome: WeightFlagOutcome | null;
}

export type SeatState = "ready" | "not_ready" | "away";

/** The seated timekeeper's seat (`seat`, Part 1 3.1). */
export interface SeatView {
  timekeeper: { id: string; displayName: string; avatarUrl: string | null };
  state: SeatState;
  seatedAt: string | null;
  awaySince: string | null;
  seatFailAt: string | null;
  cantFilmSince: string | null;
}

export type QueueEntryStatus =
  | "queued"
  | "asking"
  | "standby"
  | "seated"
  | "declined"
  | "no_answer"
  | "update_required"
  | "skipped"
  | "removed"
  | "released"
  | "seat_ended";
export type SeatEndReason = "left_prestart" | "away_prestart" | "seat_failed" | "camera_denied" | "consent_refused" | "swapped";
export type FriendOf = "challenger" | "opponent" | "both" | null;

/** One row of `queue` (Part 1 3.2). No rating anywhere (X-02). */
export interface QueueRow {
  entryId: number;
  position: number;
  athleteId: string;
  displayName: string;
  avatarUrl: string | null;
  status: QueueEntryStatus;
  source: "manual" | "prepick" | "reask";
  addedBy: string;
  requestId: string | null;
  askedAt: string | null;
  /** Null with status "asking" is SENT, set is SEEN. */
  openedAt: string | null;
  expiresAt: string | null;
  standbyUntil: string | null;
  timedForChallengerCount: number;
  timedForOpponentCount: number;
  friendOf: FriendOf;
  sameGym: boolean;
  pickedBy: "challenger" | "opponent" | null;
  closedAt: string | null;
  seatEndReason: SeatEndReason | null;
}

/** The latest own-weight change of one athlete (`weight_updates`); never a weight (B-19). */
export interface WeightUpdate {
  athleteId: string;
  at: string;
  source: "reweigh" | "flag_answer" | null;
}

/**
 * `get_timekeeper_match_state` (Part 1 3.1): one shape for a timekeeper-mode
 * match and for a two-athlete own-weight match (`mode`), every field present.
 * The six last fields are the shipped shape, kept for the shipped screens
 * until Foundation's cleanup commit: read from the shipped keys when an older
 * server sends them, else derived from the new keys. New code never reads them.
 */
export interface TimekeeperMatchStateFull {
  mode: TimekeeperStateMode;
  viewerRole: StateViewerRole | null;
  status: string;
  /** The server clock at the read (`server_now`); null from an older server. */
  serverNow: string | null;
  /** Client field: when this read landed (Date.now()). */
  readAt: number;
  /** Athletes marked ready (`mark_match_ready`), oldest first. */
  ready: { athleteId: string; readyAt: string }[];
  /**
   * Each athlete's rated weight, lbs, two decimals, challenger first (PM26):
   * the value a ready sends (PM-TKS-38). Never the profile weight. Empty for
   * the timekeeper (B-19). Read one with `ratedWeightOf`.
   */
  weights: { athleteId: string; weight: number | null }[];
  weightUpdates: WeightUpdate[];
  /** How far the opponent's rated weight is under their profile weight, when more than 5.0; one decimal. */
  underProfileLbs: number | null;
  myReadyEditsLeft: number | null;
  flag: WeightFlagView;
  queue: QueueRow[] | null;
  seat: SeatView | null;
  standby: { athleteId: string; displayName: string; until: string } | null;
  swapAvailable: boolean | null;
  find: { deadlineAt: string | null; extensionUsed: boolean; decisionDeadlineAt: string | null } | null;
  startBlockers: TimekeeperStartBlocker[];
  /** The face-off, pause or offline timeout this match ends at (TK-D9). */
  timeoutAt: string | null;
  /** In progress: when it becomes a no contest (backgrounded or offline timekeeper). */
  noContestAt: string | null;
  /** An open result-stall review (TK-D8, TK-D10). */
  reviewPending: boolean;
  /** The timekeeper may still edit the result (A24). */
  editOpen: boolean;
  editClosesAt: string | null;
  disputeClosesAt: string | null;
  /** Two-athlete own-weight only: null while pending, 3 or 10 from the start on (B-45). */
  countdownSeconds: number | null;

  /** @deprecated Shipped shape; always empty on the new server. */
  athleteChecks: { checkerId: string; subjectId: string; status: AthleteCheckStatus }[];
  /** @deprecated Shipped shape; always empty on the new server. */
  timekeeperChecks: { subjectId: string; status: TimekeeperCheckStatus }[];
  /** @deprecated Shipped shape; derived from the queue row with status "asking". */
  openRequest: {
    id: string;
    invitee: { id: string; displayName: string };
    requestedBy: string;
    expiresAt: string;
  } | null;
  /** @deprecated Shipped shape; derived from the latest declined or lapsed queue row. */
  lastRequestOutcome: { status: "declined" | "expired"; inviteeName: string; at: string } | null;
  /** @deprecated Shipped shape; derived from `seat.state` ("away" reads "offline"). */
  presence: "online" | "offline" | null;
  /** @deprecated Shipped shape; `seat.awaySince`. */
  offlineSince: string | null;
}

/** The fields this build adds to the shipped state (CONTRACT.md part 2 section 2.3). */
/**
 * The keys Part 1 3.1 leaves out of the timekeeper's document ("ABSENT"):
 * `weights` (shipped, kept required: the parser fills `[]`),
 * `under_profile_lbs` and `my_ready_edits_left`.
 */
type AbsentForTimekeeperKey = "underProfileLbs" | "myReadyEditsLeft";

/**
 * The state as the app passes it around: every key Part 1 3.1 always sends is
 * required; only the keys it leaves out for the timekeeper are optional
 * (REVIEW-FOUNDATION-r1 m6, orchestrator ruling). The parser fills every
 * field anyway (`TimekeeperMatchStateFull`).
 */
export type TimekeeperMatchState = Omit<TimekeeperMatchStateFull, AbsentForTimekeeperKey> &
  Partial<Pick<TimekeeperMatchStateFull, AbsentForTimekeeperKey>>;

/** The keys this build added to the shipped state. */
type NewStateKey =
  | "mode"
  | "viewerRole"
  | "status"
  | "serverNow"
  | "readAt"
  | "weightUpdates"
  | "underProfileLbs"
  | "myReadyEditsLeft"
  | "flag"
  | "queue"
  | "seat"
  | "standby"
  | "swapAvailable"
  | "find"
  | "disputeClosesAt"
  | "countdownSeconds";

/** The shipped state shape, with the new keys optional: what `fullTimekeeperState` completes (an older server, or a hand-built value). */
export type TimekeeperMatchStateInput = Omit<TimekeeperMatchStateFull, NewStateKey> &
  Partial<Pick<TimekeeperMatchStateFull, NewStateKey>>;

const NO_FLAG: WeightFlagView = {
  status: "none",
  flaggerId: null,
  subjectId: null,
  openedAt: null,
  answerBy: null,
  answeredAt: null,
  answer: null,
  decideBy: null,
  before: null,
  after: null,
  myFlagUsed: false,
  cancelAllowed: true,
  outcome: null,
};

const FLAG_OUTCOMES = [
  "continued",
  "auto_continued",
  "cancelled",
  "cancelled_no_answer",
  "no_answer",
  "faceoff_timeout",
  "match_ended",
] as const;
const QUEUE_STATUSES = [
  "queued",
  "asking",
  "standby",
  "seated",
  "declined",
  "no_answer",
  "update_required",
  "skipped",
  "removed",
  "released",
  "seat_ended",
] as const;
const SEAT_END_REASONS = ["left_prestart", "away_prestart", "seat_failed", "camera_denied", "consent_refused", "swapped"] as const;
const FRIEND_OF = ["challenger", "opponent", "both"] as const;
const SIDES = ["challenger", "opponent"] as const;

function parseFlag(v: unknown): WeightFlagView {
  if (!isRow(v)) return { ...NO_FLAG };
  return {
    status: oneOf(v.status, ["none", "open", "answered", "unanswered", "closed"] as const) ?? "none",
    flaggerId: str(v.flagger_id),
    subjectId: str(v.subject_id),
    openedAt: str(v.opened_at),
    answerBy: str(v.answer_by),
    answeredAt: str(v.answered_at),
    answer: oneOf(v.answer, ["reweighed", "kept"] as const),
    decideBy: str(v.decide_by),
    before: num(v.before),
    after: num(v.after),
    myFlagUsed: v.my_flag_used === true,
    cancelAllowed: v.cancel_allowed !== false,
    outcome: oneOf(v.outcome, FLAG_OUTCOMES),
  };
}

function parseSeat(v: unknown): SeatView | null {
  if (!isRow(v)) return null;
  const tk = isRow(v.timekeeper) ? v.timekeeper : null;
  const id = str(tk?.id);
  const state = oneOf(v.state, ["ready", "not_ready", "away"] as const);
  if (!tk || !id || !state) return null;
  return {
    timekeeper: { id, displayName: str(tk.display_name) ?? "", avatarUrl: str(tk.avatar_url) },
    state,
    seatedAt: str(v.seated_at),
    awaySince: str(v.away_since),
    seatFailAt: str(v.seat_fail_at),
    cantFilmSince: str(v.cant_film_since),
  };
}

/** One queue row (Part 1 3.2); null without an athlete or a known status. */
export function parseQueueRow(r: Row): QueueRow | null {
  const athleteId = str(r.athlete_id);
  const status = oneOf(r.status, QUEUE_STATUSES);
  if (!athleteId || !status) return null;
  return {
    entryId: num(r.entry_id) ?? 0,
    position: num(r.position) ?? 0,
    athleteId,
    displayName: str(r.display_name) ?? "",
    avatarUrl: str(r.avatar_url),
    status,
    source: oneOf(r.source, ["manual", "prepick", "reask"] as const) ?? "manual",
    addedBy: str(r.added_by) ?? "",
    requestId: str(r.request_id),
    askedAt: str(r.asked_at),
    openedAt: str(r.opened_at),
    expiresAt: str(r.expires_at),
    standbyUntil: str(r.standby_until),
    timedForChallengerCount: num(r.timed_for_challenger_count) ?? 0,
    timedForOpponentCount: num(r.timed_for_opponent_count) ?? 0,
    friendOf: oneOf(r.friend_of, FRIEND_OF),
    sameGym: r.same_gym === true,
    pickedBy: oneOf(r.picked_by, SIDES),
    closedAt: str(r.closed_at),
    seatEndReason: oneOf(r.seat_end_reason, SEAT_END_REASONS),
  };
}

const latest = <T>(list: T[], at: (t: T) => string | null): T | null =>
  list.reduce<T | null>((best, t) => {
    const a = at(t);
    if (!a) return best;
    const b = best ? at(best) : null;
    return !b || Date.parse(a) > Date.parse(b) ? t : best;
  }, null);

/**
 * Shape `get_timekeeper_match_state`'s payload; null when it is not one.
 * `readAt` is the client time the read landed (default now).
 */
export function parseTimekeeperMatchState(data: unknown, readAt: number = Date.now()): TimekeeperMatchStateFull | null {
  if (!isRow(data) || data.ok !== true) return null;
  const queue = Array.isArray(data.queue)
    ? rows(data.queue).flatMap((r) => {
        const q = parseQueueRow(r);
        return q ? [q] : [];
      })
    : null;
  const seat = parseSeat(data.seat);
  const standbyRow = isRow(data.standby) ? data.standby : null;
  const findRow = isRow(data.find) ? data.find : null;

  // The shipped keys, when an older server sends them; else derived from the new keys.
  const open = isRow(data.open_request) ? data.open_request : null;
  const invitee = open && isRow(open.invitee) ? open.invitee : null;
  const openId = str(open?.id);
  const last = isRow(data.last_request_outcome) ? data.last_request_outcome : null;
  const lastStatus = oneOf(last?.status, ["declined", "expired"] as const);
  const asking = queue?.find((q) => q.status === "asking" && q.requestId) ?? null;
  const lastClosed = queue
    ? latest(
        queue.filter((q) => q.status === "declined" || q.status === "no_answer"),
        (q) => q.closedAt,
      )
    : null;
  const shippedPresence = oneOf(data.presence, ["online", "offline"] as const);

  return {
    // A missing `mode` only comes from a server before this build, which answered the state read for
    // timekeeper-mode matches alone (a two-athlete match got not_timekeeper_mode); Part 1 3.1 and the M2
    // stub always send it (REVIEW-FOUNDATION-r1 m9, kept on purpose).
    mode: oneOf(data.mode, ["timekeeper", "two_athlete"] as const) ?? "timekeeper",
    viewerRole: oneOf(data.viewer_role, ["challenger", "opponent", "timekeeper"] as const),
    status: str(data.status) ?? "",
    serverNow: str(data.server_now),
    readAt,
    ready: rows(data.ready).flatMap((r) => {
      const athleteId = str(r.athlete_id);
      return athleteId ? [{ athleteId, readyAt: str(r.ready_at) ?? "" }] : [];
    }),
    weights: rows(data.weights).flatMap((w) => {
      const athleteId = str(w.athlete_id);
      return athleteId ? [{ athleteId, weight: num(w.weight) }] : [];
    }),
    weightUpdates: rows(data.weight_updates).flatMap((u) => {
      const athleteId = str(u.athlete_id);
      const at = str(u.at);
      return athleteId && at ? [{ athleteId, at, source: oneOf(u.source, ["reweigh", "flag_answer"] as const) }] : [];
    }),
    underProfileLbs: num(data.under_profile_lbs),
    myReadyEditsLeft: num(data.my_ready_edits_left),
    flag: parseFlag(data.flag),
    queue,
    seat,
    standby:
      standbyRow && str(standbyRow.athlete_id)
        ? {
            athleteId: str(standbyRow.athlete_id) as string,
            displayName: str(standbyRow.display_name) ?? "",
            until: str(standbyRow.until) ?? "",
          }
        : null,
    swapAvailable: typeof data.swap_available === "boolean" ? data.swap_available : null,
    find: findRow
      ? {
          deadlineAt: str(findRow.deadline_at),
          extensionUsed: findRow.extension_used === true,
          decisionDeadlineAt: str(findRow.decision_deadline_at),
        }
      : null,
    startBlockers: (Array.isArray(data.start_blockers) ? data.start_blockers : []).map(
      (b) => oneOf(b, START_BLOCKERS) ?? "other",
    ),
    timeoutAt: str(data.timeout_at),
    noContestAt: str(data.no_contest_at),
    reviewPending: data.review_pending === true,
    editOpen: data.edit_open === true,
    editClosesAt: str(data.edit_closes_at),
    disputeClosesAt: str(data.dispute_closes_at),
    countdownSeconds: num(data.countdown_seconds),

    athleteChecks: rows(data.athlete_checks).flatMap((c) => {
      const checkerId = str(c.checker_id);
      const subjectId = str(c.subject_id);
      if (!checkerId || !subjectId) return [];
      const status = oneOf(c.status, ["pending", "confirmed", "flagged", "recheck"] as const) ?? "pending";
      return [{ checkerId, subjectId, status }];
    }),
    timekeeperChecks: rows(data.timekeeper_checks).flatMap((c) => {
      const subjectId = str(c.subject_id);
      const status = oneOf(c.status, ["confirmed", "flagged", "recheck"] as const);
      return subjectId && status ? [{ subjectId, status }] : [];
    }),
    openRequest:
      open && openId && invitee && str(invitee.id)
        ? {
            id: openId,
            invitee: { id: str(invitee.id) as string, displayName: str(invitee.display_name) ?? "" },
            requestedBy: str(open.requested_by) ?? "",
            expiresAt: str(open.expires_at) ?? "",
          }
        : asking
          ? {
              id: asking.requestId as string,
              invitee: { id: asking.athleteId, displayName: asking.displayName },
              requestedBy: asking.addedBy,
              expiresAt: asking.expiresAt ?? "",
            }
          : null,
    lastRequestOutcome:
      last && lastStatus
        ? { status: lastStatus, inviteeName: str(last.invitee_name) ?? "", at: str(last.at) ?? "" }
        : lastClosed
          ? {
              status: lastClosed.status === "declined" ? "declined" : "expired",
              inviteeName: lastClosed.displayName,
              at: lastClosed.closedAt ?? "",
            }
          : null,
    presence: shippedPresence ?? (seat ? (seat.state === "away" ? "offline" : "online") : null),
    offlineSince: "presence" in data ? str(data.offline_since) : (seat?.awaySince ?? null),
  };
}

/**
 * The state with every field of this build present: a hand-built fixture of
 * the shipped shape reads as a timekeeper-mode state with no flag, no queue,
 * no seat and no new deadlines. New code reads the state through this.
 */
export function fullTimekeeperState(state: TimekeeperMatchStateInput): TimekeeperMatchStateFull {
  return {
    ...state,
    mode: state.mode ?? "timekeeper",
    viewerRole: state.viewerRole ?? null,
    status: state.status ?? "",
    serverNow: state.serverNow ?? null,
    readAt: state.readAt ?? 0,
    weightUpdates: state.weightUpdates ?? [],
    underProfileLbs: state.underProfileLbs ?? null,
    myReadyEditsLeft: state.myReadyEditsLeft ?? null,
    flag: state.flag ?? { ...NO_FLAG },
    queue: state.queue ?? null,
    seat: state.seat ?? null,
    standby: state.standby ?? null,
    swapAvailable: state.swapAvailable ?? null,
    find: state.find ?? null,
    disputeClosesAt: state.disputeClosesAt ?? null,
    countdownSeconds: state.countdownSeconds ?? null,
  };
}

/**
 * One athlete's rated weight from the state (PM26), lbs; null when there is
 * no state yet, no entry for that athlete, or the challenge holds no weight
 * for them. Never falls back to the profile weight: the server refuses a
 * timekeeper verdict quoting anything else.
 */
export function ratedWeightOf(
  state: Pick<TimekeeperMatchState, "weights"> | null | undefined,
  athleteId: string,
): number | null {
  return state?.weights.find((w) => w.athleteId === athleteId)?.weight ?? null;
}

/**
 * The fast-changing timekeeper-mode state of a match, for its two athletes
 * and its seated timekeeper. `data` is null for a two-athlete match
 * (`not_timekeeper_mode`); a former timekeeper gets NOT_PARTICIPANT (TK-K17).
 */
export async function getTimekeeperMatchState(
  supabase: Client,
  matchId: string,
): Promise<TkResult<TimekeeperMatchState | null>> {
  const res = await call(
    () => supabase.rpc("get_timekeeper_match_state", { p_match_id: matchId }),
    (d) => parseTimekeeperMatchState(d),
  );
  if (!res.ok && res.error.code === "NOT_TIMEKEEPER_MODE") return { ok: true, data: null };
  return res;
}

// ---------------------------------------------------------------------------
// Picker and seat (BE-B, jr_be 024 4.3)
// ---------------------------------------------------------------------------

export interface TimekeeperCandidate {
  athleteId: string;
  displayName: string;
  avatarUrl: string | null;
  currentElo: number | null;
  isLive: boolean;
  /** Whose friend they are; null for a nearby athlete who is nobody's friend. */
  friendOf: "challenger" | "opponent" | "both" | null;
  /** The arena band (`on_the_mat` or a band id); never a distance. Null for a friend who is not nearby. */
  distanceBand: string | null;
}

export interface TimekeeperCandidates {
  friends: TimekeeperCandidate[];
  nearby: TimekeeperCandidate[];
}

function parseCandidate(r: Row): TimekeeperCandidate | null {
  const athleteId = str(r.athlete_id);
  if (!athleteId) return null;
  return {
    athleteId,
    displayName: str(r.display_name) ?? "",
    avatarUrl: str(r.avatar_url),
    currentElo: num(r.current_elo),
    isLive: r.is_live === true,
    friendOf: oneOf(r.friend_of, ["challenger", "opponent", "both"] as const),
    distanceBand: str(r.distance_band),
  };
}

export function parseTimekeeperCandidates(data: unknown): TimekeeperCandidates | null {
  if (!isRow(data) || data.ok !== true) return null;
  const list = (v: unknown) =>
    rows(v).flatMap((r) => {
      const c = parseCandidate(r);
      return c ? [c] : [];
    });
  return { friends: list(data.friends), nearby: list(data.nearby) };
}

/**
 * Who either athlete of a pending timekeeper-mode match may ask (R3).
 * @deprecated The shipped shape (`friends`, `nearby`, `current_elo`); use
 * `getTimekeeperCandidateSections`. Deleted in Foundation's cleanup commit.
 */
export function getTimekeeperCandidates(supabase: Client, matchId: string): Promise<TkResult<TimekeeperCandidates>> {
  return call(() => supabase.rpc("get_timekeeper_candidates", { p_match_id: matchId }), parseTimekeeperCandidates);
}

/**
 * Ask someone to timekeep (R4).
 * @deprecated The RPC is removed by the build (PM-TKS-35); the queue
 * (`addTimekeeperToQueue`) replaces it. Kept, unchanged, until the types are
 * regenerated and its last caller (slice A, the harness bot) is gone.
 */
export function requestMatchTimekeeper(
  supabase: Client,
  matchId: string,
  inviteeId: string,
): Promise<TkResult<{ requestId: string; expiresAt: string }>> {
  return call(
    () => supabase.rpc("request_match_timekeeper", { p_match_id: matchId, p_invitee_id: inviteeId }),
    (d) => {
      if (!isRow(d) || d.ok !== true || !str(d.request_id)) return null;
      return { requestId: str(d.request_id) as string, expiresAt: str(d.expires_at) ?? "" };
    },
  );
}

/**
 * Withdraw an open request (R5).
 * @deprecated Removed by the build (PM-TKS-35); kept until its last caller is gone.
 */
export function cancelTimekeeperRequest(supabase: Client, requestId: string): Promise<TkResult<void>> {
  return call(
    () => supabase.rpc("cancel_timekeeper_request", { p_request_id: requestId }),
    (d) => (isRow(d) && d.ok === true ? undefined : null),
  );
}

/** The asked person accepts (seats them) or declines (R6). */
export function respondTimekeeperRequest(
  supabase: Client,
  requestId: string,
  accept: boolean,
): Promise<TkResult<{ matchId: string }>> {
  return call(
    () => supabase.rpc("respond_timekeeper_request", { p_request_id: requestId, p_accept: accept }),
    (d) => (isRow(d) && d.ok === true && str(d.match_id) ? { matchId: str(d.match_id) as string } : null),
  );
}

export type TimekeeperRequestStatus = "pending" | "accepted" | "declined" | "expired" | "cancelled";

/** A request as its invitee sees it (the timekeep sheet; review tech M6). */
export interface TimekeeperRequest {
  requestId: string;
  matchId: string;
  /** A pending request past `expiresAt` reads `expired`. */
  status: TimekeeperRequestStatus;
  expiresAt: string;
  requestedBy: { id: string; displayName: string; avatarUrl: string | null };
  /** Challenger first. */
  athletes: { id: string; displayName: string }[];
  durationSeconds: number | null;
  /** When the asked person first opened the request (SEEN on the athletes' queue row). */
  openedAt: string | null;
  /** The asked person's recording consent is current: the sheet shows plain Accept. */
  consentCurrent: boolean;
  queuePosition: number | null;
  /** The server clock at the read, for the "ANSWER IN {m:ss}" chip. */
  serverNow: string | null;
}

export function parseTimekeeperRequest(data: unknown): TimekeeperRequest | null {
  if (!isRow(data) || data.ok !== true) return null;
  const requestId = str(data.request_id);
  const matchId = str(data.match_id);
  const status = oneOf(data.status, ["pending", "accepted", "declined", "expired", "cancelled"] as const);
  if (!requestId || !matchId || !status) return null;
  const by = isRow(data.requested_by) ? data.requested_by : {};
  return {
    requestId,
    matchId,
    status,
    expiresAt: str(data.expires_at) ?? "",
    requestedBy: { id: str(by.id) ?? "", displayName: str(by.display_name) ?? "", avatarUrl: str(by.avatar_url) },
    athletes: rows(data.athletes).flatMap((a) =>
      str(a.id) ? [{ id: str(a.id) as string, displayName: str(a.display_name) ?? "" }] : [],
    ),
    durationSeconds: num(data.duration_seconds),
    openedAt: str(data.opened_at),
    consentCurrent: data.consent_current === true,
    queuePosition: num(data.queue_position),
    serverNow: str(data.server_now),
  };
}

/** The invitee's read of one request, any status (so a closed one shows TK-T6). */
export function getTimekeeperRequest(supabase: Client, requestId: string): Promise<TkResult<TimekeeperRequest>> {
  return call(() => supabase.rpc("get_timekeeper_request", { p_request_id: requestId }), parseTimekeeperRequest);
}

/** The newest request of a match that this viewer may read (M2). */
export interface LatestTimekeeperRequest {
  requestId: string;
  /** As stored: a pending request past `expiresAt` still reads `pending` here. */
  status: TimekeeperRequestStatus;
  inviteeId: string;
  inviteeName: string;
  expiresAt: string;
}

/**
 * The newest `match_timekeeper_requests` row of a match that the caller can
 * read (RLS, jr_be 024 2.3): for either athlete, every request of their
 * match; for an asked person, only the requests sent to them. Two readers
 * need it and neither has a request id: the asked person's sheet opened from
 * the TK-N1 push, whose `timekeep_href` carries only the match id (jr_be 024
 * section 8), and the athletes' picker after a pre-start drop-out, where the
 * newest request is the accepted one and names the timekeeper who left
 * (TK-D1; `get_timekeeper_match_state` reports only a declined or lapsed
 * latest request). Null when there is none.
 */
export async function getLatestTimekeeperRequest(
  supabase: Client,
  matchId: string,
): Promise<TkResult<LatestTimekeeperRequest | null>> {
  const { data, error } = await supabase
    .from("match_timekeeper_requests")
    .select("id, status, invitee_id, expires_at, invitee:athletes!match_timekeeper_requests_invitee_id_fkey(display_name)")
    .eq("match_id", matchId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return { ok: false, error: mapTimekeeperError(error) };
  if (data == null) return { ok: true, data: null };
  const row = data as unknown as Row;
  const requestId = str(row.id);
  const inviteeId = str(row.invitee_id);
  const status = oneOf(row.status, ["pending", "accepted", "declined", "expired", "cancelled"] as const);
  if (!requestId || !inviteeId || !status) return { ok: false, error: { ...UNEXPECTED } };
  // An aliased to-one join: an object, or null when the athlete is not readable.
  const invitee = isRow(row.invitee) ? row.invitee : null;
  return {
    ok: true,
    data: {
      requestId,
      status,
      inviteeId,
      inviteeName: str(invitee?.display_name) ?? "",
      expiresAt: str(row.expires_at) ?? "",
    },
  };
}

/** The newest pending request sent to an athlete (M2, the asked person's listener). */
export interface IncomingTimekeeperRequest {
  requestId: string;
  matchId: string;
  /** As stored: a pending request past `expiresAt` still reads `pending` here, so the caller checks it. */
  expiresAt: string;
}

/**
 * The newest `pending` `match_timekeeper_requests` row sent to `athleteId`
 * (RLS admits the invitee, jr_be 024 2.3; served by the partial index on
 * `invitee_id` where pending). The asked person's app-wide listener reads it
 * on every channel (re)subscribe and on the return to the foreground, so a
 * request whose realtime INSERT was missed (app suspended, channel down)
 * still opens its sheet. Null when there is none.
 */
export async function getIncomingTimekeeperRequest(
  supabase: Client,
  athleteId: string,
): Promise<TkResult<IncomingTimekeeperRequest | null>> {
  const { data, error } = await supabase
    .from("match_timekeeper_requests")
    .select("id, match_id, expires_at")
    .eq("invitee_id", athleteId)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return { ok: false, error: mapTimekeeperError(error) };
  if (data == null) return { ok: true, data: null };
  const row = data as unknown as Row;
  const requestId = str(row.id);
  const matchId = str(row.match_id);
  const expiresAt = str(row.expires_at);
  if (!requestId || !matchId || !expiresAt) return { ok: false, error: { ...UNEXPECTED } };
  return { ok: true, data: { requestId, matchId, expiresAt } };
}

/**
 * The seated timekeeper leaves (R21): before the start the athletes go back
 * to the picker (`pending`); while the clock runs it is a no contest
 * (`cancelled`); after the end it is refused (RESULT_OWED).
 */
export function leaveMatchAsTimekeeper(
  supabase: Client,
  matchId: string,
): Promise<TkResult<{ status: "pending" | "cancelled" }>> {
  return call(
    () => supabase.rpc("leave_match_as_timekeeper", { p_match_id: matchId }),
    (d) => {
      const status = isRow(d) ? oneOf(d.status, ["pending", "cancelled"] as const) : null;
      return status ? { status } : null;
    },
  );
}

// ---------------------------------------------------------------------------
// Face-off and start (BE-C, jr_be 024 4.4)
// ---------------------------------------------------------------------------

/**
 * An athlete marks ready (R12). By default it first confirms their check of
 * the opponent's weigh-in (the merged "Weight looks right, I'm ready").
 * @deprecated The shipped two-argument ready; an own-weight match refuses it
 * with WEIGHT_SEEN_REQUIRED once the opponent has a weight. Use `markReady`.
 */
export function markMatchReady(
  supabase: Client,
  matchId: string,
  confirmOpponentWeight = true,
): Promise<TkResult<TimekeeperMatchState>> {
  return call(
    () => supabase.rpc("mark_match_ready", { p_match_id: matchId, p_confirm_opponent_weight: confirmOpponentWeight }),
    parseTimekeeperMatchState,
  );
}

export type TimekeeperWeightVerdict = "confirm" | "flag" | "withdraw";

/**
 * The timekeeper's verdict on one athlete's weigh-in (R11). `weightSeen` is
 * the weight on screen, which is that athlete's rated weight from the state
 * (`ratedWeightOf`, PM26), never the profile weight: confirm and flag are
 * refused WEIGHT_CHANGED when it is no longer that athlete's rated weight,
 * and always when it is left out.
 */
/** @deprecated The timekeeper weight verdict is retired (B-27, PM-TKS-35). */
export function checkAthleteWeightAsTimekeeper(
  supabase: Client,
  params: { matchId: string; subjectId: string; verdict: TimekeeperWeightVerdict; weightSeen?: number | null },
): Promise<TkResult<TimekeeperMatchState>> {
  const args: { p_match_id: string; p_subject_id: string; p_verdict: string; p_weight_seen?: number } = {
    p_match_id: params.matchId,
    p_subject_id: params.subjectId,
    p_verdict: params.verdict,
  };
  if (params.weightSeen != null) args.p_weight_seen = params.weightSeen;
  return call(() => supabase.rpc("check_athlete_weight_as_timekeeper", args), parseTimekeeperMatchState);
}

/**
 * The timekeeper's Start (R13): the same `start_match` RPC, which dispatches
 * to the timekeeper branch. A refusal names the first Start blocker.
 */
export function startMatchAsTimekeeper(
  supabase: Client,
  matchId: string,
): Promise<TkResult<{ startedAt: string }>> {
  return call(
    () => supabase.rpc("start_match", { p_match_id: matchId }),
    (d) => (isRow(d) && str(d.started_at) ? { startedAt: str(d.started_at) as string } : null),
  );
}

// ---------------------------------------------------------------------------
// Live, end, edit, presence (BE-D, BE-D2, BE-E)
// ---------------------------------------------------------------------------

/** The timekeeper ends the clock (R15); the match stays in progress until the result. */
export function endMatchClock(
  supabase: Client,
  matchId: string,
  finalElapsedS: number,
): Promise<TkResult<{ endedAt: string; finalElapsedS: number }>> {
  return call(
    () => supabase.rpc("end_match_clock", { p_match_id: matchId, p_final_elapsed_s: Math.max(0, Math.round(finalElapsedS)) }),
    (d) => {
      if (!isRow(d) || d.ok !== true || !str(d.ended_at)) return null;
      return { endedAt: str(d.ended_at) as string, finalElapsedS: num(d.final_elapsed_s) ?? 0 };
    },
  );
}

/**
 * The seated timekeeper's heartbeat (R23), every 15 s while seated and in the
 * foreground. `cameraReady` reports the camera (B-14; null leaves the stored
 * value); `backgrounded` is the one beat sent as the app goes to the
 * background (B-15). The one-argument call still resolves (Part 1 2.4).
 */
export function touchMatchTimekeeper(
  supabase: Client,
  matchId: string,
  opts: { cameraReady?: boolean | null; backgrounded?: boolean } = {},
): Promise<TkResult<{ seenAt: string; seatState: SeatState | null }>> {
  const args: { p_match_id: string; p_camera_ready?: boolean | null; p_backgrounded?: boolean } = { p_match_id: matchId };
  if (opts.cameraReady !== undefined) args.p_camera_ready = opts.cameraReady;
  if (opts.backgrounded !== undefined) args.p_backgrounded = opts.backgrounded;
  return call(
    () => tks(supabase).rpc("touch_match_timekeeper", args),
    (d) =>
      isRow(d) && d.ok === true
        ? { seenAt: str(d.seen_at) ?? "", seatState: oneOf(d.seat_state, ["ready", "not_ready", "away"] as const) }
        : null,
  );
}

export interface EditMatchResultParams {
  matchId: string;
  result: "submission" | "draw";
  winnerId?: string | null;
  submissionTypeCode?: string | null;
  finishTimeSeconds?: number | null;
  /** The `result_edit_count` the form was opened on; a stale one is RESULT_CHANGED. */
  expectedEditCount: number;
}

/**
 * The timekeeper corrects a recorded result (R17, A8, A24): within 30
 * minutes of the result, before a dispute or both confirmations, never an
 * admin-recorded one. Resets both confirmations.
 */
export function editMatchResult(
  supabase: Client,
  params: EditMatchResultParams,
): Promise<TkResult<{ resultEditCount: number }>> {
  const args: {
    p_match_id: string;
    p_result: string;
    p_winner_id?: string;
    p_submission_type_code?: string;
    p_finish_time_seconds?: number;
    p_expected_edit_count: number;
  } = { p_match_id: params.matchId, p_result: params.result, p_expected_edit_count: params.expectedEditCount };
  if (params.winnerId) args.p_winner_id = params.winnerId;
  if (params.submissionTypeCode) args.p_submission_type_code = params.submissionTypeCode;
  if (params.finishTimeSeconds != null) args.p_finish_time_seconds = params.finishTimeSeconds;
  return call(
    () => supabase.rpc("edit_match_result", args),
    (d) => {
      const count = isRow(d) && d.ok === true ? num(d.result_edit_count) : null;
      return count === null ? null : { resultEditCount: count };
    },
  );
}

// ---------------------------------------------------------------------------
// The timekeeper's own match on Home and the header (BE-G, A20, A24)
// ---------------------------------------------------------------------------

export interface MyTimekeepingMatch {
  matchId: string;
  status: "pending" | "in_progress" | "completed";
  startedAt: string | null;
  endedAt: string | null;
  /** Challenger first. */
  athletes: { athleteId: string; displayName: string }[];
  reviewPending: boolean;
  /** Completed inside the 30-minute edit window (TK-H8, TK-H9). */
  editOpen: boolean;
  editClosesAt: string | null;
}

export function parseMyTimekeepingMatch(data: unknown): MyTimekeepingMatch | null {
  if (!isRow(data)) return null;
  const matchId = str(data.match_id);
  const status = oneOf(data.status, ["pending", "in_progress", "completed"] as const);
  if (!matchId || !status) return null;
  return {
    matchId,
    status,
    startedAt: str(data.started_at),
    endedAt: str(data.ended_at),
    athletes: rows(data.athletes).flatMap((a) =>
      str(a.athlete_id) ? [{ athleteId: str(a.athlete_id) as string, displayName: str(a.display_name) ?? "" }] : [],
    ),
    reviewPending: data.review_pending === true,
    editOpen: data.edit_open === true,
    editClosesAt: str(data.edit_closes_at),
  };
}

/**
 * The caller's in-flight timekeeper-mode match (seated and pending, in
 * progress within the resume window, or completed with the edit window
 * open); null when there is none.
 */
export async function getMyTimekeepingMatch(supabase: Client): Promise<TkResult<MyTimekeepingMatch | null>> {
  const { data, error } = await supabase.rpc("get_my_timekeeping_match");
  if (error) return { ok: false, error: mapTimekeeperError(error) };
  if (data == null) return { ok: true, data: null };
  // A read that carries only an ended seat (`match_id` null, Part 1 3.3) has no in-flight match.
  if (isRow(data) && data.match_id == null) return { ok: true, data: null };
  const parsed = parseMyTimekeepingMatch(data);
  return parsed ? { ok: true, data: parsed } : { ok: false, error: { ...UNEXPECTED } };
}

// ---------------------------------------------------------------------------
// Admin > Timekeeper reviews (BE-E, A27)
// ---------------------------------------------------------------------------

export interface TimekeeperReview {
  matchId: string;
  flaggedAt: string;
  /** Challenger first. */
  athletes: { id: string; displayName: string }[];
  timekeeper: { id: string; displayName: string } | null;
  endedAt: string | null;
  finalElapsedS: number | null;
  durationSeconds: number | null;
}

export function parseTimekeeperReviews(data: unknown): TimekeeperReview[] | null {
  if (!Array.isArray(data)) return null;
  return rows(data).flatMap((r) => {
    const matchId = str(r.match_id);
    if (!matchId) return [];
    const tk = isRow(r.timekeeper) && str(r.timekeeper.id) ? r.timekeeper : null;
    return [
      {
        matchId,
        flaggedAt: str(r.flagged_at) ?? "",
        athletes: rows(r.athletes).flatMap((a) =>
          str(a.id) ? [{ id: str(a.id) as string, displayName: str(a.display_name) ?? "" }] : [],
        ),
        timekeeper: tk ? { id: str(tk.id) as string, displayName: str(tk.display_name) ?? "" } : null,
        endedAt: str(r.ended_at),
        finalElapsedS: num(r.final_elapsed_s),
        durationSeconds: num(r.duration_seconds),
      },
    ];
  });
}

/** The open result-stall reviews, oldest first (admins and founders only). */
export function adminListTimekeeperReviews(supabase: Client): Promise<TkResult<TimekeeperReview[]>> {
  return call(() => supabase.rpc("admin_list_timekeeper_reviews"), parseTimekeeperReviews);
}

export type AdminResolveTimekeeperReviewParams =
  | { matchId: string; action: "void"; note?: string | null }
  | {
      matchId: string;
      action: "record";
      result: "submission" | "draw";
      winnerId?: string | null;
      submissionTypeCode?: string | null;
      finishTimeSeconds?: number | null;
      note?: string | null;
    };

/** An admin records (rating applied, never editable) or voids (a no contest) a stalled result. */
export function adminResolveTimekeeperReview(
  supabase: Client,
  params: AdminResolveTimekeeperReviewParams,
): Promise<TkResult<{ action: "record" | "void"; matchId: string }>> {
  const args: {
    p_match_id: string;
    p_action: string;
    p_result?: string;
    p_winner_id?: string;
    p_submission_type_code?: string;
    p_finish_time_seconds?: number;
    p_note?: string;
  } = { p_match_id: params.matchId, p_action: params.action };
  if (params.note) args.p_note = params.note;
  if (params.action === "record") {
    args.p_result = params.result;
    if (params.winnerId) args.p_winner_id = params.winnerId;
    if (params.submissionTypeCode) args.p_submission_type_code = params.submissionTypeCode;
    if (params.finishTimeSeconds != null) args.p_finish_time_seconds = params.finishTimeSeconds;
  }
  return call(
    () => supabase.rpc("admin_resolve_timekeeper_review", args),
    (d) => {
      const action = isRow(d) ? oneOf(d.action, ["record", "void"] as const) : null;
      return isRow(d) && d.ok !== false && action ? { action, matchId: str(d.match_id) ?? params.matchId } : null;
    },
  );
}

// ---------------------------------------------------------------------------
// Timekeeper mode, simplified (CONTRACT.md part 2 section 2.2, frozen
// 2026-12-05): face-off and weights, queue and seat, presence, pause, tick,
// candidates and stats. Every refusal is a code of `TK_CODES`.
// ---------------------------------------------------------------------------

const stateOf = (d: unknown) => parseTimekeeperMatchState(d);
const okVoid = (d: unknown): void | null => (isRow(d) && d.ok !== false ? undefined : null);

/**
 * Ready at the opponent weight on screen (B-02, plan 5.3). `opponentWeightSeen`
 * is the opponent's raw rated weight from the state (`ratedWeightOf`, two
 * decimals), never the one-decimal label (PM-TKS-38); null only when the
 * opponent has no rated weight. The shipped boolean is not sent (its default
 * resolves).
 */
export function markReady(
  supabase: Client,
  matchId: string,
  opponentWeightSeen: number | null,
): Promise<TkResult<TimekeeperMatchState>> {
  return call(
    () => tks(supabase).rpc("mark_match_ready", { p_match_id: matchId, p_opponent_weight_seen: opponentWeightSeen }),
    stateOf,
  );
}

/** "Not my weight? Edit" in an own-weight match (B-03, B-34, B-40): this match's rated weight, never the profile. */
export function reweighOwnWeight(supabase: Client, matchId: string, weightLbs: number): Promise<TkResult<TimekeeperMatchState>> {
  return call(() => tks(supabase).rpc("reweigh_for_match", { p_match_id: matchId, p_weight: weightLbs }), stateOf);
}

/** "Opponent's weight looks off?" (B-18, B-35). */
export function flagOpponentWeight(supabase: Client, matchId: string): Promise<TkResult<TimekeeperMatchState>> {
  return call(() => tks(supabase).rpc("flag_opponent_weight", { p_match_id: matchId }), stateOf);
}

/**
 * The flagged athlete's answer: a new weight, or null for "My weight is
 * right". The answer also marks this athlete ready, so it carries the
 * flagger's rated weight as this phone shows it, raw (two decimals,
 * PM-TKS-38), exactly as `markReady` does (PM-TKS-56, Part 1 Revision 4): the
 * server refuses it with `weight_changed` when the flagger's weight moved,
 * and with `weight_seen_required` when it is null in an own-weight match.
 */
export function answerWeightFlag(
  supabase: Client,
  matchId: string,
  newWeightLbs: number | null,
  opponentWeightSeen: number | null,
): Promise<TkResult<TimekeeperMatchState>> {
  return call(
    () =>
      tks(supabase).rpc("answer_weight_flag", {
        p_match_id: matchId,
        p_new_weight: newWeightLbs,
        p_opponent_weight_seen: opponentWeightSeen,
      }),
    stateOf,
  );
}

/** The flagger's decision after an answer or a lapse; a cancel returns the cancelled match's state. */
export function decideWeightFlag(
  supabase: Client,
  matchId: string,
  decision: "continue" | "cancel",
): Promise<TkResult<TimekeeperMatchState>> {
  return call(() => tks(supabase).rpc("decide_weight_flag", { p_match_id: matchId, p_decision: decision }), stateOf);
}

export interface RepeatFlagger {
  athleteId: string;
  displayName: string;
  cancels: number;
  lastCancelAt: string;
  limitedUntil: string | null;
}

/** Athletes with 2 or more flag-then-cancels in the window (B-42); admins only. */
export function adminListRepeatFlaggers(supabase: Client, days = 7): Promise<TkResult<RepeatFlagger[]>> {
  return call(
    () => tks(supabase).rpc("admin_list_repeat_flaggers", { p_days: days }),
    (d) =>
      Array.isArray(d)
        ? rows(d).flatMap((r) =>
            str(r.athlete_id)
              ? [
                  {
                    athleteId: str(r.athlete_id) as string,
                    displayName: str(r.display_name) ?? "",
                    cancels: num(r.cancels) ?? 0,
                    lastCancelAt: str(r.last_cancel_at) ?? "",
                    limitedUntil: str(r.limited_until),
                  },
                ]
              : [],
          )
        : null,
  );
}

// --- Queue, picks and seat (Part 1 2.3) --------------------------------------

/** Add a person to the queue (B-05, B-06, B-49); asks at once when nothing is open. */
export function addTimekeeperToQueue(
  supabase: Client,
  matchId: string,
  inviteeId: string,
): Promise<TkResult<{ entryId: number; asked: boolean }>> {
  return call(
    () => tks(supabase).rpc("add_timekeeper_to_queue", { p_match_id: matchId, p_invitee_id: inviteeId }),
    (d) => (isRow(d) && d.ok === true ? { entryId: num(d.entry_id) ?? 0, asked: d.asked === true } : null),
  );
}

/** Remove a queued entry this athlete added. */
export function removeFromTimekeeperQueue(supabase: Client, matchId: string, inviteeId: string): Promise<TkResult<void>> {
  return call(() => tks(supabase).rpc("remove_from_timekeeper_queue", { p_match_id: matchId, p_invitee_id: inviteeId }), okVoid);
}

export interface ChallengePick {
  position: 1 | 2;
  athleteId: string;
  displayName: string;
}

function parsePicks(v: unknown): ChallengePick[] {
  return rows(v).flatMap((r) => {
    const athleteId = str(r.athlete_id);
    const position = num(r.position);
    return athleteId && (position === 1 || position === 2)
      ? [{ position: position as 1 | 2, athleteId, displayName: str(r.display_name) ?? "" }]
      : [];
  });
}

/** The challenger's pre-picks while the challenge is pending (B-08); replaces the whole set, at most 2. */
export function setChallengeTimekeeperPicks(
  supabase: Client,
  challengeId: string,
  inviteeIds: readonly string[],
): Promise<TkResult<ChallengePick[]>> {
  return call(
    () => tks(supabase).rpc("set_challenge_timekeeper_picks", { p_challenge_id: challengeId, p_invitee_ids: [...inviteeIds] }),
    (d) => (isRow(d) && d.ok === true ? parsePicks(d.picks) : null),
  );
}

/**
 * A challenge's pre-picks, for the opponent's prompt (P-TKS-02 frame 5):
 * the table under RLS (the challenger or the opponent), with the picked
 * athlete's name through the named foreign key (Part 1 4.1). Empty when none.
 */
export async function getChallengeTimekeeperPicks(supabase: Client, challengeId: string): Promise<TkResult<ChallengePick[]>> {
  const { data, error } = await (supabase as unknown as SupabaseClient)
    .from("challenge_timekeeper_picks")
    .select("position, invitee_id, invitee:athletes!challenge_timekeeper_picks_invitee_id_fkey(display_name)")
    .eq("challenge_id", challengeId)
    .order("position", { ascending: true });
  if (error) return { ok: false, error: mapTimekeeperError(error) };
  const list = Array.isArray(data) ? (data as unknown[]) : [];
  return {
    ok: true,
    data: rows(list).flatMap((r) => {
      const athleteId = str(r.invitee_id);
      const position = num(r.position);
      const invitee = isRow(r.invitee) ? r.invitee : null;
      return athleteId && (position === 1 || position === 2)
        ? [{ position: position as 1 | 2, athleteId, displayName: str(invitee?.display_name) ?? "" }]
        : [];
    }),
  };
}

/** Stamp `opened_at` once when the asked person opens the sheet (B-13; SEEN). */
export function markTimekeeperRequestOpened(supabase: Client, requestId: string): Promise<TkResult<{ openedAt: string }>> {
  return call(
    () => tks(supabase).rpc("mark_timekeeper_request_opened", { p_request_id: requestId }),
    (d) => (isRow(d) && d.ok === true ? { openedAt: str(d.opened_at) ?? "" } : null),
  );
}

export interface TimekeeperStandby {
  matchId: string;
  athletes: { athleteId: string; displayName: string }[];
  askedBy: { id: string; displayName: string };
  seated: { id: string; displayName: string };
  until: string;
  /** The server clock at the read. */
  serverNow: string | null;
}

/** The caller's standby entry (B-09), or null. */
export async function getMyTimekeeperStandby(supabase: Client): Promise<TkResult<TimekeeperStandby | null>> {
  const { data, error } = await tks(supabase).rpc("get_my_timekeeper_standby", {});
  if (error) return { ok: false, error: mapTimekeeperError(error) };
  if (data == null) return { ok: true, data: null };
  if (!isRow(data) || !str(data.match_id)) return { ok: false, error: { ...UNEXPECTED } };
  const by = isRow(data.asked_by) ? data.asked_by : {};
  const seated = isRow(data.seated) ? data.seated : {};
  return {
    ok: true,
    data: {
      matchId: str(data.match_id) as string,
      athletes: rows(data.athletes).flatMap((a) =>
        str(a.athlete_id) ? [{ athleteId: str(a.athlete_id) as string, displayName: str(a.display_name) ?? "" }] : [],
      ),
      askedBy: { id: str(by.id) ?? "", displayName: str(by.display_name) ?? "" },
      seated: { id: str(seated.id) ?? "", displayName: str(seated.display_name) ?? "" },
      until: str(data.until) ?? "",
      serverNow: str(data.server_now),
    },
  };
}

/** "Not now" from the standby banner. */
export function declineTimekeeperStandby(supabase: Client, matchId: string): Promise<TkResult<void>> {
  return call(() => tks(supabase).rpc("decline_timekeeper_standby", { p_match_id: matchId }), okVoid);
}

/** "Ask someone else instead": once per match, before the start (B-11). */
export function swapMatchTimekeeper(supabase: Client, matchId: string): Promise<TkResult<void>> {
  return call(() => tks(supabase).rpc("swap_match_timekeeper", { p_match_id: matchId }), okVoid);
}

/** "Keep looking (+5:00)" once per match (B-12). */
export function extendTimekeeperSearch(supabase: Client, matchId: string): Promise<TkResult<{ deadlineAt: string | null }>> {
  return call(
    () => tks(supabase).rpc("extend_timekeeper_search", { p_match_id: matchId }),
    (d) => (isRow(d) && d.ok !== false ? { deadlineAt: str(d.deadline_at) } : null),
  );
}

/** "Cancel match" on the 0:00 sheet: cancels as `no_timekeeper`. */
export function cancelTimekeeperSearch(supabase: Client, matchId: string): Promise<TkResult<void>> {
  return call(() => tks(supabase).rpc("cancel_timekeeper_search", { p_match_id: matchId }), okVoid);
}

export type SeatReleaseReason = "camera_denied" | "consent_refused";

/**
 * The seat ends at once, before the start, for a denied camera or a refused
 * consent (B-43, PM-TKS-28); after the start it is REASON_NOT_ALLOWED and the
 * shipped Leave applies. `leaveMatchAsTimekeeper` is unchanged.
 */
export function releaseTimekeeperSeat(
  supabase: Client,
  matchId: string,
  reason: SeatReleaseReason,
): Promise<TkResult<{ status: "pending"; reason: SeatReleaseReason }>> {
  return call(
    () => tks(supabase).rpc("release_timekeeper_seat", { p_match_id: matchId, p_reason: reason }),
    (d) =>
      isRow(d) && d.ok !== false && oneOf(d.status, ["pending"] as const)
        ? { status: "pending" as const, reason: oneOf(d.reason, ["camera_denied", "consent_refused"] as const) ?? reason }
        : null,
  );
}

// --- Pause, tick (Part 1 2.4) -------------------------------------------------

/** The timekeeper's pause at the tap's server-clock instant (B-16). */
export function pauseMatchAt(supabase: Client, matchId: string, tappedAt: string): Promise<TkResult<{ pausedAt: string }>> {
  return call(
    () => tks(supabase).rpc("pause_match_at", { p_match_id: matchId, p_tapped_at: tappedAt }),
    (d) => (isRow(d) && d.ok !== false && str(d.paused_at) ? { pausedAt: str(d.paused_at) as string } : null),
  );
}

/** Apply whatever per-match rule is due (plan 4.5); calling early or twice changes nothing. */
export function tickTimekeeperMatch(supabase: Client, matchId: string): Promise<TkResult<{ applied: string[] }>> {
  return call(
    () => tks(supabase).rpc("tick_timekeeper_match", { p_match_id: matchId }),
    (d) =>
      isRow(d) && d.ok === true
        ? { applied: Array.isArray(d.applied) ? d.applied.filter((x): x is string => typeof x === "string") : [] }
        : null,
  );
}

// --- Candidates, search, stats (Part 1 2.5, 3.5) -------------------------------

/** One person on the picker (Part 1 3.5). No rating (X-02). */
export interface TimekeeperCandidateCard {
  athleteId: string;
  displayName: string;
  avatarUrl: string | null;
  isLive: boolean;
  /** The shipped band id ("on_the_mat" or a band); null is NOT NEARBY. Never a distance. */
  distanceBand: string | null;
  friendOf: FriendOf;
  sameGym: boolean;
  timedForChallengerCount: number;
  timedForOpponentCount: number;
  pickedBy: "challenger" | "opponent" | null;
  busyAs: "timekeeper" | "competitor" | null;
  queueStatus: QueueEntryStatus | null;
}

export interface CandidateSections {
  recent: TimekeeperCandidateCard[];
  hereNow: TimekeeperCandidateCard[];
  friends: TimekeeperCandidateCard[];
}

function parseCard(r: Row): TimekeeperCandidateCard | null {
  const athleteId = str(r.athlete_id);
  if (!athleteId) return null;
  return {
    athleteId,
    displayName: str(r.display_name) ?? "",
    avatarUrl: str(r.avatar_url),
    isLive: r.is_live === true,
    distanceBand: str(r.distance_band),
    friendOf: oneOf(r.friend_of, FRIEND_OF),
    sameGym: r.same_gym === true,
    timedForChallengerCount: num(r.timed_for_challenger_count) ?? 0,
    timedForOpponentCount: num(r.timed_for_opponent_count) ?? 0,
    pickedBy: oneOf(r.picked_by, SIDES),
    busyAs: oneOf(r.busy_as, ["timekeeper", "competitor"] as const),
    queueStatus: oneOf(r.queue_status, QUEUE_STATUSES),
  };
}

const cards = (v: unknown) =>
  rows(v).flatMap((r) => {
    const c = parseCard(r);
    return c ? [c] : [];
  });

export function parseCandidateSections(data: unknown): CandidateSections | null {
  if (!isRow(data) || data.ok !== true) return null;
  return { recent: cards(data.recent), hereNow: cards(data.here_now), friends: cards(data.friends) };
}

/** RECENT, HERE NOW and FRIENDS for a pending timekeeper-mode match. */
export function getTimekeeperCandidateSections(supabase: Client, matchId: string): Promise<TkResult<CandidateSections>> {
  return call(() => supabase.rpc("get_timekeeper_candidates", { p_match_id: matchId }), parseCandidateSections);
}

/** The same sections for a pending challenge, before the match exists (the pre-pick list, P-TKS-01 frame 1). */
export function getChallengeTimekeeperCandidates(supabase: Client, challengeId: string): Promise<TkResult<CandidateSections>> {
  return call(
    () => tks(supabase).rpc("get_challenge_timekeeper_candidates", { p_challenge_id: challengeId }),
    parseCandidateSections,
  );
}

/** Server search from 3 letters (B-17); busy people come back with `busyAs` for a disabled row. */
export function searchTimekeeperCandidates(
  supabase: Client,
  matchId: string,
  query: string,
): Promise<TkResult<TimekeeperCandidateCard[]>> {
  return call(
    () => tks(supabase).rpc("search_timekeeper_candidates", { p_match_id: matchId, p_query: query }),
    (d) => (isRow(d) && d.ok === true ? cards(d.results) : null),
  );
}

export interface EndedSeat {
  matchId: string;
  reason: "away_prestart" | "seat_failed" | "camera_denied" | "consent_refused" | "swapped";
  endedAt: string;
  athletes: { athleteId: string; displayName: string }[];
}

export interface MyTimekeeping {
  match: MyTimekeepingMatch | null;
  /** The caller's seat that ended before the start in the last 10 minutes, with its reason (B-44). */
  endedSeat: EndedSeat | null;
}

function parseEndedSeat(v: unknown): EndedSeat | null {
  if (!isRow(v)) return null;
  const matchId = str(v.match_id);
  const reason = oneOf(v.reason, ["away_prestart", "seat_failed", "camera_denied", "consent_refused", "swapped"] as const);
  if (!matchId || !reason) return null;
  return {
    matchId,
    reason,
    endedAt: str(v.ended_at) ?? "",
    athletes: rows(v.athletes).flatMap((a) =>
      str(a.athlete_id) ? [{ athleteId: str(a.athlete_id) as string, displayName: str(a.display_name) ?? "" }] : [],
    ),
  };
}

/** The caller's in-flight timekeeper match and the reason of a recently ended seat (Part 1 3.3). */
export async function getMyTimekeeping(supabase: Client): Promise<TkResult<MyTimekeeping>> {
  const { data, error } = await supabase.rpc("get_my_timekeeping_match");
  if (error) return { ok: false, error: mapTimekeeperError(error) };
  if (data == null) return { ok: true, data: { match: null, endedSeat: null } };
  if (!isRow(data)) return { ok: false, error: { ...UNEXPECTED } };
  return {
    ok: true,
    data: { match: data.match_id == null ? null : parseMyTimekeepingMatch(data), endedSeat: parseEndedSeat(data.ended_seat) },
  };
}

/** "Timed N matches" (B-46): completed timekeeper-mode matches the caller timed. */
export function getMyTimekeepingStats(supabase: Client): Promise<TkResult<{ timedMatches: number }>> {
  return call(
    () => tks(supabase).rpc("get_my_timekeeping_stats", {}),
    (d) => (isRow(d) ? { timedMatches: num(d.timed_matches) ?? 0 } : null),
  );
}
