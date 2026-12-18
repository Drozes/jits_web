import * as React from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PinnedCtaBar } from "@/components/ui/elo-system/pinned-cta-bar";
import { OnboardingLoading } from "@/components/onboarding/onboarding-loading";
import { WelcomeActions } from "@/components/onboarding/welcome-actions";
import { WelcomeHero } from "@/components/onboarding/welcome-hero";
import { useOnboardingGuard } from "@/lib/onboarding/use-onboarding-guard";

/**
 * Welcome (specs/signup-gk 5, row W; boards GKT-01 and GK-L-01): the
 * signed-out front door while `signup_gk` is on. The value first, the
 * appearance switch top right, then Apple, Google, email and "Sign in" one
 * tap away in the pinned bar (24pt floor under it on this screen).
 */
export default function OnboardingWelcomeScreen() {
  const guard = useOnboardingGuard("welcome");
  const insets = useSafeAreaInsets();
  if (guard.status !== "ready") return <OnboardingLoading />;
  return (
    <View testID="onboarding-welcome" className="flex-1 bg-surface" style={{ paddingTop: insets.top }}>
      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}>
        <WelcomeHero invite={guard.hasInvite} />
      </ScrollView>
      <PinnedCtaBar bottomPadding={24} testID="welcome-cta-bar">
        <WelcomeActions />
      </PinnedCtaBar>
    </View>
  );
}
