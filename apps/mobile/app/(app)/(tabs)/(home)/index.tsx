/**
 * Home. A thin switch on `get_home_flags().feed` (specs/home-feed 5): the new
 * Home (strip and highlight feed) or today's. The header is the same on both.
 */
import * as React from "react";
import { ActivityIndicator, View } from "react-native";
import { useRequireAthlete } from "@/lib/auth/hooks";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { BrandHeader } from "@/components/layout/brand-header";
import { ClassicHome } from "@/components/home/classic-home";
import { FeedSkeleton } from "@/components/home/feed/feed-skeleton";
import { HomeFeedScreen } from "@/components/home/feed/home-feed-screen";
import { useHomeFlags } from "@/lib/home-feed/use-home-flags";
import { markNotificationRouterReady } from "@/lib/notifications/handlers";

export default function DashboardScreen() {
  const { athlete } = useRequireAthlete();
  const tokens = useThemedTokens();
  const home = useHomeFlags(athlete?.id);
  // Home is the first signed-in screen a launch lands on: from here a
  // notification tap (including the one that launched the app) can be routed
  // without the auth redirect replacing it.
  React.useEffect(() => {
    if (athlete) markNotificationRouterReady();
  }, [athlete]);

  if (!athlete) {
    return (
      <View className="flex-1 bg-surface items-center justify-center">
        <ActivityIndicator color={tokens.textTertiary} />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-surface">
      {/* The rating lives in the header (jits-1ez5): no greeting, name or EloTile. */}
      <BrandHeader title="Home" />
      {home.status === "loading" ? (
        <FeedSkeleton />
      ) : home.flags.feed ? (
        <HomeFeedScreen key={athlete.id} athlete={athlete} flags={home.flags} />
      ) : (
        <ClassicHome athlete={athlete} />
      )}
    </View>
  );
}
