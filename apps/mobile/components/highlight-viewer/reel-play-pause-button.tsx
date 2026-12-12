import * as React from "react";
import { Pressable } from "react-native";
import { Pause, Play } from "lucide-react-native";
import { ON_MEDIA } from "@/lib/theme/palette";
import { VIEWER_COPY } from "./viewer-copy";

/**
 * The 44 pt play / pause toggle beside mute (jits-19w7.5 round 6, owner
 * request 2026-12-11), same size and style as `ReelMuteButton`. It toggles
 * the athlete's pause of the visible reel (the pool's user pause, which an
 * OS pause also reads as): Play while paused, Pause while playing. A touch
 * on it is the button's alone, never also a tap zone (the gesture layer
 * sits behind the face).
 */
export function ReelPlayPauseButton({ paused, onPress }: { paused: boolean; onPress: () => void }) {
  const Icon = paused ? Play : Pause;
  return (
    <Pressable
      testID="viewer-play-pause"
      accessibilityRole="button"
      accessibilityLabel={paused ? VIEWER_COPY.play : VIEWER_COPY.pause}
      hitSlop={6}
      onPress={onPress}
      className="items-center justify-center rounded-md active:opacity-70"
      style={{ width: 44, height: 44, backgroundColor: ON_MEDIA.scrim }}
    >
      <Icon size={20} color={ON_MEDIA.text} />
    </Pressable>
  );
}
