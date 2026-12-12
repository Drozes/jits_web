import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Play } from "lucide-react-native";
import { ON_MEDIA } from "@/lib/theme/palette";
import { VIEWER_COPY } from "../viewer-copy";
import { ChromeFade } from "./stories-chrome";

/** The paused glyph's ground, pt (the 64 pt paused glyph of the first reel viewer, now on a badge). */
export const STORIES_PAUSED_GLYPH_PT = 64;

/**
 * The centred play glyph over a paused reel (jits-19w7.5 round 6): shown
 * while the visible reel is paused by the athlete (the Play / Pause button,
 * the accessibility action) or by the OS (headphones out, an interruption),
 * never during a hold (the hold hides the chrome and is its own pause).
 * Static, no motion. Part of the chrome (it leaves with the shell's zoom and
 * dismiss). Display only: touches pass through to the tap zones (a tap
 * resumes), and it is hidden from a screen reader, which has the Play
 * button and the layer's Play action instead.
 */
export function StoriesPausedGlyph() {
  return (
    <ChromeFade style={StyleSheet.absoluteFill}>
      <View
        testID="stories-paused-glyph"
        pointerEvents="none"
        accessibilityLabel={VIEWER_COPY.play}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.center}
      >
        <View style={styles.ground}>
          <Play size={28} color={ON_MEDIA.text} fill={ON_MEDIA.text} style={{ marginLeft: 3 }} />
        </View>
      </View>
    </ChromeFade>
  );
}

const styles = StyleSheet.create({
  center: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  ground: {
    width: STORIES_PAUSED_GLYPH_PT,
    height: STORIES_PAUSED_GLYPH_PT,
    borderRadius: 4,
    backgroundColor: ON_MEDIA.badge,
    alignItems: "center",
    justifyContent: "center",
  },
});
