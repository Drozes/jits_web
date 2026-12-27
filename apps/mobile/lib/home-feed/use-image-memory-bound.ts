/**
 * SDWebImage keeps every decoded image it reads in an unbounded memory cache,
 * whatever expo-image's `cachePolicy` says: about 8 MB for a 1080x1920 cover.
 * The new Home drops that cache every few new covers and in the background.
 * Images on screen keep their own bitmap; a dropped one comes back from disk.
 */
import * as React from "react";
import { AppState } from "react-native";
import { Image } from "expo-image";

export const COVERS_PER_CLEAR = 10;

function clearImageMemory(): void {
  // Best effort: a build or platform that cannot do it just keeps the memory.
  void Image.clearMemoryCache?.()?.catch(() => undefined);
}

/** Returns the handler a post's cover calls once it has loaded. */
export function useImageMemoryBound(): (posterPath: string) => void {
  // Covers loaded since the last clear: a repeat load adds no memory.
  const loaded = React.useRef(new Set<string>());

  React.useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "background") return;
      loaded.current.clear();
      clearImageMemory();
    });
    return () => subscription.remove();
  }, []);

  return React.useCallback((posterPath: string) => {
    loaded.current.add(posterPath);
    if (loaded.current.size < COVERS_PER_CLEAR) return;
    loaded.current.clear();
    clearImageMemory();
  }, []);
}
