import * as React from "react";
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import * as AppleAuthentication from "expo-apple-authentication";
import { Button, BUTTON_HEIGHT } from "@/components/ui/elo-system/button";
import { StatePressable } from "@/components/ui/state-pressable";
import { GoogleMark } from "@/components/onboarding/google-mark";
import { useAppleSignInAvailable } from "@/lib/auth/apple";
import { APPLE_SIGN_IN_ENABLED } from "@/lib/env";
import { startSignupAttempt } from "@/lib/onboarding/latch";
import { LOGIN_HREF, ONBOARDING_EMAIL_HREF } from "@/lib/onboarding/routes";
import { useWelcomeSso } from "@/lib/onboarding/use-welcome-sso";
import { useResolvedColorScheme } from "@/lib/theme/use-theme";

/**
 * Welcome's pinned actions (boards GKT-01, GK-L-01): Apple's own button
 * (guideline 4.8; iOS only, behind `APPLE_SIGN_IN_ENABLED`), Google as the
 * secondary button with its mark, "Continue with email" as the one red CTA,
 * then the 44pt "Already have an account? Sign in" line to Login. No
 * challenge-code link here (owner decision Dec 18: Login only).
 */
export function WelcomeActions() {
  const router = useRouter();
  const scheme = useResolvedColorScheme();
  const appleAvailable = useAppleSignInAvailable();
  const { busy, signIn } = useWelcomeSso();

  const continueWithEmail = async () => {
    await startSignupAttempt("gk");
    router.push(ONBOARDING_EMAIL_HREF);
  };

  return (
    <>
      {APPLE_SIGN_IN_ENABLED && appleAvailable ? (
        <View testID="welcome-apple">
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
      <Button testID="welcome-email" label="Continue with email" onPress={() => void continueWithEmail()} />
      <StatePressable
        dim
        testID="welcome-sign-in"
        accessibilityRole="link"
        accessibilityLabel="Already have an account? Sign in"
        onPress={() => router.push(LOGIN_HREF)}
        className="h-[44px] flex-row items-center justify-center"
      >
        <Text className="font-body text-body text-ink-2">
          Already have an account?{" "}
          <Text className="font-body-medium text-ink underline">Sign in</Text>
        </Text>
      </StatePressable>
    </>
  );
}
