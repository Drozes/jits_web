import * as React from "react";
import { Text, useWindowDimensions, View } from "react-native";
import { useRouter } from "expo-router";
import type { UseAthleteReelsResult } from "@/lib/athlete/use-athlete-reels";
import { registerReelRow } from "@/lib/highlight/reel-row-registry";
import { posterRectInCell, type Rect } from "@/lib/highlight/viewer-transition-math";
import { openReelFromLane } from "@/components/reels/open-reel";
import { measureInWindowRect, OPEN_MEASURE_TIMEOUT_MS } from "@/components/reels/use-reel-row";
import { RING_GAP, RING_WIDTH } from "@/components/reels/reel-tile-frame";
import { ReelWallTile } from "./reel-wall-tile";

/** The screen's side padding; the grid bleeds by the frame inset so posters line up with it. */
const SCREEN_PAD = 16;
const INSET = RING_WIDTH + RING_GAP;
/** A second tap within this window is ignored (the viewer is already on its way). */
const OPEN_GUARD_MS = 600;

export const REEL_WALL_COPY = { emptyTitle: "NO PUBLIC REELS YET", emptyBody: "Next win, next reel." } as const;

/** `{total} REELS` (`1 REEL`). */
export function reelCountLabel(total: number): string {
  return `${total} ${total === 1 ? "REEL" : "REELS"}`;
}

/** Poster width in a 3-column wall that spans the screen inside its 16 pt padding. */
export function wallPosterWidth(screenWidth: number): number {
  return Math.floor((screenWidth - SCREEN_PAD * 2 + INSET * 2) / 3) - INSET * 2;
}

/**
 * An athlete's reel wall (PFA M-1, board SHIP-PH-1): three columns of 9:16
 * posters, the count label, and the empty state. A tap opens the stories
 * viewer on lane `profile` through the one seam Home uses
 * (`openReelFromLane`), with the wall's paging as its `loadMore`; the wall
 * registers the `profile` row so the viewer zooms from and back to the tile.
 */
export function ReelWall({ wall }: { wall: UseAthleteReelsResult }) {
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

  React.useEffect(
    () =>
      registerReelRow("profile", {
        follow: async (highlightId) => {
          if (!cells.current.has(highlightId)) return null;
          setHiddenId(highlightId);
          return posterRect(highlightId);
        },
        setHidden: setHiddenId,
      }),
    [posterRect],
  );

  const open = React.useCallback(
    async (index: number) => {
      const item = wall.items[index];
      if (!item || opening.current) return;
      opening.current = true;
      setTimeout(() => {
        opening.current = false;
      }, OPEN_GUARD_MS);
      const originRect = await posterRect(item.highlightId);
      wall.noteViewerOpened();
      openReelFromLane(router, { items: wall.items, startIndex: index, lane: "profile", loadMore: wall.viewerLoadMore(wall.items), originRect });
    },
    [wall, router, posterRect],
  );

  if (wall.reels.length === 0) {
    return (
      <View className="items-center gap-1 py-8" testID="athlete-reels-empty">
        <Text className="font-heading text-small text-ink uppercase tracking-caps">{REEL_WALL_COPY.emptyTitle}</Text>
        <Text className="font-body text-small text-ink-2">{REEL_WALL_COPY.emptyBody}</Text>
      </View>
    );
  }

  return (
    <View className="gap-3" testID="athlete-reel-wall">
      <Text className="font-mono-medium text-micro text-ink-3 tracking-caps tabular-nums" testID="athlete-reel-count">
        {reelCountLabel(wall.total)}
      </Text>
      <View className="flex-row flex-wrap" style={{ marginHorizontal: -INSET, rowGap: 12 }}>
        {wall.reels.map((reel, i) => (
          <View key={reel.item.highlightId} style={{ width: poster.width + INSET * 2 }}>
            <ReelWallTile reel={reel} posterWidth={poster.width} hidden={hiddenId === reel.item.highlightId} onPress={() => void open(i)} cellRef={cellRef(reel.item.highlightId)} />
          </View>
        ))}
      </View>
    </View>
  );
}
