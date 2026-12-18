import * as React from "react";
import { Text } from "react-native";
import { useRouter } from "expo-router";
import { StatePressable } from "@/components/ui/state-pressable";
import { useAuth } from "@/lib/auth/hooks";

/**
 * Step 1's quiet exit (PM15): Agreement has no back chevron, because the
 * account already exists, so the StepBar's leading slot holds this small
 * "Sign out" text link (44pt tall). `signOut` also clears the signup latch;
 * the launch route then shows the signed-out front door.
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
    router.replace("/");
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
      <Text className="font-body text-body text-ink-2 underline">Sign out</Text>
    </StatePressable>
  );
}
