import * as React from "react";
import { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from "react-native-reanimated";
import { guardReels } from "@/lib/highlight/reel-guard";
import { cardTransform, FALLBACK_CLOSE_SCALE, scaleFrame, TILE_RADIUS, type Rect } from "@/lib/highlight/viewer-transition-math";
import {
  DISMISS_CANCEL_SPRING,
  FALLBACK_CLOSE_MS,
  FALLBACK_OPEN_MS,
  REDUCED_MOTION_FADE_MS,
  ZOOM_CLOSE_SPRING,
  ZOOM_OPEN_SPRING,
} from "@/lib/motion/viewer-transition-motion";

/** The card's animated state: its frame in window coordinates, corner radius, opacity, and the backdrop's opacity. */
export interface CardValues {
  x: SharedValue<number>;
  y: SharedValue<number>;
  w: SharedValue<number>;
  h: SharedValue<number>;
  radius: SharedValue<number>;
  opacity: SharedValue<number>;
  backdrop: SharedValue<number>;
}

export type CloseTransition = "zoom" | "fade";

/**
 * The stories viewer's zoom open, zoom close and fade fallbacks
 * (specs/matches-tab 8.4, 8.7; S26, S29, S30, S38), all on the UI thread.
 * The card's frame starts at the full window so the very first render is
 * already a valid pose; `open()` then moves it to the tile and springs it
 * out. Every completion callback runs once, on the JS thread.
 */
export function useZoomTransition(width: number, height: number, reduceMotion: boolean) {
  const card: CardValues = {
    x: useSharedValue(0),
    y: useSharedValue(0),
    w: useSharedValue(width),
    h: useSharedValue(height),
    radius: useSharedValue(0),
    // Hidden until `open()` places it (no flash of a full-screen card before the zoom).
    opacity: useSharedValue(0),
    backdrop: useSharedValue(0),
  };
  const { x, y, w, h, radius, opacity, backdrop } = card;

  const cardStyle = useAnimatedStyle(() => {
    const t = cardTransform({ x: x.value, y: y.value, width: w.value, height: h.value }, width, height, radius.value);
    return {
      opacity: opacity.value,
      borderRadius: t.borderRadius,
      transform: [{ translateX: t.translateX }, { translateY: t.translateY }, { scaleX: t.scaleX }, { scaleY: t.scaleY }],
    };
  });
  const pageStyle = useAnimatedStyle(() => {
    const t = cardTransform({ x: x.value, y: y.value, width: w.value, height: h.value }, width, height, 0);
    return { transform: [{ scaleX: t.innerScaleX }, { scaleY: t.innerScaleY }] };
  });
  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdrop.value }));

  const setFrame = React.useCallback(
    (f: Rect) => {
      x.value = f.x;
      y.value = f.y;
      w.value = f.width;
      h.value = f.height;
    },
    [x, y, w, h],
  );

  /** Zoom out of `origin` (a usable tile rect), or fade in without one or under Reduce Motion. */
  const open = React.useCallback(
    (origin: Rect | null, onDone: () => void) => {
      // Guarded: a throw from `runOnJS` is fatal (jits-19w7.3 C4).
      const done = guardReels("zoom.open", onDone);
      const finish = (finished?: boolean) => {
        "worklet";
        if (finished) runOnJS(done)();
      };
      if (origin && !reduceMotion) {
        setFrame(origin);
        radius.value = TILE_RADIUS;
        opacity.value = 1;
        backdrop.value = withSpring(1, ZOOM_OPEN_SPRING);
        radius.value = withSpring(0, ZOOM_OPEN_SPRING);
        y.value = withSpring(0, ZOOM_OPEN_SPRING);
        w.value = withSpring(width, ZOOM_OPEN_SPRING);
        x.value = withSpring(0, ZOOM_OPEN_SPRING);
        // Height always travels (a tile is never window-tall): it carries the completion.
        h.value = withSpring(height, ZOOM_OPEN_SPRING, finish);
        return;
      }
      setFrame({ x: 0, y: 0, width, height });
      radius.value = 0;
      const ms = reduceMotion ? REDUCED_MOTION_FADE_MS : FALLBACK_OPEN_MS;
      backdrop.value = withTiming(1, { duration: ms });
      opacity.value = withTiming(1, { duration: ms }, finish);
    },
    [reduceMotion, width, height, setFrame, x, y, w, h, radius, opacity, backdrop],
  );

  /** Fly from wherever the card is into `target`, or fade out (scaling to 0.92 without Reduce Motion). Returns the transition used. */
  const close = React.useCallback(
    (target: Rect | null, onDone: () => void): CloseTransition => {
      const done = guardReels("zoom.close", onDone);
      const finish = (finished?: boolean) => {
        "worklet";
        if (finished) runOnJS(done)();
      };
      if (target && !reduceMotion) {
        backdrop.value = withSpring(0, ZOOM_CLOSE_SPRING);
        radius.value = withSpring(TILE_RADIUS, ZOOM_CLOSE_SPRING);
        y.value = withSpring(target.y, ZOOM_CLOSE_SPRING);
        w.value = withSpring(target.width, ZOOM_CLOSE_SPRING);
        x.value = withSpring(target.x, ZOOM_CLOSE_SPRING);
        h.value = withSpring(target.height, ZOOM_CLOSE_SPRING, finish);
        return "zoom";
      }
      const ms = reduceMotion ? REDUCED_MOTION_FADE_MS : FALLBACK_CLOSE_MS;
      if (!reduceMotion) {
        const to = scaleFrame({ x: x.value, y: y.value, width: w.value, height: h.value }, FALLBACK_CLOSE_SCALE);
        x.value = withTiming(to.x, { duration: ms });
        y.value = withTiming(to.y, { duration: ms });
        w.value = withTiming(to.width, { duration: ms });
        h.value = withTiming(to.height, { duration: ms });
      }
      backdrop.value = withTiming(0, { duration: ms });
      opacity.value = withTiming(0, { duration: ms }, finish);
      return "fade";
    },
    [reduceMotion, x, y, w, h, radius, opacity, backdrop],
  );

  /** A cancelled swipe-down: back to full screen, backdrop and corners restored (S28). */
  const springBack = React.useCallback(
    (onDone: () => void) => {
      const done = guardReels("zoom.spring_back", onDone);
      const finish = (finished?: boolean) => {
        "worklet";
        if (finished) runOnJS(done)();
      };
      backdrop.value = withSpring(1, DISMISS_CANCEL_SPRING);
      radius.value = withSpring(0, DISMISS_CANCEL_SPRING);
      w.value = withSpring(width, DISMISS_CANCEL_SPRING);
      h.value = withSpring(height, DISMISS_CANCEL_SPRING);
      x.value = withSpring(0, DISMISS_CANCEL_SPRING);
      // A dismiss drag always moved down (it only starts downward): y carries the completion.
      y.value = withSpring(0, DISMISS_CANCEL_SPRING, finish);
    },
    [width, height, x, y, w, h, radius, backdrop],
  );

  return { card, cardStyle, pageStyle, backdropStyle, open, close, springBack };
}
