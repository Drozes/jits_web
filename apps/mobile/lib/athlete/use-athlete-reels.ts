import * as React from "react";
import { useFocusEffect } from "expo-router";
import { supabase } from "@/lib/supabase/client";
import { signPosterKeys } from "@jits/shared/api/poster-signing";
import { getAthletePublicHighlights, getHighlightFlags, type PublicHighlightItem } from "@jits/shared/api/highlight-share";
import { onHighlightStoreReset } from "@/lib/highlight/reset-registry";
import { useForegroundEffect } from "@/lib/highlight/highlight-store";
import { PUBLIC_SIGN_REUSE_MS, PUBLIC_SIGN_TTL_S } from "@/lib/highlight/reel-pager-math";
import { publicReelItem, type ReelItem } from "@/lib/highlight/reel-types";
import { nextReelCursor, reelHiddenByBlock, type ReelCursor } from "@/lib/highlight/reel-lane";
import { isBlocked, useBlockState } from "@/lib/moderation/block-store";

/**
 * An athlete profile's reel wall (PFA M-1, contract 6, jr_be
 * `get_athlete_public_highlights`): the Home rule exactly, so another
 * athlete's winner reels only (never the viewer's own matches), newest first,
 * in pages of 12. Posters are signed like Home's public lane (900 s, re-signed
 * past 12 minutes). Seen marking stays on the viewer's public path
 * (`mark_public_highlight_seen`); the wall re-reads its loaded window on every
 * focus, so a ring the viewer cleared is gone on return.
 */

/** One page of the wall (contract 6: pages of 12). */
export const PROFILE_PAGE_SIZE = 12;
/** The RPC clamps its limit to 1..50; a focus re-read of the loaded window stays inside it. */
export const PROFILE_MAX_LIMIT = 50;

/** A wall tile: the viewer's lane item plus the opponent's name for the caption (`vs {name}`). */
export interface ProfileReel {
  item: ReelItem;
  opponentName: string | null;
}

/**
 * `loading`: the flag or first page read is in flight; `off`: the public
 * flag is off, the server answered `enabled:false`, or the wall does not
 * apply (own profile, a block); `ready`: a page landed (maybe empty);
 * `error`: the first read failed (the tab stays hidden, fail closed).
 */
export type AthleteReelsPhase = "loading" | "off" | "ready" | "error";

interface WallState {
  phase: AthleteReelsPhase;
  total: number;
  reels: ProfileReel[];
  cursor: ReelCursor | null;
}

const LOADING: WallState = { phase: "loading", total: 0, reels: [], cursor: null };
const OFF: WallState = { phase: "off", total: 0, reels: [], cursor: null };

// ---- module state: warm walls and signed posters, forgotten on sign-out -------

const walls = new Map<string, WallState>();
const posters = new Map<string, { url: string; at: number }>();
let generation = 0;

async function signPosters(keys: (string | null)[]): Promise<Map<string, string | null>> {
  const now = Date.now();
  const unique = [...new Set(keys.filter((k): k is string => !!k))];
  const stale = unique.filter((k) => {
    const hit = posters.get(k);
    return !hit || now - hit.at >= PUBLIC_SIGN_REUSE_MS;
  });
  if (stale.length > 0) {
    const gen = generation;
    const signed = await signPosterKeys(supabase, stale, PUBLIC_SIGN_TTL_S);
    if (gen !== generation) return new Map(unique.map((k) => [k, null]));
    const at = Date.now();
    stale.forEach((k, i) => {
      const url = signed[i] ?? null;
      if (url) posters.set(k, { url, at });
      else posters.delete(k);
    });
  }
  return new Map(unique.map((k) => [k, posters.get(k)?.url ?? null]));
}

/** Maps a page's raw items to wall tiles (the lane item is exactly Home's `publicReelItem`). */
export function toProfileReels(raw: readonly PublicHighlightItem[], urls: ReadonlyMap<string, string | null>): ProfileReel[] {
  return raw.map((r) => ({
    item: publicReelItem(r, r.posterPath ? (urls.get(r.posterPath) ?? null) : null),
    opponentName: r.opponent?.displayName?.trim() || null,
  }));
}

export interface AthleteReelPage {
  enabled: boolean;
  total: number;
  reels: ProfileReel[];
  cursor: ReelCursor | null;
}

/** One page (posters signed in one batch). Null ONLY on a failed read. */
export async function fetchAthleteReelPage(athleteId: string, cursor: ReelCursor | null, limit = PROFILE_PAGE_SIZE): Promise<AthleteReelPage | null> {
  const gen = generation;
  const res = await getAthletePublicHighlights(supabase, athleteId, { limit, before: cursor?.before ?? null, beforeId: cursor?.beforeId ?? null });
  if (!res.ok || gen !== generation) return null;
  if (!res.data.enabled) return { enabled: false, total: 0, reels: [], cursor: null };
  const urls = await signPosters(res.data.items.map((i) => i.posterPath));
  if (gen !== generation) return null;
  return { enabled: true, total: res.data.total, reels: toProfileReels(res.data.items, urls), cursor: nextReelCursor(res.data, limit) };
}

/** Same reel, same render, same poster: keep the old object so memoised tiles stay put. */
function reuse(prev: readonly ProfileReel[], next: ProfileReel[]): ProfileReel[] {
  if (prev.length === 0) return next;
  const byId = new Map(prev.map((r) => [r.item.highlightId, r]));
  return next.map((r) => {
    const old = byId.get(r.item.highlightId);
    return old &&
      old.item.version === r.item.version &&
      old.item.unseen === r.item.unseen &&
      old.item.posterUrl === r.item.posterUrl &&
      old.opponentName === r.opponentName
      ? old
      : r;
  });
}

/** Appends a page, dropping reels the wall already holds. */
export function appendReels(prev: readonly ProfileReel[], page: readonly ProfileReel[]): ProfileReel[] {
  const had = new Set(prev.map((r) => r.item.highlightId));
  return [...prev, ...page.filter((r) => !had.has(r.item.highlightId))];
}

/** The limit of a focus re-read: the loaded window, at least one page, at most the RPC's cap. */
export function reloadLimit(loaded: number): number {
  return Math.min(PROFILE_MAX_LIMIT, Math.max(PROFILE_PAGE_SIZE, loaded));
}

export interface UseAthleteReelsResult {
  phase: AthleteReelsPhase;
  /** The server's count of this athlete's visible reels (the `{total} REELS` label). */
  total: number;
  /** Wall tiles, blocked athletes (subject or opponent) left out. */
  reels: ProfileReel[];
  /** The lane items behind `reels`, in the same order (the viewer's pages). */
  items: ReelItem[];
  hasMore: boolean;
  /** The wall's end reached: load the next page (deduped while one is in flight). */
  loadMore: () => void;
  /**
   * The viewer's `loadMore` for a session opened on `shown`: first the reels
   * the wall loaded past `shown`, then further pages (which also land on the
   * wall). `[]` once exhausted; REJECTS on a failed read so the pager retries.
   * Undefined when there is nothing more at all.
   */
  viewerLoadMore: (shown: readonly ReelItem[]) => (() => Promise<ReelItem[]>) | undefined;
  /** Call when a tile opens the viewer: the focus on return re-reads twice (see `SEEN_SETTLE_MS`). */
  noteViewerOpened: () => void;
}

const LOAD_FAILED = "Couldn't load more highlights.";
/** The second re-read after the viewer closes, once the last seen mark has had time to land. */
export const SEEN_SETTLE_MS = 1500;
/** Pages a single viewer `loadMore` call may read before it settles for `[]`. */
const MAX_EMPTY_PAGES = 5;

/**
 * The wall for `athleteId`. `active` is false on your own profile and while
 * a block either way hides the profile: then it reads nothing and is `off`.
 * Reads `get_highlight_flags` once (fail closed: a failed read is `off`),
 * then the first page; re-reads the loaded window on every focus and on a
 * real foreground. State is cached per viewer and athlete at module level, so
 * a revisit paints warm; sign-out forgets it.
 */
export function useAthleteReels(athleteId: string | undefined, viewerId: string | undefined, active: boolean): UseAthleteReelsResult {
  const on = active && !!athleteId && !!viewerId;
  const key = on ? `${viewerId}:${athleteId}` : null;
  const [state, setState] = React.useState<WallState>(() => (key ? (walls.get(key) ?? LOADING) : OFF));
  const stateRef = React.useRef(state);
  const seq = React.useRef(0);
  const flagRef = React.useRef<boolean | null>(null);
  const moreRef = React.useRef<Promise<ProfileReel[] | null> | null>(null);

  const commit = React.useCallback(
    (next: WallState) => {
      stateRef.current = next;
      if (key) walls.set(key, next);
      setState(next);
    },
    [key],
  );

  // A different athlete (or the wall turning off) starts from its own cache.
  React.useEffect(() => {
    seq.current += 1;
    flagRef.current = null;
    moreRef.current = null;
    const warm = key ? (walls.get(key) ?? LOADING) : OFF;
    stateRef.current = warm;
    setState(warm);
    return () => {
      seq.current += 1;
    };
  }, [key]);

  const reload = React.useCallback(() => {
    if (!on || !athleteId) return;
    const id = ++seq.current;
    const gen = generation;
    const current = () => id === seq.current && gen === generation;
    void (async () => {
      if (flagRef.current === null) {
        const flags = await getHighlightFlags(supabase);
        if (!current()) return;
        if (!flags.ok) {
          // Fail closed, and ask again on the next focus.
          if (stateRef.current.phase === "loading") commit(OFF);
          return;
        }
        flagRef.current = flags.data.publicEnabled;
      }
      if (!flagRef.current) {
        commit(OFF);
        return;
      }
      const page = await fetchAthleteReelPage(athleteId, null, reloadLimit(stateRef.current.reels.length));
      if (!current()) return;
      if (!page) {
        // A failed re-read keeps what is on screen; a failed first read hides the tab.
        if (stateRef.current.phase === "loading") commit({ ...OFF, phase: "error" });
        return;
      }
      if (!page.enabled) {
        commit(OFF);
        return;
      }
      commit({ phase: "ready", total: page.total, reels: reuse(stateRef.current.reels, page.reels), cursor: page.cursor });
    })().catch(() => {
      if (current() && stateRef.current.phase === "loading") commit({ ...OFF, phase: "error" });
    });
  }, [on, athleteId, commit]);

  // Back from the viewer: the last reel's seen mark may still be in flight
  // when focus returns, so read once more a moment later.
  const viewerOpened = React.useRef(false);
  useFocusEffect(
    React.useCallback(() => {
      reload();
      if (!viewerOpened.current) return;
      viewerOpened.current = false;
      const timer = setTimeout(reload, SEEN_SETTLE_MS);
      return () => clearTimeout(timer);
    }, [reload]),
  );
  const noteViewerOpened = React.useCallback(() => {
    viewerOpened.current = true;
  }, []);
  useForegroundEffect(() => reload());

  /** The next page, appended to the wall. `[]` when exhausted, null when the read failed. */
  const fetchMore = React.useCallback((): Promise<ProfileReel[] | null> => {
    if (moreRef.current) return moreRef.current;
    const start = stateRef.current;
    if (!on || !athleteId || start.phase !== "ready" || !start.cursor) return Promise.resolve([]);
    const startCursor = start.cursor;
    const gen = generation;
    const run = fetchAthleteReelPage(athleteId, startCursor)
      .then((page) => {
        if (!page || gen !== generation) return null;
        const now = stateRef.current;
        // Only append onto the window this page continues (a re-read may have replaced it).
        if (now.cursor === startCursor && now.phase === "ready") {
          const reels = appendReels(now.reels, page.reels);
          commit({ ...now, reels, cursor: page.enabled ? page.cursor : null, total: page.enabled ? Math.max(page.total, reels.length) : now.total });
        }
        return page.reels;
      })
      .catch(() => null)
      .finally(() => {
        if (moreRef.current === run) moreRef.current = null;
      });
    moreRef.current = run;
    return run;
  }, [on, athleteId, commit]);

  const loadMore = React.useCallback(() => {
    void fetchMore();
  }, [fetchMore]);

  const viewerLoadMore = React.useCallback(
    (shown: readonly ReelItem[]) => {
      const had = new Set(shown.map((i) => i.highlightId));
      const leftover = () => stateRef.current.reels.map((r) => r.item).filter((i) => !had.has(i.highlightId) && !reelHiddenByBlock(i, isBlocked));
      if (leftover().length === 0 && !stateRef.current.cursor) return undefined;
      return async (): Promise<ReelItem[]> => {
        for (let round = 0; round <= MAX_EMPTY_PAGES; round += 1) {
          const ready = leftover();
          if (ready.length > 0) {
            ready.forEach((i) => had.add(i.highlightId));
            return ready;
          }
          if (!stateRef.current.cursor) return [];
          const before = stateRef.current.cursor;
          const page = await fetchMore();
          if (page === null) throw new Error(LOAD_FAILED);
          const fresh = page.map((r) => r.item).filter((i) => !had.has(i.highlightId) && !reelHiddenByBlock(i, isBlocked));
          if (fresh.length > 0) {
            fresh.forEach((i) => had.add(i.highlightId));
            return fresh;
          }
          // No progress at all (the cursor did not move): stop rather than spin.
          if (stateRef.current.cursor === before) return [];
        }
        return [];
      };
    },
    [fetchMore],
  );

  const blockIds = useBlockState().ids;
  const reels = React.useMemo(() => {
    if (blockIds.size === 0) return state.reels;
    const out = state.reels.filter((r) => !reelHiddenByBlock(r.item, (id) => blockIds.has(id)));
    return out.length === state.reels.length ? state.reels : out;
  }, [state.reels, blockIds]);
  const items = React.useMemo(() => reels.map((r) => r.item), [reels]);

  return {
    phase: on ? state.phase : "off",
    total: state.total,
    reels: on ? reels : [],
    items: on ? items : [],
    hasMore: on && state.cursor !== null,
    loadMore,
    viewerLoadMore,
    noteViewerOpened,
  };
}

/** Sign-out, and tests: forget every wall and signed poster. */
export function resetAthleteReels(): void {
  generation += 1;
  walls.clear();
  posters.clear();
}

onHighlightStoreReset(resetAthleteReels);
