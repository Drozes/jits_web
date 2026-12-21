import * as React from "react";
import { Text } from "react-native";
import { useRouter } from "expo-router";
import { STEP_BAR_MAX_FONT_SCALE } from "@/components/ui/elo-system/step-bar";
import { StatePressable } from "@/components/ui/state-pressable";
import { useAuth } from "@/lib/auth/hooks";
import { ONBOARDING_WELCOME_HREF } from "@/lib/invites/launch-route";

/**
 * Step 1's quiet exit (PM15): Agreement has no back chevron, because the
 * account already exists, so the StepBar's leading slot holds this small
 * "Sign out" text link (44pt tall; its label caps Dynamic Type like the bar's
 * counter, so the fixed 48pt bar never clips it, jits-643p.15). `signOut`
 * also clears the signup latch. It lands on Welcome directly (jits-643p.17:
 * never the ambiguous "/"): Agreement only shows while the new flow is on,
 * Welcome is what the launch gate shows any signed-out user then (invite or
 * not), and Welcome's own guard re-reads the flag and sends a legacy flow to
 * the old route.
 */
export function AgreementSignOut() {
  const router = useRouter();
  const { signOut } = useAuth();
  const busy = React.useRef(false);
  const onPress = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      await signOut();
    } finally {
      busy.current = false;
    }
    router.replace(ONBOARDING_WELCOME_HREF);
  };
  return (
    <StatePressable
      dim
      testID="agreement-sign-out"
      accessibilityRole="button"
      accessibilityLabel="Sign out"
      onPress={() => void onPress()}
      className="h-[44px] min-w-[44px] items-center justify-center px-[10px]"
    >
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={STEP_BAR_MAX_FONT_SCALE}
        className="font-body text-body text-ink-2 underline"
      >
        Sign out
      </Text>
    </StatePressable>
  );
}
