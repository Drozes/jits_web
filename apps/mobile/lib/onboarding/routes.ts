/**
 * The signup routing switch (specs/signup-gk 6.2), pure so every row of the
 * table is tested without the router. The flag is read only by the launch
 * gate (`app/index.tsx`), `inviteLaunchRoute` and Login's Register link.
 *
 * | State                                   | legacy (flag off) | gk (flag on)          |
 * |-----------------------------------------|-------------------|-----------------------|
 * | Signed out, no invite                   | /login            | /onboarding/welcome   |
 * | Signed out, pending invite              | /signup           | /onboarding/welcome   |
 * | Signed in, athlete missing or pending   | /profile-setup    | /onboarding           |
 * | Signed in, pending, pending invite      | /invite-setup     | /onboarding           |
 * | Signed in, active, pending invite       | /invite/claim     | /invite/claim         |
 * | Signed in, active                       | /(app)/(home)     | /(app)/(home)         |
 * | Login "Register"                        | /signup           | /onboarding/welcome   |
 */
import type { SignupFlow } from "@jits/shared/analytics";
import { ATHLETE_STATUS } from "@jits/shared/constants";
import {
  INVITE_CLAIM_HREF,
  ONBOARDING_RESOLVER_HREF,
  ONBOARDING_WELCOME_HREF,
  SIGNUP_HREF,
  inviteLaunchRoute,
} from "@/lib/invites/launch-route";
import type { PendingInvite } from "@/lib/invites/pending-invite";
import type { ResolvedOnboardingStep } from "./resolve-step";

export { ONBOARDING_RESOLVER_HREF, ONBOARDING_WELCOME_HREF };

export const LOGIN_HREF = "/login" as const;
export const PROFILE_SETUP_HREF = "/profile-setup" as const;
export const HOME_HREF = "/(app)/(home)" as const;

/** `router.replace` targets for each resolved step. */
export const ONBOARDING_STEP_HREF: Record<ResolvedOnboardingStep, string> = {
  welcome: ONBOARDING_WELCOME_HREF,
  agreement: "/onboarding/agreement",
  about: "/onboarding/about",
  game: "/onboarding/game",
  train: "/onboarding/train",
  done: "/onboarding/done",
  home: HOME_HREF,
  "invite-claim": INVITE_CLAIM_HREF,
};

export const ONBOARDING_EMAIL_HREF = "/onboarding/email" as const;

/** Whether the launch needs the flag at all (only signed-out or pending users). */
export function launchNeedsSignupFlow(state: { signedIn: boolean; athleteStatus: string | null | undefined }): boolean {
  if (!state.signedIn) return true;
  return !state.athleteStatus || state.athleteStatus === ATHLETE_STATUS.PENDING;
}

/** The launch route for table 6.2. `flow` is ignored for active athletes. */
export function launchRoute(state: {
  flow: SignupFlow;
  pending: PendingInvite | null;
  signedIn: boolean;
  athleteStatus: string | null | undefined;
}): string {
  const inviteRoute = inviteLaunchRoute(state);
  if (inviteRoute) return inviteRoute;
  const gk = state.flow === "gk";
  if (!state.signedIn) return gk ? ONBOARDING_WELCOME_HREF : LOGIN_HREF;
  if (!state.athleteStatus || state.athleteStatus === ATHLETE_STATUS.PENDING) {
    return gk ? ONBOARDING_RESOLVER_HREF : PROFILE_SETUP_HREF;
  }
  return HOME_HREF;
}

/** Login's "Register" link. */
export function registerHref(flow: SignupFlow): string {
  return flow === "gk" ? ONBOARDING_WELCOME_HREF : SIGNUP_HREF;
}

/** Where the `/onboarding` resolver sends an athlete when the flow is legacy (flag off wins). */
export function legacySignupRoute(state: {
  pending: PendingInvite | null;
  signedIn: boolean;
  athleteStatus: string | null | undefined;
}): string {
  return launchRoute({ ...state, flow: "legacy" });
}
