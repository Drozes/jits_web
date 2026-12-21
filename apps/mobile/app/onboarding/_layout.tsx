import { Stack } from "expo-router";
import { InviteOnboardingProvider } from "@/lib/onboarding/use-invite-onboarding";

/**
 * The new signup (specs/signup-gk, PM4): a real path segment `/onboarding/...`
 * so it never collides with `/login`, `/signup` or the `(app)` tabs. Expo
 * Router registers it without a root `Stack.Screen`; options live here. The
 * invite provider lives here so its attribution and inviter gym lookup run
 * once for the whole flow, not once per step (S9).
 */
export default function OnboardingLayout() {
  return (
    <InviteOnboardingProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </InviteOnboardingProvider>
  );
}
