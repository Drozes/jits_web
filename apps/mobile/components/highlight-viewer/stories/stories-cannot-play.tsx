import * as React from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import type { ReelItem } from "@/lib/highlight/reel-types";
import { ON_MEDIA } from "@/lib/theme/palette";
import { ReelPosterImage } from "../reel-poster";
import { VIEWER_COPY } from "../viewer-copy";
import { announce } from "./stories-a11y";

/**
 * C-V10 `Couldn't play this one` (spec 8.3, design review 2026-12-09): the
 * reel's poster with an on-media badge (`ON_MEDIA.badge`, mono caption)
 * centred on the video area. Display only: it takes no touches, so taps
 * still reach the tap zones underneath, and the badge is a polite live
 * region, so a screen reader hears it without losing its place. The top row
 * (Close) stays above it.
 */
export function StoriesCannotPlay({ item, current }: { item: ReelItem; current: boolean }) {
  React.useEffect(() => {
    // Android reads the live region; iOS has none, so announce once while current.
    if (current && Platform.OS === "ios") announce(VIEWER_COPY.cannotPlayShort);
  }, [current]);
  return (
    <View testID="stories-cannot-play" pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
      {item.posterUrl ? (
        <ReelPosterImage poster={{ url: item.posterUrl, path: item.posterPath }} />
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: ON_MEDIA.black }]} />
      )}
      <View
        testID="stories-cannot-play-badge"
        accessible
        accessibilityLiveRegion="polite"
        accessibilityLabel={VIEWER_COPY.cannotPlayShort}
        className="rounded-sm px-3 py-2"
        style={{ backgroundColor: ON_MEDIA.badge }}
      >
        <Text className="font-mono text-small uppercase tracking-caps tabular-nums" style={{ color: ON_MEDIA.text }}>
          {VIEWER_COPY.cannotPlayShort}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ center: { alignItems: "center", justifyContent: "center" } });
