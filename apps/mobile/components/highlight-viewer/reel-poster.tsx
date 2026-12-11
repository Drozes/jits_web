import * as React from "react";
import { StyleSheet } from "react-native";
import { Image, type ImageRef } from "expo-image";
import { highlightPosterCacheKey } from "@/lib/highlight/poster-cache-key";
import { posterLoadOptions } from "@/lib/highlight/reel-prefetch";

export interface ReelPoster {
  url: string | null;
  path: string | null;
}

/**
 * The poster decoded once, at no more than the screen's pixels, and HELD
 * (jits-19w7.3 B2): an `Image` drawn from an `ImageRef` paints in the same
 * frame it mounts, so a face that was only just assigned shows its poster
 * at once instead of a blank frame while the URL loads. Loaded through the
 * one poster cache key (`highlightPosterCacheKey`, spec 8.5), so a poster
 * the tile or the warming already fetched comes from the cache. The ref is
 * released (and never handed out again) when the poster changes or the
 * owner unmounts. `onError` fires once when the poster cannot load.
 */
export function useReelPosterRef(poster: ReelPoster | null, onError?: () => void): ImageRef | null {
  const url = poster?.url ?? null;
  const cacheKey = highlightPosterCacheKey(poster?.path);
  const [held, setHeld] = React.useState<{ url: string; cacheKey: string | undefined; ref: ImageRef } | null>(null);
  const onErrorRef = React.useRef(onError);
  onErrorRef.current = onError;
  React.useEffect(() => {
    if (!url) return;
    let live = true;
    let ref: ImageRef | null = null;
    Image.loadAsync(cacheKey ? { uri: url, cacheKey } : { uri: url }, posterLoadOptions())
      .then((loaded) => {
        if (!live) {
          loaded?.release?.();
          return;
        }
        ref = loaded;
        setHeld({ url, cacheKey, ref: loaded });
      })
      .catch(() => {
        if (live) onErrorRef.current?.();
      });
    return () => {
      live = false;
      const dead = ref;
      if (!dead) return;
      dead.release?.();
      // A released ref is never handed out again (A, then B, then back to A
      // must load A afresh, not draw the dead ref).
      setHeld((h) => (h?.ref === dead ? null : h));
    };
  }, [url, cacheKey]);
  return held && held.url === url && held.cacheKey === cacheKey ? held.ref : null;
}

/**
 * The signed 9:16 cover (`cover`), from a held `ImageRef` when its owner
 * passes one (`image`, shared by every layer of one face), else loaded and
 * held here; until the ref is ready it draws from the URL under the poster
 * cache key. `blur` for the legacy pillarbox.
 */
export function ReelPosterImage({ poster, blur = false, onError, image }: { poster: ReelPoster; blur?: boolean; onError?: () => void; image?: ImageRef | null }) {
  const own = useReelPosterRef(image === undefined ? poster : null, onError);
  if (!poster.url) return null;
  const ref = image === undefined ? own : image;
  const source = ref ?? { uri: poster.url, cacheKey: highlightPosterCacheKey(poster.path) };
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
