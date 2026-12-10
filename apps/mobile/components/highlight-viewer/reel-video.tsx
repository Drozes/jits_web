import * as React from "react";
import { Platform, StyleSheet, View } from "react-native";
import { VideoView } from "expo-video";
import { darkTokens } from "@/lib/tokens";
import { useReelSlot, useSlotFirstFrame } from "@/lib/highlight/use-reel-player-pool";
import { ReelPosterImage, type ReelPoster } from "./reel-poster";
import type { ReelPoolController } from "@/lib/highlight/reel-player-pool";

export { ReelPosterImage, type ReelPoster } from "./reel-poster";

/** Android: a SurfaceView does not follow the cube's 3D transform; a TextureView does (spec 8.8). */
const SURFACE = Platform.OS === "android" ? ({ surfaceType: "textureView" } as const) : {};

/**
 * The reel edge to edge on the page's pooled player (spec 8.2): `cover` for
 * a 9:16 render, `contain` over its own blurred poster (40% void) for a
 * legacy asset off 9:16. The poster covers the frame until this item has
 * played and a frame is up (swapped instantly). Display only: taps, holds
 * and drags belong to the stories viewer's gesture layer under the page,
 * and its accessible video area carries the reel's label (spec 8.7), so
 * this view takes no touches and is not an accessibility element. No
 * native controls, fullscreen or PiP.
 */
export function ReelVideo({ pool, index, poster, onPosterError }: {
  pool: ReelPoolController;
  index: number;
  poster: ReelPoster;
  /** The (lane) poster failed to load: the frame falls back to the page's own. */
  onPosterError?: () => void;
}) {
  const snap = useReelSlot(pool, index);
  const onFirstFrame = useSlotFirstFrame(pool, snap.slot);
  const contain = snap.fit === "contain";
  return (
    <View
      testID="highlight-player"
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[StyleSheet.absoluteFill, { backgroundColor: darkTokens.bgPrimary }]}
    >
      {contain ? <ReelPosterImage poster={poster} blur /> : null}
      {contain ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: darkTokens.bgPrimary, opacity: 0.4 }]} /> : null}
      {snap.player ? (
        <VideoView
          player={snap.player}
          style={StyleSheet.absoluteFill}
          contentFit={snap.fit}
          nativeControls={false}
          fullscreenOptions={{ enable: false }}
          allowsPictureInPicture={false}
          onFirstFrameRender={onFirstFrame}
          {...SURFACE}
        />
      ) : null}
      {snap.covered ? <ReelPosterImage poster={poster} onError={onPosterError} /> : null}
    </View>
  );
}
