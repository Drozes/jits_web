import * as React from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import * as AppleAuthentication from "expo-apple-authentication";
import { Button, BUTTON_HEIGHT, DISABLED_OPACITY } from "@/components/ui/elo-system/button";
import { StatePressable } from "@/components/ui/state-pressable";
import { GoogleMark } from "@/components/onboarding/google-mark";
import { toast } from "@/components/ui";
import { useAppleSignInAvailable } from "@/lib/auth/apple";
import { APPLE_SIGN_IN_ENABLED } from "@/lib/env";
import { startSignupAttempt } from "@/lib/onboarding/latch";
import { LOGIN_HREF, ONBOARDING_EMAIL_HREF } from "@/lib/onboarding/routes";
import { WELCOME_GENERIC_ERROR, useWelcomeSso } from "@/lib/onboarding/use-welcome-sso";
import { useResolvedColorScheme } from "@/lib/theme/use-theme";

/**
 * Welcome's pinned actions (boards GKT-01, GK-L-01): Apple's own button
 * (guideline 4.8; iOS only, behind `APPLE_SIGN_IN_ENABLED`), Google as the
 * secondary button with its mark, "Continue with email" as the one red CTA,
 * then the "Already have an account? Sign in" line to Login (44pt, taller
 * when a large text size wraps it). No
 * challenge-code link here (owner decision Dec 18: Login only).
 *
 * While an SSO sign-in runs, its button shows busy (Apple's own button cannot
 * draw a spinner, so it dims under one) and "Continue with email" is
 * disabled. "Continue with email" pushes Email once: its guard stays set until
 * Welcome loses focus, so a second tap during the push transition cannot
 * stack Email twice (it is cleared on blur, and when the latch write fails).
 */
/**
 * Dynamic Type cap on the "Already have an account? Sign in" line
 * (jits-643p.15). It stays in the pinned bar, so at the largest sizes it must
 * wrap inside the bar (it grows from 44pt) rather than run off its edges, and
 * the cap keeps the bar from eating the screen (about two lines at 2x).
 */
export const WELCOME_SIGN_IN_MAX_FONT_SCALE = 2;

export function WelcomeActions() {
  const router = useRouter();
  const scheme = useResolvedColorScheme();
  const appleAvailable = useAppleSignInAvailable();
  const { busy, signIn } = useWelcomeSso();
  const emailInFlight = React.useRef(false);
  const appleBusy = busy === "apple";

  // Welcome blurs once Email is on top: only then may the button push again.
  useFocusEffect(
    React.useCallback(
      () => () => {
        emailInFlight.current = false;
      },
      [],
    ),
  );

  const continueWithEmail = async () => {
    if (emailInFlight.current || busy) return;
    emailInFlight.current = true;
    try {
      await startSignupAttempt("gk");
      router.push(ONBOARDING_EMAIL_HREF);
    } catch {
      // A failed latch write or a throwing push: free the button and say so.
      emailInFlight.current = false;
      toast.error(WELCOME_GENERIC_ERROR);
    }
  };

  return (
    <>
      {APPLE_SIGN_IN_ENABLED && appleAvailable ? (
        <View
          testID="welcome-apple"
          accessibilityState={{ busy: appleBusy }}
          pointerEvents={appleBusy ? "none" : "auto"}
          style={appleBusy ? { opacity: DISABLED_OPACITY } : undefined}
        >
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
            buttonStyle={
              scheme === "dark"
                ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
            }
            cornerRadius={4}
            style={{ width: "100%", height: BUTTON_HEIGHT }}
            onPress={() => void signIn("apple")}
          />
          {appleBusy ? (
            <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
              <ActivityIndicator testID="welcome-apple-spinner" size="small" />
            </View>
          ) : null}
        </View>
      ) : null}
      <Button
        testID="welcome-google"
        variant="secondary"
        label="Continue with Google"
        icon={() => <GoogleMark size={19} />}
        busy={busy === "google"}
        onPress={() => void signIn("google")}
      />
      <Button
        testID="welcome-email"
        label="Continue with email"
        disabled={busy !== null}
        onPress={() => void continueWithEmail()}
      />
      <StatePressable
        dim
        testID="welcome-sign-in"
        accessibilityRole="link"
        accessibilityLabel="Already have an account? Sign in"
        onPress={() => router.push(LOGIN_HREF)}
        className="min-h-[44px] flex-row items-center justify-center"
      >
        <Text maxFontSizeMultiplier={WELCOME_SIGN_IN_MAX_FONT_SCALE} className="shrink text-center font-body text-body text-ink-2">
          Already have an account?{" "}
          <Text className="font-body-medium text-ink underline">Sign in</Text>
        </Text>
      </StatePressable>
    </>
  );
}
