import * as React from "react";
import { useRouter } from "expo-router";
import type { ReelItem, ReelLaneKey } from "@/lib/highlight/reel-types";
import type { Rect } from "@/lib/highlight/viewer-transition-math";
import { buildLaneTiles, REEL_LANE_COPY, type ReelTileModel } from "@/lib/highlight/reel-lane";
import type { UseReelLaneResult } from "@/lib/highlight/use-reel-lane";
import { logHighlightEvent } from "@/lib/highlight/highlight-event";
import { ReelCarousel } from "./reel-carousel";
import type { TileFace } from "./reel-tile-face";
import { laneLoadMore, openReelFromLane, type LanePageSource } from "./open-reel";

/**
 * Opens a tapped reel through the one viewer seam (`openReelFromLane`, the
 * swipe viewer with the lane's `loadMore`) and logs the surface's funnel
 * step (spec 13). The tap never clears the ring: the viewer reports a reel
 * once it is watched (S32, 8.9) and the watched path clears it then. `position` is the reel's index among
 * the READY tiles (the pager index), not its tile position: building, ghost,
 * CTA and See all tiles are not counted. `originRect` (the tapped tile's
 * poster) rides through the session for the zoom open (spec 8.4).
 */
function useOpenFromLane(source: LanePageSource) {
  const router = useRouter();
  const latest = React.useRef(source);
  latest.current = source;
  return React.useCallback(
    (items: ReelItem[], startIndex: number, lane: ReelLaneKey, originRect: Rect | null = null) => {
      const item = items[startIndex];
      if (!item) return;
      // Another athlete's reel (friend, timed or public) is never logged to the
      // own-only funnel (jr_be spec 025); server telemetry for public
      // views is a follow-up (jr_be-2n8.3).
      const logged = item.isOwn;
      if (logged && lane === "home") {
        logHighlightEvent(item.highlightId, "home_card_tapped", {
          source: "home",
          surface: "carousel",
          position: startIndex,
          unseen: item.unseen,
          reel_source: item.source,
        });
      } else if (logged) {
        logHighlightEvent(item.highlightId, "matches_reel_tapped", { source: "matches", position: startIndex, unseen: item.unseen });
      }
      const loadMore = laneLoadMore(items, latest.current);
      openReelFromLane(router, { items, startIndex, lane, loadMore, originRect });
    },
    [router],
  );
}

/**
 * Home's Highlights carousel (C-HM3, spec 7). The host owns the lane
 * (`useHomeHighlights`) so its pull to refresh can refetch it; this draws
 * the tiles and handles taps. Renders nothing when `tiles` is empty (clips
 * off, or a failed read: Home stays quiet).
 */
export function HomeHighlightsCarousel({
  tiles,
  pageSource,
  onCtaPress,
  ownFace,
}: {
  tiles: ReelTileModel[];
  /** The lane's loaded items and cursor, so the swipe viewer can page past the tiles. */
  pageSource: LanePageSource;
  onCtaPress?: (tile: Extract<ReelTileModel, { kind: "cta" }>) => void;
  /** The viewer's own face, drawn on own reels (stable identity: memoise it). */
  ownFace?: TileFace | null;
}) {
  const open = useOpenFromLane(pageSource);
  return (
    <ReelCarousel
      title={REEL_LANE_COPY.title.home}
      laneKey="home"
      tiles={tiles}
      onOpenReel={open}
      onCtaPress={onCtaPress}
      ownFace={ownFace}
    />
  );
}

/**
 * The athlete's completed match count for the Matches carousel's empty-state
 * copy: a number once known (0 picks the first-highlight ghosts), `null` when
 * it cannot be known (the "has matches" copy), `"loading"` while the library's
 * first page is still in flight.
 */
export type LaneMatchCount = number | null | "loading";

/**
 * The Matches carousel's tiles from a lane result (pure; spec 6.1, 10.2,
 * 10.3). While the match count is `"loading"` and clips are on with nothing
 * to show yet, the skeletons stay up rather than flashing the wrong
 * empty-state copy. The screen reads the same tiles to decide the C-L6
 * dedupe (`laneShowsRecordingHelper`).
 */
export function matchesLaneTiles(
  lane: Pick<UseReelLaneResult, "items" | "inFlight" | "clipsEnabled" | "loading" | "error" | "hasMore">,
  matchCount: LaneMatchCount,
): ReelTileModel[] {
  const { items, inFlight, clipsEnabled, loading, error, hasMore } = lane;
  const nothingYet = items.length === 0 && inFlight.length === 0;
  return buildLaneTiles({
    laneKey: "matches",
    items,
    building: inFlight,
    clipsEnabled,
    loading: loading || (clipsEnabled && nothingYet && matchCount === "loading" && error === null),
    failed: error !== null,
    hasMore,
    matchCount: matchCount === "loading" ? null : matchCount,
  });
}

/**
 * The Matches tab's "Your highlights" carousel (C-M2, spec 6.1), for the
 * screen's `carousel` slot. The screen owns the lane
 * (`useReelLane(athleteId, "matches", { fallbackInFlight })`) so its pull to
 * refresh re-reads it with the library (AC 2.3). Pages further reels as the
 * row nears its end. Renders nothing with clips off or a failed read with
 * nothing cached (the screen's own error panel covers the feed).
 */
export function MatchesReelCarousel({
  lane,
  viewerId = null,
  matchCount = null,
  onCtaPress,
  testID,
}: {
  lane: UseReelLaneResult;
  /** The signed-in athlete, for the swipe viewer's further pages. */
  viewerId?: string | null;
  /** See `LaneMatchCount`; omitted reads as "has matches". */
  matchCount?: LaneMatchCount;
  /** CTA tile tapped (after the switch to the Arena tab), for the host's empty-state telemetry. */
  onCtaPress?: (tile: Extract<ReelTileModel, { kind: "cta" }>) => void;
  testID?: string;
}) {
  const { items, inFlight, clipsEnabled, loading, error, hasMore, loadMore, loadingMore, cursor } = lane;
  const tiles = React.useMemo(
    () => matchesLaneTiles({ items, inFlight, clipsEnabled, loading, error, hasMore }, matchCount),
    [items, inFlight, clipsEnabled, loading, error, hasMore, matchCount],
  );
  const open = useOpenFromLane({ loaded: items, cursor, viewerId });
  // A failed page may be retried by scrolling on (`loadMore` guards a running load itself).
  const onEndReached = hasMore && !loadingMore ? loadMore : undefined;
  return (
    <ReelCarousel
      title={REEL_LANE_COPY.title.matches}
      laneKey="matches"
      tiles={tiles}
      onOpenReel={open}
      onEndReached={onEndReached}
      onCtaPress={onCtaPress}
      testID={testID}
    />
  );
}
