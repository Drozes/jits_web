import * as React from "react";
import { AppState, type AppStateStatus } from "react-native";
import { supabase } from "@/lib/supabase/client";
import { getPublicHighlightDetail } from "@jits/shared/api/highlight-share";
import { PUBLIC_SIGN_REUSE_MS, PUBLIC_SIGN_TTL_S, signPlaybackCached, toHighlightPlayback } from "./reel-prefetch";
import type { ReelItem, ReelPlayback } from "./reel-types";
import type { HighlightSource } from "./use-my-highlight";

export interface UsePublicReelPlaybackResult {
  /** The render on screen: the lane item's, or a newer one a re-sign read picked up. */
  playback: ReelPlayback | null;
  /** Signed live render (900 s); null until signed. */
  source: HighlightSource | null;
  /** When `source` was signed (the pool's freshness check); null until signed. */
  signedAt: number | null;
  /** The render could not be signed, or played after a fresh re-sign. */
  playbackFailed: boolean;
  /** The reel stopped being public for me (flag off, a block, a dispute, a deletion): the page shows not found. */
  notFound: boolean;
  /**
   * The player failed: re-sign once, then cannot play. `{ final: true }` (the
   * stories pool: the player is known broken and no fresh one is left) shows
   * cannot play at once, without a re-sign (jits-19w7.5).
   */
  onPlayerError: (info?: { final?: boolean }) => void;
  /** "Try again", and a return from the background with an old URL: re-sign. */
  reload: () => void;
}

/**
 * A public winner reel's playback (jr_be spec 025 section 14): it
 * signs the lane item's `playback` straight away with a 900 s TTL (through
 * the pager's prefetch cache when `preferCached`, keyed `version:storagePath`
 * like own reels) and NEVER reads `get_highlight_progress`,
 * `get_highlight_detail`, `mark_highlight_seen` or `log_highlight_share_event`
 * (all own-only). On the first player error it re-reads
 * `get_public_highlight_detail` (which also picks up a newer live version)
 * and re-signs; a not-found answer flips `notFound`, so the page shows the
 * not-found state and the pager keeps working. A second error while the
 * URL is still fresh reports playback failed.
 */
export function usePublicReelPlayback(
  item: ReelItem,
  { preferCached = false }: { preferCached?: boolean } = {},
): UsePublicReelPlaybackResult {
  const [playback, setPlayback] = React.useState<ReelPlayback | null>(item.playback ?? null);
  const [signed, setSigned] = React.useState<{ source: HighlightSource; at: number } | null>(null);
  const [playbackFailed, setPlaybackFailed] = React.useState(false);
  const [notFound, setNotFound] = React.useState(false);
  const [signTick, setSignTick] = React.useState(0);
  const signedAtRef = React.useRef(0);
  const resignedForErrorRef = React.useRef(false);
  const alive = React.useRef(true);
  React.useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const key = playback ? `${playback.version}:${playback.storagePath}` : null;
  const playbackRef = React.useRef(playback);
  playbackRef.current = playback;
  const keyRef = React.useRef(key);
  keyRef.current = key;

  React.useEffect(() => {
    const current = playbackRef.current;
    if (!key || !current) {
      setSigned(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      // The first sign may reuse the pager's prefetched URL; every re-sign is fresh.
      const result = await signPlaybackCached(toHighlightPlayback(current), {
        force: !preferCached || signTick > 0,
        ttlS: PUBLIC_SIGN_TTL_S,
      });
      if (cancelled) return;
      if (!result.ok) {
        // A failed sign may mean the reel stopped being public for me (the
        // storage policy refuses it): ask the public detail once, so "Try
        // again" never loops on a reel I can no longer see.
        const res = await getPublicHighlightDetail(supabase, item.highlightId).catch(() => null);
        if (cancelled) return;
        if (res && !res.ok && res.error.code === "HIGHLIGHT_NOT_FOUND") setNotFound(true);
        else setPlaybackFailed(true);
        return;
      }
      signedAtRef.current = typeof result.signedAt === "number" ? result.signedAt : Date.now();
      setSigned({ source: { ...result.data, posterPath: current.posterPath, generation: signTick }, at: signedAtRef.current });
      setPlaybackFailed(false);
    })();
    return () => {
      cancelled = true;
    };
    // preferCached is fixed for a mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, signTick]);

  const resign = React.useCallback(() => setSignTick((n) => n + 1), []);

  const onPlayerError = React.useCallback((info?: { final?: boolean }) => {
    if (!key) return;
    if (info?.final === true) {
      setPlaybackFailed(true);
      return;
    }
    const fresh = Date.now() - signedAtRef.current < PUBLIC_SIGN_REUSE_MS;
    if (resignedForErrorRef.current && fresh) {
      setPlaybackFailed(true);
      return;
    }
    resignedForErrorRef.current = true;
    const issuedFor = key;
    void getPublicHighlightDetail(supabase, item.highlightId).then((res) => {
      // Dropped when the page unmounted or moved to another render meanwhile.
      if (!alive.current || keyRef.current !== issuedFor) return;
      if (!res.ok) {
        if (res.error.code === "HIGHLIGHT_NOT_FOUND") setNotFound(true);
        else resign();
        return;
      }
      const d = res.data;
      const next: ReelPlayback = { storagePath: d.storagePath, posterPath: d.posterPath, version: d.version, durationS: d.durationS, readyAt: d.readyAt };
      // A newer live version swaps in (a new key signs it); the same one re-signs.
      if (`${next.version}:${next.storagePath}` !== key) setPlayback(next);
      else resign();
    });
  }, [key, item.highlightId, resign]);

  const failedRef = React.useRef(playbackFailed);
  failedRef.current = playbackFailed;
  const reload = React.useCallback(() => {
    const stale = Date.now() - signedAtRef.current >= PUBLIC_SIGN_REUSE_MS;
    if (playbackRef.current && (failedRef.current || stale)) {
      resignedForErrorRef.current = false;
      resign();
    }
  }, [resign]);

  React.useEffect(() => {
    // Only a real return from background; iOS "inactive" is not a reason to re-sign.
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

  return { playback, source: signed?.source ?? null, signedAt: signed?.at ?? null, playbackFailed, notFound, onPlayerError, reload };
}
