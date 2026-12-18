import { OnboardingLoading, OnboardingPlaceholder } from "@/components/onboarding/onboarding-placeholder";
import { useOnboardingGuard } from "@/lib/onboarding/use-onboarding-guard";

/**
 * `/onboarding/about` (specs/signup-gk section 5: About you, 2 of 4).
 * PLACEHOLDER from S2: S6 (jits-643p.5) replaces this file with the real screen. Keep
 * the guard call first: it redirects when this is not the right step.
 */
export default function OnboardingAboutScreen() {
  const guard = useOnboardingGuard("about");
  if (guard.status !== "ready") return <OnboardingLoading />;
  return <OnboardingPlaceholder step="about" title="About you, 2 of 4" />;
}
