import * as React from "react";
import { StyleSheet } from "react-native";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";

/**
 * The cube's turn `q` (0 at rest), for the faces' video layers. Null outside
 * the stories viewer.
 */
export const CubeTurnContext = React.createContext<SharedValue<number> | null>(null);

/**
 * Whether a video layer may be drawn at turn `q`: only while the cube is at
 * rest (jits-19w7.3). While a face is under the cube's 3D transform iOS drew
 * the whole face black (video, poster and chrome) for as long as a video
 * layer was in it, so during a turn every face shows its poster instead.
 */
export function videoVisibleAt(q: number, show: boolean): boolean {
  "worklet";
  return show && q === 0;
}

/**
 * A video layer that is drawn only when `show` and the cube is at rest
 * (`videoVisibleAt`), switched on the UI thread in the frame the turn
 * starts and ends. Stays mounted (opacity only), so the native view lives on.
 */
export function TurnHiddenVideo({ show, children }: { show: boolean; children: React.ReactNode }) {
  const turn = React.useContext(CubeTurnContext);
  const style = useAnimatedStyle(() => ({ opacity: videoVisibleAt(turn ? turn.value : 0, show) ? 1 : 0 }), [show, turn]);
  return (
    <Animated.View testID="highlight-video-layer" pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      {children}
    </Animated.View>
  );
}
