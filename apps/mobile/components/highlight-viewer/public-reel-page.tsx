import * as React from "react";
import { View } from "react-native";
import type { ReelItem } from "@/lib/highlight/reel-types";
import { usePublicReelPlayback } from "@/lib/highlight/use-public-reel-playback";
import { PUBLIC_SIGN_REUSE_MS } from "@/lib/highlight/reel-pager-math";
import { highlightErrorCopy } from "@/lib/highlight/highlight-copy";
import { sourceChip } from "@/components/reels/reel-tile-copy";
import { ViewerFrame } from "./viewer-frame";
import { ViewerMeta } from "./viewer-meta";
import { ViewerReportRail, useReelReport } from "./viewer-report";
import { ViewerMessage } from "./viewer-states";
import { ReelOverlay } from "./reel-overlay";
import { ReelScrims } from "./reel-scrims";
import { reelTopLine } from "./reel-top-line";
import { VIEWER_COPY } from "./viewer-copy";
import { usePublicReelViewed } from "./use-public-reel-viewed";
import type { ReelBinding } from "./reel-binding";

const NOT_FOUND = { code: "HIGHLIGHT_NOT_FOUND" } as const;

/**
 * Another athlete's reel from the public Home feed (jr_be spec 025 section 14, home
 * feed contract): a friend's or anyone's winner reel, or either reel of a match you
 * timed. Plays the lane item's render signed for 900 s (`usePublicReelPlayback`) and
 * makes NONE of the own-only calls (no detail or progress read, nothing marked seen,
 * no `viewer_opened`, no share or save; only `usePublicReelViewed` analytics).
 * Report is the only rail action; the meta is the subject with its source tag
 * (`FRIEND`, `YOU TIMED`, none for anyone else), the date line and the `@handle`.
 * A reel that stopped being public shows not found, so the pager keeps working.
 */
export function PublicReelPage({ item, binding, onClose }: { item: ReelItem; binding: ReelBinding; onClose: () => void }) {
  const pub = usePublicReelPlayback(item, { preferCached: binding.prefetched });
  // Never the athlete's own: the owner actions stay off whatever the host passed.
  const page = React.useMemo<ReelBinding>(() => ({ ...binding, canManage: false, item }), [binding, item]);
  const { pool, index } = page;
  const { source: src, signedAt, onPlayerError, notFound } = pub;
  // A reel that stopped being public withdraws its pool offer (a slot that already holds it is left as is).
  React.useEffect(() => {
    const live = notFound ? null : src;
    pool.offer(index, live ? `${item.highlightId}:${live.version}` : "", live, signedAt ?? undefined, PUBLIC_SIGN_REUSE_MS);
  }, [pool, index, item.highlightId, src, signedAt, notFound]);
  React.useEffect(() => {
    pool.onError(index, onPlayerError);
    return () => pool.onError(index, null);
  }, [pool, index, onPlayerError]);
  usePublicReelViewed(item.highlightId, page.active, !!src && !notFound, page.firstOpen);
  const { onReport, sheet: reportSheet } = useReelReport(false, item.highlightId, page);
  const subject = React.useMemo(() => ({ isOwn: false, name: item.opponentName }), [item.opponentName]);
  const meta = React.useMemo(
    () => ({ dateIso: item.playedAt ?? null, instagramHandle: item.subjectInstagramHandle?.trim() || null }),
    [item.playedAt, item.subjectInstagramHandle],
  );

  if (notFound) {
    return (
      <ViewerMessage
        testID="viewer-not-found"
        message={highlightErrorCopy(NOT_FOUND)}
        action={{ testID: "viewer-back", label: VIEWER_COPY.back, variant: "secondary", onPress: onClose }}
      />
    );
  }
  const chip = sourceChip(item);
  const subjectLine = { name: item.opponentName, tag: chip?.label ?? null, a11y: chip?.a11y ?? "" };
  return (
    <View testID="viewer-public-page" className="flex-1">
      <ViewerFrame binding={page} source={src} subject={subject} playbackFailed={pub.playbackFailed} onRetry={pub.reload} />
      <ReelScrims rail={false} />
      <ReelOverlay
        pool={pool}
        index={index}
        top={reelTopLine(page)}
        meta={<ViewerMeta progress={null} meta={meta} durationS={pub.playback?.durationS ?? item.durationS} subject={subjectLine} />}
        rail={onReport ? <ViewerReportRail onPress={onReport} /> : null}
      />
      {reportSheet}
    </View>
  );
}
