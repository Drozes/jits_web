/**
 * The ways out of the reset password screen (specs/signup-gk 5.3, S8 review
 * S2 and S3). The recovery link can open the screen over anything: Sign in
 * and Forgot password (warm start from the email), another account's tabs,
 * or nothing (cold start). Leaving must not keep those screens underneath
 * (a signed-out tab stack, or an `(auth)` stack under Home), and must never
 * stack a second `(auth)` navigator.
 */

/** The imperative router calls these exits use (expo-router's `router`). */
export type ResetExitRouter = {
  canDismiss: () => boolean;
  dismissAll: () => void;
  dismissTo: (href: "/forgot-password") => void;
  replace: (href: "/" | "/forgot-password") => void;
};

type NavState = { routes?: ReadonlyArray<{ name: string; state?: unknown }> } | undefined;

/** Whether a route with this name is anywhere in the navigation tree. */
export function hasRouteNamed(state: unknown, name: string): boolean {
  const routes = (state as NavState)?.routes;
  if (!routes) return false;
  return routes.some((r) => r.name === name || hasRouteNamed(r.state, name));
}

/**
 * Home after a saved password, or Back once the link has signed the user in:
 * clear the stack under the reset screen first, then let `app/index.tsx`
 * route (Home, or the signup steps for a pending athlete).
 */
export function leaveResetForHome(router: ResetExitRouter): void {
  if (router.canDismiss()) router.dismissAll();
  router.replace("/");
}

/**
 * "Send a new link": back to the Forgot password screen already in history
 * (popping to the existing `(auth)` stack, never a second one), else a fresh
 * one on an emptied stack. The caller signs out first, so Forgot password
 * does not bounce a signed-in user Home.
 */
export function leaveResetForNewLink(router: ResetExitRouter, rootState: unknown): void {
  if (hasRouteNamed(rootState, "(auth)") || hasRouteNamed(rootState, "forgot-password")) {
    router.dismissTo("/forgot-password");
    return;
  }
  if (router.canDismiss()) router.dismissAll();
  router.replace("/forgot-password");
}
