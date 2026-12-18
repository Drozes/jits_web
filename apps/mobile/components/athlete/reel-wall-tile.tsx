import * as React from "react";
import { Pressable, Text, View } from "react-native";
import { Image } from "expo-image";
import { Clapperboard } from "lucide-react-native";
import type { ProfileReel } from "@/lib/athlete/use-athlete-reels";
import { highlightPosterCacheKey } from "@/lib/highlight/poster-cache-key";
import { ON_MEDIA } from "@/lib/theme/palette";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { RING_GAP, RING_WIDTH, TileCaption } from "@/components/reels/reel-tile-frame";
import { durationChip } from "@/components/reels/reel-tile-copy";

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/** `DEC 14` for the tile's mono meta line; null when the date is missing or unreadable. */
export function wallDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/** `Watch {name}'s highlight vs {opp}` (+ `, unwatched`). */
export function wallA11yLabel(reel: ProfileReel): string {
  const subject = reel.item.opponentName?.trim();
  const base = subject ? `Watch ${subject}'s highlight` : "Watch highlight";
  return `${base}${reel.opponentName ? ` vs ${reel.opponentName}` : ""}${reel.item.unseen ? ", unwatched" : ""}`;
}

interface WallTileProps {
  reel: ProfileReel;
  /** The poster's width; the height is 9:16 of it. */
  posterWidth: number;
  hidden: boolean;
  onPress: () => void;
  cellRef: (v: View | null) => void;
}

/**
 * One reel on an athlete's wall (board SHIP-PH-1): a poster only (expo-image,
 * never a player), the unseen ring, the duration chip and `vs {opponent}`
 * with the mono date. `hidden` while the reel is lifted into the viewer.
 */
export const ReelWallTile = React.memo(function ReelWallTile({ reel, posterWidth, hidden, onPress, cellRef }: WallTileProps) {
  const tokens = useThemedTokens();
  const { item } = reel;
  const height = Math.round((posterWidth * 16) / 9);
  return (
    <Pressable
      testID={`athlete-reel-${item.highlightId}`}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={wallA11yLabel(reel)}
      style={[{ gap: 6 }, hidden ? { opacity: 0 } : null]}
    >
      <View
        ref={cellRef}
        collapsable={false}
        testID={item.unseen ? "reel-tile-ring" : undefined}
        className={item.unseen ? "border-unseen-ring" : undefined}
        style={[{ padding: RING_GAP, borderWidth: RING_WIDTH, borderRadius: 6 }, item.unseen ? null : { borderColor: "transparent" }]}
      >
        <View className="bg-surface-4 items-center justify-center" style={{ width: posterWidth, height, borderRadius: 4, overflow: "hidden" }}>
          {item.posterUrl ? (
            <Image
              source={{ uri: item.posterUrl, cacheKey: highlightPosterCacheKey(item.posterPath) }}
              style={{ position: "absolute", top: 0, left: 0, width: posterWidth, height }}
              contentFit="cover"
              contentPosition="center"
            />
          ) : (
            <Clapperboard size={18} color={tokens.textTertiary} />
          )}
          <View style={{ position: "absolute", bottom: 5, left: 5, height: 18, paddingHorizontal: 5, borderRadius: 2, justifyContent: "center", backgroundColor: ON_MEDIA.badge }}>
            <Text className="font-mono-bold text-micro tabular-nums" style={{ color: ON_MEDIA.white }}>
              {durationChip(item.durationS)}
            </Text>
          </View>
        </View>
      </View>
      <TileCaption title={reel.opponentName ? `vs ${reel.opponentName}` : null} meta={wallDate(item.playedAt ?? item.readyAt)} />
    </Pressable>
  );
});
