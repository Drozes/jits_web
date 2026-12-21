import * as React from "react";
import { Text, View } from "react-native";
import { Button } from "@/components/ui/elo-system/button";
import { Plate } from "@/components/ui/elo-system/plate";
import { Wordmark } from "@/components/ui/elo-system/wordmark";

/**
 * The confirm-email fallback (specs/signup-gk 5, row E): shown only when
 * `signUp` returns no session (email confirmation on, a non-prod project).
 * The old Signup screen's "Check Your Email" content and copy, which that
 * screen keeps private and must not change, so it is restated here.
 */
export function EmailConfirmFallback({ email, onBack }: { email: string; onBack: () => void }) {
  return (
    <View testID="email-confirm" className="flex-1 justify-center gap-6 px-6">
      <View className="items-center gap-2">
        <Wordmark size="lg" />
        <Text accessibilityRole="header" className="font-mono tabular-nums text-caption text-ink-3 uppercase tracking-caps-l">
          Check Your Email
        </Text>
      </View>
      <Plate className="gap-4">
        <Text className="font-body text-callout text-ink leading-6">
          {`We sent a confirmation link to ${email}. Tap it to activate your account, then sign in.`}
        </Text>
        <Button testID="email-confirm-back" label="Back to Sign In" onPress={onBack} />
      </Plate>
    </View>
  );
}
