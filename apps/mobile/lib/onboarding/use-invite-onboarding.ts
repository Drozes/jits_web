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
 *    hold, the wrong-code redirect to code entry). It starts only once the
 *    legal acceptance is recorded: at the first step after Agreement the
 *    guard lets render (`markFlowReady`; About you, Your game, Where you
 *    train or You're in; never Welcome, Email or Agreement), so nothing is
 *    recorded for an athlete who has not agreed, and a run the guard sends to
 *    the old flow, or an existing athlete signing in straight to the claim,
 *    never counts a code twice. Once per flow: Back to Agreement and forward
 *    again does not repeat it.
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
  /** A step after Agreement passed the guard on the new flow: attribution may start. */
  markFlowReady: () => void;
  /** `markFlowReady` has run: attribution has started (or had nothing to do). */
  flowReady: boolean;
  /** The inviter lookup has been sent (the 3 s wait on Where you train runs from here). */
  lookupStarted: boolean;
  /** The attribution call has finished, whichever way it went. */
  attributionSettled: boolean;
}

/**
 * The longest Where you train waits for attribution to start the inviter
 * lookup, counted from the first render with the invite loaded and pending.
 * Once the lookup starts, `INVITER_GYM_WAIT_MS` governs instead.
 */
export const INVITER_GYM_ATTRIBUTION_CAP_MS = 10_000;

const InviteOnboardingContext = React.createContext<InviteOnboarding | null>(null);

export function InviteOnboardingProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { pending, loaded } = usePendingInvite();
  const home = useInviteHomeGym();
  const [flowReady, setFlowReady] = React.useState(false);
  const markFlowReady = React.useCallback(() => setFlowReady(true), []);
  const [lookupStarted, setLookupStarted] = React.useState(false);
  const [attributionSettled, setAttributionSettled] = React.useState(false);
  // A signed-in user leaving (sign-out, or another account) resets the flow,
  // during render, so attribution never starts for the next user on the last
  // one's guard pass; the next user's own step marks it ready again
  // (jits-643p.9). The last user's lookup and attribution progress go with
  // it (review N2): Where you train must not read the last user's inviter
  // gym, nor skip its wait because their attribution had settled. A first
  // sign-in (no user, then one) keeps it all: a session restored under a
  // ready step attributes then.
  const userId = user?.id ?? null;
  const [flowUser, setFlowUser] = React.useState(userId);
  if (userId !== flowUser) {
    setFlowUser(userId);
    if (flowUser !== null) {
      setFlowReady(false);
      setLookupStarted(false);
      setAttributionSettled(false);
      home.reset();
    }
  }

  // The signed-in user now. An attribution call that started for another user
  // (signed out, or replaced, while it was in flight) finishes for nobody: its
  // callbacks must not start a lookup or settle the wait for this user.
  const userRef = React.useRef(userId);
  userRef.current = userId;

  const hasPending = pending !== null;
  const { lookup } = home;
  const onAttributed = React.useCallback(
    (forUser: string) => {
      if (forUser !== userRef.current || !hasPending) return;
      lookup();
      setLookupStarted(true);
    },
    [hasPending, lookup],
  );
  // Runs after `onAttributed` (same tick), so a lookup that starts is always
  // seen as started before attribution reads as settled.
  const onSettled = React.useCallback((forUser: string) => {
    if (forUser === userRef.current) setAttributionSettled(true);
  }, []);
  useInviteAttribution({
    userId: flowReady ? userId : null,
    pending,
    loaded,
    onAttributed,
    onSettled,
  });

  const value = React.useMemo(
    () => ({ pending, loaded, home, markFlowReady, flowReady, lookupStarted, attributionSettled }),
    [pending, loaded, home, markFlowReady, flowReady, lookupStarted, attributionSettled],
  );
  return React.createElement(InviteOnboardingContext.Provider, { value }, children);
}

/** The invite state of the flow; null outside the `/onboarding` stack (and in screen tests). */
export function useInviteOnboarding(): InviteOnboarding | null {
  return React.useContext(InviteOnboardingContext);
}

/**
 * Where you train's view of the inviter's gym, decided once, then kept, so a
 * late reply never swaps the screen under the athlete. `inviter` null means
 * the standard step. With an invite pending:
 *
 *  - Before the lookup starts (the guard is not ready yet, or attribution is
 *    still running), it waits without the lookup's timer: on a relaunch
 *    straight onto this step, attribution runs first and must not eat the
 *    lookup's wait. A hung attribution call is capped instead: if the lookup
 *    has not started `INVITER_GYM_ATTRIBUTION_CAP_MS` after attribution
 *    could first start here (invite loaded and pending, flow ready), the
 *    standard step (S10).
 *  - Attribution finished without starting the lookup (a wrong or throttled
 *    code on its way back to code entry, or a failed call): the standard
 *    step at once, there is nothing to wait for.
 *  - Once the lookup has started: its answer, or the standard step after
 *    `INVITER_GYM_WAIT_MS` (it is usually done long before step 4).
 */
export function useTrainInviterGym(): {
  ready: boolean;
  inviter: InviterGym | null;
} {
  const flow = useInviteOnboarding();
  const decided = React.useRef<{ inviter: InviterGym | null } | null>(null);
  const [, rerender] = React.useReducer((n: number) => n + 1, 0);
  const waiting = flow !== null && (!flow.loaded || (flow.pending !== null && flow.home.status === "pending"));
  const lookupStarted = flow?.lookupStarted ?? false;
  const abandoned = waiting && flow.loaded && flow.attributionSettled && !lookupStarted;
  // A latch, not state: decided in the render that first can, never again.
  if (!decided.current && (!waiting || abandoned)) {
    decided.current = {
      inviter: !abandoned && flow?.pending && flow.home.status === "done" ? flow.home.inviter : null,
    };
  }
  // The cap on a hung attribution: armed once the invite is loaded and
  // pending and attribution may start (flow ready), it decides the standard
  // step only if the lookup never started.
  const lookupStartedRef = React.useRef(lookupStarted);
  lookupStartedRef.current = lookupStarted;
  const capArmed = flow !== null && flow.loaded && flow.pending !== null && flow.flowReady;
  React.useEffect(() => {
    if (!capArmed) return;
    const timer = setTimeout(() => {
      if (decided.current || lookupStartedRef.current) return;
      decided.current = { inviter: null };
      rerender();
    }, INVITER_GYM_ATTRIBUTION_CAP_MS);
    return () => clearTimeout(timer);
  }, [capArmed]);
  const settle = flow?.home.settle;
  React.useEffect(() => {
    if (!waiting || !lookupStarted || !settle) return;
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
  }, [waiting, lookupStarted, settle]);
  return decided.current ? { ready: true, inviter: decided.current.inviter } : { ready: false, inviter: null };
}
