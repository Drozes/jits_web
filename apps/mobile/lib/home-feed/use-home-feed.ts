/**
 * The Home feed for the screen (specs/home-feed 5.3): which scope, what to
 * draw, when to read again and what may move.
 *
 * Re-reads on focus, on return to the foreground, on leaving a match, on the
 * highlight-ready signal and every 60 s while Home is focused.
 */
import * as React from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import type { HomeReel, HomeScope } from "@jits/shared/api/home-feed";
import { useMatchExitCount } from "@/lib/arena/arena-store";
import { useHighlightsChangedCount, useForegroundEffect, useOnCountChange } from "@/lib/highlight/highlight-store";
import { isPublicSeenLocally, subscribePublicSeen } from "@/lib/highlight/use-public-reel-lane";
import { isOwnSeen, subscribeOwnSeen } from "@/lib/highlight/own-seen";
import { useBlockState } from "@/lib/moderation/block-store";
import { countNewPosts, groupSessions, isPostBlocked, visiblePosts } from "./feed-model";
import { hideRefreshFailed, showRefreshFailed } from "./refresh-notice";
import {
  applyHeld,
  getFeedState,
  getRememberedScope,
  loadMoreFeed,
  refreshFeed,
  rememberScope,
  resignPoster,
  setFeedAtTop,
  useFeedState,
} from "./feed-store";

export const FEED_POLL_MS = 60_000;
/** Scrolled no further than this, the reader is at the top. */
export const AT_TOP_OFFSET = 8;

/** Bumps whenever a reel is marked watched here, so NEW goes everywhere at once. */
function useSeenTick(): number {
  const [tick, bump] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => {
    const own = subscribeOwnSeen(bump);
    const others = subscribePublicSeen(bump);
    return () => {
      own();
      others();
    };
  }, []);
  return tick;
}

/** `focused`: Home is the screen in front. */
export function useHomeFeed(athleteId: string, focused: boolean) {
  const [scope, setScopeState] = React.useState<HomeScope>(getRememberedScope);
  const state = useFeedState(athleteId, scope);
  const { ids: blocked } = useBlockState();
  const seenTick = useSeenTick();
  const [atTop, setAtTopState] = React.useState(true);
  const atTopRef = React.useRef(true);
  const scopeRef = React.useRef(scope);
  scopeRef.current = scope;
  const focusedRef = React.useRef(focused);
  focusedRef.current = focused;
  // An unmounted Home (the flag turned off) is not in front of anyone.
  React.useEffect(
    () => () => {
      focusedRef.current = false;
    },
    [],
  );
  const latestPull = React.useRef(0);

  const setAtTop = React.useCallback(
    (next: boolean) => {
      if (next === atTopRef.current) return;
      atTopRef.current = next;
      setAtTopState(next);
      setFeedAtTop(athleteId, scopeRef.current, next);
    },
    [athleteId],
  );

  const refresh = React.useCallback(
    async (options?: { signal?: boolean }) => {
      setFeedAtTop(athleteId, scopeRef.current, atTopRef.current);
      const outcome = await refreshFeed(athleteId, scopeRef.current, options);
      if (outcome === "read") hideRefreshFailed();
      return outcome;
    },
    [athleteId],
  );

  // A pull the reader asked for. Every other read fails quietly, and with no
  // posts the list's own error panel says it. A slow failure is said only while
  // the pulled list is still the one in front of the reader, and only by the
  // newest pull: earlier ones may share its read.
  const pull = React.useCallback(async () => {
    const pulled = scopeRef.current;
    const mine = ++latestPull.current;
    if ((await refresh({ signal: true })) !== "failed" || mine !== latestPull.current) return;
    if (scopeRef.current !== pulled || !focusedRef.current) return;
    if (getFeedState(athleteId, pulled).posts.length > 0) showRefreshFailed();
  }, [athleteId, refresh]);

  // First read, and each scope's own.
  React.useEffect(() => {
    void refresh();
  }, [refresh, scope]);

  useFocusEffect(
    React.useCallback(() => {
      void refresh();
      const timer = setInterval(() => {
        if (AppState.currentState !== "background") void refresh();
      }, FEED_POLL_MS);
      return () => clearInterval(timer);
    }, [refresh]),
  );
  useForegroundEffect(() => void refresh({ signal: true }));
  useOnCountChange(useMatchExitCount(), () => void refresh({ signal: true }));
  useOnCountChange(useHighlightsChangedCount(), () => void refresh({ signal: true }));
  // A block or an unblock shows at once (the filter); the read catches up.
  const blockKey = [...blocked].sort().join(",");
  const lastBlockKey = React.useRef(blockKey);
  React.useEffect(() => {
    if (blockKey === lastBlockKey.current) return;
    lastBlockKey.current = blockKey;
    void refresh({ signal: true });
  }, [blockKey, refresh]);

  const setScope = React.useCallback(
    (next: HomeScope) => {
      rememberScope(next);
      // A switch is the reader's own act: that list shows its newest.
      applyHeld(athleteId, next);
      setFeedAtTop(athleteId, next, atTopRef.current);
      setScopeState(next);
    },
    [athleteId],
  );

  // What is drawn: a block hides a post, unless it keeps its place for the reader.
  const posts = React.useMemo(() => {
    const open = new Set(visiblePosts(state.posts, blocked).map((p) => p.id));
    return state.posts.filter((p) => open.has(p.id) || state.kept.has(p.id));
  }, [state.posts, state.kept, blocked]);
  /** Drawn as a placeholder: no names, no media, not playable. */
  const goneIds = React.useMemo(
    () =>
      new Set(
        posts.filter((p) => state.removed.has(p.id) || isPostBlocked(p, blocked)).map((p) => p.id),
      ),
    [posts, state.removed, blocked],
  );
  const sections = React.useMemo(() => groupSessions(posts), [posts]);
  const newCount = React.useMemo(
    () => (state.held ? countNewPosts(state.posts, state.held.posts, blocked) : 0),
    [state.held, state.posts, blocked],
  );

  const isUnseen = React.useCallback(
    (reel: HomeReel) =>
      reel.unseen &&
      !(reel.isOwn ? isOwnSeen(reel.highlightId, reel.version) : isPublicSeenLocally(reel.highlightId, reel.version)),
    // The tick is the dependency: the seen sets live outside React.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [seenTick],
  );

  return {
    scope,
    setScope,
    status: state.status,
    posts,
    goneIds,
    sections,
    posters: state.posters,
    hasGym: state.hasGym,
    hasMore: state.cursor !== null,
    loadingMore: state.loadingMore,
    loadMoreFailed: state.loadMoreFailed,
    newCount,
    atTop,
    setAtTop,
    isUnseen,
    refresh,
    pull,
    loadMore: React.useCallback(() => loadMoreFeed(athleteId, scopeRef.current), [athleteId]),
    showNew: React.useCallback(() => applyHeld(athleteId, scopeRef.current), [athleteId]),
    resignPoster: React.useCallback(
      (path: string) => void resignPoster(athleteId, scopeRef.current, path),
      [athleteId],
    ),
  };
}

export type HomeFeed = ReturnType<typeof useHomeFeed>;
