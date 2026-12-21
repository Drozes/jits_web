import * as React from "react";
import { View, type LayoutChangeEvent } from "react-native";
import { useWindowInsets } from "@/lib/layout/window-insets";
import { useKeyboardHeight } from "@/lib/layout/use-keyboard-height";

/** Padding under the bar's content while the keyboard is up (board: 10.5pt). */
export const PINNED_BAR_KEYBOARD_GAP = 10.5;
/** Floor under the bar's content on a device with no home indicator. */
export const PINNED_BAR_MIN_BOTTOM = 14;

export interface PinnedCtaBarProps {
  children: React.ReactNode;
  /**
   * Floor for the space under the content while the keyboard is down; the
   * bottom safe-area inset wins when larger (board: 34pt on form steps, 24pt
   * on Welcome / You're in). Default 14.
   */
  bottomPadding?: number;
  /** The bar's height, for a screen that wants to scroll a field into view. */
  onHeightChange?: (height: number) => void;
  testID?: string;
}

/**
 * Bottom CTA bar (G·K kit, mobile only): `panel` fill, a 1pt `hairline` top
 * edge, 14pt top / 16pt side padding, children stacked 10.5pt apart. Render
 * it as the LAST child of a flex-1 column, after a flex-1 ScrollView: it
 * takes its own room, so it never covers a field. The column must reach the
 * window's bottom edge (no bottom safe-area padding of its own): the bar
 * pads the home indicator itself. It rides above the
 * software keyboard on iOS and on Android (edge-to-edge, so the window is
 * not resized), lifted by the keyboard's top to the screen's physical
 * bottom (`useKeyboardHeight`), so it adds no safe-area padding while the
 * keyboard is up; otherwise it clears the home indicator.
 */
export function PinnedCtaBar({ children, bottomPadding, onHeightChange, testID }: PinnedCtaBarProps) {
  const insets = useWindowInsets();
  const keyboard = useKeyboardHeight();
  const restBottom = Math.max(insets.bottom, bottomPadding ?? PINNED_BAR_MIN_BOTTOM);
  const handleLayout = onHeightChange
    ? (e: LayoutChangeEvent) => onHeightChange(e.nativeEvent.layout.height)
    : undefined;
  return (
    <View
      testID={testID}
      onLayout={handleLayout}
      className="gap-3 border-t border-hairline bg-surface-2 px-[16px] pt-4"
      style={{
        marginBottom: keyboard,
        paddingBottom: keyboard > 0 ? PINNED_BAR_KEYBOARD_GAP : restBottom,
      }}
    >
      {children}
    </View>
  );
}
