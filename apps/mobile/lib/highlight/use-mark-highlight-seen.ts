import * as React from "react";
import { markReelWatched } from "./reel-seen";

/**
 * Marks the athlete's reel seen once per version while `highlightId` and
 * `version` are both set (jr_be spec 015 section 16.6.2, the match-detail
 * ready card): watching it there clears the Home card and the bell's unread
 * state. It goes through the one watched path (`markReelWatched`, own
 * reel; specs/matches-tab 8.9), so the lanes' ring clears at once too and,
 * once the mark lands, the bell and the Home card are told to re-read. Fire
 * and forget; a failure only leaves the item unread.
 */
export function useMarkHighlightSeen(highlightId: string | null, version: number | null): void {
  const marked = React.useRef(new Set<string>());
  React.useEffect(() => {
    if (!highlightId || version == null || version < 1) return;
    const key = `${highlightId}:${version}`;
    if (marked.current.has(key)) return;
    marked.current.add(key);
    void markReelWatched({ highlightId, version, isOwn: true });
  }, [highlightId, version]);
}
