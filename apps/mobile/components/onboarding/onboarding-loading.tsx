import { Text, View } from "react-native";

/**
 * The loading state of `app/onboarding/*` (specs/signup-gk S2): shown by the
 * resolver screen and by every step while its guard runs.
 */
export function OnboardingLoading() {
  return (
    <View testID="onboarding-loading" className="flex-1 items-center justify-center bg-surface">
      <Text className="font-body text-callout text-ink-3">Loading...</Text>
    </View>
  );
}
