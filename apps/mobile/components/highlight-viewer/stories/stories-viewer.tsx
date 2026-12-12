import * as React from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { StatusBar } from "expo-status-bar";
import { ON_MEDIA } from "@/lib/theme/palette";
import { ForceDarkTheme } from "@/lib/theme/force-dark-theme";
import { useReduceMotion } from "@/lib/motion/use-reduce-motion";
import { useStoriesViewer } from "./use-stories-viewer";
import { useStoriesGestures } from "./use-stories-gestures";
import { StoriesChromeContext, useStoriesChrome } from "./stories-chrome";
import { StoriesGestureLayer } from "./stories-gesture-layer";
import { StoriesCubeFace } from "./stories-cube";
import { StoriesFace } from "./stories-face";
import type { StoriesViewerProps } from "./stories-viewer-types";
import { REEL_POOL_SIZE } from "@/lib/highlight/reel-pager-math";

/**
 * The reel each face shows, by face (jits-19w7.3 C2). There is one face per
 * pooled player, mounted for the viewer's whole life (so each VideoView is
 * created once, never per landing): face k shows the mounted reel whose
 * index is k mod 3 (the pool's slot for it) and is parked (null) when no
 * reel near the current one maps to it. The current reel and its neighbours
 * are the mounted reels (the cube needs them mid-turn; the pool keeps them
 * loaded). Single-reel mode has one face.
 */
export function faceIndices(active: number, count: number, single: boolean): (number | null)[] {
  if (single) return [0];
  const out: (number | null)[] = Array.from({ length: REEL_POOL_SIZE }, () => null);
  for (let i = Math.max(0, active - 1); i <= Math.min(count - 1, active + 1); i++) out[i % REEL_POOL_SIZE] = i;
  return out;
}

/**
 * The flat stories viewer (specs/matches-tab section 8, jits-19w7.1): one
 * reel per face of a horizontal cube, segmented bars on top, tap zones,
 * press and hold, auto-advance and the end-of-list rule. Standalone given
 * `StoriesViewerProps`: the shell (slice 2) owns the route, the zoom open
 * and close, the swipe-down dismiss (passed in as `dismissGesture`, raced
 * against the cube) and marking reels seen (`onReelWatched`). Without a
 * `dismissGesture` it simply has no swipe-down.
 *
 * Layout comes from `useWindowDimensions` on the first render (no wait for
 * `onLayout`, so the first frame is the poster). The gesture layer sits
 * BEHIND the faces: everything on a face that is not a control passes
 * touches through (`box-none` / `none`), so taps on the rail, mute or close
 * reach those buttons and never also count as a tap zone. A paused reel
 * (the Play / Pause button or the OS) shows a centred play glyph, except
 * during a hold, and a tap on it plays it (jits-19w7.5 round 6). The same layer
 * is the screen reader's one adjustable element (8.7).
 */
export function StoriesViewer(props: StoriesViewerProps) {
  const { width } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const m = useStoriesViewer(props);
  const { active, count, single } = m;

  const gestures = useStoriesGestures({
    width,
    enabled: !props.suspended && !m.sheetOpen,
    cube: !single,
    hasPrev: !single && active > 0,
    hasNext: !single && active + 1 < count,
    active,
    reduceMotion,
    screenReader: m.screenReader,
    dismissGesture: props.dismissGesture,
    onTap: m.tap,
    onHoldChange: m.setHeld,
    onDragChange: m.setDragging,
    onCommit: m.commit,
    onEdgeNext: () => m.next("swipe"),
  });

  const chrome = useStoriesChrome(gestures.holdChrome, props.chromeHidden, reduceMotion);

  const mClose = m.close;
  const close = React.useCallback(() => mClose("button"), [mClose]);

  return (
    <ForceDarkTheme style={{ backgroundColor: ON_MEDIA.black }}>
      <StatusBar style="light" />
      <StoriesChromeContext.Provider value={chrome}>
        <View testID="highlight-viewer" style={styles.fill}>
          <StoriesGestureLayer gesture={gestures.gesture} m={m} />
          {/* The 3D faces must never be direct children of the viewer container: iOS then clips
              everything behind that container's z = 0 plane, and mid-turn both faces are
              behind it, so the whole screen went black (jits-19w7.3). collapsable={false}
              keeps Fabric from flattening this wrapper away. Touches pass through to the
              gesture layer (box-none). */}
          <View testID="stories-faces" collapsable={false} style={StyleSheet.absoluteFill} pointerEvents="box-none">
            {faceIndices(active, count, single).map((i, k) => {
              const item = single || i === null ? null : (m.items[i] ?? null);
              return (
                // Keyed by the face's pooled player, never by the reel: a landing re-binds a face, it never remounts one.
                <StoriesCubeFace key={`face-${k}`} index={i} slot={k} activeIndex={gestures.activeIndex} q={gestures.q} width={width} reduceMotion={reduceMotion} interactive={i === active}>
                  <StoriesFace
                    index={i}
                    slot={k}
                    count={count}
                    item={item}
                    singleId={m.singleId}
                    arrivalShare={m.arrivalShare}
                    source={m.source}
                    current={i === active}
                    swiped={i !== null && m.wasSwiped(i)}
                    method={i === null ? "open" : m.methodOf(i)}
                    pool={m.pool}
                    width={width}
                    unplayable={single || i === null ? null : (m.unplayable[i] ?? null)}
                    firstOpen={m.firstOpen}
                    onModalChange={m.onModalChange}
                    onVersion={m.onVersion}
                    onUnplayable={m.onUnplayable}
                    onClose={close}
                    paused={i === active && (m.userPaused || m.ended)}
                    pausedGlyph={i === active && m.userPaused && !m.held}
                    onTogglePause={m.togglePlayback}
                    onPlayable={m.onPlayable}
                  />
                </StoriesCubeFace>
              );
            })}
          </View>
        </View>
      </StoriesChromeContext.Provider>
    </ForceDarkTheme>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
