import { Text, View } from "react-native";
import { ArrowUp } from "lucide-react-native";
import { PressableScale } from "@/components/ui/pressable-scale";
import { usePalette } from "@/lib/theme/palette";
import { typeStep } from "@/lib/typography";
import { newHighlightsLabel } from "@/lib/home-feed/copy";

/** Floats under the header while new posts are held back (ink, never red). */
export function NewHighlightsButton({ count, onPress }: { count: number; onPress: () => void }) {
  const p = usePalette();
  if (count <= 0) return null;
  const label = newHighlightsLabel(count);
  return (
    <View
      pointerEvents="box-none"
      style={{ position: "absolute", top: 8, left: 0, right: 0, alignItems: "center", zIndex: 10 }}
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
          <Text className="font-heading text-surface" style={typeStep("body")} accessibilityLiveRegion="polite">
            {label}
          </Text>
        </View>
      </PressableScale>
    </View>
  );
}
