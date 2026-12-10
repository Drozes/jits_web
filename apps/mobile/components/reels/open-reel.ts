import type { ReelItem, ReelLaneKey } from "@/lib/highlight/reel-types";
import type { Rect } from "@/lib/highlight/viewer-transition-math";
import { homeFeedOrder, reelHiddenByBlock, type HomeFeedPaging, type ReelCursor } from "@/lib/highlight/reel-lane";
import { isBlocked } from "@/lib/moderation/block-store";
import { highlightHref } from "@/lib/highlight/discovery";
import { openReelViewer } from "@/lib/highlight/reel-viewer-session";
import { fetchReelPage } from "@/lib/highlight/use-reel-lane";
import { fetchPublicPage } from "@/lib/highlight/use-public-reel-lane";

export interface OpenReelRequest {
  /** The lane's ready items, in tile order (the pager's pages). */
  items: ReelItem[];
  /** Index of the tapped reel in `items`. */
  startIndex: number;
  lane: ReelLaneKey;
  /** The lane's next page for the pager (see `laneLoadMore`); omitted when the lane has no more. */
  loadMore?: () => Promise<ReelItem[]>;
  /** The tapped tile's poster rect in window coordinates (the zoom open, spec 8.4); null or absent opens with a fade. */
  originRect?: Rect | null;
}

/** What the lane already holds past the tiles, and where its next page starts. */
export interface LanePageSource {
  /** Every ready item the lane hook has loaded (may run past the tiles, e.g. Home's first 10). */
  loaded: readonly ReelItem[];
  /** The lane's (own) B1 cursor after `loaded`; null on the last page. */
  cursor: ReelCursor | null;
  /** Home with the public feed on: each source's items and cursors (contract D6). Absent otherwise. */
  home?: HomeFeedPaging;
  /** The signed-in athlete (the read's owner and each item's subject). */
  viewerId: string | null;
}

const LOAD_FAILED = "Couldn't load more highlights.";

/**
 * The pager's `loadMore` for a lane: first the reels the lane already loaded
 * but did not show as tiles, then further pages from the lane's cursor
 * (`fetchReelPage`, posters batch-signed), each call returning only reels
 * the pager has not had. Resolves `[]` once the lane is exhausted, and
 * REJECTS on a failed read so the pager can retry later. Undefined when
 * there is nothing more at all.
 *
 * On Home with the public feed (`source.home`) it pages all three sources:
 * own, `close` and, once close is exhausted, `others` (contract D6: the
 * close tier comes first), each read at once (`fetchReelPage`,
 * `fetchPublicPage`). After each read the whole loaded set is re-ordered
 * with `homeFeedOrder` and the reels the pager has not had are returned in
 * that order, after the pages already shown (which never reorder). A failed
 * public read never holds up own paging: own reels are returned and the
 * public cursor is kept for the next call; it rejects only when the own
 * read fails, or a public read fails with no own read beside it. A reel
 * about, or against, someone in a block with me (the block store's snapshot
 * at load time) is never handed to the pager.
 */
export function laneLoadMore(shown: readonly ReelItem[], source: LanePageSource): (() => Promise<ReelItem[]>) | undefined {
  const had = new Set(shown.map((i) => i.highlightId));
  let leftover = source.loaded.filter((i) => !had.has(i.highlightId));
  let cursor = source.cursor;
  const home = source.home ? { ...source.home, own: [...source.home.own], close: [...source.home.close], others: [...source.home.others] } : null;
  // Home: another page in a public source, or a reel a source loaded that the carousel held back (tier 3 while close still pages).
  const handed = new Set([...had, ...leftover.map((i) => i.highlightId)]);
  const homeMore =
    !!home &&
    (home.closeCursor !== null || home.othersCursor !== null || [...home.own, ...home.close, ...home.others].some((i) => !handed.has(i.highlightId)));
  if (leftover.length === 0 && !cursor && !homeMore) return undefined;
  return async () => {
    if (leftover.length > 0) {
      const out = leftover;
      leftover = [];
      out.forEach((i) => had.add(i.highlightId));
      return out;
    }
    if (!home) {
      // Skip pages that bring nothing new (an empty page would read as exhausted too early).
      while (cursor) {
        const page = await fetchReelPage(cursor, undefined, source.viewerId);
        if (!page) throw new Error(LOAD_FAILED);
        cursor = page.cursor;
        const fresh = page.items.filter((i) => !had.has(i.highlightId));
        if (fresh.length > 0) {
          fresh.forEach((i) => had.add(i.highlightId));
          return fresh;
        }
      }
      return [];
    }
    const visible = (items: readonly ReelItem[]) => items.filter((i) => !reelHiddenByBlock(i, isBlocked));
    const freshInOrder = () => {
      const order = homeFeedOrder({ own: home.own, close: home.close, closeDone: home.closeCursor === null, others: home.others }, home.wasUnseen);
      const fresh = visible(order).filter((i) => !had.has(i.highlightId));
      fresh.forEach((i) => had.add(i.highlightId));
      return fresh;
    };
    // Reels already loaded that the order now places (tier 3 once close ran out).
    const ready = freshInOrder();
    if (ready.length > 0) return ready;
    // Skip pages that bring nothing new (an empty page would read as exhausted too early).
    while (cursor || home.closeCursor || home.othersCursor) {
      const ownCursor = cursor;
      const closeCursor = home.closeCursor;
      // Others only once the close tier is exhausted (D6).
      const othersCursor = closeCursor ? null : home.othersCursor;
      if (!ownCursor && !closeCursor && !othersCursor) break;
      // `undefined`: not read this round; `null`: the read failed.
      const read = <T,>(run: (() => Promise<T | null>) | null) => (run ? run().catch(() => null) : Promise.resolve(undefined));
      const [own, closePage, othersPage] = await Promise.all([
        read(ownCursor ? () => fetchReelPage(ownCursor, undefined, source.viewerId) : null),
        read(closeCursor ? () => fetchPublicPage(closeCursor, "close", undefined, source.viewerId) : null),
        read(othersCursor ? () => fetchPublicPage(othersCursor, "others", undefined, source.viewerId) : null),
      ]);
      if (own === null) throw new Error(LOAD_FAILED);
      // A public read failed with no own read beside it: let the pager retry later.
      if (!own && (closePage === null || othersPage === null)) throw new Error(LOAD_FAILED);
      if (own) {
        cursor = own.cursor;
        home.own.push(...own.items);
      }
      // A failed public read keeps its cursor for the next call.
      if (closePage) {
        home.closeCursor = closePage.cursor;
        home.close.push(...closePage.items);
      }
      if (othersPage) {
        home.othersCursor = othersPage.cursor;
        home.others.push(...othersPage.items);
      }
      const fresh = freshInOrder();
      if (fresh.length > 0) return fresh;
    }
    return [];
  };
}

/**
 * THE ONE SEAM between the reel carousels and the viewer: opens the
 * full-screen swipe viewer (`openReelViewer`, spec 8) on the lane's ready
 * items at the tapped reel, with the lane's `loadMore`. Falls back to the
 * single-reel route only when the viewer declines (returns null). Returns
 * false when there is nothing to open.
 */
export function openReelFromLane(router: { push: (href: never) => void }, req: OpenReelRequest): boolean {
  const item = req.items[req.startIndex];
  if (!item) return false;
  const token = openReelViewer({ items: req.items, startIndex: req.startIndex, lane: req.lane, loadMore: req.loadMore, originRect: req.originRect ?? null });
  if (token === null) router.push(highlightHref(item.highlightId, req.lane) as never);
  return true;
}
