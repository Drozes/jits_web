import * as React from "react";
import { StyleSheet, useWindowDimensions, View, type ViewStyle } from "react-native";
import type { HighlightSource } from "@/lib/highlight/use-my-highlight";
import { VIEWER_COPY } from "./viewer-copy";
import { SHARE_COPY } from "@/lib/highlight-share";
import { ViewerMessage, ViewerSkeleton } from "./viewer-states";
import { ReelPosterImage, ReelVideo, type ReelPoster } from "./reel-video";
import type { ReelBinding } from "./reel-binding";
import { useReelLoaded } from "@/lib/highlight/use-reel-player-pool";

const GUTTER = 16;

/** 9:16 filling the width (16 pt gutters), capped by the available height (the loading skeleton). */
export function fitFrame(width: number, height: number): ViewStyle {
  const w = Math.max(0, Math.min(width - GUTTER * 2, (height * 9) / 16));
  return { width: w, height: (w * 16) / 9, alignSelf: "center" };
}

interface ViewerFrameProps {
  /** Needed to play; absent for the loading frame. */
  binding?: ReelBinding | null;
  source: HighlightSource | null;
  playbackFailed: boolean;
  onRetry: () => void;
  /** A message covers the stage (no live version, or the progress read failed): draw nothing, stay mounted. */
  blank?: boolean;
}

/**
 * The full-bleed stage behind the viewer's overlays: the pooled player edge
 * to edge, or the lane's cover while the page loads, else the 9:16
 * skeleton; the cannot-play note with "Try again" (re-read + re-sign) when
 * playback failed. Sized from the window on its first render (spec 8.2: no
 * blank first frame waiting for a layout pass). Touches pass through to the
 * stories gesture layer underneath, except the Try again button.
 */
export function ViewerFrame({ binding, source, playbackFailed, onRetry, blank = false }: ViewerFrameProps) {
  const { width, height } = useWindowDimensions();
  // The lane's poster wins whenever there is one: the same image stays up from
  // the loading page through the player's first frame (no flash when the
  // page's own signed source arrives with a different URL). If it fails to
  // load (an expired lane URL, nothing cached), the page's own poster takes over.
  const [laneFailed, setLaneFailed] = React.useState(false);
  // The slot may hold the item before this page's own read (a prefetched neighbour): play it then too.
  const loaded = useReelLoaded(binding?.pool ?? null, binding?.index ?? -1);
  const onPosterError = React.useCallback(() => setLaneFailed(true), []);
  const lane = binding?.poster?.url && !laneFailed ? binding.poster : null;
  const poster: ReelPoster | null = lane
    ? lane
    : source
      ? { url: source.posterUrl, path: source.posterPath }
      : (binding?.poster ?? null);

  let body: React.ReactNode = null;
  if (blank) {
    body = null;
  } else if (playbackFailed) {
    body = (
      <ViewerMessage
        testID="viewer-cannot-play"
        message={VIEWER_COPY.cannotPlay}
        action={{ testID: "viewer-play-retry", label: SHARE_COPY.tryAgain, variant: "secondary", onPress: onRetry }}
      />
    );
  } else if (binding && (source || loaded)) {
    body = <ReelVideo pool={binding.pool} index={binding.index} poster={poster ?? { url: null, path: null }} onPosterError={lane ? onPosterError : undefined} />;
  } else if (poster?.url) {
    body = <ReelPosterImage poster={poster} onError={lane ? onPosterError : undefined} />;
  } else {
    body = <ViewerSkeleton frameStyle={fitFrame(width, height)} />;
  }
  return (
    <View testID="viewer-frame" pointerEvents="box-none" style={[StyleSheet.absoluteFill, { justifyContent: "center" }]}>
      {body}
    </View>
  );
}
