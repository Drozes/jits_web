// TEMP stub for slice 2, replaced by slice 1 at merge
import * as React from "react";
import { ReelPager, ViewerScreen } from "../viewer-screen";
import type { StoriesViewerProps } from "./stories-viewer-types";

/**
 * TEMP stub for slice 2 (jits-19w7.2), replaced by slice 1's StoriesViewer
 * (jits-19w7.1) at merge: take slice 1's version of this file whole. It only
 * implements `StoriesViewerProps` so the route and the shell typecheck,
 * bundle and run in this branch: it renders the round-2 viewer, reports the
 * opening reel as the active and watched one, and ignores the rest.
 */
export function StoriesViewer({ mode, onActiveChange, onReelWatched }: StoriesViewerProps) {
  React.useEffect(() => {
    if (mode.kind === "lane") {
      const item = mode.session.items[mode.session.startIndex];
      if (!item) return;
      onActiveChange(item.highlightId, mode.session.startIndex);
      onReelWatched({ highlightId: item.highlightId, version: item.version, item });
    } else {
      onActiveChange(mode.highlightId, 0);
    }
    // Mount only (stub).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (mode.kind === "lane") return <ReelPager session={mode.session} />;
  return <ViewerScreen id={mode.highlightId} source={mode.source} {...(mode.arrivalShare ? { arrivalShare: true } : {})} />;
}
