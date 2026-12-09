/**
 * `/challenge/<id>`: the timekeeper-mode sent challenge (P-TKS-01 frame 1,
 * PM-TKS-64). The Arena pushes it once per sent challenge while the
 * timekeeper flag is known ON (`useArenaTimekeeper`); the strip's "Pick your
 * timekeeper now." reopens it. A non-tab-root route, so it never stacks a
 * second tab bar; no push or deep link targets it.
 */
import { Stack, useLocalSearchParams } from "expo-router";
import { ChallengeSentScreen } from "@/components/arena/challenge-sent-screen";
import { useRequireAthlete } from "@/lib/auth/hooks";

export default function ChallengeSentRoute() {
  const { challengeId } = useLocalSearchParams<{ challengeId: string }>();
  const { athlete } = useRequireAthlete();
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      {challengeId && athlete ? (
        <ChallengeSentScreen challengeId={challengeId} me={{ id: athlete.id, displayName: athlete.display_name ?? "" }} />
      ) : null}
    </>
  );
}
