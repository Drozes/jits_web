import * as React from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChromeFade } from "./stories/stories-chrome";

interface ReelOverlayProps {
  meta: React.ReactNode;
  rail: React.ReactNode;
  /** The full-width arrival share bar, under the meta and rail. */
  bar?: React.ReactNode;
}

/**
 * The bottom of a full-bleed reel page, on the bottom scrim (spec 8.2): the
 * meta bottom-left with the right rail beside it (12 pt from the edge),
 * above the home indicator safe area. Part of the chrome: it fades with a
 * hold (`ChromeFade`). Every wrapper passes touches through (`box-none`):
 * only the controls take taps, anything else reaches the stories viewer's
 * tap zones. The progress now lives in the segmented bars at the top.
 */
export function ReelOverlay({ meta, rail, bar }: ReelOverlayProps) {
  const insets = useSafeAreaInsets();
  return (
    <ChromeFade testID="reel-overlay" style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingBottom: insets.bottom + 8 }}>
      <View pointerEvents="box-none" className="flex-row items-end gap-3 pb-3" style={{ paddingLeft: 16, paddingRight: 12 }}>
        <View pointerEvents="box-none" className="flex-1">{meta}</View>
        {rail}
      </View>
      {bar ? <View pointerEvents="box-none" style={{ paddingHorizontal: 16, paddingBottom: 12 }}>{bar}</View> : null}
    </ChromeFade>
  );
}
