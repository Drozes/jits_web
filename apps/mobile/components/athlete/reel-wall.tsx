import * as React from "react";
import { FlatList, Text, useWindowDimensions, View, type ListRenderItem } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { NavigationContext } from "@react-navigation/native";
import type { ProfileReel, UseAthleteReelsResult } from "@/lib/athlete/use-athlete-reels";
import { getReelRow, registerReelRow, type ReelRowHandle } from "@/lib/highlight/reel-row-registry";
import { posterRectInCell, type Rect } from "@/lib/highlight/viewer-transition-math";
import { openReelFromLane } from "@/components/reels/open-reel";
import { measureInWindowRect, OPEN_MEASURE_TIMEOUT_MS } from "@/components/reels/use-reel-row";
import { RING_GAP, RING_WIDTH } from "@/components/reels/reel-tile-frame";
import { Button } from "@/components/ui/elo-system/button";
import { ReelWallTile } from "./reel-wall-tile";

/** The screen's side padding; the grid bleeds by the frame inset so posters line up with it. */
const SCREEN_PAD = 16;
const INSET = RING_WIDTH + RING_GAP;
/** A second tap within this window is ignored (the viewer is already on its way). */
const OPEN_GUARD_MS = 600;
/** The next page loads once the end is this many screen heights away (also fires on a wall shorter than the screen). */
export const END_REACHED_THRESHOLD = 1;
/** Space between the profile's sections (the header blocks, the wall, Head to head). */
const SECTION_GAP = 24;
const ROW_GAP = 12;

export const REEL_WALL_COPY = { emptyTitle: "NO PUBLIC REELS YET", emptyBody: "Next win, next reel.", retry: "Retry" } as const;

/** `{total} REELS` (`1 REEL`). */
export function reelCountLabel(total: number): string {
  return `${total} ${total === 1 ? "REEL" : "REELS"}`;
}

/** Poster width in a 3-column wall that spans the screen inside its 16 pt padding. */
export function wallPosterWidth(screenWidth: number): number {
  return Math.floor((screenWidth - SCREEN_PAD * 2 + INSET * 2) / 3) - INSET * 2;
}

interface ReelWallProps {
  wall: UseAthleteReelsResult;
  /** The Highlights tab is showing: the grid, its count label, the empty state and paging. */
  showGrid: boolean;
  /** Everything above the wall (the profile header, the friend button, the tabs). */
  header: React.ReactNode;
  /** Content under the wall (Head to head while that tab is active). */
  footer?: React.ReactNode;
}

/**
 * The athlete profile's one scroll and its reel wall (PFA M-1, board
 * SHIP-PH-1): a virtualized three-column grid of 9:16 posters under the
 * profile header, with the count label, the empty state and paging on end
 * reached. A tap opens the stories viewer on lane `profile` through the one
 * seam Home uses (`openReelFromLane`), with the wall's paging as its
 * `loadMore`; the wall registers the `profile` row so the viewer zooms from
 * and back to the tile (a tile scrolled out of the rendered window fades).
 *
 * The `profile` row is one global slot, and a profile can push another
 * profile: the wall claims it only while its grid shows, and claims it again
 * on every focus, so the profile on top owns it and the one underneath takes
 * it back when it is shown again (a popped profile's unregister is then a
 * no-op). It never lets go on blur: the viewer it opens blurs it. A wall
 * that is not focused never claims from a render (its grid turning on while
 * a pushed profile sits on top must not take that profile's row); its focus
 * claims it. A blurred wall that still owns the row swaps in its new handle
 * when its handle changes, so the viewer on top never loses the row.
 */
export function ReelWall({ wall, showGrid, header, footer }: ReelWallProps) {
  const router = useRouter();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const posterWidth = wallPosterWidth(screenWidth);
  const poster = React.useMemo(() => ({ width: posterWidth, height: Math.round((posterWidth * 16) / 9) }), [posterWidth]);
  const cells = React.useRef(new Map<string, View>());
  const refs = React.useRef(new Map<string, (v: View | null) => void>());
  const [hiddenId, setHiddenId] = React.useState<string | null>(null);
  // One open per tap: a double tap during the measure must not push two viewers.
  const opening = React.useRef(false);

  const cellRef = React.useCallback((id: string) => {
    let ref = refs.current.get(id);
    if (!ref) {
      ref = (v: View | null) => (v ? cells.current.set(id, v) : cells.current.delete(id));
      refs.current.set(id, ref);
    }
    return ref;
  }, []);

  const posterRect = React.useCallback(
    async (id: string): Promise<Rect | null> => {
      const cell = await measureInWindowRect(cells.current.get(id), OPEN_MEASURE_TIMEOUT_MS);
      const rect = cell ? posterRectInCell(cell, INSET, poster) : null;
      // A tile scrolled out of sight: fade instead of flying off screen.
      return rect && rect.y + rect.height > 0 && rect.y < screenHeight ? rect : null;
    },
    [poster, screenHeight],
  );

  const rowHandle = React.useMemo<ReelRowHandle>(
    () => ({
      follow: async (highlightId) => {
        if (!cells.current.has(highlightId)) return null;
        setHiddenId(highlightId);
        return posterRect(highlightId);
      },
      setHidden: setHiddenId,
    }),
    [posterRect],
  );
  // The handle this wall last registered, and its unregister (a no-op once
  // another wall took the row).
  const held = React.useRef<ReelRowHandle | null>(null);
  const release = React.useRef<(() => void) | null>(null);
  const dropRow = React.useCallback(() => {
    release.current?.();
    release.current = null;
    held.current = null;
  }, []);
  const claimRow = React.useCallback(() => {
    if (!showGrid) return;
    release.current?.();
    release.current = registerReelRow("profile", rowHandle);
    held.current = rowHandle;
  }, [showGrid, rowHandle]);
  // Null outside a navigator (counts as focused). Read inside the effect, not
  // from state, so a claim never runs on a stale focus value.
  const navigation = React.useContext(NavigationContext);
  React.useEffect(() => {
    if (!showGrid) {
      dropRow();
      return;
    }
    // Focused: claim. Blurred (the viewer it opened on top, or a pushed
    // profile): only swap in the new handle while this wall still owns the
    // row, so the viewer keeps its row and another owner keeps theirs.
    const owns = held.current !== null && getReelRow("profile") === held.current;
    if ((navigation?.isFocused() ?? true) || owns) claimRow();
  }, [showGrid, claimRow, dropRow, navigation]);
  React.useEffect(() => dropRow, [dropRow]);
  useFocusEffect(claimRow);

  // The latest wall for a tap, so `open` (and the rendered rows) stay put across renders.
  const wallRef = React.useRef(wall);
  wallRef.current = wall;
  const open = React.useCallback(
    async (index: number) => {
      const w = wallRef.current;
      const item = w.items[index];
      if (!item || opening.current) return;
      opening.current = true;
      setTimeout(() => {
        opening.current = false;
      }, OPEN_GUARD_MS);
      const originRect = await posterRect(item.highlightId);
      w.noteViewerOpened();
      openReelFromLane(router, { items: w.items, startIndex: index, lane: "profile", loadMore: w.viewerLoadMore(w.items), originRect });
    },
    [router, posterRect],
  );

  const renderItem = React.useCallback<ListRenderItem<ProfileReel>>(
    ({ item: reel, index }) => (
      <View style={{ width: poster.width + INSET * 2, marginBottom: ROW_GAP }}>
        <ReelWallTile reel={reel} posterWidth={poster.width} hidden={hiddenId === reel.item.highlightId} onPress={() => void open(index)} cellRef={cellRef(reel.item.highlightId)} />
      </View>
    ),
    [poster.width, hiddenId, open, cellRef],
  );

  const grid = showGrid && wall.reels.length > 0;
  const listHeader = (
    <View style={{ gap: SECTION_GAP, paddingBottom: grid ? ROW_GAP : 0 }}>
      {header}
      {grid ? (
        <View testID="athlete-reel-wall">
          <Text className="font-mono-medium text-micro text-ink-3 tracking-caps tabular-nums" testID="athlete-reel-count">
            {reelCountLabel(wall.total)}
          </Text>
        </View>
      ) : null}
    </View>
  );
  const empty = showGrid ? (
    <View className="items-center gap-1 py-8" style={{ marginTop: ROW_GAP }} testID="athlete-reels-empty">
      <Text className="font-heading text-small text-ink uppercase tracking-caps">{REEL_WALL_COPY.emptyTitle}</Text>
      <Text className="font-body text-small text-ink-2">{REEL_WALL_COPY.emptyBody}</Text>
    </View>
  ) : null;

  return (
    <FlatList
      testID="athlete-profile-list"
      data={showGrid ? wall.reels : EMPTY}
      keyExtractor={keyOf}
      renderItem={renderItem}
      numColumns={3}
      columnWrapperStyle={{ marginHorizontal: -INSET }}
      extraData={renderItem}
      ListHeaderComponent={listHeader}
      ListEmptyComponent={empty}
      ListFooterComponent={
        footer ? (
          <View style={{ gap: SECTION_GAP, paddingTop: SECTION_GAP }}>{footer}</View>
        ) : showGrid && wall.loadStalled ? (
          <View style={{ paddingTop: ROW_GAP }}>
            <Button testID="athlete-reels-retry" variant="secondary" height={36} className="self-center" label={REEL_WALL_COPY.retry} onPress={wall.retryLoadMore} />
          </View>
        ) : null
      }
      onEndReached={showGrid && wall.hasMore ? wall.loadMore : undefined}
      onEndReachedThreshold={END_REACHED_THRESHOLD}
      initialNumToRender={6}
      windowSize={7}
      contentContainerStyle={{ padding: SCREEN_PAD, paddingBottom: 32 }}
    />
  );
}

const EMPTY: ProfileReel[] = [];
const keyOf = (r: ProfileReel) => r.item.highlightId;
