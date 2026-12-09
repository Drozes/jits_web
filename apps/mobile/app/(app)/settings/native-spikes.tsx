import * as React from "react";
import { useFocusEffect, useRouter } from "expo-router";

/**
 * DEV-ONLY route for the two native spikes (slice N, plan section 6;
 * `tks-handoff/NATIVE-SPIKES.md`), opened with `elorated://settings/native-spikes`
 * in a Debug build. The spike code (`dev-spikes/native/`, the only importer of
 * `expo-av`) is required ONLY under `__DEV__`: Metro inlines `__DEV__` as
 * `false` in a release bundle and folds this conditional before it collects
 * dependencies, so a release bundle contains neither the spikes nor expo-av
 * (checked by grepping an `expo export`, and by
 * `__tests__/app/native-spikes-route.test.tsx`). Keep the conditional
 * expression form: a `require` after an early `return` would still be bundled.
 */
const Screen: React.ComponentType | null = __DEV__
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require("@/dev-spikes/native/native-spikes-screen") as typeof import("@/dev-spikes/native/native-spikes-screen")).NativeSpikesScreen
  : null;

/** Release: leave at once, as if the route did not exist (never a `<Redirect>`, see `film-room.tsx`). */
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

export default function NativeSpikesRoute() {
  return Screen ? <Screen /> : <LeaveAtOnce />;
}
