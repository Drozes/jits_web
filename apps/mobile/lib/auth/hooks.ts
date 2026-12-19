import * as React from "react";
import { useRouter } from "expo-router";
import { ATHLETE_STATUS } from "@jits/shared/constants";
import { knownSignedOutHref, signedOutHref } from "@/lib/onboarding/signup-flow-flag";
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
 */
export function useRequireAthlete() {
  const { user, athlete, isLoading, recoveryInProgress } = useAuth();
  const router = useRouter();

  React.useEffect(() => {
    // See useRequireAuth: never redirect under the reset password screen.
    if (isLoading || recoveryInProgress) return;
    if (!user) {
      // Synchronous when the answer needs no I/O (an override, the flag this
      // run already resolved, or the cache primed at app start, which covers
      // an active athlete); otherwise, only before that prime settles, one
      // bounded cache read, never the network. A user who comes back (or an
      // unmount) cancels it.
      const known = knownSignedOutHref();
      if (known) {
        router.replace(known);
        return;
      }
      let cancelled = false;
      void signedOutHref().then((href) => {
        if (!cancelled) router.replace(href);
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
