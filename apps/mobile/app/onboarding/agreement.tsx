import * as React from "react";
import { BackHandler, ScrollView, Text, View } from "react-native";
import { Stack } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, DISABLED_OPACITY } from "@/components/ui/elo-system/button";
import { GroupErrorLine } from "@/components/ui/elo-system/group-error-line";
import { PinnedCtaBar } from "@/components/ui/elo-system/pinned-cta-bar";
import { StepBar } from "@/components/ui/elo-system/step-bar";
import { AgreementSignOut } from "@/components/onboarding/agreement-sign-out";
import { ConsentBlock } from "@/components/onboarding/consent-block";
import { ConsentVersionLine } from "@/components/onboarding/consent-waiver";
import { InviteBannerPlate } from "@/components/onboarding/invite-banner-plate";
import { OnboardingLoading } from "@/components/onboarding/onboarding-loading";
import { OnboardingTitle } from "@/components/onboarding/onboarding-title";
import { useAgreementAccept } from "@/lib/onboarding/use-agreement-accept";
import { useOnboardingGuard } from "@/lib/onboarding/use-onboarding-guard";

/** Agreement copy (COPY-DECK G-02, verbatim). */
export const AGREEMENT_COPY = {
  title: "One quick agreement",
  lead: "Two checks. The full Terms are always one tap away.",
  cta: "Agree and continue",
} as const;

/**
 * Agreement, step 1 of 4 (specs/signup-gk 5 row 1; boards GK-02, GK-03):
 * the waiver plate and two unticked boxes. "Agree and continue" is dimmed
 * until both are ticked but always answers a tap: with a box unticked the
 * ConsentBlock shows "Tick both boxes to continue" (alert, focus to the
 * first unticked box) on every try; with both, it records the acceptance.
 *
 * Back from About you: when an acceptance for the current versions already
 * exists (the guard resolved a later step), both boxes open ticked and Agree
 * moves on without recording again (QA fix, jits-643p.9). Swipe back and
 * Android back stay blocked either way.
 */
export default function OnboardingAgreementScreen() {
  const guard = useOnboardingGuard("agreement");
  if (guard.status !== "ready") return <OnboardingLoading />;
  return (
    <AgreementStep
      hasAthlete={guard.hasAthlete}
      hasInvite={guard.hasInvite}
      alreadyAccepted={guard.resolved !== "agreement"}
    />
  );
}

function AgreementStep(props: { hasAthlete: boolean; hasInvite: boolean; alreadyAccepted: boolean }) {
  const { hasAthlete, hasInvite, alreadyAccepted } = props;
  const insets = useSafeAreaInsets();
  const [terms, setTerms] = React.useState(alreadyAccepted);
  const [waiver, setWaiver] = React.useState(alreadyAccepted);
  const [errorAttempt, setErrorAttempt] = React.useState(0);
  const errorShown = React.useRef(false);
  const { busy, error, accept } = useAgreementAccept(hasAthlete, alreadyAccepted);
  const both = terms && waiver;

  React.useEffect(() => {
    if (both) setErrorAttempt(0);
  }, [both]);
  // Step 1 has no way back: the account exists, so the signed-out Welcome
  // (still under it after an email signup) must never show again (PM15).
  // No swipe back, and Android back is held; Sign out is the way out.
  React.useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => sub.remove();
  }, []);

  const onAgree = () => {
    if (!both) {
      errorShown.current = true;
      setErrorAttempt((n) => n + 1);
      return;
    }
    void accept(errorShown.current);
  };

  return (
    <View testID="onboarding-agreement" className="flex-1 bg-surface" style={{ paddingTop: insets.top }}>
      <Stack.Screen options={{ gestureEnabled: false }} />
      <StepBar step={1} leading={<AgreementSignOut />} testID="agreement-step-bar" />
      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}>
        {hasInvite ? <InviteBannerPlate className="mt-[14px]" /> : null}
        <OnboardingTitle className="mt-[14px]">{AGREEMENT_COPY.title}</OnboardingTitle>
        <Text className="mt-[7px] font-body text-subhead text-ink-2">{AGREEMENT_COPY.lead}</Text>
        <ConsentBlock
          termsChecked={terms}
          waiverChecked={waiver}
          onToggleTerms={() => setTerms((v) => !v)}
          onToggleWaiver={() => setWaiver((v) => !v)}
          errorAttempt={errorAttempt}
        />
      </ScrollView>
      <PinnedCtaBar bottomPadding={34} testID="agreement-cta-bar">
        <View>
          <GroupErrorLine message={error} testID="agreement-error" className="mb-3 mt-0" />
          <ConsentVersionLine />
        </View>
        <Button
          testID="agreement-continue"
          label={AGREEMENT_COPY.cta}
          busy={busy}
          onPress={onAgree}
          style={both ? undefined : { opacity: DISABLED_OPACITY }}
        />
      </PinnedCtaBar>
    </View>
  );
}
