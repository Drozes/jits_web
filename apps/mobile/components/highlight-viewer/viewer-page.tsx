import * as React from "react";
import type { HighlightShareSourceTag } from "@jits/shared/api/highlight-share";
import { HIGHLIGHT_ERROR_FALLBACK, highlightErrorCopy } from "@/lib/highlight/highlight-copy";
import { useHighlightDetail } from "@/lib/highlight/use-highlight-detail";
import { usePublicHighlightFallback } from "@/lib/highlight/use-public-highlight-fallback";
import { SHARE_COPY } from "@/lib/highlight-share";
import { PageFrame } from "./page-frame";
import { ViewerMessage } from "./viewer-states";
import { ViewerReady } from "./viewer-ready";
import { PublicReelPage } from "./public-reel-page";
import { VIEWER_COPY } from "./viewer-copy";
import type { ReelBinding } from "./reel-binding";

const NOOP = () => undefined;

/**
 * One reel page's body, by state (spec 015 section 16.6.2): loading shows the
 * lane's cover (pager) or the empty poster frame; a missing / foreign reel
 * says so with "Back"; clips off is a calm paused state (no playback, nothing
 * marked seen); anything else offers "Try again"; a readable reel follows
 * its progress (`ViewerReady`). Its host draws the header and the theme.
 *
 * Single-reel mode only (no lane item: a deep link, a cold start): when the
 * own read answers not found, the reel may be another athlete's public
 * winner reel, so `get_public_highlight_detail` is read and, when it
 * answers, the public page renders (jr_be spec 025 section 14). Any other own error
 * keeps today's states; both not found shows the not-found state.
 */
export function ViewerPage({ id, source, binding, onClose }: { id: string | undefined; source: HighlightShareSourceTag; binding: ReelBinding; onClose: () => void }) {
  const { detail, error, loading, reload } = useHighlightDetail(id);
  const ownMissing = !loading && error?.code === "HIGHLIGHT_NOT_FOUND" && !binding.item;
  const fallback = usePublicHighlightFallback(ownMissing ? id : undefined);
  // Not found for good (a lane reel, or no public fallback either): the viewer skips it (spec 8.3).
  const notFound = !loading && error?.code === "HIGHLIGHT_NOT_FOUND" && (!!binding.item || (!fallback.loading && !fallback.item));
  const { onUnplayable, index } = binding;
  React.useEffect(() => {
    if (notFound) onUnplayable?.(index, "not_found");
  }, [notFound, onUnplayable, index]);
  if ((loading && !detail) || (ownMissing && fallback.loading)) {
    return <PageFrame binding={binding} source={null} playbackFailed={false} onRetry={NOOP} />;
  }
  if (ownMissing && fallback.item) return <PublicReelPage item={fallback.item} binding={binding} onClose={onClose} />;
  // A message state covers the stage (its face draws nothing under it).
  const blank = <PageFrame binding={binding} source={null} playbackFailed={false} onRetry={NOOP} blank />;
  if (error?.code === "HIGHLIGHT_NOT_FOUND") {
    return (
      <>
        {blank}
        <ViewerMessage
          testID="viewer-not-found"
          message={highlightErrorCopy(error)}
          action={{ testID: "viewer-back", label: VIEWER_COPY.back, variant: "secondary", onPress: onClose }}
        />
      </>
    );
  }
  if (!detail) {
    return (
      <>
        {blank}
        <ViewerMessage
          testID="viewer-error"
          message={HIGHLIGHT_ERROR_FALLBACK}
          action={{ testID: "viewer-retry", label: SHARE_COPY.tryAgain, variant: "primary", onPress: reload }}
        />
      </>
    );
  }
  if (!detail.clipsEnabled) {
    return (
      <>
        {blank}
        <ViewerMessage testID="viewer-paused" message={VIEWER_COPY.paused} />
      </>
    );
  }
  // Every other state (including no live version yet) follows progress.
  return <ViewerReady detail={detail} source={source} binding={binding} />;
}
