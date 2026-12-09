/**
 * The match wizard's steps, and the pure mapping from a match's persisted DB
 * state to the step the wizard mounts on (timekeeper mode spec 6.2).
 *
 * Steps, in order. The order is also time order: the wizard's own setter
 * never moves to an earlier step (`use-wizard-sync.ts`), and the reconciler
 * moves back only where `step-transitions.ts` allows it: the initial
 * correction both modes have (on the first snapshot it moves an athlete who
 * has not confirmed from `summary` back to `confirm`, jits-bmei,
 * `planReconcile` in `reconcile.ts`), and the two timekeeper-mode moves.
 *   - `crew`    : timekeeper mode only, athletes only: pick a timekeeper
 *                 (pending, nobody seated). Never reached by a two-athlete match.
 *   - `weight`  : the face-off weigh-in. Each athlete confirms their own
 *                 weight, and checks the opponent's where weight checks are on.
 *                 The timekeeper's one combined face-off screen.
 *   - `ready`   : the face-off ready check. Two-athlete: each athlete taps
 *                 Ready; once both are ready each device calls `start_match`
 *                 (the loser of that race reads the started match) and both
 *                 move to `live`. Timekeeper mode: ready is server state and
 *                 the timekeeper starts.
 *   - `live`    : the countdown, then the clock: pause / resume, hold to end.
 *   - `end`     : transient, the moment after the end; advances to `result`.
 *   - `result`  : record a submission (winner, finish, time) or a draw.
 *   - `confirm` : an athlete confirms or disputes the recorded result.
 *   - `summary` : the verdict and rating change, then the exit; the
 *                 timekeeper's done screen.
 *
 * The practice match draws its header from its own list (`PRACTICE_STEPS` in
 * `lib/practice/constants.ts`), so a change here never moves that header.
 */
import type { MatchMode, ViewerRole, WeightRules } from "./match-roles";

export type MatchStep =
  | "crew"
  | "weight"
  | "ready"
  | "live"
  | "end"
  | "result"
  | "confirm"
  | "summary";

export const MATCH_STEPS: readonly MatchStep[] = [
  "crew",
  "weight",
  "ready",
  "live",
  "end",
  "result",
  "confirm",
  "summary",
] as const;

/** The match fields the routing reads; the timekeeper-mode ones are absent on a two-athlete match. */
export interface MatchLike {
  status: string;
  /** The seated timekeeper (timekeeper mode). */
  timekeeper_id?: string | null;
  /** The timekeeper ended the clock (timekeeper mode; status stays `in_progress`). */
  ended_at?: string | null;
  /** Why a cancelled match was cancelled (`weight_dispute` routes an own-weight athlete to the NO CONTEST screen). */
  cancel_reason?: string | null;
}

/** The part of `MatchRoles` the routing reads. */
export interface RouteRoles {
  mode: MatchMode;
  viewer: ViewerRole;
  me: { athleteId: string } | null;
  /**
   * The weight rules (`MatchCaps.weightRules`, D-9). Required, so no caller
   * can drop it and fall back to another routing without a type error
   * (REVIEW-FOUNDATION-r1 M3). Timekeeper mode routes on `mode` alone; the
   * rules pick the two-athlete own-weight flow.
   */
  caps: { weightRules: WeightRules };
}

/** The match is on the own-weight rules (D-9): every timekeeper-mode match, or a two-athlete match the server snapshot as own-weight. */
export function ownWeightRules(roles: { mode?: MatchMode; caps: { weightRules: WeightRules } }): boolean {
  return roles.mode === "timekeeper" || roles.caps.weightRules === "own_only";
}

/**
 * An own-weight match cancelled by the weight check (`weight_dispute`), seen
 * by one of its athletes: the NO CONTEST screen on `summary` (P-TKS-04 frame
 * 7), never an exit with a toast. The timekeeper exits with its toast.
 */
export function isWeightDisputeNoContest(
  match: { status: string; cancelReason: string | null },
  roles: { mode?: MatchMode; viewer?: ViewerRole; me: { athleteId: string } | null; caps: { weightRules: WeightRules } },
): boolean {
  return (
    match.status === "cancelled" &&
    match.cancelReason === "weight_dispute" &&
    roles.viewer !== "timekeeper" &&
    roles.me != null &&
    ownWeightRules(roles)
  );
}

/** The part of the timekeeper-mode state (`get_timekeeper_match_state`) the routing reads. */
export interface RouteTimekeeperState {
  ready: readonly { athleteId: string }[];
}

/**
 * Returns the step the wizard should mount on. Without roles, or for a
 * legacy two-athlete match, the shipped status mapping (`selfRunStep`),
 * unchanged. An own-weight athlete's weight-dispute no contest comes first
 * (`summary`), then timekeeper mode, then the own-weight two-athlete flow
 * (one face-off, `ready`). Pure / side-effect free so it can be reused in tests.
 */
export function getCurrentStep(
  match: MatchLike,
  roles?: RouteRoles | null,
  // Kept for the callers' signature; the merged face-off no longer reads the ready rows (section 5.2).
  _tkState?: RouteTimekeeperState | null,
): MatchStep {
  if (roles && isWeightDisputeNoContest({ status: match.status, cancelReason: match.cancel_reason ?? null }, roles)) {
    return "summary";
  }
  if (roles?.mode === "timekeeper") return timekeeperStep(match, roles);
  if (roles && ownWeightRules(roles)) return ownWeightStep(match);
  return selfRunStep(match);
}

/**
 * A two-athlete match on the own-weight rules (D-9): the weigh-in and the
 * ready check are one face-off (`ready`); every later status maps as the
 * shipped flow does.
 */
function ownWeightStep(match: MatchLike): MatchStep {
  return match.status === "pending" ? "ready" : selfRunStep(match);
}

/** The two-athlete flow: the step from the status alone. */
function selfRunStep(match: MatchLike): MatchStep {
  switch (match.status) {
    case "pending":
      return "weight";
    case "in_progress":
      return "live";
    case "completed":
      return "summary";
    case "disputed":
      // Disputed matches surface in the summary state so users can see
      // what happened and exit; the wizard does not let them re-record.
      return "summary";
    case "voided":
      // An admin voided a disputed result (resolve_dispute). Terminal: mount
      // on the summary, whose only action is the exit, never on the weight
      // step, whose confirm would walk a finished match into a ready check.
      // The reconciler's first snapshot then exits with a "Match voided"
      // toast (planReconcile exits voided even from the summary).
      return "summary";
    default:
      // Includes `cancelled`: the reconciler's first snapshot exits it.
      return "weight";
  }
}

/**
 * Timekeeper mode (spec 6.2; CONTRACT.md part 2 section 5). Athletes pick on
 * `crew` until someone is seated, then the one merged face-off, `ready`,
 * whatever the state says (P-TKS-03; `weight` never mounts for an athlete).
 * The timekeeper has one combined face-off screen. Once the clock has ended
 * everyone is on `result` (the athletes' waiting view, the timekeeper's
 * form), and a completed match is `summary` for everyone: the athletes'
 * verdict with no confirm (D-8), the timekeeper's done screen.
 */
function timekeeperStep(match: MatchLike, roles: RouteRoles): MatchStep {
  const athlete = roles.viewer !== "timekeeper";
  switch (match.status) {
    case "pending":
      if (!match.timekeeper_id) return athlete ? "crew" : "weight";
      return athlete ? "ready" : "weight";
    case "in_progress":
      return match.ended_at ? "result" : "live";
    case "completed":
    case "disputed":
    case "voided":
      return "summary";
    default:
      // Includes `cancelled`: the reconciler's first snapshot exits it with
      // its reason. A step with no face-off channel, so nothing is sent.
      return athlete ? "crew" : "weight";
  }
}
