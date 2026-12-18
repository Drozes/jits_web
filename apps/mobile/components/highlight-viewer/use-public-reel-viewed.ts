import * as React from "react";
import { track } from "@/lib/analytics";

/**
 * PostHog `highlight_viewed` for a public reel (product analytics only; the
 * public page logs nothing else): the first time it is the current page of
 * the stories viewer with a playable render. It counts once per reel per
 * viewer session through the session's `firstOpen` set (the same one own
 * reels use for `viewer_opened`; a reel id is either own or public, so the
 * two never compete), so landing on a reel again in the same open viewer is
 * not counted again. Without a session set it counts once per mount.
 */
export function usePublicReelViewed(
  highlightId: string,
  active: boolean,
  playable: boolean,
  firstOpen?: (highlightId: string) => boolean,
): void {
  const viewedRef = React.useRef<string | null>(null);
  const firstOpenRef = React.useRef(firstOpen);
  React.useEffect(() => {
    firstOpenRef.current = firstOpen;
  }, [firstOpen]);
  React.useEffect(() => {
    if (!active || !playable || viewedRef.current === highlightId) return;
    viewedRef.current = highlightId;
    if (firstOpenRef.current && !firstOpenRef.current(highlightId)) return;
    track("highlight_viewed", { highlight_id: highlightId, own: false, source: "public" });
  }, [active, playable, highlightId]);
}
