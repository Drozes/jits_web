import { OnboardingLoading, OnboardingPlaceholder } from "@/components/onboarding/onboarding-placeholder";
import { useOnboardingGuard } from "@/lib/onboarding/use-onboarding-guard";

/**
 * `/onboarding/train` (specs/signup-gk section 5: Where you train, 4 of 4).
 * PLACEHOLDER from S2: S7 (jits-643p.6) replaces this file with the real screen. Keep
 * the guard call first: it redirects when this is not the right step.
 */
export default function OnboardingTrainScreen() {
  const guard = useOnboardingGuard("train");
  if (guard.status !== "ready") return <OnboardingLoading />;
  return <OnboardingPlaceholder step="train" title="Where you train, 4 of 4" />;
}
