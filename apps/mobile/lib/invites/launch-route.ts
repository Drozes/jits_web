/**
 * Where `app/index.tsx` sends the app on launch when an invite is pending
 * (jr_be spec 016, contract 6 and plan 10). Pure so the resume rules are
 * tested without the router.
 *
 *  - Signed out: signup first (not login); the banner reads the pending invite.
 *  - Signed in, profile unfinished: the one-screen invite setup (it attributes
 *    first, then finishes the profile, then runs the claim).
 *  - Signed in and active: the claim runner.
 *  - No pending invite: null, the normal redirects apply.
 *
 * `flow` is the signup the `signup_gk` flag and latch chose (specs/signup-gk
 * 6.2). `"gk"` swaps the two signup rows for the new flow (Welcome with the
 * invite banner, and the `/onboarding` resolver's invite variant); the claim
 * row is the same in both. Omitted, it is `"legacy"`: today's routes exactly.
 */
import type { SignupFlow } from "@jits/shared/analytics";
import type { PendingInvite } from "./pending-invite";

export const INVITE_SETUP_HREF = "/invite-setup" as const;
export const INVITE_CLAIM_HREF = "/invite/claim" as const;
export const SIGNUP_HREF = "/signup" as const;
export const ONBOARDING_WELCOME_HREF = "/onboarding/welcome" as const;
export const ONBOARDING_RESOLVER_HREF = "/onboarding" as const;

export type InviteLaunchRoute =
  | typeof INVITE_SETUP_HREF
  | typeof INVITE_CLAIM_HREF
  | typeof SIGNUP_HREF
  | typeof ONBOARDING_WELCOME_HREF
  | typeof ONBOARDING_RESOLVER_HREF;

export function inviteLaunchRoute(state: {
  pending: PendingInvite | null;
  signedIn: boolean;
  athleteStatus: string | null | undefined;
  flow?: SignupFlow;
}): InviteLaunchRoute | null {
  if (!state.pending) return null;
  const gk = state.flow === "gk";
  if (!state.signedIn) return gk ? ONBOARDING_WELCOME_HREF : SIGNUP_HREF;
  if (!state.athleteStatus || state.athleteStatus === "pending") {
    return gk ? ONBOARDING_RESOLVER_HREF : INVITE_SETUP_HREF;
  }
  return INVITE_CLAIM_HREF;
}

/**
 * Where the claim runner's `setup` step goes: the server says the account
 * behind the claim is not active yet (`app/(app)/invite/claim.tsx`). `flow` is
 * the signup the `signup_gk` flag chose this run (null: not resolved).
 *
 *  - Flag off or unresolved: the old invite setup, exactly as before.
 *  - Flag on, signed in: the `/onboarding` resolver. Its guard still applies
 *    the latch, so an athlete who started on the old flow goes on to
 *    `/invite-setup` from there.
 *  - Flag on, signed out (a session that ended on the claim screen): Welcome,
 *    which carries the invite, never the old screen's `/signup` redirect.
 */
export function claimSetupRoute(state: { signedIn: boolean; flow: SignupFlow | null }): InviteLaunchRoute {
  if (state.flow !== "gk") return INVITE_SETUP_HREF;
  return state.signedIn ? ONBOARDING_RESOLVER_HREF : ONBOARDING_WELCOME_HREF;
}
