/**
 * DEV-ONLY stress screen for the feed's silent autoplay: the public
 * highlights as 4:5 cards under `useFeedAutoplay`, driven by
 * `useStressDriver`. The overlay names the playing card; a card shows its
 * number where the poster would be, so a blank or black box is easy to see.
 * Run it with `tools/qa/feed-autoplay-stress/run.sh`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Pressable, Text, View, useWindowDimensions } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getPublicHighlights } from "@jits/shared/api/highlight-share";
import { FeedSilentVideo } from "@/components/home/feed/feed-silent-video";
import { publicReelItem } from "@/lib/highlight/reel-types";
import { openReelViewer } from "@/lib/highlight/reel-viewer-session";
import { getFeedPlayback } from "@/lib/home-feed/autoplay/playback-store";
import { useFeedAutoplay, type AutoplayPost } from "@/lib/home-feed/autoplay/use-feed-autoplay";
import { supabase } from "@/lib/supabase/client";
import { useStressDriver } from "./use-stress-driver";

const SCOPES: ((posts: AutoplayPost[]) => AutoplayPost[])[] = [
  (all) => all,
  (all) => all.filter((_, i) => i % 2 === 0),
  (all) => [...all].reverse(),
  (all) => all.slice(0, 1),
  () => [],
];
const HEADER = 40;
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

export function FeedAutoplayStressScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [all, setAll] = useState<AutoplayPost[]>([]);
  const [scope, setScope] = useState(0);
  const [sheet, setSheet] = useState(false);
  const [focused, setFocused] = useState(true);
  const [running, setRunning] = useState(true);
  const [status, setStatus] = useState("loading");
  const list = useRef<FlatList<AutoplayPost>>(null);
  const posts = useMemo(() => SCOPES[scope % SCOPES.length](all), [all, scope]);
  const feed = useFeedAutoplay({ enabled: true, active: focused && !sheet, posts });
  const cardHeight = width * 1.25 + HEADER;
  const step = useRef("");
  const plays = useRef({ count: 0, last: "" });

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  useEffect(() => {
    void getPublicHighlights(supabase, { limit: 30 }).then((result) => {
      if (!result.ok) return setStatus("load failed");
      setAll(
        result.data.items.map((item) => ({ id: `stress:${item.highlightId}`, reel: publicReelItem(item, null) })),
      );
      setStatus(`${result.data.items.length} reels`);
    });
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      const playing = getFeedPlayback();
      const at = playing?.visible ? posts.findIndex((post) => post.id === playing.postId) : -1;
      const id = at >= 0 ? posts[at].id : "";
      if (id && id !== plays.current.last) plays.current.count += 1;
      plays.current.last = id;
      setStatus(`${posts.length} cards, ${plays.current.count} plays, now ${at >= 0 ? at : "none"}`);
    }, 500);
    return () => clearInterval(timer);
  }, [posts]);

  useStressDriver(
    {
      scrollTo: (offset, animated) => list.current?.scrollToOffset({ offset, animated }),
      length: () => Math.max(0, posts.length * cardHeight - cardHeight),
      openViewer: async () => {
        if (all.length === 0) return;
        const opened = openReelViewer({ items: all.map((post) => post.reel), startIndex: 0, lane: "home" });
        if (!opened) return;
        await wait(5000);
        if (router.canGoBack()) router.back();
        await wait(1000);
      },
      setSheet,
      nextScope: () => setScope((n) => n + 1),
      log: (line) => {
        step.current = line;
        console.log(`[feed-stress] ${line} (${plays.current.count} plays)`);
      },
    },
    running && all.length > 0,
  );

  return (
    <View className="flex-1 bg-surface" style={{ paddingTop: insets.top }}>
      <FlatList
        ref={list}
        data={posts}
        keyExtractor={(post) => post.id}
        scrollEventThrottle={16}
        onScroll={feed.onScroll}
        onScrollBeginDrag={feed.onScrollBeginDrag}
        onScrollEndDrag={feed.onScrollEndDrag}
        onMomentumScrollEnd={feed.onMomentumScrollEnd}
        onLayout={feed.remeasure}
        onContentSizeChange={feed.remeasure}
        windowSize={5}
        renderItem={({ item, index }) => (
          <View style={{ height: cardHeight }}>
            <Text className="font-mono text-ink px-4" style={{ height: HEADER }}>
              {index} {item.reel.opponentName}
            </Text>
            <View
              ref={feed.registerMedia(item.id)}
              collapsable={false}
              className="bg-surface-3 items-center justify-center"
              style={{ height: width * 1.25 }}
            >
              <Text className="font-display text-ink-3 text-6xl">POSTER {index}</Text>
              <FeedSilentVideo postId={item.id} />
            </View>
          </View>
        )}
      />
      <Pressable
        className="bg-surface-2 p-4"
        style={{ paddingBottom: insets.bottom + 8 }}
        onPress={() => setRunning((on) => !on)}
      >
        <Text className="font-mono text-ink text-xs">
          {running ? "RUNNING (tap to stop)" : "STOPPED (tap to run)"} · {status} · {step.current}
        </Text>
      </Pressable>
    </View>
  );
}
