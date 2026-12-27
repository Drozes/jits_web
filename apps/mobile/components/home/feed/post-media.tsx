import * as React from "react";
import { Text, View } from "react-native";
import { Image } from "expo-image";
import { Play } from "lucide-react-native";
import { PressableScale } from "@/components/ui/pressable-scale";
import { FeedSilentVideo } from "@/components/home/feed/feed-silent-video";
import { highlightPosterCacheKey } from "@/lib/highlight/poster-cache-key";
import { ON_MEDIA, usePalette } from "@/lib/theme/palette";
import { TABULAR, TRACKING, typeStep } from "@/lib/typography";
import { durationText, type FeedTag } from "@/lib/home-feed/copy";
import { FEED_MAX_FONT_SCALE } from "@/lib/home-feed/layout";

export interface PostMediaProps {
  postId: string;
  posterPath: string | null;
  posterUrl: string | null;
  durationS: number;
  unseen: boolean;
  tag: FeedTag | null;
  /** The viewer is flying to or from this box. */
  hidden: boolean;
  label: string;
  onPress: () => void;
  mediaRef: (node: View | null) => void;
  onPosterError: (path: string) => void;
  onPosterLoad: (path: string) => void;
}

/** A light chip ("New") or a dark one (length, tag): both hold their ink over any frame. */
function MediaChip({ light, children }: { light?: boolean; children: React.ReactNode }) {
  return (
    <View
      style={{
        // Grows with large text.
        minHeight: 20,
        paddingVertical: 2,
        paddingHorizontal: 6,
        borderRadius: 2,
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        backgroundColor: light ? ON_MEDIA.chip : ON_MEDIA.badge,
      }}
    >
      {children}
    </View>
  );
}

const chipText = (color: string) => ({ ...typeStep("caption"), color });

/**
 * The post's 4:5 poster box (covers are 9:16; a centred crop keeps the name
 * plate). The silent video is drawn over the poster, the marks over both.
 */
export function PostMedia(props: PostMediaProps) {
  const p = usePalette();
  const length = durationText(props.durationS);
  return (
    <PressableScale
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityLabel={props.label}
      testID={`home-post-media-${props.postId}`}
    >
      <View
        ref={props.mediaRef}
        collapsable={false}
        style={{ aspectRatio: 4 / 5, backgroundColor: p.plate, opacity: props.hidden ? 0 : 1 }}
      >
        {props.posterUrl && props.posterPath ? (
          <Image
            source={{ uri: props.posterUrl, cacheKey: highlightPosterCacheKey(props.posterPath) }}
            style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
            contentFit="cover"
            recyclingKey={props.posterPath}
            onError={() => props.onPosterError(props.posterPath as string)}
            onLoad={() => props.onPosterLoad(props.posterPath as string)}
            testID={`home-post-poster-${props.postId}`}
          />
        ) : null}
        <FeedSilentVideo postId={props.postId} />
        {props.unseen ? (
          <View style={{ position: "absolute", top: 8, right: 8 }} testID={`home-post-new-${props.postId}`}>
            <MediaChip light>
              <Text
                className="font-heading"
                style={[chipText(ON_MEDIA.ink), { letterSpacing: TRACKING.caps }]}
                maxFontSizeMultiplier={FEED_MAX_FONT_SCALE}
              >
                NEW
              </Text>
            </MediaChip>
          </View>
        ) : null}
        <View style={{ position: "absolute", left: 8, bottom: 8 }}>
          <MediaChip>
            <Play size={10} color={ON_MEDIA.text} fill={ON_MEDIA.text} />
            {length ? (
              <Text
                className="font-mono-bold"
                style={[chipText(ON_MEDIA.text), TABULAR]}
                maxFontSizeMultiplier={FEED_MAX_FONT_SCALE}
              >
                {length}
              </Text>
            ) : null}
          </MediaChip>
        </View>
        {props.tag ? (
          <View style={{ position: "absolute", right: 8, bottom: 8 }} testID={`home-post-tag-${props.postId}`}>
            <MediaChip>
              <Text
                className="font-heading"
                style={[chipText(ON_MEDIA.text), { letterSpacing: TRACKING.caps }]}
                maxFontSizeMultiplier={FEED_MAX_FONT_SCALE}
              >
                {props.tag.toUpperCase()}
              </Text>
            </MediaChip>
          </View>
        ) : null}
      </View>
    </PressableScale>
  );
}
