import * as React from "react";
import { StyleSheet } from "react-native";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { darkTokens } from "@/lib/tokens";
import { CUBE_PERSPECTIVE, cubeFace } from "@/lib/highlight/stories-math";

/**
 * One face's place in the cube (spec 8.3), computed on the UI thread from
 * the turn `q` and the current index (`activeIndex`, a shared value so a
 * committed turn hands over to the next face in the same frame, before
 * React renders). The current face turns about its trailing edge, the
 * neighbour in the drag's direction turns in about its leading edge
 * (perspective 1100), each under a `void` dimming layer of up to 60%;
 * every other face is hidden off to its side. Under Reduce Motion the two
 * faces cross-fade by |q| instead. No React state is set per frame.
 */
export function StoriesCubeFace(props: {
  /** The reel on this face; null parks it (transparent, off to the side, still mounted). */
  index: number | null;
  /** The face's pooled player (names a parked face). */
  slot: number;
  activeIndex: SharedValue<number>;
  q: SharedValue<number>;
  width: number;
  reduceMotion: boolean;
  /** Only the current face takes touches (its controls); a turning or hidden face takes none. */
  interactive: boolean;
  children: React.ReactNode;
}) {
  const { index, activeIndex, q, width, reduceMotion } = props;
  const face = useAnimatedStyle(() => {
    if (index === null) return { opacity: 0, transform: [{ perspective: CUBE_PERSPECTIVE }, { translateX: 2 * width }, { translateX: 0 }, { rotateY: "0deg" }, { translateX: 0 }] };
    const f = cubeFace(index - activeIndex.value, q.value, width, reduceMotion);
    return {
      opacity: f.opacity,
      transform: [
        { perspective: CUBE_PERSPECTIVE },
        { translateX: f.translateX },
        { translateX: f.pivotX },
        { rotateY: `${f.rotateY}deg` },
        { translateX: -f.pivotX },
      ],
    };
  }, [index, width, reduceMotion]);
  const dim = useAnimatedStyle(() => ({ opacity: index === null ? 0 : cubeFace(index - activeIndex.value, q.value, width, reduceMotion).dim }), [index, width, reduceMotion]);
  return (
    <Animated.View
      testID={index === null ? `stories-cube-face-parked-${props.slot}` : `stories-cube-face-${index}`}
      pointerEvents={props.interactive ? "box-none" : "none"}
      // An off-screen face is invisible to a screen reader too.
      accessibilityElementsHidden={!props.interactive}
      importantForAccessibility={props.interactive ? "auto" : "no-hide-descendants"}
      style={[StyleSheet.absoluteFill, { backfaceVisibility: "hidden" }, face]}
    >
      {props.children}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: darkTokens.bgPrimary }, dim]} />
    </Animated.View>
  );
}
