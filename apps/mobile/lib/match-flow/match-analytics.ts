import { trackOnce } from "@/lib/analytics";
import type { MatchCancelReason } from "@jits/shared/api/queries";
import type { MatchRoles } from "./match-roles";
import type { MatchStep } from "./step-router";

/**
 * Product analytics for the match flow (specs/posthog-analytics, section 7,
 * events 13, 15 and 17). Each per-match event is sent at most once per match
 * per JS runtime (`trackOnce`, keyed by the match id), so the several paths
 * that reach it (both phones racing the start, every way into `summary`,
 * every exit) count once and the first cause wins. Roles unknown (no
 * `MatchFlowProvider`, a viewer with no role): nothing is sent.
 */

/** The `match_abandoned` reason: a code from this closed set, never free text. */
export type MatchAbandonReason =
  | "self_left"
  | "timekeeper_left"
  | "voided"
  | "cancelled"
  | "lost_seat"
  | MatchCancelReason
  | "no_longer_timekeeper";

export type MatchAbandonStage = "before_start" | "live" | "after_live";

type RolesInput = Pick<MatchRoles, "mode" | "viewer"> | null | undefined;

/** The stage of an exit, from the step it happened on (none yet: before the start). */
export function abandonStage(step: MatchStep | null | undefined): MatchAbandonStage {
  if (step == null || step === "crew" || step === "weight" || step === "ready") return "before_start";
  if (step === "live") return "live";
  return "after_live";
}

export function trackMatchStarted(matchId: string, roles: RolesInput, challengeId: string | null | undefined): void {
  if (!roles) return;
  trackOnce(`match_started:${matchId}`, "match_started", {
    match_id: matchId,
    mode: roles.mode,
    role: roles.viewer,
    challenge_id: challengeId ?? null,
  });
}

export function trackMatchCompleted(matchId: string, roles: RolesInput): void {
  if (!roles) return;
  trackOnce(`match_completed:${matchId}`, "match_completed", {
    match_id: matchId,
    mode: roles.mode,
    role: roles.viewer,
  });
}

export function trackMatchAbandoned(
  matchId: string,
  roles: RolesInput,
  stage: MatchAbandonStage,
  reason: MatchAbandonReason,
): void {
  if (!roles) return;
  trackOnce(`match_abandoned:${matchId}`, "match_abandoned", {
    match_id: matchId,
    mode: roles.mode,
    role: roles.viewer,
    stage,
    reason,
  });
}
