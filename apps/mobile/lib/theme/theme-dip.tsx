/**
 * The theme switch dip (specs/signup-gk 8.4, GKT-04; DESIGN.md Motion
 * registry row "Theme switch", Reactive).
 *
 * A change of theme fades a full-screen veil in the OLD theme's `void` to
 * opaque over `duration.instant` (100 ms), swaps the scheme while the screen
 * is covered, then fades the veil, now in the NEW theme's `void`, out over
 * `duration.instant`. On the UI thread (Reanimated). Under Reduce Motion the
 * swap is an instant cut (the caller's haptic still plays). A change that
 * resolves to the scheme already on screen (Auto to Light or Dark when the
 * phone already shows that appearance) is a plain swap with no dip.
 * Choosing Auto from Light or Dark always dips: with an override on, the
 * phone's own appearance cannot be read, so the change may be visible. It
 * never runs on mount or when the phone itself changes appearance under
 * Auto (iOS cuts; we follow).
 *
 * The OTA fallback for the 240 ms true crossfade, which needs a snapshot
 * module and so a TestFlight build (deferred bead).
 */
import * as React from "react";
import { StyleSheet } from "react-native";
import Animated, {
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { duration, easing } from "../motion/tokens";
import { useReduceMotion } from "../motion/use-reduce-motion";
import { darkTokens, lightTokens } from "../tokens";
import { ThemeChangeContext } from "./theme-change-context";
import {
  applyColorScheme,
  canPredictScheme,
  getThemePreference,
  notePhoneScheme,
  predictScheme,
  storeThemePreference,
  type ColorScheme,
  type ThemePreference,
} from "./theme-preference";
import { useResolvedColorScheme } from "./use-theme";

type Phase = "idle" | "in" | "swapping" | "out";

const voidOf = (s: ColorScheme) => (s === "dark" ? darkTokens.bgPrimary : lightTokens.bgPrimary);
const timing = { duration: duration.instant, easing: easing.linear };
/**
 * Not a motion duration (no animation runs for it): the longest the veil
 * stays covered after the swap waiting for the new theme to render. The
 * fade out normally starts as soon as the new scheme renders; this only
 * lifts the veil when nothing re-renders (the scheme did not change after
 * all). Long enough for a slow Android re-render, so a late swap is never
 * uncovered in the old theme.
 */
export const THEME_DIP_SWAP_TIMEOUT_MS = 300;

export function ThemeDip({ children }: { children: React.ReactNode }) {
  const scheme = useResolvedColorScheme();
  const reduceMotion = useReduceMotion();
  const opacity = useSharedValue(0);
  const [veil, setVeil] = React.useState<ColorScheme>(scheme);
  const phase = React.useRef<Phase>("idle");
  const fallback = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const live = React.useRef({ scheme, reduceMotion });
  live.current = { scheme, reduceMotion };

  const idle = React.useCallback(() => {
    phase.current = "idle";
  }, []);

  const fadeOut = React.useCallback(() => {
    if (fallback.current) clearTimeout(fallback.current);
    fallback.current = null;
    phase.current = "out";
    opacity.value = withTiming(0, timing, (finished) => {
      if (finished) runOnJS(idle)();
    });
  }, [opacity, idle]);

  // Covered: apply the latest choice (a second tap during the fade in wins).
  const swap = React.useCallback(() => {
    const pref = getThemePreference();
    phase.current = "swapping";
    // Decide before applying. Lifting a Light or Dark override is async on a
    // device (iOS main queue, Android runOnUiThread) and the OS keeps
    // reporting the old override until the appearance event, so Auto from an
    // override cannot be predicted here, not even after applying.
    const predictable = canPredictScheme(pref);
    applyColorScheme(pref);
    // Unpredictable: the veil keeps the old theme's void and the scheme effect
    // below sets the new one once the new theme renders.
    if (predictable) setVeil(predictScheme(pref));
    // The scheme effect below starts the fade out once the new theme has
    // rendered. If the scheme did not change after all (the phone changed
    // under an override), nothing re-renders: lift the veil anyway.
    fallback.current = setTimeout(() => {
      if (phase.current === "swapping") fadeOut();
    }, THEME_DIP_SWAP_TIMEOUT_MS);
  }, [fadeOut]);

  React.useEffect(() => {
    if (phase.current === "swapping") {
      // The veil lifts in the theme that actually rendered (the swap's guess
      // can be wrong when the phone changed under an override).
      setVeil(scheme);
      fadeOut();
    }
    if (phase.current === "idle") setVeil(scheme);
    if (phase.current !== "in" && getThemePreference() === "system") notePhoneScheme(scheme);
  }, [scheme, fadeOut]);

  React.useEffect(
    () => () => {
      cancelAnimation(opacity);
      if (fallback.current) clearTimeout(fallback.current);
    },
    [opacity],
  );

  const change = React.useCallback(
    (pref: ThemePreference) => {
      const write = storeThemePreference(pref);
      if (phase.current === "in") return write;
      const from = live.current.scheme;
      const unchanged = canPredictScheme(pref) && predictScheme(pref) === from;
      if (phase.current !== "idle" || live.current.reduceMotion || unchanged) {
        applyColorScheme(pref);
        return write;
      }
      phase.current = "in";
      setVeil(from);
      opacity.value = withTiming(1, timing, (finished) => {
        if (finished) runOnJS(swap)();
      });
      return write;
    },
    [opacity, swap],
  );

  const veilStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <ThemeChangeContext.Provider value={change}>
      {children}
      <Animated.View
        testID="theme-dip-veil"
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[StyleSheet.absoluteFill, { backgroundColor: voidOf(veil) }, veilStyle]}
      />
    </ThemeChangeContext.Provider>
  );
}
