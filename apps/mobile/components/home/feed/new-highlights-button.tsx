import { Text, useWindowDimensions, View } from "react-native";
import { ArrowUp } from "lucide-react-native";
import { PressableScale } from "@/components/ui/pressable-scale";
import { usePalette } from "@/lib/theme/palette";
import { typeStep } from "@/lib/typography";
import { newHighlightsLabel } from "@/lib/home-feed/copy";
import { FEED_MAX_FONT_SCALE, newHighlightsTop } from "@/lib/home-feed/layout";

/**
 * Floats over the post, just under the stuck day heading, while new posts are
 * held back (ink, never red). Centred, so it stays clear of the NEW mark.
 */
export function NewHighlightsButton({ count, onPress }: { count: number; onPress: () => void }) {
  const p = usePalette();
  const { fontScale } = useWindowDimensions();
  if (count <= 0) return null;
  const label = newHighlightsLabel(count);
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        top: newHighlightsTop(fontScale),
        left: 0,
        right: 0,
        alignItems: "center",
        zIndex: 10,
      }}
      testID="home-new-highlights-slot"
    >
      <PressableScale
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Scrolls to the top of the feed"
        testID="home-new-highlights"
      >
        <View
          className="rounded-sm bg-ink"
          style={{ minHeight: 44, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 8 }}
        >
          <ArrowUp size={14} color={p.bg} />
          <Text
            className="font-heading text-surface"
            style={typeStep("body")}
            accessibilityLiveRegion="polite"
            maxFontSizeMultiplier={FEED_MAX_FONT_SCALE}
          >
            {label}
          </Text>
        </View>
      </PressableScale>
    </View>
  );
}
