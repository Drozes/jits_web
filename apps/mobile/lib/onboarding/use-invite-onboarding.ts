/**
 * The invite path through the new signup (specs/signup-gk 5.2, G-09; S9).
 *
 * `InviteOnboardingProvider` wraps the `/onboarding` stack (its layout), so
 * it lives for the whole flow while the step screens mount and unmount:
 *
 *  - It reads the pending invite once (the guard reads its own copy for the
 *    routing and `has_invite`).
 *  - Attribution: `useInviteAttribution`, exactly as `app/invite-setup.tsx`
 *    runs it (once per user and invite for the provider's life, the push
 *    hold, the wrong-code redirect to code entry). It starts at the first
 *    signed-in step screen the guard lets render (`markFlowReady`; Agreement
 *    on, never Welcome or Email), so a run the guard sends to the old flow,
 *    or an existing athlete signing in straight to the claim, never counts a
 *    code twice.
 *  - The inviter's gym: `useInviteHomeGym`'s `get_my_inviter_gym`, started
 *    once attribution is recorded and only when an invite is pending on this
 *    device (the old non-invite wizard never asks for it either).
 *
 * Gym order (S9 decision): nothing here writes a gym. Attribution and the
 * inviter lookup are reads plus the attribution row; the gym (inviter's,
 * picked or free agent) is written only by Finish on "Where you train" in
 * the one `set_my_home_gym` call, which is the activating write. So an
 * invited athlete never has `primary_gym_id` or `free_agent` before Your
 * game, and Your game's save cannot activate them early.
 */
import * as React from "react";
import type { InviterGym } from "@jits/shared/api/gyms";
import { useAuth } from "@/lib/auth/hooks";
import type { PendingInvite } from "@/lib/invites/pending-invite";
import { useInviteAttribution } from "@/lib/invites/use-invite-attribution";
import { usePendingInvite } from "@/lib/invites/use-pending-invite";
import { INVITER_GYM_WAIT_MS, useInviteHomeGym } from "@/lib/profile-setup/use-invite-home-gym";

export interface InviteOnboarding {
  pending: PendingInvite | null;
  /** The pending invite has been read. */
  loaded: boolean;
  /** The inviter's gym lookup (`status: "pending"` until it settles). */
  home: ReturnType<typeof useInviteHomeGym>;
  /** A step screen passed the guard on the new flow: attribution may start. */
  markFlowReady: () => void;
}

const InviteOnboardingContext = React.createContext<InviteOnboarding | null>(null);

export function InviteOnboardingProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { pending, loaded } = usePendingInvite();
  const home = useInviteHomeGym();
  const [flowReady, setFlowReady] = React.useState(false);
  const markFlowReady = React.useCallback(() => setFlowReady(true), []);

  const hasPending = pending !== null;
  const { lookup } = home;
  const onAttributed = React.useCallback(() => {
    if (hasPending) lookup();
  }, [hasPending, lookup]);
  useInviteAttribution({
    userId: flowReady ? (user?.id ?? null) : null,
    pending,
    loaded,
    onAttributed,
  });

  const value = React.useMemo(() => ({ pending, loaded, home, markFlowReady }), [pending, loaded, home, markFlowReady]);
  return React.createElement(InviteOnboardingContext.Provider, { value }, children);
}

/** The invite state of the flow; null outside the `/onboarding` stack (and in screen tests). */
export function useInviteOnboarding(): InviteOnboarding | null {
  return React.useContext(InviteOnboardingContext);
}

/**
 * Where you train's view of the inviter's gym, decided once: with an invite
 * pending it waits for the lookup at most `INVITER_GYM_WAIT_MS` (it is
 * usually done long before step 4; a relaunch straight onto the step starts
 * it fresh), then keeps the answer, so a late reply never swaps the screen
 * under the athlete. `inviter` null means the standard step.
 */
export function useTrainInviterGym(): {
  ready: boolean;
  inviter: InviterGym | null;
} {
  const flow = useInviteOnboarding();
  const decided = React.useRef<{ inviter: InviterGym | null } | null>(null);
  const [, rerender] = React.useReducer((n: number) => n + 1, 0);
  const waiting = flow !== null && (!flow.loaded || (flow.pending !== null && flow.home.status === "pending"));
  // A latch, not state: decided in the render that first can, never again.
  if (!decided.current && !waiting) {
    decided.current = {
      inviter: flow?.pending && flow.home.status === "done" ? flow.home.inviter : null,
    };
  }
  const settle = flow?.home.settle;
  React.useEffect(() => {
    if (!waiting || !settle) return;
    let live = true;
    // The lookup's answer, or null at the timeout (today's standard step).
    void settle(INVITER_GYM_WAIT_MS).then((res) => {
      if (!live || decided.current) return;
      decided.current = { inviter: res.status === "done" ? res.inviter : null };
      rerender();
    });
    return () => {
      live = false;
    };
  }, [waiting, settle]);
  return decided.current ? { ready: true, inviter: decided.current.inviter } : { ready: false, inviter: null };
}
