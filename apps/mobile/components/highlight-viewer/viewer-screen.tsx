import * as React from "react";
import type { HighlightShareSourceTag } from "@jits/shared/api/highlight-share";
import { markHighlightSeen } from "@jits/shared/api/highlight-share";
import { supabase } from "@/lib/supabase/client";
import { notifyHighlightsChanged } from "@/lib/highlight/highlight-store";
import type { ReelViewerSession } from "@/lib/highlight/reel-viewer-session";
import { useViewerClose } from "./use-viewer-close";
import { StoriesViewer } from "./stories/stories-viewer";
import type { StoriesViewerMode, StoriesWatched } from "./stories/stories-viewer-types";

/** The stories viewer, reached through the viewer screen module (the share guard allows the route only this import). */
export { StoriesViewer } from "./stories/stories-viewer";

const NOOP = () => {};

/**
 * Interim marking until the shell's seen path lands (jits-19w7.2 owns
 * `onReelWatched`): only the athlete's own reels, with the unchanged
 * `mark_highlight_seen`, then the stores refresh. Another athlete's reel is
 * left alone here, as before the stories viewer.
 */
function markOwnWatched({ highlightId, version, item }: StoriesWatched): void {
  if (item && !item.isOwn) return;
  if (version == null || version < 1) return;
  void markHighlightSeen(supabase, highlightId, version)
    .then((res) => {
      if (res.ok) notifyHighlightsChanged();
    })
    .catch(() => {});
}

/** Today's route props on the stories viewer: no zoom, no swipe-down, chrome shown at once. */
function RouteStories({ mode }: { mode: StoriesViewerMode }) {
  const close = useViewerClose();
  return (
    <StoriesViewer
      mode={mode}
      onActiveChange={NOOP}
      onRequestClose={close}
      onReelWatched={markOwnWatched}
      onGesturesBlockedChange={NOOP}
      suspended={false}
      chromeHidden={false}
    />
  );
}

/**
 * The single-reel viewer (push, bell, match detail, summary, Profile, a cold
 * start: any link without a lane session): the stories viewer in
 * single-reel mode. Normally the athlete's own reel; when the own read
 * answers not found, the page falls back to the public reel of that id
 * (jr_be spec 025 section 14), which offers only Report.
 */
export function ViewerScreen({ id, source, arrivalShare = false }: { id: string | undefined; source: HighlightShareSourceTag; arrivalShare?: boolean }) {
  const mode = React.useMemo<StoriesViewerMode>(() => ({ kind: "single", highlightId: id ?? "", source, arrivalShare }), [id, source, arrivalShare]);
  return <RouteStories mode={mode} />;
}

/** A lane opened from a row (Home or Film): the stories viewer in lane mode. */
export function ReelPager({ session }: { session: ReelViewerSession }) {
  const mode = React.useMemo<StoriesViewerMode>(() => ({ kind: "lane", session }), [session]);
  return <RouteStories mode={mode} />;
}
