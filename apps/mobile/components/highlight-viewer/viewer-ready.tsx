import * as React from "react";
import { View } from "react-native";
import type { HighlightDetail, HighlightShareSourceTag } from "@jits/shared/api/highlight-share";
import { pageMeta } from "@/lib/highlight/reel-meta";
import { AuthContext } from "@/lib/auth/auth-context";
import { PageFrame } from "./page-frame";
import { ViewerNoPlayback } from "./viewer-progress-state";
import { ViewerSheets } from "./viewer-sheets";
import { useShareEntry } from "./use-share-entry";
import { ViewerBottom } from "./viewer-bottom";
import { ReelScrims } from "./reel-scrims";
import { useReelPage } from "./use-reel-page";
import type { ReelBinding } from "./reel-binding";
import { useReelReport } from "./viewer-report";

/**
 * The reel, following its progress (realtime + 15 s polling while moving, re-read on focus and foreground): the
 * LIVE render edge to edge on the page's pooled player (a new version swaps in place), the scrims, the bottom meta
 * (date line, subject's `@handle`), the right rail (own reels only), and the share / improve
 * sheets. Without a live version a calm state shows until one lands.
 */
export function ViewerReady({ detail, source, binding }: { detail: HighlightDetail; source: HighlightShareSourceTag; binding: ReelBinding }) {
  const { my, vs, fb, improve, shareEnabled } = useReelPage(detail, source, binding);
  const progress = my.progress;
  const playback = progress?.playback ?? null;
  // Own reels show the signed-in athlete's handle; read without `useAuth` so the viewer never throws outside the provider.
  const viewerHandle = React.useContext(AuthContext)?.athlete?.instagram_handle ?? null;
  const meta = React.useMemo(() => pageMeta(detail, binding.item, viewerHandle), [detail, binding.item, viewerHandle]);
  // The single-reel viewer (no lane item) is always your own reel; a non-own
  // lane item's `opponentName` carries its subject's name.
  const item = binding.item;
  const subject = React.useMemo(() => ({ isOwn: !item || item.isOwn, name: item?.opponentName ?? null }), [item]);
  const { onReport, sheet: reportSheet } = useReelReport(subject.isOwn, detail.highlightId, binding);
  const entry = useShareEntry(detail.highlightId, source, vs.openSheet, source === "push" && binding.arrivalShare === true);

  // The face draws the stage at one position for every state and reel, so the pooled video never remounts (C2).
  const live = progress && playback ? progress : null;
  const blank = !live && (progress !== null || my.progressError !== null);
  return (
    <View pointerEvents="box-none" className="flex-1">
      <PageFrame binding={binding} source={live ? my.source : null} playbackFailed={!!live && my.playbackFailed} onRetry={my.reload} blank={blank} />
      {live ? (
        <>
          <ReelScrims rail={binding.canManage} />
          <ViewerBottom
            binding={binding}
            progress={live}
            meta={meta}
            vs={vs}
            entry={entry}
            shareEnabled={shareEnabled}
            source={source}
            outcome={detail.caption.outcome}
            improve={improve}
            onReport={onReport}
          />
          <ViewerSheets canManage={binding.canManage} shareEnabled={shareEnabled} vs={vs} fb={fb} progress={live} entry={entry} />
        </>
      ) : (
        <ViewerNoPlayback progress={progress} error={my.progressError} onRetry={my.reload} />
      )}
      {reportSheet}
    </View>
  );
}
