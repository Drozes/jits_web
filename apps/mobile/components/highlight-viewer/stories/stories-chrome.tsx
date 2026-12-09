import * as React from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withTiming, type DerivedValue, type SharedValue } from "react-native-reanimated";
import { CHROME_FADE_MS } from "@/lib/motion/stories-motion";

/**
 * The chrome's opacity (spec 8.2: everything drawn over the video except the
 * video, poster and scrims). The stories viewer owns the value (a
 * hold or the shell's `chromeHidden` fade it to 0 on the UI thread) and every page's overlays read it
 * through `ChromeFade`; outside the viewer there is no value and the
 * chrome is simply drawn.
 */
export const StoriesChromeContext = React.createContext<SharedValue<number> | DerivedValue<number> | null>(null);

export function ChromeFade({ style, children, testID }: { style?: StyleProp<ViewStyle>; children: React.ReactNode; testID?: string }) {
  const chrome = React.useContext(StoriesChromeContext);
  const fade = useAnimatedStyle(() => ({ opacity: chrome ? chrome.value : 1 }), [chrome]);
  return (
    <Animated.View testID={testID} pointerEvents="box-none" style={[style, fade]}>
      {children}
    </Animated.View>
  );
}

/**
 * The chrome's opacity: the hold's share (`holdChrome`, faded by the hold
 * gesture) times the shell's (`chromeHidden`: hidden for the whole zoom open
 * and from the dismiss commit or close start, spec 8.4), each fading over
 * CHROME_FADE_MS, at once under Reduce Motion. On the UI thread.
 */
export function useStoriesChrome(holdChrome: SharedValue<number>, chromeHidden: boolean, reduceMotion: boolean): DerivedValue<number> {
  const shell = useSharedValue(chromeHidden ? 0 : 1);
  React.useEffect(() => {
    const to = chromeHidden ? 0 : 1;
    shell.value = reduceMotion ? to : withTiming(to, { duration: CHROME_FADE_MS });
  }, [chromeHidden, reduceMotion, shell]);
  return useDerivedValue(() => holdChrome.value * shell.value);
}
