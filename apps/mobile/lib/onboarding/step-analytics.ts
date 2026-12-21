/**
 * Step completion and step errors for the new signup's saving steps (About
 * you, Your game, Where you train; jits-643p.24, specs/signup-gk section 10):
 * `onboarding_step_completed` when a step's save succeeded and the athlete
 * moves on, `onboarding_step_error` with a closed `kind` when it failed.
 * Only the step and the kind are sent: never a field value, the copy shown,
 * an error code or the server's message.
 */
import type { OnboardingSaveStep, OnboardingStepErrorKind } from "@jits/shared/analytics";
import { track } from "@/lib/analytics";
import { ONBOARDING_STEP_INDEX } from "./resolve-step";

/** The shape every step failure reduces to: a domain error, a gym error, or a bare PostgREST error as `raw`. */
export interface StepErrorLike {
  code?: string | null;
  raw?: { code?: string | null } | null;
}

/**
 * Domain codes that mean the server refused the input itself (spec 9.4 of
 * gym-signup-private-gyms for the gym ones): the athlete can fix it.
 */
const VALIDATION_CODES: ReadonlySet<string> = new Set([
  "GYM_NAME_INVALID",
  "GYM_NAME_BLOCKED",
  "CITY_REQUIRED",
  "GYM_EXISTS",
  "TOO_MANY_UNLISTED_GYMS",
  "GYM_NOT_SELECTABLE",
  "INVALID_INSTAGRAM_HANDLE",
  "INVALID_ARGUMENTS",
  "INVALID_WEIGHT",
]);

/**
 * The closed kind for a failed save:
 *  - nothing to look at (a thrown call) is `network`;
 *  - a refusal code above, or a SQLSTATE in class 22 (data exception) or 23
 *    (integrity, the CHECK on the handle) is `validation`;
 *  - a PostgREST error without a SQLSTATE is `network` (postgrest-js reports
 *    a failed fetch with an empty code);
 *  - anything else is `server`.
 */
export function stepErrorKind(error: StepErrorLike | null | undefined): Exclude<OnboardingStepErrorKind, "activation"> {
  if (!error) return "network";
  if (error.code && VALIDATION_CODES.has(error.code)) return "validation";
  const sqlstate = error.raw?.code ?? "";
  if (error.raw && !sqlstate) return "network";
  if (sqlstate.startsWith("22") || sqlstate.startsWith("23")) return "validation";
  return "server";
}

export function trackStepCompleted(step: OnboardingSaveStep): void {
  track("onboarding_step_completed", { step, step_index: ONBOARDING_STEP_INDEX[step] });
}

export function trackStepError(step: OnboardingSaveStep, kind: OnboardingStepErrorKind): void {
  track("onboarding_step_error", { step, kind });
}
