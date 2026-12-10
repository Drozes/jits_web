/**
 * The one image cache key for a highlight poster (specs/matches-tab 8.5,
 * jits-19w7.1). The carousel tile, the stories viewer, the match-detail
 * card and the viewer's poster warming all use it, so a poster the tile
 * already downloaded is the one the viewer draws on its first frame. Keyed
 * by the render-unique storage path, so a re-signed URL reuses the entry.
 */
export const HIGHLIGHT_POSTER_CACHE_PREFIX = "highlight-poster:";

export function highlightPosterCacheKey(posterPath: string | null | undefined): string | undefined {
  return posterPath ? `${HIGHLIGHT_POSTER_CACHE_PREFIX}${posterPath}` : undefined;
}
