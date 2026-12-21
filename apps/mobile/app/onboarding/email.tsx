import * as React from "react";
import { ScrollView, View, type TextInput } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChevronLeft } from "lucide-react-native";
import { Button, DISABLED_OPACITY } from "@/components/ui/elo-system/button";
import { PinnedCtaBar } from "@/components/ui/elo-system/pinned-cta-bar";
import { StatePressable } from "@/components/ui/state-pressable";
import { InviteBannerPlate } from "@/components/onboarding/invite-banner-plate";
import { OnboardingLoading } from "@/components/onboarding/onboarding-loading";
import { OnboardingTitle } from "@/components/onboarding/onboarding-title";
import { EmailConfirmFallback } from "@/components/onboarding/email-confirm-fallback";
import { EmailField } from "@/components/onboarding/email-field";
import { EmailSignupError } from "@/components/onboarding/email-signup-error";
import { LOGIN_HREF, ONBOARDING_WELCOME_HREF } from "@/lib/onboarding/routes";
import { EMAIL_SIGNUP_COPY, useEmailSignup } from "@/lib/onboarding/use-email-signup";
import { useOnboardingGuard } from "@/lib/onboarding/use-onboarding-guard";
import { useThemedTokens } from "@/lib/theme/use-theme";

/**
 * Email and password (specs/signup-gk 5, row E; PM14, Row C `P-SU-C-02`
 * copy in the kit field shape of GK-L-10). Not a counted step: a back
 * chevron, no pips. Continue is dimmed until both fields are valid but still
 * answers a tap: it marks the first invalid field and moves focus there.
 */
export default function OnboardingEmailScreen() {
  const guard = useOnboardingGuard("email");
  if (guard.status !== "ready") return <OnboardingLoading />;
  return <EmailForm hasInvite={guard.hasInvite} />;
}

function EmailForm({ hasInvite }: { hasInvite: boolean }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const tokens = useThemedTokens();
  const form = useEmailSignup(hasInvite);
  const emailRef = React.useRef<TextInput>(null);
  const passwordRef = React.useRef<TextInput>(null);

  const onContinue = async () => {
    const invalid = await form.submit();
    if (invalid === "email") emailRef.current?.focus();
    if (invalid === "password") passwordRef.current?.focus();
  };
  const goBack = () => (router.canGoBack() ? router.back() : router.replace(ONBOARDING_WELCOME_HREF));

  if (form.confirmSent) {
    const toLogin = () => router.replace({ pathname: LOGIN_HREF, params: { email: form.email.trim() } });
    return (
      <View testID="onboarding-email" className="flex-1 bg-surface" style={{ paddingTop: insets.top }}>
        <EmailConfirmFallback email={form.email.trim()} onBack={toLogin} />
      </View>
    );
  }

  return (
    <View testID="onboarding-email" className="flex-1 bg-surface" style={{ paddingTop: insets.top }}>
      <View className="h-[48px] flex-row items-center pl-1.5">
        <StatePressable
          dim
          testID="email-back"
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={goBack}
          className="h-[44px] w-[44px] items-center justify-center"
        >
          <ChevronLeft size={20} color={tokens.textSecondary} strokeWidth={2} />
        </StatePressable>
      </View>
      <ScrollView
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}
      >
        {hasInvite ? <InviteBannerPlate className="mt-[14px]" /> : null}
        <OnboardingTitle className="mt-[14px]">Your email and a password</OnboardingTitle>
        <EmailField
          ref={emailRef}
          testID="email-input"
          label="Email"
          value={form.email}
          onChangeText={form.setEmail}
          error={form.emailError}
          invalid={form.error?.kind === "registered"}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
        <EmailField
          ref={passwordRef}
          testID="password-input"
          label="Password"
          password
          hint={EMAIL_SIGNUP_COPY.passwordHint}
          invalid={form.passwordInvalid}
          value={form.password}
          onChangeText={form.setPassword}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={() => void onContinue()}
        />
        <EmailSignupError error={form.error} onSignIn={form.signInInstead} />
      </ScrollView>
      <PinnedCtaBar bottomPadding={34} testID="email-cta-bar">
        <Button
          testID="email-continue"
          label="Continue"
          busy={form.submitting}
          onPress={() => void onContinue()}
          style={form.ready ? undefined : { opacity: DISABLED_OPACITY }}
        />
      </PinnedCtaBar>
    </View>
  );
}
