import * as React from "react";
import { Platform, StyleSheet, View } from "react-native";
import { VideoView } from "expo-video";
import { darkTokens } from "@/lib/tokens";
import { useReelPlayer, useReelSlot, useReelViewBinding } from "@/lib/highlight/use-reel-player-pool";
import { guardReels } from "@/lib/highlight/reel-guard";
import { ReelPosterImage, useReelPosterRef, type ReelPoster } from "./reel-poster";
import type { ReelPoolController } from "@/lib/highlight/reel-player-pool";

export { ReelPosterImage, type ReelPoster } from "./reel-poster";

/** Android: a SurfaceView does not follow the cube's 3D transform; a TextureView does (spec 8.8). */
const SURFACE = Platform.OS === "android" ? ({ surfaceType: "textureView" } as const) : {};

/**
 * What a face's stage shows: nothing (a message covers it, or the face is
 * parked), the reel's poster (its page is still loading), or the reel.
 */
export type ReelStageMode = "hidden" | "poster" | "video";

/**
 * One cube face's stage (spec 8.2, jits-19w7.3 C2, B2): the face's pooled
 * player (`slot`) on ONE VideoView mounted for the viewer's whole life, so
 * landings never create or destroy native player views. Layers, bottom up:
 * the poster (blurred under 40% void for a legacy asset off 9:16), the video,
 * and the poster again until a frame of the current item is up. No opaque box;
 * both posters draw one held `ImageRef`. Display only (spec 8.7): no native
 * controls, fullscreen, PiP or iOS frame analysis (crashed in setPosition:).
 */
export function ReelVideo({ pool, slot, index, poster, mode, onPosterError }: {
  pool: ReelPoolController;
  /** The face's pooled player (index mod 3; 0 in single-reel mode). */
  slot: number;
  /** The reel the face shows, null while the face is parked. */
  index: number | null;
  poster: ReelPoster | null;
  mode: ReelStageMode;
  /** The (lane) poster failed to load: the frame falls back to the page's own. */
  onPosterError?: () => void;
}) {
  const snap = useReelSlot(pool, index ?? -1);
  const player = useReelPlayer(pool, slot); // fresh after a recovery replaced a broken one (jits-19w7.5)
  useReelViewBinding(pool, player);
  // A ref that fails to load only falls back to the URL image below, whose own onError decides.
  const image = useReelPosterRef(mode === "hidden" ? null : poster);
  const onFirstFrame = React.useMemo(() => guardReels("player.first_frame", () => pool.firstFrame(slot)), [pool, slot]);
  const video = mode === "video";
  const contain = video && snap.fit === "contain";
  // The pool serves this reel on this face's player, and a frame of its item is up.
  const covered = !video || snap.slot !== slot || snap.covered;
  const shown = mode !== "hidden" && poster?.url ? poster : null;
  return (
    <View
      testID={video ? "highlight-player" : "highlight-stage"}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={StyleSheet.absoluteFill}
    >
      {shown ? <ReelPosterImage poster={shown} blur={contain} image={image} onError={contain ? undefined : onPosterError} /> : null}
      {contain ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: darkTokens.bgPrimary, opacity: 0.4 }]} /> : null}
      {/* Without a poster to cover it, a covered layer is not shown at all (it may still hold the reel this player had before). */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: video && (!covered || shown) ? 1 : 0 }]}>
        <VideoView
          player={player}
          style={StyleSheet.absoluteFill}
          contentFit={snap.fit}
          nativeControls={false}
          fullscreenOptions={{ enable: false }}
          allowsPictureInPicture={false}
          allowsVideoFrameAnalysis={false}
          onFirstFrameRender={onFirstFrame}
          {...SURFACE}
        />
      </View>
      {video && covered && shown ? <ReelPosterImage poster={shown} image={image} onError={onPosterError} /> : null}
    </View>
  );
}
