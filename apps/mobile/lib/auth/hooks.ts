import * as React from "react";
import { useRouter } from "expo-router";
import { ATHLETE_STATUS } from "@jits/shared/constants";
import { knownSignedOutHref, signedOutHref } from "@/lib/onboarding/signup-flow-flag";
import { replaceToSignedOutLanding, signedOutLandingMark } from "./signed-out-landing";
import { AuthContext, type AuthState } from "./auth-context";

/**
 * Reads the AuthProvider context. Throws if not inside an `<AuthProvider>`.
 */
export function useAuth(): AuthState {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within <AuthProvider>");
  }
  return ctx;
}

/**
 * Mirrors `apps/web/lib/guards.ts#requireAuth`: redirects unauthenticated
 * users to /login. Render the screen contents conditionally on `isLoading`
 * so we don't flash the protected UI before the redirect fires.
 */
export function useRequireAuth() {
  const { user, isLoading, recoveryInProgress } = useAuth();
  const router = useRouter();

  React.useEffect(() => {
    // A password recovery may sign the previous account out under this
    // screen; the reset screen on top owns navigation until it leaves.
    if (isLoading || recoveryInProgress) return;
    if (!user) {
      router.replace("/login");
    }
  }, [user, isLoading, recoveryInProgress, router]);

  return { user, isLoading };
}

/**
 * Mirrors `apps/web/lib/guards.ts#requireAthlete`: redirects a signed-out user
 * to Login (or to Welcome, `/onboarding/welcome`, only when signup_gk is known
 * to be on: `signedOutHref`, jits-643p.9), or to /profile-setup if the
 * athlete row is missing or still in the `pending` status (activation
 * incomplete).
 *
 * Never "/" for the signed-out case (jits-643p.17): this runs inside `(app)`
 * (every tab root, Settings), where expo-router resolves "/" to the Home tab,
 * not the launch gate, so a Profile sign-out would loop on an empty Home.
 *
 * A replace to Welcome that this sign-out already issued (by the screen that
 * signed out, or by another guard still mounted) is skipped
 * (`replaceToSignedOutLanding`, jits-643p.17 review N1), so Welcome mounts
 * once. Login is replaced as before.
 */
export function useRequireAthlete() {
  const { user, athlete, isLoading, recoveryInProgress } = useAuth();
  const router = useRouter();
  // Landings issued after this guard last saw a session belong to that
  // sign-out; a newer guard (a signed-out deep link) never defers to them.
  const landingMark = React.useRef(signedOutLandingMark());

  React.useEffect(() => {
    // See useRequireAuth: never redirect under the reset password screen.
    if (isLoading || recoveryInProgress) return;
    if (user) landingMark.current = signedOutLandingMark();
    if (!user) {
      // Synchronous when the answer needs no I/O (an override, the flag this
      // run already resolved, or the cache primed at app start, which covers
      // an active athlete); otherwise, only before that prime settles, one
      // bounded cache read, never the network. A user who comes back (or an
      // unmount) cancels it.
      const known = knownSignedOutHref();
      if (known) {
        replaceToSignedOutLanding(router, known, landingMark.current);
        return;
      }
      let cancelled = false;
      void signedOutHref().then((href) => {
        if (!cancelled) replaceToSignedOutLanding(router, href, landingMark.current);
      });
      return () => {
        cancelled = true;
      };
    }
    if (!athlete || athlete.status === ATHLETE_STATUS.PENDING) {
      router.replace("/profile-setup");
    }
  }, [user, athlete, isLoading, recoveryInProgress, router]);

  return { user, athlete, isLoading };
}

/**
 * True when the current athlete has platform-admin tooling access. `founder`
 * implies `admin`. Returns false when there is no athlete (signed out, pending,
 * or still loading). Mirrors `useAuth()`'s context read.
 */
export function useIsAdmin(): boolean {
  const { athlete } = useAuth();
  return (
    athlete?.platform_role === "admin" || athlete?.platform_role === "founder"
  );
}

/**
 * True only for the platform founder. Returns false when there is no athlete.
 */
export function useIsFounder(): boolean {
  const { athlete } = useAuth();
  return athlete?.platform_role === "founder";
}
