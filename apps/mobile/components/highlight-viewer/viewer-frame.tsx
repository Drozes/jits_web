import * as React from "react";
import { StyleSheet, useWindowDimensions, View, type ViewStyle } from "react-native";
import { VIEWER_COPY } from "./viewer-copy";
import { SHARE_COPY } from "@/lib/highlight-share";
import { ViewerMessage, ViewerSkeleton } from "./viewer-states";
import { ReelVideo, type ReelPoster, type ReelStageMode } from "./reel-video";
import type { FrameReport } from "./reel-binding";
import type { FaceStage } from "./page-frame";
import { useReelLoaded } from "@/lib/highlight/use-reel-player-pool";

const GUTTER = 16;

/** 9:16 filling the width (16 pt gutters), capped by the available height (the loading skeleton). */
export function fitFrame(width: number, height: number): ViewStyle {
  const w = Math.max(0, Math.min(width - GUTTER * 2, (height * 9) / 16));
  return { width: w, height: (w * 16) / 9, alignSelf: "center" };
}

/**
 * The full-bleed stage behind a face's overlays (jits-19w7.3 C2), drawn by
 * the stories face at ONE tree position for every state of every reel the
 * face shows, so its VideoView never remounts: the pooled player edge to
 * edge, the reel's poster while the page loads, else the 9:16 skeleton; the
 * cannot-play note with "Try again" when playback failed. `report` is what
 * the face's page asked for (`PageFrame`); null draws nothing (a message
 * covers the stage, or the face is parked). Sized from the window on its
 * first render (spec 8.2). Touches pass through to the gesture layer
 * underneath, except the Try again button.
 */
export function ViewerFrame({ stage, report }: { stage: FaceStage; report: FrameReport | null }) {
  const { width, height } = useWindowDimensions();
  const { pool, slot, index } = stage;
  // The lane's poster wins whenever there is one (the same image from the loading page through the
  // first frame); if it fails to load (an expired lane URL, nothing cached) the page's own takes over.
  const [failedLane, setFailedLane] = React.useState<string | null>(null);
  // The slot may hold the item before this page's own read (a prefetched neighbour): play it then too.
  const loaded = useReelLoaded(index === null ? null : pool, index ?? -1);
  const laneUrl = stage.poster?.url ?? null;
  const onPosterError = React.useCallback(() => setFailedLane(laneUrl), [laneUrl]);
  const source = report?.source ?? null;
  const lane = laneUrl && laneUrl !== failedLane ? stage.poster : null;
  const poster: ReelPoster | null = lane ? lane : source ? { url: source.posterUrl, path: source.posterPath } : (stage.poster ?? null);

  let mode: ReelStageMode = "hidden";
  let overlay: React.ReactNode = null;
  if (index === null || !report || report.blank) {
    mode = "hidden";
  } else if (report.playbackFailed) {
    overlay = (
      <ViewerMessage
        testID="viewer-cannot-play"
        message={VIEWER_COPY.cannotPlay}
        action={{ testID: "viewer-play-retry", label: SHARE_COPY.tryAgain, variant: "secondary", onPress: report.onRetry }}
      />
    );
  } else if (source || loaded) {
    mode = "video";
  } else if (poster?.url) {
    mode = "poster";
  } else {
    overlay = <ViewerSkeleton frameStyle={fitFrame(width, height)} />;
  }
  return (
    <View testID="viewer-frame" pointerEvents="box-none" style={[StyleSheet.absoluteFill, { justifyContent: "center" }]}>
      <ReelVideo pool={pool} slot={slot} index={index} poster={poster} mode={mode} onPosterError={lane ? onPosterError : undefined} />
      {overlay}
    </View>
  );
}
