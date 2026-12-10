import * as React from "react";
import { Gesture, type PanGesture } from "react-native-gesture-handler";
import { runOnJS, useSharedValue, type SharedValue } from "react-native-reanimated";
import { dismissAxis, dismissPose, shouldCommitDismiss } from "@/lib/highlight/viewer-transition-math";
import { guardReels } from "@/lib/highlight/reel-guard";
import type { CardValues } from "./use-zoom-transition";

export interface DismissGestureOptions {
  /** False while a sheet or alert is open, or while the shell opens or closes (S20, S26). */
  enabled: boolean;
  reduceMotion: boolean;
  width: number;
  height: number;
  card: CardValues;
  /** True once the shell has started a close: the pan fails, and ignores any event still in flight. */
  closing: SharedValue<boolean>;
  /** The drag took over (playback and the timer pause). */
  onDragStart: () => void;
  /** Released past the commit rule: run the close. */
  onCommit: () => void;
  /** Released short of it: spring back and resume. */
  onCancel: () => void;
}

/**
 * The swipe-down dismiss pan (specs/matches-tab 8.4, S27, S28), handed to
 * the viewer as `dismissGesture` so it races the cube pan and wins over tap
 * and hold. It activates by hand once the touch has moved 8 pt: downward
 * vertical movement wins it, anything else (horizontal, upward) fails it,
 * so the cube keeps horizontal drags and an upward drag does nothing. Every
 * update runs on the UI thread and sets no React state.
 */
export function useDismissGesture({ enabled, reduceMotion, width, height, card, closing, onDragStart, onCommit, onCancel }: DismissGestureOptions): PanGesture {
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const latest = React.useRef({ onDragStart, onCommit, onCancel });
  latest.current = { onDragStart, onCommit, onCancel };
  // Stable JS-side trampolines, so the gesture is rebuilt only when its config
  // changes; guarded, since a throw from `runOnJS` is fatal (jits-19w7.3 C4).
  const [{ dragStart, commit, cancel }] = React.useState(() => ({
    dragStart: guardReels("dismiss.drag_start", () => latest.current.onDragStart()),
    commit: guardReels("dismiss.commit", () => latest.current.onCommit()),
    cancel: guardReels("dismiss.cancel", () => latest.current.onCancel()),
  }));

  return React.useMemo(() => {
    const { x, y, w, h, radius, backdrop } = card;
    return Gesture.Pan()
      .enabled(enabled)
      .manualActivation(true)
      .onTouchesDown((e) => {
        const t = e.allTouches[0];
        if (!t) return;
        startX.value = t.absoluteX;
        startY.value = t.absoluteY;
      })
      .onTouchesMove((e, manager) => {
        if (closing.value) {
          manager.fail();
          return;
        }
        const t = e.allTouches[0];
        if (!t) return;
        const axis = dismissAxis(t.absoluteX - startX.value, t.absoluteY - startY.value);
        if (axis === "down") manager.activate();
        else if (axis === "fail") manager.fail();
      })
      .onStart(() => {
        if (closing.value) return;
        runOnJS(dragStart)();
      })
      .onUpdate((e) => {
        if (closing.value) return;
        const pose = dismissPose(e.translationX, e.translationY, width, height, reduceMotion);
        x.value = pose.frame.x;
        y.value = pose.frame.y;
        w.value = pose.frame.width;
        h.value = pose.frame.height;
        radius.value = pose.radius;
        backdrop.value = pose.backdrop;
      })
      .onEnd((e, success) => {
        if (closing.value) return;
        // RNGH also ends a CANCELLED pan here (success false): never commit on
        // one; spring back so the card is not left mid-drag.
        if (success && shouldCommitDismiss(e.translationY, e.velocityY)) runOnJS(commit)();
        else runOnJS(cancel)();
      });
    // `card` holds stable shared values; listing its fields would only re-list the same refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, reduceMotion, width, height, dragStart, commit, cancel, startX, startY, closing]);
}
