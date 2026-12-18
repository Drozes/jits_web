import * as React from "react";
import { View } from "react-native";
import type { ReelItem } from "@/lib/highlight/reel-types";
import { usePublicReelPlayback } from "@/lib/highlight/use-public-reel-playback";
import { PUBLIC_SIGN_REUSE_MS } from "@/lib/highlight/reel-pager-math";
import { highlightErrorCopy } from "@/lib/highlight/highlight-copy";
import { PageFrame } from "./page-frame";
import { ViewerMeta } from "./viewer-meta";
import { ViewerReportRail, useReelReport } from "./viewer-report";
import { ViewerMessage } from "./viewer-states";
import { ReelOverlay } from "./reel-overlay";
import { ReelScrims } from "./reel-scrims";
import { sourceChip } from "@/components/reels/reel-tile-copy";
import { VIEWER_COPY } from "./viewer-copy";
import { usePublicReelViewed } from "./use-public-reel-viewed";
import type { ReelBinding } from "./reel-binding";
import { usePageStatus } from "./use-page-status";

const NOT_FOUND = { code: "HIGHLIGHT_NOT_FOUND" } as const;
const NOOP = () => undefined;

/**
 * Another athlete's reel from the public Home feed (jr_be spec 025 section 14):
 * plays the lane item's render signed for 900 s and makes NONE of the
 * own-only calls (no detail or progress read, no `viewer_opened`, share or
 * save; PostHog `highlight_viewed` only, once per reel per viewer session).
 * Report is the only rail action; the meta is the subject, source tag, date
 * line and `@handle`. A reel no longer public shows not found (skipped in lanes).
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
  const unplayable = notFound ? "not_found" : pub.playbackFailed ? "player_error" : null;
  usePageStatus(binding, { version: pub.playback?.version ?? null, durationS: pub.playback?.durationS ?? item.durationS, item, unplayable });
  const { onReport, sheet: reportSheet } = useReelReport(false, item.highlightId, page);
  const meta = React.useMemo(
    () => ({ dateIso: item.playedAt ?? null, instagramHandle: item.subjectInstagramHandle?.trim() || null }),
    [item.playedAt, item.subjectInstagramHandle],
  );

  if (notFound) {
    return (
      <>
        <PageFrame binding={page} source={null} playbackFailed={false} onRetry={NOOP} blank />
        <ViewerMessage
          testID="viewer-not-found"
          message={highlightErrorCopy(NOT_FOUND)}
          action={{ testID: "viewer-back", label: VIEWER_COPY.back, variant: "secondary", onPress: onClose }}
        />
      </>
    );
  }
  const chip = sourceChip(item);
  const subjectLine = { name: item.opponentName, tag: chip?.label ?? null, a11y: chip?.a11y ?? "", photoUrl: item.subjectPhotoUrl ?? null };
  return (
    <View testID="viewer-public-page" pointerEvents="box-none" className="flex-1">
      <PageFrame binding={page} source={src} playbackFailed={pub.playbackFailed} onRetry={pub.reload} />
      <ReelScrims rail={false} />
      <ReelOverlay
        meta={<ViewerMeta progress={null} meta={meta} durationS={pub.playback?.durationS ?? item.durationS} subject={subjectLine} />}
        rail={onReport ? <ViewerReportRail onPress={onReport} /> : null}
      />
      {reportSheet}
    </View>
  );
}
