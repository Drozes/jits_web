/**
 * Silent in-feed playback for the Home feed (specs/home-feed 5.4): one muted,
 * looping player moved to the post nearest the middle once scrolling slows.
 * It runs only while the flag is on, Home is focused with no viewer or sheet
 * over it (`active`), the app is in the foreground and Reduce Motion is off,
 * and never marks a reel seen. The card draws it with `FeedSilentVideo`.
 */
import { useEffect, useMemo, useState } from "react";
import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { onHighlightStoreReset } from "@/lib/highlight/reset-registry";
import { useAppActive, useReduceMotion } from "@/lib/motion";
import { FeedAutoplayEngine } from "./autoplay-engine";
import { createFeedPlayer } from "./create-feed-player";
import { publishFeedPlayback } from "./playback-store";
import { signFeedReel } from "./sign-feed-reel";
import type { AutoplayPost, FeedAutoplay } from "./types";

export type { AutoplayPost, FeedAutoplay } from "./types";

/** BrandHeader and EloTabBar above their safe areas: the list sits between them. */
const HEADER_HEIGHT = 56;
const TAB_BAR_HEIGHT = 56;

export function useFeedAutoplay({
  enabled,
  active,
  posts,
}: {
  enabled: boolean;
  active: boolean;
  posts: readonly AutoplayPost[];
}): FeedAutoplay {
  const appActive = useAppActive();
  const reduceMotion = useReduceMotion();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const [engine] = useState(
    () => new FeedAutoplayEngine({ createPlayer: createFeedPlayer, sign: signFeedReel, publish: publishFeedPlayback }),
  );
  const allowed = enabled && active && appActive && !reduceMotion;
  const viewportTop = insets.top + HEADER_HEIGHT;
  const viewportHeight = window.height - viewportTop - TAB_BAR_HEIGHT - insets.bottom;

  useEffect(() => {
    engine.update({ allowed, posts, viewportTop, viewportHeight });
  }, [engine, allowed, posts, viewportTop, viewportHeight]);

  useEffect(() => {
    const unregister = onHighlightStoreReset(() => engine.signOut());
    return () => {
      unregister();
      engine.dispose();
    };
  }, [engine]);

  return useMemo(
    () => ({
      onScroll: engine.onScroll,
      onScrollBeginDrag: engine.onScrollBeginDrag,
      onScrollEndDrag: engine.onScrollEndDrag,
      onMomentumScrollEnd: engine.onMomentumScrollEnd,
      registerMedia: engine.registerMedia,
    }),
    [engine],
  );
}
