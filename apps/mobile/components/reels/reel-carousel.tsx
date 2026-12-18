import * as React from "react";
import { FlatList, View, type ListRenderItemInfo } from "react-native";
import { useRouter } from "expo-router";
import type { ReelItem, ReelLaneKey } from "@/lib/highlight/reel-types";
import { pagerItems, type ReelTileModel } from "@/lib/highlight/reel-lane";
import type { Rect } from "@/lib/highlight/viewer-transition-math";
import { ARENA_HREF } from "@/lib/arena/constants";
import { MATCHES_TAB_HREF } from "@/lib/film-room/href";
import { matchDetailHref } from "@/lib/match-detail/href";
import { MetaTag } from "@/components/ui/elo-system";
import { SkeletonProvider } from "@/components/ui/skeleton";
import { ReelTile } from "./reel-tile";
import type { TileFace } from "./reel-tile-face";
import { tileColumnWidth } from "./reel-tile-frame";
import { useReelMoments } from "./use-reel-moments";
import { ROW_GUTTER, useReelRow } from "./use-reel-row";

/** The least time a tile tap blocks the next one (N4: a double tap never opens two viewers). */
export const OPEN_GUARD_MS = 500;

/** `originRect`: the tapped tile's poster rect in window coordinates (the zoom open), null when it could not be measured. */
export type OpenReelHandler = (items: ReelItem[], startIndex: number, lane: ReelLaneKey, originRect: Rect | null) => void;

export interface ReelCarouselProps {
  /** MetaTag title: C-HM3 `Highlights` on Home, C-M2 `Your highlights` on Matches. */
  title: string;
  /** Lane key: tile size, the viewer lane token, and the `testID` suffix (`reel-carousel-<laneKey>`). */
  laneKey: ReelLaneKey;
  /** From `buildLaneTiles`. Empty renders nothing (an empty row is impossible). */
  tiles: ReelTileModel[];
  /**
   * A ready tile was tapped: the lane's ready items in tile order (building,
   * ghost, CTA, See all and skeleton tiles are never pages) and the tapped
   * reel's index in them.
   */
  onOpenReel: OpenReelHandler;
  /** Near the end of the row (load the next page). */
  onEndReached?: () => void;
  /** CTA tile tapped (after the switch to the Arena tab), for the host's empty-state telemetry. */
  onCtaPress?: (tile: Extract<ReelTileModel, { kind: "cta" }>) => void;
  /** The viewer's face for own reels on the Home lane (PFA M-2). Only Home tiles draw faces. */
  ownFace?: TileFace | null;
  testID?: string;
}

/** Vertical room for the ring pulse (1.04 of a 193 pt frame grows about 4 pt each way). */
const PULSE_ROOM = 4;

const GUTTER = ROW_GUTTER;

/** The tile lifted into the open viewer (spec 8.4): invisible, still in place. */
const HIDDEN = { opacity: 0 } as const;

/**
 * The reusable horizontal reel carousel (specs/matches-tab section 5): a
 * MetaTag title, then a snapping row of 9:16 tiles. Tapping a ready tile
 * calls `onOpenReel` with the pager items; a building tile opens match
 * detail (Film status); a CTA tile switches to the Arena tab; See all
 * switches to the Matches tab; ghost and skeleton tiles are not pressable.
 * It plays the reveal and the first-unseen pulse (`useReelMoments`) and emits
 * no telemetry itself (hosts do, in `onOpenReel` / `onCtaPress`). For the
 * stories viewer's transitions (spec 8.4, `useReelRow`) it measures the
 * tapped tile for the zoom open, hides the tile the viewer lifted out, and
 * registers the row so a close can follow the reel current at close.
 */
export function ReelCarousel({ title, laneKey, tiles, onOpenReel, onEndReached, onCtaPress, ownFace, testID }: ReelCarouselProps) {
  const router = useRouter();
  const moments = useReelMoments(tiles, laneKey);
  const { pulseIds, revealIds, focused } = moments;
  const column = tileColumnWidth(laneKey);
  const row = useReelRow(laneKey, tiles);
  const { cellRef, hiddenId, measureTapped } = row;

  // Handlers read the latest props through a ref, so the press callback the
  // memoised tiles receive never changes identity.
  const latest = React.useRef({ tiles, onOpenReel, onCtaPress, laneKey, router, measureTapped });
  latest.current = { tiles, onOpenReel, onCtaPress, laneKey, router, measureTapped };
  // One open at a time: the guard holds from the tap until the viewer has
  // covered this screen and closed again (the screen blurs, then refocuses),
  // and for at least OPEN_GUARD_MS, so a second tap never stacks a second viewer.
  const opening = React.useRef(false);
  const guardTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusedRef = React.useRef(focused);
  focusedRef.current = focused;
  const releaseIfFocused = React.useCallback(() => {
    if (guardTimer.current == null && focusedRef.current) opening.current = false;
  }, []);
  React.useEffect(() => {
    if (focused) releaseIfFocused();
  }, [focused, releaseIfFocused]);
  React.useEffect(() => () => {
    if (guardTimer.current) clearTimeout(guardTimer.current);
  }, []);
  const onPress = React.useCallback((tile: ReelTileModel) => {
    const { tiles: all, onOpenReel: open, onCtaPress: cta, laneKey: lane, router: r, measureTapped: measure } = latest.current;
    switch (tile.kind) {
      case "ready": {
        const items = pagerItems(all);
        const index = items.findIndex((i) => i.highlightId === tile.item.highlightId);
        if (index < 0 || opening.current) return;
        opening.current = true;
        void measure(tile.item.highlightId).then((rect) => {
          guardTimer.current = setTimeout(() => {
            guardTimer.current = null;
            releaseIfFocused();
          }, OPEN_GUARD_MS);
          open(items, index, lane, rect);
        });
        return;
      }
      case "building":
        r.push(matchDetailHref(tile.reel.matchId) as never);
        return;
      case "cta":
        r.navigate(ARENA_HREF as never);
        cta?.(tile);
        return;
      case "see_all":
        // The entry marker lets the Matches tab attribute the open (`matches.tab_opened` entry see_all).
        r.navigate(`${MATCHES_TAB_HREF}?entry=see_all` as never);
        return;
      default:
        return;
    }
  }, [releaseIfFocused]);

  const renderItem = React.useCallback(
    ({ item: tile }: ListRenderItemInfo<ReelTileModel>) => {
      const id = tile.kind === "ready" ? tile.item.highlightId : null;
      const node = (
        <ReelTile
          tile={tile}
          size={laneKey}
          onTilePress={onPress}
          pulse={id ? pulseIds.has(id) : false}
          reveal={id ? revealIds.has(id) : false}
          animate={focused}
          faced={laneKey === "home"}
          ownFace={ownFace}
          testID={`reel-tile-${tile.key}`}
        />
      );
      if (!id) return node;
      // The cell is what the viewer measures (never collapsed away on Android).
      return (
        <View ref={cellRef(id)} collapsable={false} style={id === hiddenId ? HIDDEN : undefined} testID={`reel-cell-${id}`}>
          {node}
        </View>
      );
    },
    [laneKey, onPress, pulseIds, revealIds, focused, cellRef, hiddenId, ownFace],
  );
  const extraData = React.useMemo(() => ({ moments, hiddenId }), [moments, hiddenId]);

  if (tiles.length === 0) return null;
  const loading = tiles.some((t) => t.kind === "skeleton");

  const list = (
    <FlatList
      ref={row.listRef}
      horizontal
      data={tiles}
      keyExtractor={(t) => t.key}
      renderItem={renderItem}
      extraData={extraData}
      accessibilityRole="list"
      accessibilityLabel={title}
      showsHorizontalScrollIndicator={false}
      snapToInterval={column}
      decelerationRate="fast"
      getItemLayout={(_d, index) => ({ length: column, offset: GUTTER + column * index, index })}
      // PULSE_ROOM above and below so the 1.04 ring pulse is never clipped by the
      // row's bounds (Android clips a ScrollView's children); cells never clip.
      contentContainerStyle={{ paddingHorizontal: GUTTER, paddingVertical: PULSE_ROOM }}
      style={{ overflow: "visible" }}
      removeClippedSubviews={false}
      onEndReached={onEndReached}
      onEndReachedThreshold={0.5}
      onScroll={row.onScroll}
      scrollEventThrottle={32}
      onLayout={row.onLayout}
      // Home holds at most 10 reels plus building and See all tiles: draw them all.
      initialNumToRender={laneKey === "home" ? 14 : 6}
      windowSize={5}
      scrollEnabled={!loading}
    />
  );

  return (
    <View testID={testID ?? `reel-carousel-${laneKey}`} style={{ gap: 10 - PULSE_ROOM, marginHorizontal: -16 }}>
      <View style={{ paddingHorizontal: 16 }}>
        <MetaTag>{title}</MetaTag>
      </View>
      {loading ? <SkeletonProvider>{list}</SkeletonProvider> : list}
    </View>
  );
}
