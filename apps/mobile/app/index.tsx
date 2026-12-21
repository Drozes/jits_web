import { Redirect } from "expo-router";
import { Text, View } from "react-native";
import { Button } from "@/components/ui/elo-system/button";
import { useAuth } from "@/lib/auth/hooks";
import { usePendingInvite } from "@/lib/invites/use-pending-invite";
import { launchRoute } from "@/lib/onboarding/routes";
import { signupAudience } from "@/lib/onboarding/signup-flow";
import { useLaunchSignupFlow } from "@/lib/onboarding/use-signup-flow";

export default function Index() {
  const { user, athlete, isLoading, athleteLoadFailed, retryAthleteLoad, signOut } =
    useAuth();
  // A pending invite (jr_be spec 016) is consumed here, before the Home /
  // setup redirects, so an invitee is never dropped on Home.
  const invite = usePendingInvite();
  // Signup G·K switch (specs/signup-gk 6.2): resolved only for signed-out or
  // pending users, so an active athlete's launch never waits on the flag.
  const athleteStatus = athlete?.status ?? null;
  const audience = signupAudience({ signedIn: Boolean(user), athleteStatus });
  const signup = useLaunchSignupFlow({
    enabled: !isLoading && invite.loaded,
    audience,
    authUserId: user?.id ?? null,
  });

  if (isLoading || !invite.loaded || !signup.ready) {
    // The athlete read keeps failing (the provider is still retrying in the
    // background). Never guess "no athlete" here: that is the /profile-setup
    // dead end for an athlete who is already active.
    if (user && athleteLoadFailed) {
      return (
        <View className="flex-1 items-center justify-center gap-4 bg-surface px-6">
          <Text className="font-body text-callout text-ink-2 text-center">
            Can't reach ELO RATED right now. Check your connection.
          </Text>
          <Button testID="athlete-load-retry" label="Try Again" onPress={retryAthleteLoad} />
          <Button variant="ghost" height={44} label="Sign Out" onPress={() => void signOut()} />
        </View>
      );
    }
    return (
      <View className="flex-1 items-center justify-center">
        <Text className="font-body text-callout text-ink-3">Loading...</Text>
      </View>
    );
  }

  // Flag off ("legacy") is today's routes exactly: invite first, then
  // /login, /profile-setup or Home (lib/onboarding/routes.ts).
  const href = launchRoute({
    flow: signup.flow,
    pending: invite.pending,
    signedIn: Boolean(user),
    athleteStatus,
  });
  return <Redirect href={href as never} />;
}
