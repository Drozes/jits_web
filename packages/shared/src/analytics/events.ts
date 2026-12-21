/**
 * Product analytics vocabulary (PostHog, specs/posthog-analytics/spec.md
 * sections 5.1 and 7). Platform-free: names and property types only, no SDK.
 *
 * Property rules every call site follows (reviewers enforce):
 * - values are `string | number | boolean | null` only;
 * - the only ids allowed are `match_id`, `challenge_id` and `highlight_id`
 *   (the athlete's own `athletes.id` travels only as the distinct id);
 * - never an email, any name, username, Instagram handle, date of birth,
 *   gender, weight, gym, city, coordinates or accuracy, free text a user
 *   typed, a push token, or Supabase error message text.
 *
 * Phase 2 names are reserved in the spec (section 7) and are deliberately NOT
 * in this map until they are built: went_offline, challenge_outgoing_closed,
 * match_result_confirmed, timekeeper_requested, recording_blocked,
 * highlight_shared, athlete_profile_opened, rankings_filter_changed,
 * practice_match_completed, invite_link_opened.
 */

/** Property values PostHog receives. Never objects, arrays or free text. */
export type AnalyticsValue = string | number | boolean | null;

export type MatchMode = "self_run" | "timekeeper";
export type MatchViewerRole = "challenger" | "opponent" | "timekeeper";
export type AuthMethod = "email" | "google" | "apple";
export type SetupStep = "tos" | "identity" | "training";
/** Which signup the `signup_gk` flag chose (specs/signup-gk section 6). */
export type SignupFlow = "legacy" | "gk";
/** Where the flag value came from (spec 6.1 resolution order). */
export type SignupFlagSource = "override" | "remote" | "cache" | "default";
/**
 * What decided the flow for `signup_flow_resolved`: the flag's source, or
 * `"latch"` when the signup latch overrode the flag (flag on, an old-flow
 * signup already in progress kept on the old flow; spec 6.4).
 */
export type SignupFlowSource = SignupFlagSource | "latch";
/** The new flow's screens (spec section 5). */
export type OnboardingStep = "welcome" | "email" | "agreement" | "about" | "game" | "train" | "done";
/** The new flow's steps that save the athlete's answers (About you, Your game, Where you train). */
export type OnboardingSaveStep = "about" | "game" | "train";
/**
 * Why a step's save failed, from a closed set (never the field values, the
 * copy shown or the server's message):
 * - `validation`: the input was refused, on the device (a required answer
 *   missing) or by the server (a CHECK, a gym name or city refusal, a gym that
 *   already exists);
 * - `network`: no reply reached the app (offline, a timeout, a thrown call);
 * - `server`: any other failure (a server error, an unexpected reply, no
 *   athlete row or session on the device);
 * - `activation`: Train only, everything saved but the athlete is still not
 *   active.
 */
export type OnboardingStepErrorKind = "validation" | "network" | "server" | "activation";
export type ThemePreferenceValue = "system" | "light" | "dark";

/** Every event the apps may send, with its exact property shape. */
export interface AnalyticsEventMap {
  // Activation ladder
  signup_viewed: { has_invite: boolean };
  signup_submitted: { method: "email"; needs_email_confirmation: boolean; has_invite: boolean; flow: SignupFlow };
  /** `flow`: welcome is the new flow, signup the old one, login the flow decided this run (null before any). */
  signed_in: { method: AuthMethod; surface: "login" | "signup" | "welcome"; flow: SignupFlow | null };
  setup_step_viewed: { step: SetupStep; step_index: number; step_count: number; source: "profile_setup" };
  athlete_activated: { source: "profile_setup" | "invite_setup" | "onboarding"; free_agent: boolean };
  push_permission_result: { granted: boolean };
  // Signup G·K (specs/signup-gk section 10)
  signup_flow_resolved: { flow: SignupFlow; source: SignupFlowSource };
  onboarding_step_viewed: { step: OnboardingStep; step_index: number; has_invite: boolean };
  signup_consent_accepted: { error_shown: boolean };
  onboarding_step_completed: { step: OnboardingSaveStep; step_index: number };
  onboarding_step_error: { step: OnboardingSaveStep; kind: OnboardingStepErrorKind };
  push_priming_choice: { choice: "turn_on" | "not_now" };
  theme_changed: { preference: ThemePreferenceValue; surface: "welcome" | "profile" };
  // Arena
  went_live: { attempt: "tap" };
  go_live_failed: { reason: "error" | "ignored" };
  challenge_sent: { challenge_id: string; close_band: boolean };
  challenge_prompt_shown: { challenge_id: string; queued_count: number };
  challenge_accepted: { challenge_id: string; crossing: boolean };
  challenge_declined: { challenge_id: string; by: "user" | "busy" | "entered_other_match" };
  // Match
  match_started: { match_id: string; mode: MatchMode; role: MatchViewerRole; challenge_id: string | null };
  match_result_recorded: {
    match_id: string;
    mode: MatchMode;
    role: MatchViewerRole;
    result_type: "submission" | "draw";
    queued: boolean;
  };
  match_completed: { match_id: string; mode: MatchMode; role: MatchViewerRole };
  match_disputed: { match_id: string; mode: MatchMode; has_reason: boolean };
  match_abandoned: {
    match_id: string;
    mode: MatchMode;
    role: MatchViewerRole;
    stage: "before_start" | "live" | "after_live";
    reason: string; // a CODE from a closed set (spec section 7); never free text
  };
  timekeeper_request_answered: { match_id: string; accepted: boolean };
  // Video
  recording_started: { match_id: string };
  recording_stopped: { match_id: string; duration_s: number; truncated: boolean };
  /** A run started: a fresh recording, an automatic resume, or the athlete's Try again (jits-oibe.2). */
  video_upload_started: { match_id: string; trigger: "start" | "resume" | "retry" };
  /** The stall watchdog aborted a byte attempt that made no progress (jits-oibe.2). */
  video_upload_stalled: { match_id: string; attempt: number };
  video_upload_finished: {
    match_id: string;
    outcome: "uploaded" | "failed" | "abandoned";
    error_class: string | null; // UploadErrorClass code or abandon reason code
  };
  // Engagement
  highlight_viewed: { highlight_id: string; own: boolean; source: string };
  notification_opened: { type: string | null; kind: string | null; outcome: "routed" | "dropped_in_match" };
  invite_shared: { invite_kind: "join" | "challenge"; completed: boolean; activity_type: string | null };
}

export type AnalyticsEventName = keyof AnalyticsEventMap;
export type AnalyticsEventProps<E extends AnalyticsEventName> = AnalyticsEventMap[E];

/**
 * One entry per event, same order as the map. Typed as a Record so the
 * compiler fails when an event is added to the map but not here (or the
 * reverse): the runtime list can never drift from the type.
 */
const EVENT_NAME_SET: Record<AnalyticsEventName, true> = {
  signup_viewed: true,
  signup_submitted: true,
  signed_in: true,
  setup_step_viewed: true,
  athlete_activated: true,
  push_permission_result: true,
  signup_flow_resolved: true,
  onboarding_step_viewed: true,
  signup_consent_accepted: true,
  onboarding_step_completed: true,
  onboarding_step_error: true,
  push_priming_choice: true,
  theme_changed: true,
  went_live: true,
  go_live_failed: true,
  challenge_sent: true,
  challenge_prompt_shown: true,
  challenge_accepted: true,
  challenge_declined: true,
  match_started: true,
  match_result_recorded: true,
  match_completed: true,
  match_disputed: true,
  match_abandoned: true,
  timekeeper_request_answered: true,
  recording_started: true,
  recording_stopped: true,
  video_upload_started: true,
  video_upload_stalled: true,
  video_upload_finished: true,
  highlight_viewed: true,
  notification_opened: true,
  invite_shared: true,
};

/** Runtime list of names, same order as the map (for tests and a future web client). */
export const ANALYTICS_EVENT_NAMES: readonly AnalyticsEventName[] = Object.freeze(
  Object.keys(EVENT_NAME_SET) as AnalyticsEventName[],
);
