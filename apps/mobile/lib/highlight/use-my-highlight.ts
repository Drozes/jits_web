import * as React from "react";
import { AppState, type AppStateStatus } from "react-native";
import { supabase } from "@/lib/supabase/client";
import { useHighlightProgress } from "@jits/shared/hooks/use-highlight-progress";
import {
  signHighlightPlayback,
  type HighlightProgress,
} from "@jits/shared/api/highlights";
import type { DomainError } from "@jits/shared/api/errors";
import { signPlaybackCached } from "./reel-prefetch";
import { REEL_SIGN_REUSE_MS } from "./reel-pager-math";

/** Signed URLs live 1 h; one older than this is renewed on demand. */
export const HIGHLIGHT_RESIGN_AFTER_MS = 50 * 60_000;

export interface HighlightSource {
  url: string;
  posterUrl: string | null;
  /** Storage key of the poster: a stable, render-unique image cache key. */
  posterPath: string | null;
  version: number;
  durationS: number;
  /** Bumped on every sign, so the player reloads even an identical URL (in place). */
  generation: number;
}

export interface UseMyHighlightResult {
  progress: HighlightProgress | null;
  /** The last progress read's error (cleared by the next success). */
  progressError: DomainError | null;
  /** Signed live render; kept while a new version is being made. */
  source: HighlightSource | null;
  /**
   * When `source` was signed (ms epoch): the cached signature's own time when
   * it came from the signature cache (up to `signMaxAgeMs` old), else the
   * sign's. Null without a source. Pool offers pass it (round 5).
   */
  signedAt: number | null;
  /** How long after `signedAt` the source may still be loaded into a player (the own hour's reuse window). */
  signMaxAgeMs: number;
  /** The live render could not be signed, or played after a fresh re-sign. */
  playbackFailed: boolean;
  /**
   * The player failed: re-sign once, then cannot play. `{ final: true }` (the
   * stories pool: the player is known broken and no fresh one is left) shows
   * cannot play at once, without a re-sign (jits-19w7.5).
   */
  onPlayerError: (info?: { final?: boolean }) => void;
  /** Re-read progress only (after a mutation). */
  refresh: () => void;
  /** Re-read progress and re-sign when playback failed or the URL is old. */
  reload: () => void;
}

/**
 * The athlete's own reel for one match video: `useHighlightProgress` (the
 * shared realtime + polling hook) plus signing of the LIVE render.
 *
 * Signing is keyed on the live version + key, NOT on the progress object, so
 * a refetch while regenerating keeps the same URL and the player keeps
 * playing. A signature is renewed ON DEMAND, never on a timer (a renewal must
 * not interrupt a watching athlete): on a player error, and on `reload`
 * (pull-to-refresh, return from background) when it is older than 50 min or
 * playback failed. The player swaps the new URL in place. A player error
 * re-signs, unless the URL was already re-signed for an error and is still
 * fresh, in which case playback is reported failed. `reload` (pull-to-refresh via `reloadToken`, return from
 * background) also clears a failure. Sign results are dropped when the key
 * moved on or the card unmounted (`cancelled`).
 */
export function useMyHighlight(
  matchVideoId: string | null,
  reloadToken = 0,
  /**
   * The swipe viewer (jits-a4fw.5): the first sign of a render reuses the
   * pager's prefetched signature (`reel-prefetch.ts`), so the pooled player
   * keeps the item it already buffered. Re-signs always sign fresh.
   */
  {
    preferCached = false,
    live = true,
    seed = null,
  }: {
    preferCached?: boolean;
    /** Stories viewer (jits-19w7.1): only the current page reads, subscribes and polls; the others show `seed`. */
    live?: boolean;
    seed?: HighlightProgress | null;
  } = {},
): UseMyHighlightResult {
  const { data, error: progressError, refresh } = useHighlightProgress(supabase, matchVideoId, { live, seed });
  const playback = data?.playback ?? null;
  const key = playback ? `${playback.version}:${playback.storagePath}` : null;
  const playbackRef = React.useRef(playback);
  // Declared before the sign effect, so it runs first in the same commit.
  React.useEffect(() => {
    playbackRef.current = playback;
  });

  const [signed, setSigned] = React.useState<{ source: HighlightSource; at: number } | null>(null);
  const [playbackFailed, setPlaybackFailed] = React.useState(false);
  const [signTick, setSignTick] = React.useState(0);
  const signedAtRef = React.useRef(0);
  const resignedForErrorRef = React.useRef(false);

  React.useEffect(() => {
    const current = playbackRef.current;
    if (!key || !current) {
      setSigned(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const result = preferCached
        ? await signPlaybackCached(current, { force: signTick > 0 })
        : await signHighlightPlayback(supabase, current);
      if (cancelled) return;
      if (!result.ok) {
        setPlaybackFailed(true);
        return;
      }
      const cachedAt = "signedAt" in result ? result.signedAt : undefined;
      signedAtRef.current = typeof cachedAt === "number" ? cachedAt : Date.now();
      setSigned({ source: { ...result.data, posterPath: current.posterPath, generation: signTick }, at: signedAtRef.current });
      setPlaybackFailed(false);
    })();
    return () => {
      cancelled = true;
    };
    // preferCached is fixed for a mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, signTick]);

  // A new version starts with a clean error budget.
  React.useEffect(() => {
    resignedForErrorRef.current = false;
  }, [key]);

  const resign = React.useCallback(() => setSignTick((n) => n + 1), []);

  const onPlayerError = React.useCallback((info?: { final?: boolean }) => {
    if (!key) return;
    if (info?.final === true) {
      setPlaybackFailed(true);
      return;
    }
    const fresh = Date.now() - signedAtRef.current < HIGHLIGHT_RESIGN_AFTER_MS;
    if (resignedForErrorRef.current && fresh) {
      setPlaybackFailed(true);
      return;
    }
    resignedForErrorRef.current = true;
    resign();
  }, [key, resign]);

  const failedRef = React.useRef(playbackFailed);
  React.useEffect(() => {
    failedRef.current = playbackFailed;
  }, [playbackFailed]);

  const reload = React.useCallback(() => {
    refresh();
    const stale = Date.now() - signedAtRef.current >= HIGHLIGHT_RESIGN_AFTER_MS;
    if (playbackRef.current && (failedRef.current || stale)) {
      resignedForErrorRef.current = false;
      resign();
    }
  }, [refresh, resign]);

  const firstToken = React.useRef(true);
  React.useEffect(() => {
    if (firstToken.current) {
      firstToken.current = false;
      return;
    }
    reload();
    // Only a new token (a pull-to-refresh) reloads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadToken]);

  React.useEffect(() => {
    // Only a real return from background; iOS "inactive" (notification
    // shade, app switcher) is not a reason to re-read.
    let wasBackground = false;
    const sub = AppState.addEventListener("change", (next: AppStateStatus) => {
      if (next === "background") wasBackground = true;
      else if (next === "active" && wasBackground) {
        wasBackground = false;
        reload();
      }
    });
    return () => sub.remove();
  }, [reload]);

  return {
    progress: data,
    progressError,
    source: signed?.source ?? null,
    signedAt: signed?.at ?? null,
    signMaxAgeMs: REEL_SIGN_REUSE_MS,
    playbackFailed,
    onPlayerError,
    refresh,
    reload,
  };
}
