import { OnboardingLoading, OnboardingPlaceholder } from "@/components/onboarding/onboarding-placeholder";
import { useOnboardingGuard } from "@/lib/onboarding/use-onboarding-guard";

/**
 * `/onboarding/agreement` (specs/signup-gk section 5: Agreement, 1 of 4).
 * PLACEHOLDER from S2: S5 (jits-643p.4) replaces this file with the real screen. Keep
 * the guard call first: it redirects when this is not the right step.
 */
export default function OnboardingAgreementScreen() {
  const guard = useOnboardingGuard("agreement");
  if (guard.status !== "ready") return <OnboardingLoading />;
  return <OnboardingPlaceholder step="agreement" title="Agreement, 1 of 4" />;
}
