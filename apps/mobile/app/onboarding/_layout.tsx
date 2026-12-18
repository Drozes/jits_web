import { Stack } from "expo-router";

/**
 * The new signup (specs/signup-gk, PM4): a real path segment `/onboarding/...`
 * so it never collides with `/login`, `/signup` or the `(app)` tabs. Expo
 * Router registers it without a root `Stack.Screen`; options live here.
 */
export default function OnboardingLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
