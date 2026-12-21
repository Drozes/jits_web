/**
 * React glue for the signup switch (specs/signup-gk 6.1, 6.2, 6.4).
 *
 * - `useLaunchSignupFlow`: the launch gate (`app/index.tsx`). Fetches the flag
 *   at launch only for signed-out or pending users, so an active athlete's
 *   launch never waits on it; an active launch just clears the latch. A
 *   cached off routes at once (the refresh runs in the background); only a
 *   cached on or an empty cache waits, up to the 2.5 s cap.
 * - `useRegisterLink`: Login's "Register" link. Uses the flag the launch
 *   already resolved (else resolves it), starts a signup attempt (an unbound
 *   latch) and pushes the table's route.
 */
import * as React from "react";
import { useRouter } from "expo-router";
import type { SignupFlow } from "@jits/shared/analytics";
import { clearSignupLatch, startSignupAttempt } from "./latch";
import { registerHref } from "./routes";
import { decideSignupFlow, type SignupAudience } from "./signup-flow";
import { currentSignupFlag, getLastSignupFlag, resolveLaunchSignupFlag } from "./signup-flow-flag";

export function useLaunchSignupFlow(input: {
  /** False until auth and the pending invite have loaded. */
  enabled: boolean;
  audience: SignupAudience;
  authUserId: string | null;
}): { ready: boolean; flow: SignupFlow } {
  const { enabled, audience, authUserId } = input;
  const key = enabled && audience !== "active" ? `${audience}:${authUserId ?? ""}` : null;
  const [decided, setDecided] = React.useState<{ key: string; flow: SignupFlow } | null>(null);

  React.useEffect(() => {
    if (enabled && audience === "active") void clearSignupLatch();
  }, [enabled, audience]);

  React.useEffect(() => {
    if (!key) return;
    let cancelled = false;
    void resolveLaunchSignupFlag()
      .then((flag) => decideSignupFlow({ flag, audience, authUserId, clearLatchWhenSignedOut: true }))
      .catch(() => ({ flow: "legacy" as const }))
      .then((decision) => {
        if (!cancelled) setDecided({ key, flow: decision.flow });
      });
    return () => {
      cancelled = true;
    };
  }, [key, audience, authUserId]);

  if (!enabled) return { ready: false, flow: "legacy" };
  if (audience === "active") return { ready: true, flow: "legacy" };
  if (decided && decided.key === key) return { ready: true, flow: decided.flow };
  return { ready: false, flow: "legacy" };
}

/** Login's "Register" press handler (table 6.2 row "Login Register"). */
export function useRegisterLink(): () => void {
  const router = useRouter();
  const [flow, setFlow] = React.useState<SignupFlow>(() => (getLastSignupFlag()?.enabled ? "gk" : "legacy"));

  React.useEffect(() => {
    let cancelled = false;
    void currentSignupFlag().then((flag) => {
      if (!cancelled) setFlow(flag.enabled ? "gk" : "legacy");
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return React.useCallback(() => {
    void startSignupAttempt(flow);
    router.push(registerHref(flow) as never);
  }, [flow, router]);
}
