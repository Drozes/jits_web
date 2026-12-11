import * as React from "react";
import { StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { darkTokens } from "@/lib/tokens";
import { StoriesViewer } from "../stories/stories-viewer";
import type { StoriesViewerMode } from "../stories/stories-viewer-types";
import { useViewerShell } from "./use-viewer-shell";

/**
 * The stories viewer's shell (specs/matches-tab 8.1, 8.4; jits-19w7.2): the
 * void backdrop over the opening surface (the route is a transparent
 * modal), and the card that zooms out of the tapped tile, follows a
 * swipe-down and flies back into the row. The card clips a full-window page
 * that always covers it; the viewer (`StoriesViewer`, slice 1) draws inside
 * and reports landings, watched reels, sheets and close requests back.
 */
export function ViewerShell({ mode }: { mode: StoriesViewerMode }) {
  const shell = useViewerShell(mode);
  const { width, height } = shell;
  return (
    <View testID="viewer-shell" style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.View
        testID="viewer-shell-backdrop"
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: darkTokens.bgPrimary }, shell.backdropStyle]}
      />
      <Animated.View testID="viewer-shell-card" style={[styles.card, { width, height }, shell.cardStyle]}>
        <Animated.View style={[{ width, height }, shell.pageStyle]}>
          <StoriesViewer mode={mode} {...shell.viewerProps} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { position: "absolute", left: 0, top: 0, overflow: "hidden" },
});
