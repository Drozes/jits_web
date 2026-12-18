import * as React from "react";
import { BackHandler, ScrollView, View } from "react-native";
import { Stack } from "expo-router";
import { OnboardingLoading } from "@/components/onboarding/onboarding-placeholder";
import { PUSH_PRIMING_COPY, PushPrimingCard } from "@/components/onboarding/push-priming-card";
import { StartingNumber } from "@/components/onboarding/starting-number";
import { Button } from "@/components/ui/elo-system/button";
import { PinnedCtaBar } from "@/components/ui/elo-system/pinned-cta-bar";
import { useAuth } from "@/lib/auth/hooks";
import { useWindowInsets } from "@/lib/layout/window-insets";
import { clearJustActivated } from "@/lib/onboarding/session";
import { useOnboardingGuard } from "@/lib/onboarding/use-onboarding-guard";
import { usePushPriming } from "@/lib/onboarding/use-push-priming";

/**
 * `/onboarding/done` (specs/signup-gk section 5 row D, boards G-08 / GK-08):
 * You're in. Shown only straight after activation in this session: the
 * guard allows it only for an active athlete Finish just marked (`session.ts`),
 * so an already-active athlete is sent Home (or to the invite). Keep the
 * guard call first.
 */
export default function OnboardingDoneScreen() {
  const guard = useOnboardingGuard("done");
  if (guard.status !== "ready") return <OnboardingLoading />;
  return <YoureIn hasInvite={guard.hasInvite} />;
}

function YoureIn({ hasInvite }: { hasInvite: boolean }) {
  const insets = useWindowInsets();
  const { athlete } = useAuth();
  const { busy, turnOn, notNow } = usePushPriming(hasInvite);

  // No way back into signup from here: no swipe back, and Android back is held.
  React.useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => sub.remove();
  }, []);
  // Leaving by any other way also ends "just activated": Done never shows twice.
  React.useEffect(() => clearJustActivated, []);

  return (
    <View testID="onboarding-done" className="flex-1 bg-surface" style={{ paddingTop: insets.top }}>
      <Stack.Screen options={{ gestureEnabled: false }} />
      <ScrollView className="flex-1" contentContainerClassName="px-4 pb-6 pt-14">
        <StartingNumber firstName={athlete?.first_name} />
        <PushPrimingCard testID="done-push-card" />
      </ScrollView>
      <PinnedCtaBar bottomPadding={24} testID="done-cta-bar">
        <Button testID="done-turn-on" label={PUSH_PRIMING_COPY.cta} onPress={turnOn} busy={busy} disabled={busy} />
        <Button
          testID="done-not-now"
          label={PUSH_PRIMING_COPY.later}
          variant="ghost"
          height={44}
          className="self-center"
          onPress={notNow}
          disabled={busy}
        />
      </PinnedCtaBar>
    </View>
  );
}
