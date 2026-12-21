/**
 * One Welcome per in-app sign-out (jits-643p.17 review N1).
 *
 * A sign-out from Settings, Delete account or the invite claim's "Not you?"
 * is navigated twice: the screen replaces to the signed-out landing once
 * `signOut()` resolves, and every `useRequireAthlete` guard still mounted
 * under it (the Home tab beneath the (app) stack, Settings' own guard)
 * replaces to the same href the moment the session drops. Each `replace` to
 * Welcome mounts a fresh Welcome, so the athlete saw Welcome mount twice
 * (its flag refetch and `onboarding_step_viewed` ran twice too).
 *
 * `replaceToSignedOutLanding` keeps one module-level "navigating to X" latch:
 * a replace to Welcome is skipped when a replace to Welcome was already
 * issued after the caller's `mark` (the caller's sign-out, or this guard's
 * mount, came before it, so that replace is already landing the athlete
 * there). A caller that mounted after the latch was set (a signed-out deep
 * link into (app) while Welcome is showing) has a newer mark, so its replace
 * always runs; nothing ever has to clear the latch.
 *
 * Only Welcome is deduplicated. "/login" (the flag off or unknown) is
 * replaced exactly as before signup G·K, every time (PM4).
 */
import { ONBOARDING_WELCOME_HREF } from "@/lib/invites/launch-route";
import type { SignedOutHref } from "@/lib/onboarding/signup-flow-flag";

let seq = 0;
let lastWelcomeSeq = 0;

/** Take before the sign-out starts (or at a guard's mount). */
export function signedOutLandingMark(): number {
  return seq;
}

/**
 * `router.replace(href)`, except a second replace to Welcome for the same
 * sign-out (one already issued after `mark`). Returns whether it navigated.
 */
export function replaceToSignedOutLanding(
  router: { replace: (href: SignedOutHref) => void },
  href: SignedOutHref,
  mark: number,
): boolean {
  if (href === ONBOARDING_WELCOME_HREF) {
    if (lastWelcomeSeq > mark) return false;
    seq += 1;
    lastWelcomeSeq = seq;
  }
  router.replace(href);
  return true;
}

export function __resetSignedOutLandingForTests(): void {
  seq = 0;
  lastWelcomeSeq = 0;
}
