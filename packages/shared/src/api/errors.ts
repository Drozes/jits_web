import type { PostgrestError } from "@supabase/supabase-js";

/** Domain error codes mapped from RLS violations and RPC errors */
export type DomainErrorCode =
  | "MAX_PENDING_CHALLENGES"
  | "OPPONENT_INACTIVE"
  | "SELF_CHALLENGE"
  | "CHALLENGE_NOT_ACCEPTED"
  | "MATCH_ALREADY_EXISTS"
  | "VIDEO_ALREADY_EXISTS"
  | "MATCH_NOT_IN_PROGRESS"
  | "MATCH_NOT_PENDING"
  | "INVALID_RESULT"
  | "NOT_PARTICIPANT"
  | "SELF_CONVERSATION"
  | "INVALID_ATHLETE"
  | "SEND_REQUIRES_ACTIVE"
  | "SESSION_NOT_FOUND"
  | "SESSION_FULL"
  | "ALREADY_JOINED"
  | "SESSION_NOT_ACTIVE"
  | "NOT_SESSION_PARTICIPANT"
  | "WAIVER_REQUIRED"
  | "MATCH_NOT_PAUSED"
  | "ALREADY_CONFIRMED"
  | "ALREADY_DISPUTED"
  | "NOT_GYM_MANAGER"
  | "NOT_GYM_MEMBER"
  | "NOT_FOUNDER"
  | "LAST_FOUNDER"
  | "NOT_ADMIN"
  | "ATHLETE_NOT_FOUND"
  | "GYM_NOT_FOUND"
  | "MATCH_NOT_FOUND"
  | "VIDEO_FILE_MISSING"
  | "HIGHLIGHTS_DISABLED"
  | "HIGHLIGHT_NOT_FOUND"
  | "HIGHLIGHT_NOT_READY"
  | "HIGHLIGHT_SOURCE_NOT_READY"
  | "HIGHLIGHT_NO_MATCH"
  | "HIGHLIGHT_RENDER_IN_PROGRESS"
  | "HIGHLIGHT_RENDER_LIMIT"
  | "HIGHLIGHT_REGEN_UNAVAILABLE"
  | "HIGHLIGHT_REGEN_FAILED"
  | "HIGHLIGHT_REGEN_TIMEOUT"
  | "HIGHLIGHT_REGEN_EXPIRED"
  | "HIGHLIGHT_NOT_RETRYABLE"
  | "HIGHLIGHT_FEEDBACK_INVALID"
  | "HIGHLIGHT_FEEDBACK_LIMIT"
  | "HIGHLIGHT_BAD_SEGMENTS"
  | "HIGHLIGHT_SHARE_DISABLED"
  | "HIGHLIGHT_EVENT_REJECTED"
  | "DISPUTE_WINDOW_CLOSED"
  | "WEIGHT_CHANGED"
  | "INVALID_WEIGHT"
  | "WEIGHT_FLAGGED"
  | "WEIGHT_CHECK_PENDING"
  | "WEIGHT_RECHECK_PENDING"
  | "NOT_FLAGGED"
  | "OPPONENT_NOT_CHECKED"
  | "NO_CHALLENGE"
  | "INVITE_BOOKING_USE_PRESENCE"
  | "LOCATION_REQUIRED"
  | "PROXIMITY_REQUIRED"
  | "PROXIMITY_FAILED"
  | "NOT_AUTHORIZED"
  | "BLOCKED"
  // Timekeeper mode (jits_web specs/timekeeper-mode, jr_be 024). The two
  // busy codes come from the match INSERT trigger (R2), so any match
  // creation can raise them; the rest only from the timekeeper-mode RPCs,
  // mapped by `api/timekeeper.ts`.
  | "TIMEKEEPER_BUSY"
  | "ATHLETE_IN_TIMEKEEPER_MATCH"
  | "NOT_TIMEKEEPER_MODE"
  | "NOT_TIMEKEEPER"
  | "TIMEKEEPER_REQUIRED"
  | "TIMEKEEPER_ALREADY_SEATED"
  | "TIMEKEEPER_IS_COMPETITOR"
  | "TIMEKEEPER_UNAVAILABLE"
  | "TIMEKEEPER_NOT_RECORDING"
  | "TIMEKEEPER_MUST_RECORD"
  | "ATHLETES_NOT_READY"
  | "REQUEST_ALREADY_OPEN"
  | "REQUEST_CLOSED"
  | "NOT_REQUESTED"
  | "CONSENT_REQUIRED"
  | "MATCH_CANCELLED"
  | "MATCH_NOT_LIVE"
  | "RESULT_OWED"
  | "RESULT_CHANGED"
  | "EDIT_WINDOW_CLOSED"
  | "EDIT_CLOSED_DISPUTED"
  | "EDIT_CLOSED_CONFIRMED"
  | "EDIT_CLOSED_ADMIN"
  | "WEIGHT_CHECK_NOT_REQUIRED"
  | "NOT_AVAILABLE_IN_TIMEKEEPER_MODE"
  | "USE_END_MATCH_CLOCK"
  | "NO_OPEN_REVIEW"
  // Timekeeper mode, simplified (CONTRACT.md part 2 section 2.4): one per
  // typed refusal of the new RPCs, mapped by `api/timekeeper.ts`.
  | "WEIGHT_SEEN_REQUIRED"
  | "MATCH_STARTED"
  | "WEIGHT_EDIT_LIMIT"
  | "OWN_WEIGHT_RULES"
  | "FLAG_USED"
  | "FLAG_IN_PROGRESS"
  | "FLAG_NOT_OPEN"
  | "FLAG_ANSWER_LAPSED"
  | "FLAG_NOT_ANSWERED"
  | "FLAG_CANCEL_LIMITED"
  | "INVALID_ARGUMENTS"
  | "ALREADY_QUEUED"
  | "ALREADY_ASKED"
  | "QUEUE_FULL"
  | "QUEUE_ADDER_LIMIT"
  | "NOT_FOUND"
  | "NOT_YOURS"
  | "NOT_REMOVABLE"
  | "CHALLENGE_NOT_PENDING"
  | "TOO_MANY_PICKS"
  | "INVALID_PICK"
  | "UPDATE_REQUIRED"
  | "NOT_STANDBY"
  | "SWAP_USED"
  | "NOT_IN_DECISION"
  | "EXTENSION_USED"
  | "REASON_NOT_ALLOWED"
  | "ALREADY_PAUSED"
  | "PAUSE_TOO_LATE"
  | "RATE_LIMITED"
  | "QUERY_TOO_SHORT"
  // Unlisted gyms (jits_web specs/gym-signup-private-gyms 9.4), mapped by
  // `api/gyms.ts`.
  | "GYM_NAME_INVALID"
  | "GYM_NAME_BLOCKED"
  | "CITY_REQUIRED"
  | "GYM_EXISTS"
  | "TOO_MANY_UNLISTED_GYMS"
  | "GYM_NOT_SELECTABLE"
  | "INVALID_INSTAGRAM_HANDLE"
  | "ADMIN_GYM_ACTION_FAILED"
  | "GYM_CHANGED_RETRY"
  // Friend requests (PFA contract section 5), mapped by `api/friend-requests.ts`.
  | "FRIEND_REQUESTS_DISABLED"
  | "ALREADY_FRIENDS"
  | "FRIEND_REQUEST_COOLDOWN"
  | "FRIEND_REQUEST_RATE_LIMITED"
  | "FRIEND_REQUEST_NOT_FOUND"
  // Connect Claude (jr_be spec 027, contracts 12.3), mapped by
  // `api/claude-link.ts`.
  | "STAFF_LINK_NOT_ALLOWED"
  | "STAFF_LINK_SIGN_IN_METHOD"
  | "STAFF_LINK_ACCOUNT_CHECK"
  | "STAFF_LINK_LOCKED"
  | "STAFF_LINK_CODE_NOT_VALID"
  | "STAFF_LINK_COMPUTER_GONE"
  | "STAFF_LINK_OFF"
  | "STAFF_LINK_ALERTS_NOT_READY"
  | "STAFF_LINK_TOO_MANY"
  | "STAFF_LINK_UPDATE_APP"
  | "STAFF_LINK_REQUEST_GONE"
  | "STAFF_LINK_OFFLINE"
  | "RLS_VIOLATION"
  | "RPC_MISSING"
  | "UNKNOWN";

export interface DomainError {
  code: DomainErrorCode;
  message: string;
  raw?: PostgrestError;
}

export type Result<T> =
  | { ok: true; data: T }
  | { ok: false; error: DomainError };

/** Map hint strings from RAISE EXCEPTION ... USING HINT to domain codes */
const HINT_TO_CODE: Record<string, { code: DomainErrorCode; message: string }> =
  {
    not_participant: {
      code: "NOT_PARTICIPANT",
      message: "You are not a participant in this match.",
    },
    not_found: { code: "UNKNOWN", message: "Match not found." },
    match_not_found: { code: "MATCH_NOT_FOUND", message: "Match not found." },
    invalid_status: {
      code: "MATCH_NOT_PENDING",
      message: "This match has already been started.",
    },
    invalid_result: {
      code: "INVALID_RESULT",
      message: "Invalid result type.",
    },
    missing_fields: {
      code: "INVALID_RESULT",
      message: "A submission needs a winner, a submission type and a finish time.",
    },
    invalid_winner: {
      code: "NOT_PARTICIPANT",
      message: "Winner is not a participant in this match.",
    },
    invalid_submission_type: {
      code: "INVALID_RESULT",
      message: "Invalid submission type.",
    },
    invalid_finish_time: {
      code: "INVALID_RESULT",
      message: "Finish time must be at least 0:01 and no later than the end of the match.",
    },
    not_accepted: {
      code: "CHALLENGE_NOT_ACCEPTED",
      message: "Challenge has not been accepted yet.",
    },
    session_not_found: {
      code: "SESSION_NOT_FOUND",
      message: "Session not found.",
    },
    session_full: {
      code: "SESSION_FULL",
      message: "This session is full.",
    },
    already_joined: {
      code: "ALREADY_JOINED",
      message: "You have already joined this session.",
    },
    session_not_active: {
      code: "SESSION_NOT_ACTIVE",
      message: "This session is not currently active.",
    },
    not_session_participant: {
      code: "NOT_SESSION_PARTICIPANT",
      message: "You are not a participant in this session.",
    },
    waiver_required: {
      code: "WAIVER_REQUIRED",
      message: "You must sign the waiver before joining.",
    },
    match_not_paused: {
      code: "MATCH_NOT_PAUSED",
      message: "Match is not currently paused.",
    },
    already_confirmed: {
      code: "ALREADY_CONFIRMED",
      message: "You have already confirmed this result.",
    },
    dispute_window_closed: {
      code: "DISPUTE_WINDOW_CLOSED",
      message: "Results lock 24 hours after the match. This one can no longer be disputed.",
    },
    not_authorized: {
      code: "NOT_AUTHORIZED",
      message: "Only the athletes in this match can control it.",
    },
    already_disputed: {
      code: "ALREADY_DISPUTED",
      message: "This result has already been disputed.",
    },
    already_paused: {
      code: "MATCH_NOT_IN_PROGRESS",
      message: "Match is already paused.",
    },
    not_gym_manager: {
      code: "NOT_GYM_MANAGER",
      message: "You are not a manager of this gym.",
    },
    not_member: {
      code: "NOT_GYM_MEMBER",
      message: "This athlete is not a member of your gym.",
    },
    not_founder: {
      code: "NOT_FOUNDER",
      message: "Only a founder can change platform roles.",
    },
    last_founder: {
      code: "LAST_FOUNDER",
      message: "Cannot remove the last founder.",
    },
    athlete_not_found: {
      code: "ATHLETE_NOT_FOUND",
      message: "That athlete could not be found.",
    },
    // A block between the pair (jr_be-m2s): the server refuses a challenge
    // either way.
    blocked: {
      code: "BLOCKED",
      message: "You can't challenge this athlete.",
    },
    gym_not_found: {
      code: "GYM_NOT_FOUND",
      message: "That gym could not be found.",
    },
    not_admin: {
      code: "NOT_ADMIN",
      message: "You need admin access to do that.",
    },
    // Face-off weight checks (jr_be-ahn.4): check_opponent_weight,
    // reweigh_for_match and the start_match weight gate.
    weight_changed: {
      code: "WEIGHT_CHANGED",
      message: "Their weight just changed. Check it again.",
    },
    invalid_weight: {
      code: "INVALID_WEIGHT",
      message: "Enter a weight between 0 and 500 lbs.",
    },
    weight_flagged: {
      code: "WEIGHT_FLAGGED",
      message: "A weigh-in was flagged. The match is on hold until it is resolved.",
    },
    weight_check_pending: {
      code: "WEIGHT_CHECK_PENDING",
      message: "Both athletes need to confirm each other's weigh-in first.",
    },
    weight_recheck_pending: {
      code: "WEIGHT_RECHECK_PENDING",
      message: "A new weigh-in needs to be checked before the match can start.",
    },
    not_flagged: {
      code: "NOT_FLAGGED",
      message: "You have no open flag on this match.",
    },
    opponent_not_checked: {
      code: "OPPONENT_NOT_CHECKED",
      message: "Your opponent hasn't checked your weigh-in yet.",
    },
    // An invite booking starts only when both athletes report being on the
    // same mat (report_match_presence), never via start_match_from_challenge
    // or a direct matches INSERT (jr_be A5, 20261001100400).
    invite_booking_use_presence: {
      code: "INVITE_BOOKING_USE_PRESENCE",
      message: "This match starts when you're both on the mat. Open your booking to check in.",
    },
    // match_location_required (jr_be 016 addendum): Go Live needs a fresh
    // go_live reading, and an Arena start needs both athletes on one mat.
    location_required: {
      code: "LOCATION_REQUIRED",
      message: "Turn on location to go live.",
    },
    proximity_required: {
      code: "PROXIMITY_REQUIRED",
      message: "You need to be on the same mat as your opponent to start.",
    },
    proximity_failed: {
      code: "PROXIMITY_FAILED",
      message: "You need to be on the same mat as your opponent to start.",
    },
    no_challenge: {
      code: "NO_CHALLENGE",
      message: "Weight checks apply to Arena matches only.",
    },
    // Timekeeper mode R2 (jr_be 024 3.4): the match INSERT trigger refuses a
    // new match for a seated timekeeper, or for a competitor of an active
    // timekeeper-mode match. It fires only while such a match exists, so it
    // changes nothing for the two-athlete flow. DETAIL (`raw.details`) is the
    // busy athlete's id, so the Arena chokepoint (`lib/arena/challenge-api.ts`,
    // slice M6) shows the deck toast for the right side: TK-E2 when the
    // viewer is the busy one, TK-E3 with the busy athlete's name otherwise.
    // This table knows neither, so the message is the deck's subject-free
    // busy wording, true whoever reads it (TK-P8, TK-P9; spec 14.9 X1),
    // pinned to the app's `timekeeper-copy.ts` by `timekeeper-copy.test.ts`.
    timekeeper_busy: {
      code: "TIMEKEEPER_BUSY",
      message: "Timekeeping another match",
    },
    athlete_in_timekeeper_match: {
      code: "ATHLETE_IN_TIMEKEEPER_MATCH",
      message: "Running their own match",
    },
    // Timekeeper mode, simplified: the two-athlete own-weight start (the
    // shared `startMatch`) is refused until both server ready rows exist
    // (B-33). A legacy start never raises it.
    athletes_not_ready: {
      code: "ATHLETES_NOT_READY",
      message: "Both athletes need to be ready.",
    },
    // Highlight reels (jr_be spec 015 section 9.5). The same table serves the
    // RPCs (P0001 HINT) and the highlight-regenerate edge function's
    // {ok:false,error:{hint}} body, via domainErrorFromHint.
    highlight_no_athlete: {
      code: "ATHLETE_NOT_FOUND",
      message: "Sign in to see your highlight.",
    },
    highlight_not_participant: {
      code: "NOT_PARTICIPANT",
      message: "You are not in this match.",
    },
    highlight_clips_disabled: {
      code: "HIGHLIGHTS_DISABLED",
      message: "Highlight reels are paused right now.",
    },
    highlight_not_found: {
      code: "HIGHLIGHT_NOT_FOUND",
      message: "That highlight no longer exists.",
    },
    highlight_not_ready: {
      code: "HIGHLIGHT_NOT_READY",
      message: "Your highlight isn't ready yet.",
    },
    // The SOURCE video is gone or not analysed (retry_highlight_render,
    // request_highlight_clip): about the match video, not the reel.
    highlight_source_not_ready: {
      code: "HIGHLIGHT_SOURCE_NOT_READY",
      message: "Your match video isn't available for a highlight right now.",
    },
    // jr_be-0qf: the video's analysis found no match, so no reel can be
    // made (manual clip / regenerate). The UI never offers those actions for
    // a no_match video; this is the safety net.
    highlight_no_match: {
      code: "HIGHLIGHT_NO_MATCH",
      message: "No match was detected in this video, so there's no highlight reel.",
    },
    highlight_render_in_progress: {
      code: "HIGHLIGHT_RENDER_IN_PROGRESS",
      message: "A new version is already being made.",
    },
    highlight_render_limit: {
      code: "HIGHLIGHT_RENDER_LIMIT",
      message: "You've used all versions for this reel.",
    },
    highlight_regen_unavailable: {
      code: "HIGHLIGHT_REGEN_UNAVAILABLE",
      message: "This reel can't be regenerated.",
    },
    highlight_regen_ai_failed: {
      code: "HIGHLIGHT_REGEN_FAILED",
      message: "We couldn't work out a better cut. Try different feedback.",
    },
    // 409 from highlight-regenerate: the AI answer came back after its 150 s
    // window, nothing was rendered; the feedback row is stored.
    highlight_regen_expired: {
      code: "HIGHLIGHT_REGEN_EXPIRED",
      message: "That took too long. Try again.",
    },
    highlight_not_retryable: {
      code: "HIGHLIGHT_NOT_RETRYABLE",
      message: "This reel doesn't need a retry.",
    },
    highlight_bad_feedback: {
      code: "HIGHLIGHT_FEEDBACK_INVALID",
      message: "We couldn't save that feedback.",
    },
    // Split out of HIGHLIGHT_FEEDBACK_INVALID (spec 9.5 lumps them) at the
    // B6 implementer's request: it is a 409 rate cap, not a bad payload.
    highlight_feedback_limit: {
      code: "HIGHLIGHT_FEEDBACK_LIMIT",
      message: "You've sent a lot of feedback on this reel. Try again later.",
    },
    highlight_bad_segments: {
      code: "HIGHLIGHT_BAD_SEGMENTS",
      message: "Those moments can't make a reel.",
    },
    highlight_too_long: {
      code: "HIGHLIGHT_BAD_SEGMENTS",
      message: "Those moments can't make a reel.",
    },
    highlight_too_short: {
      code: "HIGHLIGHT_BAD_SEGMENTS",
      message: "Those moments can't make a reel.",
    },
    highlight_segment_out_of_range: {
      code: "HIGHLIGHT_BAD_SEGMENTS",
      message: "Those moments can't make a reel.",
    },
    // Share funnel (jr_be spec 015 section 16.3.5). The kill switch hit
    // server side by prepare_highlight_share.
    highlight_share_disabled: {
      code: "HIGHLIGHT_SHARE_DISABLED",
      message: "Sharing is turned off right now.",
    },
    // Telemetry / seen-marker refusals. NEVER shown: share events are
    // fire-and-forget and mark_highlight_seen failing changes nothing visible.
    highlight_bad_event: {
      code: "HIGHLIGHT_EVENT_REJECTED",
      message: "That event was rejected.",
    },
    highlight_event_limit: {
      code: "HIGHLIGHT_EVENT_REJECTED",
      message: "That event was rejected.",
    },
    // Friend requests (PFA contract section 5, jr_be BE-B). The friend flows
    // raise `friend_request_blocked`, never `blocked`, so the challenge copy
    // of `blocked` above stays right.
    friend_requests_disabled: {
      code: "FRIEND_REQUESTS_DISABLED",
      message: "Friend requests aren't available yet.",
    },
    cannot_friend_self: {
      code: "INVALID_ATHLETE",
      message: "You can't add yourself.",
    },
    already_friends: {
      code: "ALREADY_FRIENDS",
      message: "You're already friends.",
    },
    friend_request_blocked: {
      code: "BLOCKED",
      message: "You can't add this athlete.",
    },
    friend_request_cooldown: {
      code: "FRIEND_REQUEST_COOLDOWN",
      message: "You can't send a request right now.",
    },
    friend_request_rate_limited: {
      code: "FRIEND_REQUEST_RATE_LIMITED",
      message: "You've sent a lot of requests today. Try again tomorrow.",
    },
    friend_request_not_found: {
      code: "FRIEND_REQUEST_NOT_FOUND",
      message: "This request is no longer open.",
    },
    // No caller session. There is no dedicated session-expired code; this
    // follows the repo precedent (mutations.ts GYM_INSTAGRAM_HINT_ERRORS):
    // UNKNOWN with sign-in-again copy.
    not_authenticated: {
      code: "UNKNOWN",
      message: "Please sign in again.",
    },
  };

/** Own-property lookup, so a hint like "constructor" never hits the prototype. */
function lookupHint(
  hint: string | null | undefined,
): { code: DomainErrorCode; message: string } | undefined {
  if (!hint || !Object.prototype.hasOwnProperty.call(HINT_TO_CODE, hint)) {
    return undefined;
  }
  return HINT_TO_CODE[hint];
}

/**
 * Map a backend HINT code to a domain error. Known hints get the table's
 * user-safe message; an unknown or missing hint is UNKNOWN carrying `message`
 * (or a generic fallback). Used for RPC errors (via mapPostgrestError) and for
 * edge-function error bodies that carry a hint, so there is one table.
 */
export function domainErrorFromHint(
  hint: string | null | undefined,
  message?: string | null,
): DomainError {
  const mapped = lookupHint(hint);
  if (mapped) return { ...mapped };
  return { code: "UNKNOWN", message: message || "Something went wrong." };
}

/** Map a PostgrestError to a domain error */
export function mapPostgrestError(
  error: PostgrestError,
  context?: string,
): DomainError {
  // P0001 = business logic RAISE EXCEPTION — use hint for mapping
  if (error.code === "P0001" && error.hint) {
    const mapped = lookupHint(error.hint);
    if (mapped) return { ...mapped, raw: error };
  }

  if (error.code === "42501") {
    // RLS violation — infer from context
    if (context === "challenge_create") {
      return {
        code: "MAX_PENDING_CHALLENGES",
        message: "You already have 3 pending challenges.",
        raw: error,
      };
    }
    return { code: "RLS_VIOLATION", message: error.message, raw: error };
  }

  if (error.code === "23505") {
    // Unique constraint violation — infer from context
    if (context === "session_join") {
      return {
        code: "ALREADY_JOINED",
        message: "You have already joined this session.",
        raw: error,
      };
    }
    if (context === "match_video_create") {
      // uq_match_video_uploader: one video row per (match, uploader).
      return {
        code: "VIDEO_ALREADY_EXISTS",
        message: "A video has already been uploaded for this match.",
        raw: error,
      };
    }
    return {
      code: "MATCH_ALREADY_EXISTS",
      message: "A match already exists for this challenge.",
      raw: error,
    };
  }

  return { code: "UNKNOWN", message: error.message, raw: error };
}

/** Map an RPC JSONB error response to a domain error */
export function mapRpcError(response: {
  success: boolean;
  error?: string;
}): DomainError {
  const msg = response.error ?? "Unknown error";

  if (msg.includes("not accepted") || msg.includes("not in accepted"))
    return { code: "CHALLENGE_NOT_ACCEPTED", message: msg };
  if (msg.includes("not in_progress") || msg.includes("not in progress"))
    return { code: "MATCH_NOT_IN_PROGRESS", message: msg };
  if (msg.includes("not pending"))
    return { code: "MATCH_NOT_PENDING", message: msg };
  if (msg.includes("not a participant"))
    return { code: "NOT_PARTICIPANT", message: msg };
  if (msg.includes("Invalid result") || msg.includes("invalid result"))
    return { code: "INVALID_RESULT", message: msg };
  if (msg.includes("yourself"))
    return { code: "SELF_CONVERSATION", message: msg };
  if (msg.includes("not found or not active"))
    return { code: "INVALID_ATHLETE", message: msg };

  return { code: "UNKNOWN", message: msg };
}
