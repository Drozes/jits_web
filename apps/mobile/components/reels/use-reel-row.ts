import * as React from "react";
import type { FlatList, LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, View } from "react-native";
import type { ReelLaneKey } from "@/lib/highlight/reel-types";
import type { ReelTileModel } from "@/lib/highlight/reel-lane";
import { registerReelRow } from "@/lib/highlight/reel-row-registry";
import { posterRectInCell, rowFollowOffset, type Rect } from "@/lib/highlight/viewer-transition-math";
import { REEL_TILE_SIZE, RING_GAP, RING_WIDTH, tileColumnWidth } from "./reel-tile-frame";

/** The row's side gutter is 16 pt to the first poster; the frame's ring and gap take 4 of it. */
export const ROW_GUTTER = 16 - RING_WIDTH - RING_GAP;

/** A tap waits at most this long for the tapped tile's measure before it opens without a rect (a fade). */
export const OPEN_MEASURE_TIMEOUT_MS = 80;
/** The least time a tap on a reel blocks the next one (N4: a double tap never opens two viewers). */
export const OPEN_GUARD_MS = 500;

/** The ready tile's reel id, or null for every other tile kind. */
function readyId(tile: ReelTileModel): string | null {
  return tile.kind === "ready" ? tile.item.highlightId : null;
}

/** `measureInWindow` as a promise that always settles: null on no view, a zero size, or no answer in time. */
export function measureInWindowRect(view: View | null | undefined, timeoutMs: number): Promise<Rect | null> {
  if (!view || typeof view.measureInWindow !== "function") return Promise.resolve(null);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), timeoutMs);
    try {
      view.measureInWindow((x, y, width, height) => {
        clearTimeout(timer);
        resolve(width > 0 && height > 0 ? { x, y, width, height } : null);
      });
    } catch {
      clearTimeout(timer);
      resolve(null);
    }
  });
}

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/**
 * The reel row's side of the viewer transitions (specs/matches-tab 8.4):
 * refs to each ready tile's cell, the row's scroll offset and width, the one
 * hidden (lifted) tile, the tapped tile's poster rect for the zoom open, and
 * the lane's `ReelRowHandle` (follow the reel current at close, report its rect)
 * registered for the viewer's shell. Snapping is untouched (S31): the row
 * only moves through a programmatic, unanimated scroll.
 */
export function useReelRow(laneKey: ReelLaneKey, tiles: ReelTileModel[]) {
  const listRef = React.useRef<FlatList<ReelTileModel>>(null);
  const cells = React.useRef(new Map<string, View>());
  const cellRefs = React.useRef(new Map<string, (v: View | null) => void>());
  const offset = React.useRef(0);
  const viewport = React.useRef(0);
  const tilesRef = React.useRef(tiles);
  tilesRef.current = tiles;
  const [hiddenId, setHiddenId] = React.useState<string | null>(null);

  /** A stable ref callback per reel, so memoised cells keep theirs. */
  const cellRef = React.useCallback((id: string) => {
    let ref = cellRefs.current.get(id);
    if (!ref) {
      ref = (v: View | null) => {
        if (v) cells.current.set(id, v);
        else cells.current.delete(id);
      };
      cellRefs.current.set(id, ref);
    }
    return ref;
  }, []);

  const posterRect = React.useCallback(
    async (id: string, timeoutMs: number): Promise<Rect | null> => {
      const cell = await measureInWindowRect(cells.current.get(id), timeoutMs);
      return cell ? posterRectInCell(cell, RING_WIDTH + RING_GAP, REEL_TILE_SIZE[laneKey]) : null;
    },
    [laneKey],
  );

  const follow = React.useCallback(
    async (highlightId: string): Promise<Rect | null> => {
      const all = tilesRef.current;
      let index = all.findIndex((t) => readyId(t) === highlightId);
      const hasTile = index >= 0;
      // No tile for this reel (paged in past the row): rest on the last ready tile.
      if (!hasTile) index = all.reduce((last, t, i) => (t.kind === "ready" ? i : last), -1);
      if (index < 0) return null;
      const target = rowFollowOffset({ index, column: tileColumnWidth(laneKey), gutter: ROW_GUTTER, count: all.length, viewport: viewport.current, offset: offset.current });
      if (hasTile) setHiddenId(highlightId);
      if (target !== offset.current) {
        listRef.current?.scrollToOffset({ offset: target, animated: false });
        offset.current = target;
        // Let the scroll land and the cell render before measuring.
        await nextFrame();
        await nextFrame();
      }
      return hasTile ? posterRect(highlightId, OPEN_MEASURE_TIMEOUT_MS) : null;
    },
    [laneKey, posterRect],
  );

  React.useEffect(() => registerReelRow(laneKey, { follow, setHidden: setHiddenId }), [laneKey, follow]);

  const onScroll = React.useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = e.nativeEvent.contentOffset.x;
  }, []);
  const onLayout = React.useCallback((e: LayoutChangeEvent) => {
    viewport.current = e.nativeEvent.layout.width;
  }, []);

  /** The tapped tile's poster rect for the zoom open (null: open with a fade). */
  const measureTapped = React.useCallback((id: string) => posterRect(id, OPEN_MEASURE_TIMEOUT_MS), [posterRect]);

  return { listRef, cellRef, hiddenId, onScroll, onLayout, measureTapped };
}
