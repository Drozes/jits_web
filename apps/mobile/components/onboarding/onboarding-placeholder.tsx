import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/**
 * Route-shell helpers for `app/onboarding/*` (specs/signup-gk S2). The loading
 * state is shared by the resolver screen and every step while the guard runs.
 * `OnboardingPlaceholder` is temporary: S5 to S7 replace each step file and
 * the last one to land deletes it. It never ships to athletes, because the
 * `signup_gk` flag stays off until those slices are in.
 */
export function OnboardingLoading() {
  return (
    <View testID="onboarding-loading" className="flex-1 items-center justify-center bg-surface">
      <Text className="font-body text-callout text-ink-3">Loading...</Text>
    </View>
  );
}

export function OnboardingPlaceholder({ step, title }: { step: string; title: string }) {
  return (
    <SafeAreaView testID={`onboarding-${step}`} className="flex-1 items-center justify-center gap-2 bg-surface px-6">
      <Text accessibilityRole="header" className="font-heading text-title text-ink text-center">
        {title}
      </Text>
      <Text className="font-heading text-caption text-ink-3 uppercase tracking-caps">{step}</Text>
    </SafeAreaView>
  );
}
