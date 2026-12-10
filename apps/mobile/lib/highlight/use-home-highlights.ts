import * as React from "react";
import type { ReelItem } from "./reel-types";
import { buildLaneTiles, homeFeedOrder, type HomeFeedPaging, type ReelCursor, type ReelTileModel } from "./reel-lane";
import { useReelLane } from "./use-reel-lane";
import { markPublicSeenLocally, usePublicReelLane } from "./use-public-reel-lane";
import { useHighlightFlags } from "./use-highlight-flags";

/** What the swipe viewer pages Home through past the tiles (see `laneLoadMore`). */
export interface HomePageSource {
  /** Every ready item in carousel order (may run past the tiles). */
  loaded: ReelItem[];
  /** The own lane's cursor after its loaded reels; null on its last page. */
  cursor: ReelCursor | null;
  viewerId: string | null;
  /** Home's per-source state, so later pages keep the D6 order. Absent while the public feed is off. */
  home?: HomeFeedPaging;
}

export interface UseHomeHighlightsResult {
  /** The Highlights carousel's tiles; empty means the carousel is hidden (clips off, or a failed read with nothing cached). */
  tiles: ReelTileModel[];
  /** Ready items in carousel order: own reels merged with the public feed (contract D6). */
  items: ReelItem[];
  /** The athlete's OWN ready reels only (the first-highlight celebration reads these, never another athlete's reel). */
  ownItems: ReelItem[];
  /** True when the own lane has more reels past `ownItems`. */
  ownHasMore: boolean;
  /** What the swipe viewer pages through past the tiles. */
  pageSource: HomePageSource;
  loadMore: () => void;
  /** Re-read every source (`force` skips the shared read throttle; pull to refresh passes true). */
  refetch: (force?: boolean) => void;
  /** Clear a reel's ring at once on open, own or public (the viewer confirms it server-side). */
  markSeenLocally: (highlightId: string) => void;
}

const EMPTY_ITEMS: ReelItem[] = [];

/**
 * Home's ONE Highlights carousel (specs/matches-tab sections 7.2 and 7.3,
 * jr_be spec 025 section 14; home feed contract D1, D2, D6). Three sources: the athlete's own
 * reels (`useReelLane(athleteId, "home")`) and, behind
 * `public_highlights_enabled`, the public feed read as two slices
 * (`usePublicReelLane(athleteId, "close" | "others")`), merged by
 * `homeFeedOrder`: own building, own unseen, then friend and timed-by-you
 * reels newest first, then everything else newest first, de-duplicated by
 * reel with own winning. Never a second carousel.
 *
 * `matchCount` is the athlete's completed match count: a number once known
 * (0 picks the first-highlight CTA and ghost), `null` when it cannot be known
 * (the "has matches" copy), `undefined` while the dashboard's first read is
 * loading. With clips on and nothing to show yet, an unknown count keeps the
 * skeletons up rather than flashing the wrong empty-state copy.
 *
 * Public reels join only once the own lane has answered (the skeletons wait
 * for own alone) and never after an own read failed with nothing cached, so
 * with no public items (flag off, RPC missing, empty, failed) Home is
 * exactly the own carousel. A failed read never shows an error on Home:
 * with nothing cached the carousel hides quietly (spec 10.4).
 */
export function useHomeHighlights(athleteId: string | undefined, matchCount: number | null | undefined): UseHomeHighlightsResult {
  const [entryEpoch, setEntryEpoch] = React.useState(0);
  const own = useReelLane(athleteId, "home");
  // ONE flag read for the whole carousel, passed to both slices (fail closed until it lands).
  const flags = useHighlightFlags();
  const publicOn = flags.publicEnabled && flags.clipsEnabled;
  const close = usePublicReelLane(athleteId, "close", publicOn);
  const others = usePublicReelLane(athleteId, "others", publicOn);
  const { items: ownItems, inFlight, clipsEnabled, loading, error, hasMore: ownHasMore } = own;

  const ownNothing = ownItems.length === 0 && inFlight.length === 0;
  // The public feed waits for the own lane's answer, never follows a failed
  // own read with nothing cached, and, for an athlete with no reels, waits
  // for the match count too (the CTA copy depends on it: no "Find a match" flash).
  const publicLive = clipsEnabled && !loading && !(ownNothing && (error !== null || matchCount === undefined));
  const closeItems = publicLive ? close.items : EMPTY_ITEMS;
  const othersItems = publicLive ? others.items : EMPTY_ITEMS;
  const closeCursor = publicLive ? close.cursor : null;
  // The close slice is done only once it has answered AND has no cursor: tier 3
  // never shows before the close read lands, then vanishes behind a cursor.
  const closeDone = !publicLive || (close.answered && closeCursor === null);
  const othersCursor = publicLive ? others.cursor : null;

  // Whether each own reel was unseen when it entered the carousel, for this
  // session (cleared by a pull to refresh and on a new athlete): marking a
  // reel seen clears its ring but never moves its tile (jr_be spec 025 section 14).
  const entry = React.useRef<{ athleteId: string | undefined; unseen: Map<string, boolean> }>({ athleteId, unseen: new Map() });
  if (entry.current.athleteId !== athleteId) entry.current = { athleteId, unseen: new Map() };
  const wasUnseen = React.useCallback((i: ReelItem) => entry.current.unseen.get(i.highlightId) ?? i.unseen, []);
  const items = React.useMemo(() => {
    const seenAtEntry = entry.current.unseen;
    for (const i of ownItems) if (!seenAtEntry.has(i.highlightId)) seenAtEntry.set(i.highlightId, i.unseen);
    // Until the close slice has answered, Home is the own lane as is (no other
    // reel slots in ahead of it, so nothing moves when the close page lands).
    if (publicLive && !close.answered) return ownItems;
    return homeFeedOrder({ own: ownItems, close: closeItems, closeDone, others: othersItems }, wasUnseen);
    // `entryEpoch` re-runs the merge after a pull to refresh cleared the entry states.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownItems, closeItems, closeDone, close.answered, publicLive, othersItems, wasUnseen, entryEpoch]);
  const publicHasMore = closeCursor !== null || othersCursor !== null;

  const tiles = React.useMemo(
    () =>
      buildLaneTiles({
        laneKey: "home",
        items,
        building: inFlight,
        clipsEnabled,
        // Only the own lane decides "nothing yet" (public reels never stand in for it).
        loading: loading || (clipsEnabled && ownNothing && matchCount === undefined && error === null),
        failed: error !== null,
        // See all opens the own-only Film tab: only OWN reels decide it (a
        // public slice with more pages never shows it).
        hasMore: ownHasMore,
        matchCount: matchCount ?? null,
      }),
    [items, ownNothing, inFlight, clipsEnabled, loading, error, ownHasMore, matchCount],
  );

  const hasPublic = closeItems.length > 0 || othersItems.length > 0 || publicHasMore;
  const pageSource = React.useMemo<HomePageSource>(
    () => ({
      loaded: items,
      cursor: own.cursor,
      viewerId: athleteId ?? null,
      ...(hasPublic ? { home: { own: ownItems, close: closeItems, others: othersItems, closeCursor, othersCursor, wasUnseen } } : {}),
    }),
    [items, own.cursor, athleteId, hasPublic, ownItems, closeItems, othersItems, closeCursor, othersCursor, wasUnseen],
  );
  const { refetch: refetchOwn } = own;
  const { refetch: refetchClose } = close;
  const { refetch: refetchOthers } = others;
  const refetch = React.useCallback(
    (force?: boolean) => {
      // A pull to refresh (forced) starts a new ordering session.
      if (force) {
        entry.current = { athleteId: entry.current.athleteId, unseen: new Map() };
        setEntryEpoch((n) => n + 1);
      }
      refetchOwn(force);
      refetchClose(force);
      refetchOthers(force);
    },
    [refetchOwn, refetchClose, refetchOthers],
  );
  const { markSeenLocally: markOwnSeen } = own;
  const markSeenLocally = React.useCallback(
    (highlightId: string) => {
      markOwnSeen(highlightId);
      markPublicSeenLocally(highlightId);
    },
    [markOwnSeen],
  );
  return { tiles, items, ownItems, ownHasMore, pageSource, loadMore: own.loadMore, refetch, markSeenLocally };
}
