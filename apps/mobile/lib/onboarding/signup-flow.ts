/**
 * The signup flow decision (specs/signup-gk 6.1 and 6.4): the flag resolution
 * plus the latch, for the launch gate, the `/onboarding` resolver and the step
 * guards. One place so they can never disagree.
 *
 *  - Signed out: the flag alone (no account yet, so no latch applies); a
 *    signed-out launch clears the latch.
 *  - Signed in, athlete missing or pending: the flag, then the latch (flag
 *    off always wins; flag on keeps an old-flow signup already in progress
 *    on the old flow), and the latch is bound to this auth user.
 *  - Active: no signup; the latch is cleared (activation).
 *
 * `signup_flow_resolved` is sent once per launch for signed-out or pending
 * users, with `source: "latch"` when the latch decided against the flag
 * (owner decision 2026-12-18, spec section 10). Every decision for those
 * users also sets the `signup_flow` super property to the final flow (after
 * the latch), so every later event says which signup the person is on
 * (jits-643p.24; lifetime rules in lib/analytics/client.ts). An active
 * athlete's decision sets nothing: they are not signing up. A decision that
 * resolves after an existing athlete was identified is ignored by the client.
 */
import type { SignupFlow, SignupFlowSource } from "@jits/shared/analytics";
import { setSignupFlowProperty, trackOnce } from "@/lib/analytics";
import { applySignupLatch, clearSignupLatch, readSignupLatch, writeSignupLatch } from "./latch";
import type { SignupFlagResolution } from "./signup-flow-flag";

export type SignupAudience = "signed-out" | "pending" | "active";

export interface SignupFlowDecision {
  flow: SignupFlow;
  /** The flag's source, or `"latch"` when the latch overrode the flag. */
  source: SignupFlowSource;
}

export function signupAudience(state: { signedIn: boolean; athleteStatus: string | null | undefined }): SignupAudience {
  if (!state.signedIn) return "signed-out";
  if (!state.athleteStatus || state.athleteStatus === "pending") return "pending";
  return "active";
}

export async function decideSignupFlow(input: {
  flag: SignupFlagResolution;
  audience: SignupAudience;
  authUserId: string | null;
  /**
   * The launch gate only: a signed-out launch clears the latch. `signOut`
   * clears it too; this also covers an involuntary sign-out.
   */
  clearLatchWhenSignedOut?: boolean;
  now?: Date;
}): Promise<SignupFlowDecision> {
  const { flag, audience } = input;
  if (audience === "active") {
    await clearSignupLatch();
    return { flow: flag.enabled ? "gk" : "legacy", source: flag.source };
  }
  let flow: SignupFlow = flag.enabled ? "gk" : "legacy";
  if (audience === "signed-out" && input.clearLatchWhenSignedOut) await clearSignupLatch();
  if (audience === "pending") {
    const applied = applySignupLatch({
      flagOn: flag.enabled,
      latch: await readSignupLatch(),
      authUserId: input.authUserId,
      now: input.now ?? new Date(),
    });
    flow = applied.flow;
    if (applied.write) await writeSignupLatch(applied.write);
  }
  const flagFlow: SignupFlow = flag.enabled ? "gk" : "legacy";
  const source: SignupFlowSource = flow === flagFlow ? flag.source : "latch";
  setSignupFlowProperty(flow);
  trackOnce("signup_flow_resolved", "signup_flow_resolved", { flow, source });
  return { flow, source };
}
