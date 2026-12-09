import * as React from "react";
import { View } from "react-native";
import { StatusBar } from "expo-status-bar";
import type { HighlightShareSourceTag } from "@jits/shared/api/highlight-share";
import { ON_MEDIA } from "@/lib/theme/palette";
import { ForceDarkTheme } from "@/lib/theme/force-dark-theme";
import { useReelPlayerPool } from "@/lib/highlight/use-reel-player-pool";
import { ViewerHeader } from "./viewer-header";
import { ViewerPage } from "./viewer-page";
import type { ReelBinding } from "./reel-binding";
import { useViewerClose } from "./use-viewer-close";

/** The swipe pager, reached through the viewer screen module (the share guard allows the route only this import). */
export { ReelPager } from "./reel-pager";

/**
 * The single-reel viewer (push, bell, match detail, summary, Profile, a cold
 * start: any link without a pager session). Full screen, edge to edge like
 * the pager's pages, no swipe. A video surface: the dark "void" tokens in
 * both themes (`ForceDarkTheme`, like the match video player) and a light
 * status bar. Normally the athlete's own reel (`get_highlight_detail` reads
 * only the caller's), so every owner action is offered. When the own read
 * answers not found, `ViewerPage` falls back to the public winner reel of
 * that id (jr_be spec 025 section 14), whose page forces `canManage` false and
 * offers only Report (jits-rog5.11).
 */
export function ViewerScreen({ id, source, arrivalShare = false }: { id: string | undefined; source: HighlightShareSourceTag; arrivalShare?: boolean }) {
  const close = useViewerClose();
  const pool = useReelPlayerPool();
  React.useEffect(() => pool.setActive(0, 1), [pool]);
  const binding = React.useMemo<ReelBinding>(
    () => ({ pool, index: 0, active: true, canManage: true, swiped: false, prefetched: false, arrivalShare }),
    [pool, arrivalShare],
  );
  return (
    <ForceDarkTheme style={{ backgroundColor: ON_MEDIA.black }}>
      <StatusBar style="light" />
      <View testID="highlight-viewer" className="flex-1">
        <ViewerPage id={id} source={source} binding={binding} onClose={close} />
        <ViewerHeader onClose={close} />
      </View>
    </ForceDarkTheme>
  );
}
