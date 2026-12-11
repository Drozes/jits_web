import * as React from "react";
import { Gesture, type ComposedGesture, type GestureType, type PanGesture } from "react-native-gesture-handler";
import { runOnJS, useSharedValue, withSpring, withTiming, type SharedValue } from "react-native-reanimated";
import {
  cubeDragProgress,
  cubeDragTravel,
  finiteOr,
  springBackVelocity,
  cubeRelease,
  STORIES_AXIS_LOCK_PT,
  STORIES_HOLD_MS,
  STORIES_TAP_MAX_MS,
  tapZone,
  type TapZone,
} from "@/lib/highlight/stories-math";
import { CHROME_FADE_MS, CUBE_COMMIT_SPRING, CUBE_SPRING_BACK, REDUCED_MOTION_FADE_MS } from "@/lib/motion/stories-motion";
import { guardReels } from "@/lib/highlight/reel-guard";

export interface StoriesGestureInput {
  width: number;
  /** False while a sheet is open or the shell is opening, closing or dismissing. */
  enabled: boolean;
  /** Single-reel mode: no cube (tap and hold only). */
  cube: boolean;
  hasPrev: boolean;
  hasNext: boolean;
  /** The current index (the cube's shared copy follows it). */
  active: number;
  reduceMotion: boolean;
  /** With a screen reader there is no hold (spec 8.7). */
  screenReader: boolean;
  /** The shell's swipe-down pan: it races the cube pan and wins over tap and hold. */
  dismissGesture?: PanGesture;
  onTap: (zone: TapZone) => void;
  onHoldChange: (held: boolean) => void;
  onDragChange: (dragging: boolean) => void;
  /** A cube turn committed to reel `target` (the cube already shows it); false when the landing is refused. */
  onCommit: (target: number) => boolean;
  /** A committed drag toward next with no next reel loaded (the end-of-list rule). */
  onEdgeNext: () => void;
}

export interface StoriesGestures {
  gesture: ComposedGesture | GestureType;
  /** The cube's turn, -1..1 (q > 0 toward next). */
  q: SharedValue<number>;
  /** The current index on the UI thread. */
  activeIndex: SharedValue<number>;
  /** The hold's share of the chrome opacity (1 shown, 0 held). */
  holdChrome: SharedValue<number>;
}

/**
 * The stories viewer's gestures (specs/matches-tab 8.3), react-native-
 * gesture-handler 2.28 with Reanimated 4.1 worklets:
 *
 * - tap: released within 220 ms and under 8 pt: the left third goes back,
 *   the rest forward (JS thread, once per tap);
 * - hold: still for 220 ms pauses and fades the chrome out over 150 ms;
 *   release fades it back over 150 ms; a hold that moves 8 pt is cancelled,
 *   restores the chrome at once and the movement becomes the drag; a
 *   released hold never counts as a tap (the tap's 220 ms limit);
 * - cube pan: locks horizontally after 8 pt (fails on 8 pt of vertical
 *   movement first), turns the cube with the finger on the UI thread
 *   (rubber band toward a side with no face: previous on the first reel,
 *   next on the last loaded reel, jits-19w7.3 B1) and on release commits
 *   past 25% of the finger's travel or a 450 pt/s flick (spring, release
 *   velocity carried) or springs back. Toward next with no next reel it
 *   springs back and the end-of-list rule decides (wait or close). An
 *   upward drag does nothing; a downward one is the shell's dismiss, raced
 *   against the cube.
 *
 * A committed turn keeps the cube `busy` (every new drag is ignored, from
 * its start) until React has landed on the target and synced the shared
 * index, edges and `busy` in a layout effect, so a second flick never acts
 * on stale state and the old face never shows for a frame. A refused
 * landing puts the current face back.
 */
export function useStoriesGestures(input: StoriesGestureInput): StoriesGestures {
  const { width, enabled, cube, reduceMotion, screenReader, dismissGesture } = input;
  const q = useSharedValue(0);
  const activeIndex = useSharedValue(input.active);
  const holdChrome = useSharedValue(1);
  const hasPrev = useSharedValue(input.hasPrev);
  const hasNext = useSharedValue(input.hasNext);
  /** A committed turn or a spring back is running, or a landing is not acknowledged yet: new drags wait. */
  const busy = useSharedValue(false);
  /** This pan began while the cube was free (a pan that began busy is ignored to its end). */
  const started = useSharedValue(false);

  React.useLayoutEffect(() => {
    hasPrev.value = input.hasPrev;
    hasNext.value = input.hasNext;
  }, [input.hasPrev, input.hasNext, hasPrev, hasNext]);
  React.useLayoutEffect(() => {
    // The landing is acknowledged: the cube is free again.
    activeIndex.value = input.active;
    if (busy.value && q.value !== 0) {
      // A landing from elsewhere (an accessibility action) cut a running turn
      // short: its spring will never finish, so the drag ends here.
      cbRef.current.onDragChange(false);
    }
    q.value = 0;
    busy.value = false;
  }, [input.active, activeIndex, q, busy]);

  // Callbacks change identity freely; the gestures call the latest through a ref.
  // Each runs outside React's error boundary (a gesture callback): a throw is
  // reported under `reels.guard` and the viewer carries on (jits-19w7.3 C4).
  const cbRef = React.useRef(input);
  cbRef.current = input;
  const [js] = React.useState(() => ({
    tap: guardReels("gesture.tap", (zone: TapZone) => cbRef.current.onTap(zone)),
    hold: guardReels("gesture.hold", (held: boolean) => cbRef.current.onHoldChange(held)),
    drag: guardReels("gesture.drag", (dragging: boolean) => cbRef.current.onDragChange(dragging)),
    commit: guardReels("gesture.commit", (target: number) => {
      let landed = false;
      try {
        landed = cbRef.current.onCommit(target);
      } finally {
        if (!landed) {
          // Refused (or the landing threw): back to the current face, free again.
          activeIndex.value = cbRef.current.active;
          q.value = 0;
          busy.value = false;
        }
      }
    }),
    edgeNext: guardReels("gesture.edge_next", () => cbRef.current.onEdgeNext()),
  }));

  const gesture = React.useMemo(() => {
    const tap = Gesture.Tap()
      .withTestId("stories-tap")
      .runOnJS(true)
      .enabled(enabled)
      .maxDuration(STORIES_TAP_MAX_MS)
      .maxDistance(STORIES_AXIS_LOCK_PT)
      .onEnd((e, success) => {
        if (success) js.tap(tapZone(e.x, width));
      });

    const hold = Gesture.LongPress()
      .withTestId("stories-hold")
      .runOnJS(true)
      .enabled(enabled && !screenReader)
      .minDuration(STORIES_HOLD_MS)
      .maxDistance(STORIES_AXIS_LOCK_PT)
      .onStart(() => {
        holdChrome.value = reduceMotion ? 0 : withTiming(0, { duration: CHROME_FADE_MS });
        js.hold(true);
      })
      .onEnd((_e, success) => {
        // A plain release fades back; a hold that turned into a drag restores at once.
        holdChrome.value = success && !reduceMotion ? withTiming(1, { duration: CHROME_FADE_MS }) : 1;
        js.hold(false);
      });

    const pan = Gesture.Pan()
      .withTestId("stories-pan")
      .enabled(enabled && cube)
      .activeOffsetX([-STORIES_AXIS_LOCK_PT, STORIES_AXIS_LOCK_PT])
      .failOffsetY([-STORIES_AXIS_LOCK_PT, STORIES_AXIS_LOCK_PT])
      .onStart(() => {
        started.value = !busy.value;
        if (started.value) runOnJS(js.drag)(true);
      })
      .onUpdate((e) => {
        if (!started.value) return;
        q.value = cubeDragProgress(e.translationX, width, hasPrev.value, hasNext.value);
      })
      .onEnd((e) => {
        if (!started.value) return;
        started.value = false;
        // Judged on the finger's travel: an edge's damped turn never reaches 25% by itself.
        const dir = cubeRelease(cubeDragTravel(e.translationX, width), e.velocityX);
        const has = dir > 0 ? hasNext.value : dir < 0 ? hasPrev.value : false;
        busy.value = true;
        const velocity = width > 0 ? finiteOr(-e.velocityX / width, 0) : 0;
        if (dir !== 0 && has) {
          const target = activeIndex.value + dir;
          const done = (finished?: boolean) => {
            "worklet";
            if (!finished) return;
            // The incoming face is the current one now; `busy` stays until React lands on it.
            activeIndex.value = target;
            q.value = 0;
            runOnJS(js.commit)(target);
          };
          q.value = reduceMotion ? withTiming(dir, { duration: REDUCED_MOTION_FADE_MS }, done) : withSpring(dir, { ...CUBE_COMMIT_SPRING, velocity }, done);
          return;
        }
        q.value = withSpring(0, { ...CUBE_SPRING_BACK, velocity: springBackVelocity(q.value, velocity, hasPrev.value, hasNext.value) }, () => {
          busy.value = false;
          runOnJS(js.drag)(false);
          // Toward next at the end of the loaded lane: the end-of-list rule decides (close or hold).
          if (dir > 0 && !has) runOnJS(js.edgeNext)();
        });
      });

    const drags = dismissGesture ? Gesture.Race(dismissGesture, pan) : pan;
    return Gesture.Simultaneous(tap, hold, drags);
  }, [enabled, cube, width, reduceMotion, screenReader, dismissGesture, js, q, activeIndex, holdChrome, hasPrev, hasNext, busy, started]);

  return { gesture, q, activeIndex, holdChrome };
}
