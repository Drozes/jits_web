import { OnboardingLoading, OnboardingPlaceholder } from "@/components/onboarding/onboarding-placeholder";
import { useOnboardingGuard } from "@/lib/onboarding/use-onboarding-guard";

/**
 * `/onboarding/done` (specs/signup-gk section 5: You're in).
 * PLACEHOLDER from S2: S7 (jits-643p.6) replaces this file with the real screen. Keep
 * the guard call first: it redirects when this is not the right step.
 */
export default function OnboardingDoneScreen() {
  const guard = useOnboardingGuard("done");
  if (guard.status !== "ready") return <OnboardingLoading />;
  return <OnboardingPlaceholder step="done" title="You're in" />;
}
