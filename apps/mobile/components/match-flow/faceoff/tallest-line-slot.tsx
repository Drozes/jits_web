import * as React from "react";
import { View, type LayoutChangeEvent, type ViewStyle } from "react-native";

/**
 * A slot that always holds the tallest of the lines it can show (VISUAL-CONFORMANCE Round 2 r2-2 and r2-4;
 * PM-TKS-91: nothing appears, disappears or grows above a primary). Every candidate line is laid out at the
 * slot's width and the phone's text size, invisible and hidden from VoiceOver and TalkBack, and the slot keeps
 * the tallest height it has seen. So a line that appears, changes, wraps to more lines (a long name, the largest
 * Dynamic Type size) or clears never moves what sits below it. Until the first layout the `floor` holds; it
 * never shrinks while the slot is up.
 */
export function TallestLineSlot({
  testID,
  floor,
  candidates,
  renderLine,
  style,
  children,
}: {
  testID: string;
  /** The height before the candidates are laid out (the caller's lines at the current text size). */
  floor: number;
  /** Every line the slot can show. */
  candidates: readonly string[];
  /** Draws one candidate exactly as the visible line draws (same font, size, tracking and alignment). */
  renderLine: (text: string) => React.ReactNode;
  style?: ViewStyle;
  /** The visible line, or nothing. */
  children?: React.ReactNode;
}): React.ReactElement {
  const [tallest, setTallest] = React.useState(0);
  const onLayout = React.useCallback((e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    setTallest((t) => (h > t ? h : t));
  }, []);
  const lines = [...new Set(candidates)];
  return (
    <View testID={testID} style={{ ...style, minHeight: Math.max(floor, tallest) }}>
      {children}
      <View
        testID={`${testID}-sizer`}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ position: "absolute", top: 0, left: 0, right: 0, opacity: 0 }}
      >
        {lines.map((text) => (
          <View key={text} onLayout={onLayout}>
            {renderLine(text)}
          </View>
        ))}
      </View>
    </View>
  );
}
