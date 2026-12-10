import * as React from "react";
import { View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { ON_MEDIA } from "@/lib/theme/palette";
import { useReelProgress } from "@/lib/highlight/use-reel-player-pool";
import type { ReelPoolController } from "@/lib/highlight/reel-player-pool";
import { segmentFill, segmentWindow } from "@/lib/highlight/stories-math";
import { PROGRESS_EASING, PROGRESS_STEP_MS } from "@/lib/motion/stories-motion";
import { STORIES_BARS_HEIGHT_PT } from "../viewer-header";

const SIDE_PT = 8;
const GAP_PT = 2;
const TRACK_OPACITY = 0.35;

/** The current reel's fill: `currentTime / duration` on the UI thread, gliding between the ~4 Hz time updates. */
function LiveFill({ pool, index, width }: { pool: ReelPoolController; index: number; width: number }) {
  const progress = useReelProgress(pool, index);
  const scale = useSharedValue(progress);
  React.useEffect(() => {
    // A restart snaps back; forward glides linearly (it carries information, so it also moves under Reduce Motion).
    scale.value = progress < scale.value ? progress : withTiming(progress, { duration: PROGRESS_STEP_MS, easing: PROGRESS_EASING });
  }, [progress, scale]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: (-width * (1 - scale.value)) / 2 }, { scaleX: scale.value }] }));
  return <Animated.View testID="stories-segment-live" style={[{ position: "absolute", left: 0, top: 0, width, height: STORIES_BARS_HEIGHT_PT, backgroundColor: ON_MEDIA.text }, style]} />;
}

/**
 * The segmented progress bars (spec 8.2): one 2 pt segment per reel across
 * the top (8 pt side margins, 2 pt gaps, square ends), `ON_MEDIA` ink at 35%
 * for the track, full ink for the fill. Earlier reels full, later ones
 * empty, the current one filling with playback (only on the current face:
 * neighbours subscribe to nothing). At most 10 segments, the current one
 * fifth from the left until the end (`segmentWindow`). Not tappable, hidden
 * from accessibility (the position is in C-V11).
 */
export function StoriesProgressBars(props: { pool: ReelPoolController; index: number; count: number; current: boolean; width: number }) {
  const { pool, index, count, current, width } = props;
  const { start, end } = segmentWindow(index, count);
  const n = end - start;
  if (n <= 0) return <View style={{ height: STORIES_BARS_HEIGHT_PT }} />;
  const segW = Math.max(0, (width - SIDE_PT * 2 - GAP_PT * (n - 1)) / n);
  const segments: React.ReactNode[] = [];
  for (let seg = start; seg < end; seg++) {
    const fill = segmentFill(seg, index, 0);
    segments.push(
      <View key={seg} testID={`stories-segment-${seg}`} style={{ width: segW, height: STORIES_BARS_HEIGHT_PT, overflow: "hidden" }}>
        <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: ON_MEDIA.text, opacity: TRACK_OPACITY }} />
        {seg === index && current ? (
          <LiveFill pool={pool} index={index} width={segW} />
        ) : fill > 0 ? (
          <View testID={`stories-segment-full-${seg}`} style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: segW, backgroundColor: ON_MEDIA.text }} />
        ) : null}
      </View>,
    );
  }
  return (
    <View
      testID="stories-bars"
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{ flexDirection: "row", gap: GAP_PT, paddingHorizontal: SIDE_PT, height: STORIES_BARS_HEIGHT_PT }}
    >
      {segments}
    </View>
  );
}
