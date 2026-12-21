import * as React from "react";
import { ScrollView, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PinnedCtaBar } from "@/components/ui/elo-system/pinned-cta-bar";
import { OnboardingLoading } from "@/components/onboarding/onboarding-loading";
import { WelcomeActions } from "@/components/onboarding/welcome-actions";
import { WelcomeFeatures, welcomeFeaturesPlacement } from "@/components/onboarding/welcome-features";
import { WelcomeHero } from "@/components/onboarding/welcome-hero";
import { useOnboardingGuard } from "@/lib/onboarding/use-onboarding-guard";

/**
 * Welcome (specs/signup-gk 5, row W; layout W10 "One line", boards
 * P-SU-GKWS-W10-L and -D): the signed-out front door while `signup_gk` is
 * on. The wordmark, the question and the lead centred in the body, the
 * appearance switch top right, then the pinned bar: the three feature titles
 * as a quiet row, Apple, Google, email and "Sign in" (24pt floor under it on
 * this screen). The content container grows to the viewport so the body's
 * spacers can centre it. With an invite the feature row is left out; at the
 * largest text sizes it moves to the end of the body (`welcome-features.tsx`).
 */
export default function OnboardingWelcomeScreen() {
  const guard = useOnboardingGuard("welcome");
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  if (guard.status !== "ready") return <OnboardingLoading />;
  const features = welcomeFeaturesPlacement(guard.hasInvite, fontScale);
  return (
    <View testID="onboarding-welcome" className="flex-1 bg-surface" style={{ paddingTop: insets.top }}>
      <ScrollView className="flex-1" contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 16, paddingBottom: 24 }}>
        <WelcomeHero invite={guard.hasInvite}>
          {features === "body" ? <WelcomeFeatures className="mt-[28px]" /> : null}
        </WelcomeHero>
      </ScrollView>
      <PinnedCtaBar bottomPadding={24} testID="welcome-cta-bar">
        {features === "bar" ? <WelcomeFeatures /> : null}
        <WelcomeActions />
      </PinnedCtaBar>
    </View>
  );
}
