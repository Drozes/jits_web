import * as React from "react";
import { StyleSheet, View } from "react-native";
import type { HighlightShareSourceTag } from "@jits/shared/api/highlight-share";
import { canManageReel, playsFromItem, type ReelItem } from "@/lib/highlight/reel-types";
import type { ReelPoolController } from "@/lib/highlight/reel-player-pool";
import type { StoriesMethod } from "@/lib/highlight/stories-math";
import { ViewerPage } from "../viewer-page";
import { PublicReelPage } from "../public-reel-page";
import { ViewerHeader } from "../viewer-header";
import { ViewerFrame } from "../viewer-frame";
import { LOADING_FRAME, sameFrame, type FaceStage } from "../page-frame";
import type { FrameReport, ReelBinding, ReelUnplayableReason } from "../reel-binding";
import { StoriesProgressBars } from "./stories-progress-bars";
import { StoriesCannotPlay } from "./stories-cannot-play";
import { StoriesPausedGlyph } from "./stories-paused-glyph";

export interface StoriesFaceProps {
  /** The reel this face shows, null while the face is parked (mounted, nothing on it). */
  index: number | null;
  /** The face's pooled player (index mod 3; 0 in single-reel mode): fixed for the face's life. */
  slot: number;
  count: number;
  /** The lane reel (lane mode); null in single-reel mode. */
  item: ReelItem | null;
  /** Single-reel mode's link. */
  singleId: string | null;
  arrivalShare: boolean;
  source: HighlightShareSourceTag;
  current: boolean;
  swiped: boolean;
  method: StoriesMethod;
  pool: ReelPoolController;
  width: number;
  /** Lane mode: this reel cannot play; C-V10 shows over its poster until the viewer skips it. */
  unplayable: ReelUnplayableReason | null;
  firstOpen: (highlightId: string) => boolean;
  onModalChange: (index: number, open: boolean) => void;
  onVersion: (index: number, version: number, item?: ReelItem | null, durationS?: number | null) => void;
  onUnplayable: (index: number, reason: ReelUnplayableReason | null) => void;
  onClose: () => void;
  /** The current reel is paused (the athlete's or the OS's pause) or ended and holding (round 7): the top row shows Play. False on every other face. */
  paused: boolean;
  /** Draw the centred play glyph (paused and not in a hold, jits-19w7.5 round 6). */
  pausedGlyph: boolean;
  /** Toggle the visible reel's pause (the top row's play / pause button). */
  onTogglePause: () => void;
  /** Whether this face's reel shows a live playable video (the viewer's tap reads it, round 7). */
  onPlayable: (index: number, playable: boolean) => void;
}

/**
 * One face of the stories cube (spec 8.2). The face lives as long as the
 * viewer and is bound to one pooled player (jits-19w7.3 C2): a landing only
 * changes which reel it shows. Its stage (`ViewerFrame`, with the face's one
 * VideoView) sits at one tree position for every reel and every page state;
 * the reel's page (the own page `ViewerPage`, or `PublicReelPage` for a
 * public feed reel, which never reads the own-only RPCs) is keyed by the
 * reel and hands the stage what to show (`PageFrame`). Above them: the top
 * chrome (segmented bars, play / pause while a playable video shows, mute,
 * close), the play glyph over a paused reel that is playing its video and,
 * in lane mode, C-V10 over a reel that cannot play. Memoised: a landing re-renders only the faces whose
 * reel or `current` changed (spec 8.3).
 */
export const StoriesFace = React.memo(function StoriesFace(props: StoriesFaceProps) {
  const { index, slot, item, current, pool, onModalChange } = props;
  const pageKey = index === null ? null : `${index}:${item?.highlightId ?? props.singleId ?? ""}`;
  // A report from a page this face no longer shows is dropped (its key is stale).
  const keyRef = React.useRef(pageKey);
  keyRef.current = pageKey;
  const [frame, setFrame] = React.useState<{ key: string; report: FrameReport } | null>(null);
  const onFrame = React.useCallback(
    (report: FrameReport) => {
      if (pageKey === null || keyRef.current !== pageKey) return;
      setFrame((prev) => (prev && prev.key === pageKey && sameFrame(prev.report, report) ? prev : { key: pageKey, report }));
    },
    [pageKey],
  );
  const canManage = item ? canManageReel(item) : true;
  const modalChange = React.useCallback((open: boolean) => (index === null ? undefined : onModalChange(index, open)), [onModalChange, index]);
  const poster = React.useMemo(() => (item ? { url: item.posterUrl, path: item.posterPath } : null), [item]);
  const binding = React.useMemo<ReelBinding | null>(
    () =>
      index === null
        ? null
        : {
            pool,
            index,
            active: current,
            canManage,
            swiped: props.swiped,
            method: props.method,
            prefetched: item !== null,
            firstOpen: props.firstOpen,
            onModalChange: modalChange,
            onVersion: props.onVersion,
            onUnplayable: props.onUnplayable,
            arrivalShare: item ? undefined : props.arrivalShare,
            item,
            poster,
            frame: onFrame,
          },
    [pool, index, current, canManage, props.swiped, props.method, item, props.firstOpen, modalChange, props.onVersion, props.onUnplayable, props.arrivalShare, poster, onFrame],
  );
  const stage = React.useMemo<FaceStage>(() => ({ pool, slot, index, poster }), [pool, slot, index, poster]);
  const report = pageKey === null ? null : frame && frame.key === pageKey ? frame.report : LOADING_FRAME;
  const { paused, onTogglePause, onPlayable } = props;
  const playback = React.useMemo(() => ({ paused, toggle: onTogglePause }), [paused, onTogglePause]);

  // Under C-V10 the stage's own note (cannot play, Try again) takes no touch and no screen reader focus either.
  const skipping = binding !== null && !!item && props.unplayable !== null;
  // The reel's own live video is on the stage: never a loading page with no source, a message,
  // a failed player or C-V10. Only then do the play glyph and the play / pause button show (round 7).
  const playable = binding !== null && !skipping && !!report?.source && !report.playbackFailed && !report.blank;
  React.useEffect(() => {
    if (index === null) return;
    onPlayable(index, playable);
    return () => onPlayable(index, false);
  }, [index, playable, onPlayable]);
  let page: React.ReactNode = null;
  if (binding) {
    const body =
      item && playsFromItem(item) ? (
        <PublicReelPage item={item} binding={binding} onClose={props.onClose} />
      ) : (
        <ViewerPage id={item ? item.highlightId : props.singleId || undefined} source={props.source} binding={binding} onClose={props.onClose} />
      );
    page = (
      <>
        {/* Under C-V10 the page's own message (Back, Try again) takes no touch and no screen reader focus. */}
        <View
          key={pageKey}
          testID={`stories-page-${index}`}
          pointerEvents={skipping ? "none" : "box-none"}
          accessibilityElementsHidden={skipping}
          importantForAccessibility={skipping ? "no-hide-descendants" : "auto"}
          style={StyleSheet.absoluteFill}
        >
          {body}
        </View>
        {skipping && item ? <StoriesCannotPlay item={item} current={current} /> : null}
        {/* Only over the reel's own video: never over a message, a failed player or C-V10. */}
        {props.pausedGlyph && playable ? <StoriesPausedGlyph /> : null}
        {/* No play / pause button without a playable video: a pause there would trap the next tap (round 7). */}
        <ViewerHeader playback={playable ? playback : undefined} onClose={props.onClose} bars={<StoriesProgressBars pool={pool} index={binding.index} count={props.count} current={current} width={props.width} />} />
      </>
    );
  }
  return (
    <View testID={index === null ? `stories-face-parked-${slot}` : `stories-face-${index}`} pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <View
        testID="stories-stage"
        pointerEvents={skipping ? "none" : "box-none"}
        accessibilityElementsHidden={skipping}
        importantForAccessibility={skipping ? "no-hide-descendants" : "auto"}
        style={StyleSheet.absoluteFill}
      >
        <ViewerFrame stage={stage} report={report} />
      </View>
      {page}
    </View>
  );
});
