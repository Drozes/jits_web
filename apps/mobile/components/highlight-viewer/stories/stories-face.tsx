import * as React from "react";
import { StyleSheet, View } from "react-native";
import type { HighlightShareSourceTag } from "@jits/shared/api/highlight-share";
import { canManageReel, playsFromItem, type ReelItem } from "@/lib/highlight/reel-types";
import type { ReelPoolController } from "@/lib/highlight/reel-player-pool";
import type { StoriesMethod } from "@/lib/highlight/stories-math";
import { ViewerPage } from "../viewer-page";
import { PublicReelPage } from "../public-reel-page";
import { ViewerHeader } from "../viewer-header";
import type { ReelBinding, ReelUnplayableReason } from "../reel-binding";
import { StoriesProgressBars } from "./stories-progress-bars";
import { StoriesCannotPlay } from "./stories-cannot-play";

export interface StoriesFaceProps {
  index: number;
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
}

/**
 * One face of the stories cube (spec 8.2): the reel's page (the own page
 * `ViewerPage`, or `PublicReelPage` for a public feed reel, which never
 * reads the own-only RPCs), the top chrome (segmented bars, mute, close)
 * and, in lane mode, C-V10 over a reel that cannot play. Memoised: a
 * landing re-renders only the faces whose `current` changed (spec 8.3).
 */
export const StoriesFace = React.memo(function StoriesFace(props: StoriesFaceProps) {
  const { index, item, current, pool, onModalChange } = props;
  const canManage = item ? canManageReel(item) : true;
  const modalChange = React.useCallback((open: boolean) => onModalChange(index, open), [onModalChange, index]);
  const binding = React.useMemo<ReelBinding>(
    () => ({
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
      poster: item ? { url: item.posterUrl, path: item.posterPath } : null,
    }),
    [pool, index, current, canManage, props.swiped, props.method, item, props.firstOpen, modalChange, props.onVersion, props.onUnplayable, props.arrivalShare],
  );
  const skipping = !!item && props.unplayable !== null;
  let body: React.ReactNode;
  if (item && playsFromItem(item)) body = <PublicReelPage item={item} binding={binding} onClose={props.onClose} />;
  else body = <ViewerPage id={item ? item.highlightId : (props.singleId || undefined)} source={props.source} binding={binding} onClose={props.onClose} />;
  return (
    <View testID={`stories-face-${index}`} pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {/* Under C-V10 the page's own message (Back, Try again) takes no touch and no screen reader focus. */}
      <View
        testID={`stories-page-${index}`}
        pointerEvents={skipping ? "none" : "box-none"}
        accessibilityElementsHidden={skipping}
        importantForAccessibility={skipping ? "no-hide-descendants" : "auto"}
        style={StyleSheet.absoluteFill}
      >
        {body}
      </View>
      {skipping && item ? <StoriesCannotPlay item={item} current={current} /> : null}
      <ViewerHeader onClose={props.onClose} bars={<StoriesProgressBars pool={pool} index={index} count={props.count} current={current} width={props.width} />} />
    </View>
  );
});
