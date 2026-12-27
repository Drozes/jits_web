import { useEffect } from "react";
import { StyleSheet } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { VideoView } from "expo-video";
import { useFeedPlayback, type FeedPlaybackEntry } from "@/lib/home-feed/autoplay/playback-store";
import { duration, easing } from "@/lib/motion";

/**
 * Not quite zero, so the native view is composited and reports its first
 * frame, yet the poster under it is all the eye sees.
 */
export const HIDDEN_OPACITY = 0.01;

/**
 * The feed's one silent video, drawn over a post's poster and filling the 4:5
 * media box (cover, centred, like the poster). Renders nothing unless this
 * post holds the player (`useFeedAutoplay`). Never takes touches: the media
 * box opens the viewer.
 */
export function FeedSilentVideo({ postId }: { postId: string }) {
  const entry = useFeedPlayback(postId);
  return entry ? <SilentVideoLayer key={entry.epoch} entry={entry} /> : null;
}

function SilentVideoLayer({ entry }: { entry: FeedPlaybackEntry }) {
  const { player, controls, epoch, visible } = entry;
  const opacity = useSharedValue(HIDDEN_OPACITY);
  useEffect(() => {
    opacity.value = withTiming(visible ? 1 : HIDDEN_OPACITY, { duration: duration.fast, easing: easing.brandOut });
  }, [visible, opacity]);
  useEffect(() => controls.bindView(player), [controls, player]);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      testID="feed-silent-video"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, fade]}
    >
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        nativeControls={false}
        fullscreenOptions={{ enable: false }}
        allowsPictureInPicture={false}
        startsPictureInPictureAutomatically={false}
        // VisionKit frame analysis crashed the reel viewer in production.
        allowsVideoFrameAnalysis={false}
        // Android: a SurfaceView would not clip or fade inside a scrolling list.
        surfaceType="textureView"
        onFirstFrameRender={() => controls.firstFrame(epoch)}
      />
    </Animated.View>
  );
}
