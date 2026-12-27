/**
 * The stories viewer over the feed (specs/home-feed 5.3): the feed's reels
 * in feed order, a post's further reels right behind it, starting at the
 * tapped one, paging with the feed; the zoom opens from and closes to the
 * post's media box.
 */
import * as React from "react";
import { useWindowDimensions, type View } from "react-native";
import { useRouter } from "expo-router";
import type { HomePost, HomeScope } from "@jits/shared/api/home-feed";
import { openReelFromLane } from "@/components/reels/open-reel";
import { measureInWindowRect, OPEN_GUARD_MS, OPEN_MEASURE_TIMEOUT_MS } from "@/components/reels/use-reel-row";
import { logHighlightEvent } from "@/lib/highlight/highlight-event";
import { reelHiddenByBlock } from "@/lib/highlight/reel-lane";
import { registerReelRow } from "@/lib/highlight/reel-row-registry";
import type { ReelItem } from "@/lib/highlight/reel-types";
import { getBlockedIds, isBlocked } from "@/lib/moderation/block-store";
import { feedReels, postReels, visiblePosts } from "./feed-model";
import { getFeedState, loadMoreFeed } from "./feed-store";

/** Brings the post into view; resolves false when it is not in the list. */
export type ScrollToPost = (postId: string) => Promise<boolean>;

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

export function useOpenFeedReel(athleteId: string, scope: HomeScope, scrollToPost: ScrollToPost) {
  const router = useRouter();
  const { height: windowHeight } = useWindowDimensions();
  const nodes = React.useRef(new Map<string, View>());
  /** The post whose media is hidden while the viewer flies to or from it. */
  const [hiddenPostId, setHiddenPostId] = React.useState<string | null>(null);

  const latest = React.useRef({ athleteId, scope, scrollToPost, windowHeight });
  latest.current = { athleteId, scope, scrollToPost, windowHeight };

  const registerNode = React.useCallback((postId: string, node: View | null) => {
    if (node) nodes.current.set(postId, node);
    else nodes.current.delete(postId);
  }, []);

  const current = React.useCallback(() => {
    const { athleteId: id, scope: s } = latest.current;
    const state = getFeedState(id, s);
    const posterUrl = (path: string | null) => (path ? (getFeedState(id, s).posters.get(path) ?? null) : null);
    const posts = visiblePosts(state.posts, getBlockedIds()).filter((p) => !state.removed.has(p.id));
    return { posts, posterUrl };
  }, []);

  const postIdOf = React.useCallback(
    (highlightId: string) =>
      current().posts.find((p) => postReels(p).some((r) => r.highlightId === highlightId))?.id ?? null,
    [current],
  );

  React.useEffect(
    () =>
      registerReelRow("home", {
        setHidden: (highlightId) => setHiddenPostId(highlightId ? postIdOf(highlightId) : null),
        follow: async (highlightId) => {
          const postId = postIdOf(highlightId);
          if (!postId) return null;
          setHiddenPostId(postId);
          const measure = () => measureInWindowRect(nodes.current.get(postId), OPEN_MEASURE_TIMEOUT_MS / 2);
          const rect = await measure();
          // Already in view: the reading position stays exactly where it was.
          if (rect && rect.y + rect.height > 0 && rect.y < latest.current.windowHeight) return rect;
          if (!(await latest.current.scrollToPost(postId))) return null;
          await nextFrame();
          return measure();
        },
      }),
    [postIdOf],
  );

  const openPost = React.useCallback(
    async (post: HomePost) => {
      const { athleteId: id, scope: s } = latest.current;
      const originRect = await measureInWindowRect(nodes.current.get(post.id), OPEN_MEASURE_TIMEOUT_MS);
      const { posts, posterUrl } = current();
      const reels = feedReels(posts, posterUrl);
      const items = reels.map((r) => r.item);
      const startIndex = items.findIndex((i) => i.highlightId === post.reel.highlightId);
      const item = items[startIndex];
      if (!item) return;
      // Own reels only: another athlete's is never logged to the own-only funnel.
      if (item.isOwn) {
        logHighlightEvent(item.highlightId, "home_card_tapped", {
          source: "home",
          surface: "feed",
          position: startIndex,
          unseen: item.unseen,
          reel_source: item.source,
        });
      }
      const known = new Set(items.map((i) => i.highlightId));
      // What follows the last post the viewer already has.
      const continuation = (): ReelItem[] => {
        const now = current();
        let last = -1;
        now.posts.forEach((p, i) => {
          if (postReels(p).some((r) => known.has(r.highlightId))) last = i;
        });
        return feedReels(now.posts.slice(last + 1), now.posterUrl)
          .map((r) => r.item)
          .filter((i) => !known.has(i.highlightId) && !reelHiddenByBlock(i, isBlocked));
      };
      const loadMore = async (): Promise<ReelItem[]> => {
        let next = continuation();
        let overtaken = false;
        // A list re-read shorter than the viewer's pages back through reels it
        // already has: keep going while there is nothing new and more to read.
        while (next.length === 0 && getFeedState(id, s).cursor) {
          const added = await loadMoreFeed(id, s);
          next = continuation();
          if (next.length > 0 || added !== null) continue;
          // Null without a failure means the list was replaced under the read:
          // ask once more, of the new list, before bothering the viewer.
          if (overtaken || getFeedState(id, s).loadMoreFailed) throw new Error("home feed page failed");
          overtaken = true;
        }
        for (const i of next) known.add(i.highlightId);
        return next;
      };
      openReelFromLane(router, { items, startIndex, lane: "home", loadMore, originRect });
    },
    [current, router],
  );

  // One open at a time: a second tap on a cover or a post's text, during the
  // measure or just after, must not stack a second viewer.
  const opening = React.useRef(false);
  const guardTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  React.useEffect(
    () => () => {
      if (guardTimer.current) clearTimeout(guardTimer.current);
    },
    [],
  );
  const open = React.useCallback(
    async (post: HomePost) => {
      if (opening.current) return;
      opening.current = true;
      try {
        await openPost(post);
      } finally {
        // Also after a failure, so the next tap works.
        guardTimer.current = setTimeout(() => {
          opening.current = false;
        }, OPEN_GUARD_MS);
      }
    },
    [openPost],
  );

  return { open, registerNode, hiddenPostId };
}
