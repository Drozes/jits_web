import { OnboardingLoading } from "@/components/onboarding/onboarding-placeholder";
import { useOnboardingGuard } from "@/lib/onboarding/use-onboarding-guard";

/**
 * `/onboarding`, the resolver screen (specs/signup-gk 6.2 and 7.2): loads the
 * state, resolves the step and `router.replace`s to it (or to the old flow
 * when the flag reads off). It never renders a step itself.
 */
export default function OnboardingResolverScreen() {
  useOnboardingGuard("resolver");
  return <OnboardingLoading />;
}
