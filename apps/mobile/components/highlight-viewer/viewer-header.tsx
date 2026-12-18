import * as React from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { X } from "lucide-react-native";
import { ON_MEDIA } from "@/lib/theme/palette";
import { VIEWER_COPY } from "./viewer-copy";
import { ReelMuteButton } from "./reel-mute-button";
import { ReelPlayPauseButton } from "./reel-play-pause-button";
import { ChromeFade } from "./stories/stories-chrome";

/** The bars sit this far under the top inset; the row this far under the bars, pt (spec 8.2). */
export const STORIES_BARS_TOP_PT = 8;
export const STORIES_BARS_HEIGHT_PT = 2;
export const STORIES_ROW_GAP_PT = 8;

/**
 * The top of a stories page, under the top safe area (spec 8.2): the
 * segmented progress bars, then the top row: play / pause (when the page
 * passes `playback`, jits-19w7.5 round 6), the mute toggle (C-V3) then
 * Close (C-V4), right-aligned (Stories convention, PM16), 44 pt each; the
 * left side is empty (design review 2026-12-09). Part of the chrome (it
 * fades with a hold). The row passes touches through, so a tap beside the
 * controls still reaches the tap zones.
 */
export function ViewerHeader({
  onClose,
  bars,
  playback,
}: {
  onClose: () => void;
  bars?: React.ReactNode;
  /** The visible reel's pause state and its toggle; no play / pause button without it. */
  playback?: { paused: boolean; toggle: () => void };
}) {
  const insets = useSafeAreaInsets();
  return (
    <ChromeFade testID="viewer-header-chrome" style={{ position: "absolute", top: 0, left: 0, right: 0, paddingTop: insets.top + STORIES_BARS_TOP_PT }}>
      {bars ?? <View style={{ height: STORIES_BARS_HEIGHT_PT }} />}
      <View pointerEvents="box-none" className="flex-row items-center justify-end gap-2 px-2" style={{ marginTop: STORIES_ROW_GAP_PT, minHeight: 44 }}>
        {playback ? <ReelPlayPauseButton paused={playback.paused} onPress={playback.toggle} /> : null}
        <ReelMuteButton />
        <Pressable
          testID="viewer-close"
          accessibilityRole="button"
          accessibilityLabel={VIEWER_COPY.close}
          hitSlop={6}
          onPress={onClose}
          className="items-center justify-center rounded-md active:opacity-70"
          style={{ width: 44, height: 44, backgroundColor: ON_MEDIA.scrim }}
        >
          <X size={22} color={ON_MEDIA.text} />
        </Pressable>
      </View>
    </ChromeFade>
  );
}
