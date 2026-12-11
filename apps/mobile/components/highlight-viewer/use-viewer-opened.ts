import * as React from "react";
import type { HighlightShareSourceTag } from "@jits/shared/api/highlight-share";
import { sweepShareCache, track } from "@/lib/highlight-share";
import { track as trackAnalytics } from "@/lib/analytics";
import type { StoriesMethod } from "@/lib/highlight/stories-math";

export interface ViewerOpenedOptions {
  /** Not the first reel of the viewer session: `viewer_opened` carries `swiped: true` (kept for query compatibility). */
  swiped?: boolean;
  /** How the reel was landed on (spec 8.10): `open`, `tap`, `swipe` or `auto`. */
  method?: StoriesMethod;
  /**
   * Lane mode: true the first time this reel is opened in the viewer
   * session, so a page that unmounts and comes back logs `viewer_opened`
   * once per reel per session.
   */
  firstOpen?: (highlightId: string) => boolean;
  /** False for a reel that is not the athlete's (owner actions off): PostHog `highlight_viewed.own`. */
  own?: boolean;
}

/**
 * Funnel side effects of an own reel landing on screen: once per VERSION it
 * logs `viewer_opened` with the entry `source`, `layout: "stories"`, `swiped`
 * and `method` (spec 8.10); once per mount it logs `notification_opened`
 * for a push entry and sweeps the share cache of files older than 24 h.
 * Never on a reel without a live version, and only for the CURRENT page
 * (pass a null version for the others). Marking a reel seen is no longer
 * done here: the viewer reports a watched reel (`onReelWatched`, spec 8.9)
 * and its shell marks it, one rule for own and public reels. The same
 * counted open sends the PostHog `highlight_viewed` event (public feed reels
 * send theirs from `usePublicReelViewed`).
 */
export function useViewerOpened(
  highlightId: string,
  version: number | null,
  source: HighlightShareSourceTag,
  { swiped = false, method = "open", firstOpen, own = true }: ViewerOpenedOptions = {},
): void {
  const openedKey = React.useRef<string | null>(null);
  const mountedOnce = React.useRef(false);
  const firstOpenRef = React.useRef(firstOpen);
  firstOpenRef.current = firstOpen;
  const detailRef = React.useRef({ swiped, method, own });
  detailRef.current = { swiped, method, own };

  React.useEffect(() => {
    if (version == null) return;
    const key = `${highlightId}:${version}`;
    if (openedKey.current === key) return;
    const isFirstVersion = openedKey.current === null;
    openedKey.current = key;
    // A regeneration landing while watching is a new version: always logged.
    const log = !isFirstVersion || (firstOpenRef.current?.(highlightId) ?? true);
    const d = detailRef.current;
    if (log) track(highlightId, "viewer_opened", { source, layout: "stories", swiped: d.swiped, method: d.method });
    // Product analytics, same counted open (once per reel per viewer session, again for a new version).
    if (log) trackAnalytics("highlight_viewed", { highlight_id: highlightId, own: d.own, source });
    if (mountedOnce.current) return;
    mountedOnce.current = true;
    if (source === "push") track(highlightId, "notification_opened", { source });
    void sweepShareCache().catch(() => undefined);
  }, [highlightId, version, source]);
}
