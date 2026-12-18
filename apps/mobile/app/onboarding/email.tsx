import { OnboardingLoading, OnboardingPlaceholder } from "@/components/onboarding/onboarding-placeholder";
import { useOnboardingGuard } from "@/lib/onboarding/use-onboarding-guard";

/**
 * `/onboarding/email` (specs/signup-gk section 5: Email and password).
 * PLACEHOLDER from S2: S5 (jits-643p.4) replaces this file with the real screen. Keep
 * the guard call first: it redirects when this is not the right step.
 */
export default function OnboardingEmailScreen() {
  const guard = useOnboardingGuard("email");
  if (guard.status !== "ready") return <OnboardingLoading />;
  return <OnboardingPlaceholder step="email" title="Email and password" />;
}
