import { useArenaState, useIsInArenaMatch } from "@/lib/arena/arena-store";
import { useRegisterScreenCover } from "@/lib/layout/screen-cover";
import { useOtaUpdate } from "@/lib/updates/use-ota-update";
import { useStoreVersionGate } from "@/lib/updates/use-store-version-gate";
import { decideUpdateSurface } from "@/lib/updates/store-version-policy";
import { CriticalUpdateModal } from "./critical-update-modal";
import { StoreUpdateRecommendedModal } from "./store-update-recommended-modal";
import { StoreUpdateRequiredModal } from "./store-update-required-modal";
import { UpdateBanner } from "./update-banner";

/**
 * App-wide update UI host (jits-5i2w, plus the App Store version gate).
 * Mounted ONCE in the root `app/_layout.tsx`, outside AuthProvider, so
 * signed-out users also get critical updates and the store gate.
 * `suppressed` keeps it hidden behind the launch splash.
 *
 * It renders at most ONE surface, picked by `decideUpdateSurface`: store
 * required, then the OTA critical modal, then store recommended, then the
 * OTA banner. Nothing shows while an Arena match screen is mounted; it
 * appears once the match ends.
 *
 * The dismissible surfaces step aside while the Arena challenge prompt is up
 * (the prompt shows exactly when the arena store has an `incoming`
 * challenge). The blocking modals are never hidden for it.
 */
export function OtaUpdateBootstrap({ suppressed }: { suppressed: boolean }) {
  const { prompt, notice, restarting, restartError, restart, dismiss } =
    useOtaUpdate({
      suppressed,
    });
  const store = useStoreVersionGate();
  const inMatch = useIsInArenaMatch();
  const challengePromptUp = useArenaState().incoming !== null;

  const surface = decideUpdateSurface({
    store: store.gate,
    ota: prompt,
    inMatch,
    suppressed,
    challengePromptUp,
  });
  // The banner covers nothing; the three modals cover the screen below.
  useRegisterScreenCover(surface === "store-required" || surface === "ota-critical" || surface === "store-recommended");

  switch (surface) {
    case "store-required":
      return <StoreUpdateRequiredModal message={store.message} onUpdate={store.openStore} />;
    case "ota-critical":
      return (
        <CriticalUpdateModal
          visible
          notice={notice}
          onRestart={restart}
          restarting={restarting}
          error={restartError}
        />
      );
    case "store-recommended":
      return (
        <StoreUpdateRecommendedModal
          onUpdate={store.openStore}
          onLater={store.dismissRecommended}
        />
      );
    case "ota-banner":
      return (
        <UpdateBanner
          onRestart={restart}
          onDismiss={dismiss}
          restarting={restarting}
        />
      );
    default:
      return null;
  }
}
