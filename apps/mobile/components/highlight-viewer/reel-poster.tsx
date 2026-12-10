import * as React from "react";
import { StyleSheet } from "react-native";
import { Image } from "expo-image";
import { highlightPosterCacheKey } from "@/lib/highlight/poster-cache-key";

export interface ReelPoster {
  url: string | null;
  path: string | null;
}

/**
 * The signed 9:16 cover (`cover`), cached under the one poster key the tile
 * and the viewer's warming share (`highlightPosterCacheKey`, spec 8.5), so
 * a re-signed URL and a poster the tile already showed both hit the cache;
 * `blur` for the legacy pillarbox.
 */
export function ReelPosterImage({ poster, blur = false, onError }: { poster: ReelPoster; blur?: boolean; onError?: () => void }) {
  if (!poster.url) return null;
  const source = { uri: poster.url, cacheKey: highlightPosterCacheKey(poster.path) };
  return (
    <Image
      testID={blur ? "highlight-poster-blur" : "highlight-poster"}
      source={source}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      blurRadius={blur ? 24 : undefined}
      onError={onError}
      pointerEvents="none"
    />
  );
}
