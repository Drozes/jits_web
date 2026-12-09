import * as React from "react";
import { track } from "@/lib/analytics";

/**
 * PostHog `highlight_viewed` for a public reel (product analytics only; the
 * public page logs nothing else): once per reel per mount, the first time it
 * is the visible page with a playable render.
 */
export function usePublicReelViewed(highlightId: string, active: boolean, playable: boolean): void {
  const viewedRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!active || !playable || viewedRef.current === highlightId) return;
    viewedRef.current = highlightId;
    track("highlight_viewed", { highlight_id: highlightId, own: false, source: "public" });
  }, [active, playable, highlightId]);
}
