import * as React from "react";
import { useFocusEffect, useRouter } from "expo-router";

/**
 * DEV-ONLY stress screen for the Home feed's silent autoplay
 * (specs/home-feed 5.4; `tools/qa/feed-autoplay-stress/`), opened with
 * `elorated://settings/feed-autoplay-stress` in a Debug build. Same shape as
 * `native-spikes.tsx`: the screen is required ONLY under `__DEV__`, in a
 * conditional expression Metro folds away, so a release bundle holds none of
 * it (`__tests__/app/feed-autoplay-stress-route.test.tsx`).
 */
const Screen: React.ComponentType | null = __DEV__
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require("@/dev-stress/feed-autoplay-stress-screen") as typeof import("@/dev-stress/feed-autoplay-stress-screen"))
      .FeedAutoplayStressScreen
  : null;

/** Release: leave at once, as if the route did not exist. */
function LeaveAtOnce() {
  const router = useRouter();
  useFocusEffect(
    React.useCallback(() => {
      if (router.canGoBack()) router.back();
      else router.replace("/");
    }, [router]),
  );
  return null;
}

export default function FeedAutoplayStressRoute() {
  return Screen ? <Screen /> : <LeaveAtOnce />;
}
