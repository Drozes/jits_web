import * as React from "react";
import { useRouter } from "expo-router";
import { ATHLETE_STATUS } from "@jits/shared/constants";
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
 * Where a signed-out athlete goes from inside the app (Profile sign-out,
 * account deletion, an expired session): the launch gate, which picks the
 * signed-out front door. That is Welcome with signup_gk on (owner decision,
 * jits-643p.9) and Login with it off (or the invite signup when an invite is
 * still pending, as at a cold launch).
 */
export const SIGNED_OUT_HREF = "/" as const;

/** The redirect `useRequireAthlete` makes for this auth state, or null to stay. */
export function requireAthleteRedirect(state: {
  user: unknown;
  athlete: { status: string } | null;
  isLoading: boolean;
  recoveryInProgress?: boolean;
}): typeof SIGNED_OUT_HREF | "/profile-setup" | null {
  // See useRequireAuth: never redirect under the reset password screen.
  if (state.isLoading || state.recoveryInProgress) return null;
  if (!state.user) return SIGNED_OUT_HREF;
  if (!state.athlete || state.athlete.status === ATHLETE_STATUS.PENDING) return "/profile-setup";
  return null;
}

/**
 * Mirrors `apps/web/lib/guards.ts#requireAthlete`: sends a signed-out user to
 * the launch gate (`SIGNED_OUT_HREF`), or to /profile-setup if the athlete
 * row is missing or still in the `pending` status (activation incomplete).
 */
export function useRequireAthlete() {
  const { user, athlete, isLoading, recoveryInProgress } = useAuth();
  const router = useRouter();

  React.useEffect(() => {
    const to = requireAthleteRedirect({ user, athlete, isLoading, recoveryInProgress });
    if (to) router.replace(to);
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
