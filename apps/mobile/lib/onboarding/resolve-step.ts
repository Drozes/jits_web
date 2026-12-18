/**
 * The new signup's step resolver (specs/signup-gk 7.2, PM8): the step to show
 * is derived from server state, never from local memory, so a killed app, a
 * flag flip or a second device all resume at the right step. Pure.
 *
 *  1. Not signed in: `welcome`.
 *  2. Athlete row missing (after the loader's one retry): `agreement` (the
 *     Agreement screen inserts the row as the old wizard does).
 *  3. Active: `done` straight after activation in this session, else
 *     `invite-claim` when an invite is pending, else `home`.
 *  4. No current-version acceptance: `agreement`. A legacy `app-liability-v1`
 *     ack alone never skips it (6.6: old-flow ToS, then the new flow, shows
 *     Agreement once).
 *  5. Missing first_name, last_name or date_of_birth: `about`.
 *  6. Missing gender or current_weight: `game`.
 *  7. Otherwise: `train`.
 */
import { ATHLETE_STATUS } from "@jits/shared/constants";

export type OnboardingRoutedStep = "welcome" | "agreement" | "about" | "game" | "train" | "done";
export type ResolvedOnboardingStep = OnboardingRoutedStep | "home" | "invite-claim";
/** Screens under `app/onboarding/`; `email` is reached from Welcome only. */
export type OnboardingScreen = OnboardingRoutedStep | "email";

/** The athlete columns the resolver reads (a subset of the auth guard row). */
export interface OnboardingAthlete {
  status: string | null;
  first_name?: string | null;
  last_name?: string | null;
  date_of_birth?: string | null;
  gender?: string | null;
  current_weight?: number | null;
}

export interface OnboardingState {
  signedIn: boolean;
  athlete: OnboardingAthlete | null;
  /**
   * Agreement is done: `isAcceptanceSatisfied(get_my_legal_acceptance(), BUNDLE_LEGAL_VERSIONS)`,
   * i.e. current on the server OR equal to this bundle's own EN versions (S1 contract rule 2).
   */
  hasCurrentAcceptance: boolean;
  /** The legacy `app-liability-v1` acknowledgement. Informational: never skips Agreement. */
  hasLegacyAck: boolean;
  /** The athlete was activated by the new flow in this app session. */
  justActivated: boolean;
  hasPendingInvite?: boolean;
}

function filled(value: string | null | undefined): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

export function resolveOnboardingStep(state: OnboardingState): ResolvedOnboardingStep {
  if (!state.signedIn) return "welcome";
  const a = state.athlete;
  if (!a) return "agreement";
  if (a.status === ATHLETE_STATUS.ACTIVE) {
    if (state.justActivated) return "done";
    return state.hasPendingInvite ? "invite-claim" : "home";
  }
  if (!state.hasCurrentAcceptance) return "agreement";
  if (!filled(a.first_name) || !filled(a.last_name) || !filled(a.date_of_birth)) return "about";
  if (!filled(a.gender) || typeof a.current_weight !== "number" || !Number.isFinite(a.current_weight)) {
    return "game";
  }
  return "train";
}

/** Counted step numbers for the "N of 4" bar; 0 for welcome, email and done. */
export const ONBOARDING_STEP_INDEX: Record<OnboardingScreen, number> = {
  welcome: 0,
  email: 0,
  agreement: 1,
  about: 2,
  game: 3,
  train: 4,
  done: 0,
};

const COUNTED: ReadonlySet<OnboardingScreen> = new Set(["agreement", "about", "game", "train"]);

/**
 * Whether `screen` may stay mounted when the resolver says `resolved` (the
 * per-step guard). The resolved step itself; Email while signed out
 * (Welcome's "Continue with email"); and an EARLIER counted step than the
 * resolved one (the step bar's back chevron). Never a later step, so a deep
 * link or a stale back stack cannot skip Agreement or a missing field.
 */
export function isScreenAllowed(screen: OnboardingScreen, resolved: ResolvedOnboardingStep): boolean {
  if (screen === resolved) return true;
  if (resolved === "welcome") return screen === "email";
  if (COUNTED.has(screen) && COUNTED.has(resolved as OnboardingScreen)) {
    return ONBOARDING_STEP_INDEX[screen] <= ONBOARDING_STEP_INDEX[resolved as OnboardingScreen];
  }
  return false;
}
