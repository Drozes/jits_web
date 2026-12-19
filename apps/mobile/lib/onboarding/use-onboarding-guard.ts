/**
 * The resolver guard every `app/onboarding/*` screen runs on mount
 * (specs/signup-gk 6.2 and 7.2). It loads the state once (auth, pending
 * invite, flag plus latch, the current legal acceptance), resolves the step
 * and either lets the screen render or `router.replace`s:
 *
 *  - flow legacy (flag off wins, or an old-flow latch): the old route for this
 *    user (`/login`, `/signup`, `/profile-setup`, `/invite-setup`, ...);
 *  - any athlete status other than pending (active, inactive, ...): Home (or
 *    the invite claim when one is pending), never a signup step;
 *  - the `/onboarding` resolver screen: always to the resolved step;
 *  - a step screen: stays when allowed (`isScreenAllowed`), else to the
 *    resolved step, so a deep link or stale back stack cannot skip Agreement.
 *
 * The resolver and Welcome refetch the flag (6.1); other steps reuse this
 * run's resolution. `onboarding_step_viewed` is tracked here once per mount of
 * an allowed step screen, so step screens must not track it again, and never
 * twice for one visit: a mount that replaces a mount of the same step within
 * `STEP_VIEW_DEDUPE_MS` (two replaces to Welcome for one sign-out, review N1)
 * is the same visit and is not tracked again.
 */
import * as React from "react";
import { useRouter } from "expo-router";
import { getMyLegalAcceptance, isAcceptanceSatisfied } from "@jits/shared/api/onboarding";
import { getCurrentAthleteResult } from "@jits/shared/api/queries";
import { track } from "@/lib/analytics";
import { useAuth } from "@/lib/auth/hooks";
import { usePendingInvite } from "@/lib/invites/use-pending-invite";
import { supabase } from "@/lib/supabase/client";
import { BUNDLE_LEGAL_VERSIONS } from "./legal-versions";
import {
  ONBOARDING_STEP_INDEX,
  isPendingStatus,
  isScreenAllowed,
  resolveOnboardingStep,
  type OnboardingAthlete,
  type OnboardingScreen,
  type ResolvedOnboardingStep,
} from "./resolve-step";
import { ONBOARDING_STEP_HREF, legacySignupRoute } from "./routes";
import { wasJustActivated } from "./session";
import { decideSignupFlow, signupAudience } from "./signup-flow";
import { currentSignupFlag, refreshSignupFlag } from "./signup-flow-flag";
import { useInviteOnboarding } from "./use-invite-onboarding";

export type OnboardingGuardTarget = OnboardingScreen | "resolver";

/**
 * A step mounted again this soon after the same step's view was tracked, with
 * that earlier mount gone (replaced), is the same visit. No athlete leaves a
 * step and comes back to it within this window; a doubled `router.replace`
 * to one route always lands inside it.
 */
export const STEP_VIEW_DEDUPE_MS = 2000;

/** The last tracked step view: its step, when, and whether its screen is still mounted. */
let lastStepView: { step: OnboardingScreen; at: number; live: boolean } | null = null;

function isRepeatView(step: OnboardingScreen, now: number): boolean {
  return lastStepView !== null && lastStepView.step === step && !lastStepView.live && now - lastStepView.at < STEP_VIEW_DEDUPE_MS;
}

export function __resetStepViewDedupeForTests(): void {
  lastStepView = null;
}

export type OnboardingGuardState =
  | { status: "loading" }
  | { status: "redirect"; href: string }
  | {
      status: "ready";
      resolved: ResolvedOnboardingStep;
      hasInvite: boolean;
      /**
       * The athlete row was found (after the one retry). When false, Agreement
       * refreshes the athlete after recording, since `record_legal_acceptance`
       * creates a missing row server-side (7.2 rule 2; the client never inserts).
       */
      hasAthlete: boolean;
    };

/**
 * Agreement is done when the server says the acceptance is current, or when
 * its recorded pair equals this bundle's own versions (S1 contract rule 2, so
 * an old bundle never loops on Agreement after a server-side legal bump).
 */
async function hasCurrentAcceptance(): Promise<boolean> {
  const res = await getMyLegalAcceptance(supabase);
  // Any failure reads as "not accepted": Agreement again is safe (idempotent).
  return res.ok && isAcceptanceSatisfied(res.data, BUNDLE_LEGAL_VERSIONS);
}

/** Spec 7.2 rule 2: the athlete row can lag the session; read it once more. */
async function retryAthleteRead(authUserId: string): Promise<OnboardingAthlete | null> {
  try {
    const res = await getCurrentAthleteResult(supabase, authUserId);
    return res.ok ? res.data : null;
  } catch {
    return null;
  }
}

/** The steps that may start the invite attribution: the ones after Agreement (spec 5.2). */
const ATTRIBUTION_STEPS: ReadonlySet<OnboardingGuardTarget> = new Set<OnboardingGuardTarget>(["about", "game", "train", "done"]);

export function useOnboardingGuard(target: OnboardingGuardTarget): OnboardingGuardState {
  const router = useRouter();
  const { user, athlete, isLoading, refreshAthlete } = useAuth();
  const invite = usePendingInvite();
  // Stable (a useCallback in the provider); undefined outside /onboarding.
  const markFlowReady = useInviteOnboarding()?.markFlowReady;
  const [state, setState] = React.useState<OnboardingGuardState>({ status: "loading" });
  const started = React.useRef(false);
  const tracked = React.useRef(false);
  const mounted = React.useRef(true);

  // The view this mount tracked (or inherited as a repeat), so its unmount can
  // mark it no longer live.
  const myView = React.useRef<NonNullable<typeof lastStepView> | null>(null);

  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (myView.current) myView.current.live = false;
    };
  }, []);

  React.useEffect(() => {
    if (isLoading || !invite.loaded || started.current) return;
    started.current = true;
    // The freshest athlete row this run has seen (the mount value, or the
    // retry read): the catch fallback routes from it too.
    let row: OnboardingAthlete | null = athlete;
    const run = async (): Promise<OnboardingGuardState> => {
      const signedIn = Boolean(user);
      if (user && !row) {
        row = await retryAthleteRead(user.id);
        if (row) void refreshAthlete();
      }
      const athleteStatus = row?.status ?? null;
      const refresh = target === "resolver" || target === "welcome";
      const flag = await (refresh ? refreshSignupFlag() : currentSignupFlag());
      const decision = await decideSignupFlow({
        flag,
        audience: signupAudience({ signedIn, athleteStatus }),
        authUserId: user?.id ?? null,
      });
      const pending = invite.pending;
      if (decision.flow === "legacy") {
        return { status: "redirect", href: legacySignupRoute({ pending, signedIn, athleteStatus }) };
      }
      // Only a pending athlete can still be on a signup step.
      const needsAcceptance = signedIn && row !== null && isPendingStatus(athleteStatus);
      const resolved = resolveOnboardingStep({
        signedIn,
        athlete: row,
        hasCurrentAcceptance: needsAcceptance ? await hasCurrentAcceptance() : false,
        hasLegacyAck: false,
        justActivated: wasJustActivated(),
        hasPendingInvite: pending !== null,
      });
      if (target !== "resolver" && isScreenAllowed(target, resolved)) {
        return { status: "ready", resolved, hasInvite: pending !== null, hasAthlete: row !== null };
      }
      return { status: "redirect", href: ONBOARDING_STEP_HREF[resolved] };
    };
    void run()
      // Nothing above throws by design; if it ever does, fail safe to the old flow.
      .catch(
        (): OnboardingGuardState => ({
          status: "redirect",
          href: legacySignupRoute({
            pending: invite.pending,
            signedIn: Boolean(user),
            athleteStatus: row?.status ?? null,
          }),
        }),
      )
      .then((next) => {
        if (mounted.current) setState(next);
      });
    // Resolved once per mount, after auth and the invite have loaded (spec 6.2).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, invite.loaded]);

  React.useEffect(() => {
    if (state.status === "redirect") router.replace(state.href as never);
    // A step after the legal acceptance (About you on): the invite
    // attribution may start (S9; moved after Agree by the QA fix,
    // jits-643p.9). Never Welcome or Email (a sign-in there that resolves to
    // the old flow or straight to the claim attributes there, as before), and
    // not Agreement: nothing is recorded before the athlete has agreed.
    if (state.status === "ready" && ATTRIBUTION_STEPS.has(target)) markFlowReady?.();
    if (state.status === "ready" && target !== "resolver" && !tracked.current) {
      tracked.current = true;
      const now = Date.now();
      const repeat = isRepeatView(target, now);
      // A repeat keeps the first view's time, so a chain of replaces stays one visit.
      myView.current = { step: target, at: repeat && lastStepView ? lastStepView.at : now, live: true };
      lastStepView = myView.current;
      if (repeat) return;
      track("onboarding_step_viewed", {
        step: target,
        step_index: ONBOARDING_STEP_INDEX[target],
        has_invite: state.hasInvite,
      });
    }
  }, [state, router, target, markFlowReady]);

  return state;
}
