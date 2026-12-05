import * as React from "react";
import { Text } from "react-native";
import { useRouter } from "expo-router";
import { StatePressable } from "@/components/ui/state-pressable";
import { challengeSentHref } from "@/lib/arena/use-arena-timekeeper";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";

/** Dynamic Type cap, as the Arena strips. */
const MAX_SCALE = 1.4;

/**
 * Under the Arena's waiting strip in timekeeper mode: "Pick your timekeeper
 * now." (TKS-009) as a quiet link back to the sent-challenge screen
 * (P-TKS-01 frame 1), for a challenger who went back to the Arena. Never
 * drawn with the flag off or unknown: the shipped strip stays as it was.
 */
export function ChallengeSentLink({ challengeId }: { challengeId: string }) {
  const router = useRouter();
  return (
    <StatePressable
      testID="arena-sent-open"
      accessibilityRole="button"
      hitSlop={8}
      onPress={() => router.push(challengeSentHref(challengeId) as never)}
      style={({ pressed }) => ({ minHeight: 32, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
    >
      <Text maxFontSizeMultiplier={MAX_SCALE} className="font-body text-body text-ink-2 underline">
        {C["TKS-009"]}
      </Text>
    </StatePressable>
  );
}
