import { OnboardingLoading, OnboardingPlaceholder } from "@/components/onboarding/onboarding-placeholder";
import { useOnboardingGuard } from "@/lib/onboarding/use-onboarding-guard";

/**
 * `/onboarding/game` (specs/signup-gk section 5: Your game, 3 of 4).
 * PLACEHOLDER from S2: S6 (jits-643p.5) replaces this file with the real screen. Keep
 * the guard call first: it redirects when this is not the right step.
 */
export default function OnboardingGameScreen() {
  const guard = useOnboardingGuard("game");
  if (guard.status !== "ready") return <OnboardingLoading />;
  return <OnboardingPlaceholder step="game" title="Your game, 3 of 4" />;
}
