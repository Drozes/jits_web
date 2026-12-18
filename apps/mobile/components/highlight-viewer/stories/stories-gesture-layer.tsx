import * as React from "react";
import { StyleSheet, View } from "react-native";
import { GestureDetector, type ComposedGesture, type GestureType } from "react-native-gesture-handler";
import { storiesActions, storiesCommand, storiesLabel } from "./stories-a11y";
import type { StoriesViewerModel } from "./use-stories-viewer";

/**
 * The full-screen layer BEHIND the cube faces that takes the stories
 * gestures (tap zones, hold, cube pan, the shell's dismiss): every face
 * passes touches it does not need through to it. It is also the screen
 * reader's one adjustable element (spec 8.7): C-V11 as its label, swipe up
 * / down (increment / decrement) for next / previous, the custom actions
 * C-V12 to C-V14 and Close, the magic tap and the escape.
 */
export function StoriesGestureLayer({ gesture, m }: { gesture: ComposedGesture | GestureType; m: StoriesViewerModel }) {
  const { next, prev, togglePause, close } = m;
  const onAction = React.useCallback(
    (e: Parameters<typeof storiesCommand>[0]) => {
      const cmd = storiesCommand(e);
      if (cmd === "next") next("tap");
      else if (cmd === "previous") prev("tap");
      else if (cmd === "toggle") togglePause();
      else if (cmd === "close") close("accessibility");
    },
    [next, prev, togglePause, close],
  );
  const item = m.single ? (m.singleInfo?.item ?? null) : (m.items[m.active] ?? null);
  return (
    <GestureDetector gesture={gesture}>
      <View
        testID="stories-gesture-layer"
        style={StyleSheet.absoluteFill}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={storiesLabel(m.active, m.count, m.more, item, m.singleInfo?.durationS ?? null)}
        accessibilityActions={storiesActions(m.userPaused || m.ended)}
        onAccessibilityAction={onAction}
        onAccessibilityEscape={() => close("accessibility")}
        onMagicTap={togglePause}
      />
    </GestureDetector>
  );
}
