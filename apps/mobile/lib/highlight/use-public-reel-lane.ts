import * as React from "react";
import { useFocusEffect } from "expo-router";
import { supabase } from "@/lib/supabase/client";
import { signPosterKeys } from "@jits/shared/api/poster-signing";
import type { Result } from "@jits/shared/api/errors";
import {
  getPublicHighlights,
  type GetPublicHighlightsOptions,
  type PublicHighlightCircle,
  type PublicHighlightItem,
  type PublicHighlights,
} from "@jits/shared/api/highlight-share";
import { useMatchExitCount } from "@/lib/arena/arena-store";
import { useBlockState } from "@/lib/moderation/block-store";
import { HIGHLIGHT_READ_THROTTLE_MS, useForegroundEffect, useHighlightsChangedCount, useOnCountChange } from "./highlight-store";
import { onHighlightStoreReset } from "./reset-registry";
import { PUBLIC_SIGN_REUSE_MS, PUBLIC_SIGN_TTL_S } from "./reel-pager-math";
import { publicReelItem, type ReelItem } from "./reel-types";
import { nextReelCursor, reelHiddenByBlock, reuseReels, type ReelCursor } from "./reel-lane";

/**
 * The public Home feed for Home's one carousel (home feed contract, jr_be
 * `get_public_highlights`): other athletes' winner reels plus both reels of
 * matches the viewer timed, never the viewer's own matches (the server
 * leaves those out; Home de-duplicates against own anyway). Home reads it as
 * two paged slices (`p_circle`): `close` (friend and timed by you) and
 * `others` (everyone else), so the close tier can be shown first (D6).
 */

/** The two slices Home reads. */
export type PublicLaneCircle = Exclude<PublicHighlightCircle, "all">;

/** First and later pages of `get_public_highlights` (limit 10). */
export const PUBLIC_PAGE_SIZE = 10;
/** Public posters and reels are signed for 15 minutes (bounds the server kill switch; one constant, `reel-prefetch.ts`)... */
export { PUBLIC_SIGN_TTL_S };
/** ...and a kept poster is signed again once older than this (12 minutes, derived from the TTL). */
export const PUBLIC_RESIGN_AFTER_MS = PUBLIC_SIGN_REUSE_MS;

// ---- module state: posters, lanes, the shared read ---------------------------

/** Kept apart from the own lane's poster cache: different TTL, different access rule. */
const posters = new Map<string, { url: string; at: number }>();
/**
 * `highlightId:version` of public reels watched on this device this session
 * (specs/matches-tab 8.9): the ring stays off even before, or without,
 * `mark_public_highlight_seen` (jr_be-iirf), and a read racing the server
 * mark cannot bring it back. Cleared on sign-out with the rest.
 */
const locallySeen = new Set<string>();
/** Told whenever `locallySeen` gains a reel or is cleared (an athlete profile's wall clears its rings at once). */
const seenListeners = new Set<() => void>();
/** Bumped on sign-out: a read or a sign still in flight for the old account never writes. */
let generation = 0;

interface PublicLaneState {
  items: ReelItem[];
  cursor: ReelCursor | null;
  loaded: boolean;
}

const EMPTY: PublicLaneState = { items: [], cursor: null, loaded: false };
const lanes = new Map<string, PublicLaneState>();
const laneListeners = new Set<() => void>();

type Read = Promise<Result<PublicHighlights>>;
let throttleMs = HIGHLIGHT_READ_THROTTLE_MS;
const inFlight = new Map<string, Read>();
const lastRead = new Map<string, { at: number; result: Result<PublicHighlights> }>();

/**
 * `get_public_highlights` deduped and throttled like `readMyHighlights`:
 * concurrent reads with the same options (and owner) join one request, and a
 * read within the shared throttle reuses the last result. `force` reads fresh.
 */
export function readPublicHighlights(
  opts: GetPublicHighlightsOptions,
  { force = false, owner = null }: { force?: boolean; owner?: string | null } = {},
): Read {
  const key = JSON.stringify([owner, opts.circle ?? null, opts.limit ?? null, opts.before ?? null, opts.beforeId ?? null]);
  if (!force) {
    const running = inFlight.get(key);
    if (running) return running;
    const cached = lastRead.get(key);
    if (cached && Date.now() - cached.at < throttleMs) return Promise.resolve(cached.result);
  }
  const gen = generation;
  const read = getPublicHighlights(supabase, opts)
    .then((result) => {
      if (gen === generation && inFlight.get(key) === read) lastRead.set(key, { at: Date.now(), result });
      return result;
    })
    .finally(() => {
      if (inFlight.get(key) === read) inFlight.delete(key);
    });
  inFlight.set(key, read);
  return read;
}

/** Every poster not signed within the re-sign window, in ONE storage call (900 s TTL). Returns key -> URL. */
export async function signPublicPosters(keys: (string | null)[], now = Date.now()): Promise<Map<string, string | null>> {
  const unique = [...new Set(keys.filter((k): k is string => !!k))];
  const stale = unique.filter((k) => {
    const hit = posters.get(k);
    return !hit || now - hit.at >= PUBLIC_RESIGN_AFTER_MS;
  });
  if (stale.length > 0) {
    const gen = generation;
    const signed = await signPosterKeys(supabase, stale, PUBLIC_SIGN_TTL_S);
    // Signed for the old account (a sign-out landed meanwhile): cache nothing.
    if (gen !== generation) return new Map(unique.map((k) => [k, null]));
    const at = Date.now();
    stale.forEach((k, i) => {
      const url = signed[i] ?? null;
      // A failed sign is never cached: the next read tries again.
      if (url) posters.set(k, { url, at });
      else posters.delete(k);
    });
  }
  return new Map(unique.map((k) => [k, posters.get(k)?.url ?? null]));
}

function toItems(raw: PublicHighlightItem[], urls: Map<string, string | null>): ReelItem[] {
  return raw.map((item) => {
    const reel = publicReelItem(item, item.posterPath ? (urls.get(item.posterPath) ?? null) : null);
    return reel.unseen && locallySeen.has(`${reel.highlightId}:${reel.version}`) ? { ...reel, unseen: false } : reel;
  });
}

/**
 * Clears a public reel's ring in every public lane at once and remembers it
 * for the session (keyed `highlightId:version`, like the own lane), so the
 * ring stays off across re-reads until a re-render (a new version) brings it
 * back. `version` covers a reel the lanes do not hold (paged in by the
 * viewer). Never reorders.
 */
export function markPublicSeenLocally(highlightId: string, version?: number | null): void {
  const before = locallySeen.size;
  if (version != null) locallySeen.add(`${highlightId}:${version}`);
  let changed = false;
  for (const [key, lane] of lanes) {
    lane.items.forEach((i) => {
      if (i.highlightId === highlightId) locallySeen.add(`${i.highlightId}:${i.version}`);
    });
    if (!lane.items.some((i) => i.highlightId === highlightId && i.unseen)) continue;
    lanes.set(key, { ...lane, items: lane.items.map((i) => (i.highlightId === highlightId ? { ...i, unseen: false } : i)) });
    changed = true;
  }
  if (changed) for (const l of laneListeners) l();
  if (locallySeen.size !== before) for (const l of seenListeners) l();
}

/**
 * Was this render of a public reel watched on this device this session
 * (`markPublicSeenLocally`)? Lanes outside this module (an athlete profile's
 * wall, PFA M-1) read it to clear a ring before the server's seen mark is
 * read back.
 */
export function isPublicSeenLocally(highlightId: string, version: number | null | undefined): boolean {
  return version != null && locallySeen.has(`${highlightId}:${version}`);
}

/** Called whenever a public reel is newly marked watched locally, and on sign-out. Returns the unsubscribe. */
export function subscribePublicSeen(listener: () => void): () => void {
  seenListeners.add(listener);
  return () => {
    seenListeners.delete(listener);
  };
}

/**
 * One later page of a public slice, posters signed (one batch). The swipe
 * viewer pages Home past what the carousel loaded with it. Null ONLY on a
 * failed read; the flag off reads as an empty last page.
 */
export async function fetchPublicPage(
  cursor: ReelCursor,
  circle: PublicLaneCircle,
  limit = PUBLIC_PAGE_SIZE,
  viewerId: string | null = null,
): Promise<{ items: ReelItem[]; cursor: ReelCursor | null } | null> {
  const gen = generation;
  const res = await readPublicHighlights({ circle, limit, before: cursor.before, beforeId: cursor.beforeId }, { owner: viewerId });
  if (!res.ok || gen !== generation) return null;
  if (!res.data.enabled) return { items: [], cursor: null };
  const urls = await signPublicPosters(res.data.items.map((i) => i.posterPath));
  return { items: toItems(res.data.items, urls), cursor: publicCursor(res.data, limit) };
}

/** The server always sends the jr_be spec 025 keyset cursor; a missing one ends paging (no time-only fallback). */
function publicCursor(page: PublicHighlights, limit: number): ReelCursor | null {
  return page.nextBefore ? nextReelCursor(page, limit) : null;
}

export interface UsePublicReelLaneResult {
  /** Public reels, newest first, posters signed; blocked athletes (subject or opponent) left out. `[]` while the flag is off. */
  items: ReelItem[];
  /** More public reels exist past `items`. */
  hasMore: boolean;
  /** The first read is in flight with the flag on and nothing cached. Home never waits for it. */
  loading: boolean;
  /**
   * The slice has answered at least once (a page, the kill switch, or a
   * failed read), or is off. Home treats the close slice as done only once it
   * has answered AND has no cursor, so tier 3 never flashes in and vanishes.
   */
  answered: boolean;
  /** The cursor of the next page (the viewer's `loadMore`); null on the last page. */
  cursor: ReelCursor | null;
  /** Re-read the first page (`force` skips the throttle; pull to refresh passes true). */
  refetch: (force?: boolean) => void;
}

const OFF: UsePublicReelLaneResult = { items: [], hasMore: false, loading: false, answered: true, cursor: null, refetch: () => undefined };

/**
 * One slice (`circle`) of the public Home feed (contract D6). `enabled` is
 * `publicEnabled && clipsEnabled` from the host's ONE flag read
 * (`useHomeHighlights`), so Home makes one `get_highlight_flags` call
 * however many slices it reads. Fail closed: while `enabled` is false
 * (including before the flag read lands) it returns nothing and makes no
 * RPC call. When on: the first page
 * (limit 10) through the deduped, throttled `readPublicHighlights`; posters
 * batch-signed for 900 s and re-signed past 12 minutes. Re-reads on
 * the own lane's triggers (focus, real foreground, match exit,
 * `notifyHighlightsChanged`, `refetch`). A failed read never surfaces: it
 * keeps what is on screen (nothing on a first read), so Home falls back to
 * own reels. A server answer of `enabled: false` (the kill switch) clears
 * the lane at once. State is per athlete at module level (a remount paints
 * warm) and is forgotten on sign-out (`resetHighlightStore`).
 */
export function usePublicReelLane(athleteId: string | undefined, circle: PublicLaneCircle, enabled: boolean): UsePublicReelLaneResult {
  const on = enabled && !!athleteId;
  const cacheKey = athleteId ? `${athleteId}:${circle}` : null;
  const [state, setState] = React.useState<PublicLaneState>(() => (cacheKey ? lanes.get(cacheKey) : undefined) ?? EMPTY);
  const [pending, setPending] = React.useState(false);
  // A read failed before any page landed: the slice has still answered.
  const [failed, setFailed] = React.useState(false);
  const stateRef = React.useRef(state);
  const seq = React.useRef(0);
  const onRef = React.useRef(on);
  onRef.current = on;

  React.useEffect(
    () => () => {
      seq.current += 1;
    },
    [],
  );

  const commit = React.useCallback(
    (next: PublicLaneState) => {
      stateRef.current = next;
      if (cacheKey) lanes.set(cacheKey, next);
      setState(next);
    },
    [cacheKey],
  );

  // A different athlete starts from its own cache; a reset clears this one.
  React.useEffect(() => {
    seq.current += 1;
    setPending(false);
    setFailed(false);
    const warm = (cacheKey ? lanes.get(cacheKey) : undefined) ?? EMPTY;
    stateRef.current = warm;
    setState(warm);
    const onChange = () => {
      const shared = (cacheKey ? lanes.get(cacheKey) : undefined) ?? EMPTY;
      if (shared !== stateRef.current) {
        stateRef.current = shared;
        setState(shared);
      }
    };
    laneListeners.add(onChange);
    return () => {
      laneListeners.delete(onChange);
    };
  }, [cacheKey]);

  const refetch = React.useCallback(
    (force = false) => {
      if (!onRef.current || !athleteId) return;
      const id = ++seq.current;
      const gen = generation;
      // Only the newest read of this mount, and none across a sign-out, may write.
      const current = () => id === seq.current && gen === generation;
      setPending(true);
      void (async () => {
        const res = await readPublicHighlights({ circle, limit: PUBLIC_PAGE_SIZE }, { force, owner: athleteId });
        if (!current()) return;
        if (!res.ok) {
          setPending(false);
          setFailed(true);
          return;
        }
        if (!res.data.enabled) {
          commit({ ...EMPTY, loaded: true });
          setPending(false);
          return;
        }
        const urls = await signPublicPosters(res.data.items.map((i) => i.posterPath));
        if (!current()) return;
        commit({
          items: reuseReels(stateRef.current.items, toItems(res.data.items, urls)),
          cursor: publicCursor(res.data, PUBLIC_PAGE_SIZE),
          loaded: true,
        });
        setPending(false);
      })().catch(() => {
        if (current()) {
          setPending(false);
          setFailed(true);
        }
      });
    },
    [athleteId, circle, commit],
  );

  // The flag read landing (or flipping on) is a first read.
  React.useEffect(() => {
    if (on) refetch();
  }, [on, refetch]);
  useFocusEffect(React.useCallback(() => refetch(), [refetch]));
  useForegroundEffect(() => refetch());
  useOnCountChange(useHighlightsChangedCount(), () => refetch(true));
  useOnCountChange(useMatchExitCount(), () => refetch());

  // A reel about, or against, someone in a block with me never shows, even
  // before the next read (the server already leaves blocks out).
  const blockIds = useBlockState().ids;
  const items = React.useMemo(() => {
    if (blockIds.size === 0) return state.items;
    const out = state.items.filter((i) => !reelHiddenByBlock(i, (id) => blockIds.has(id)));
    return out.length === state.items.length ? state.items : out;
  }, [state.items, blockIds]);

  return React.useMemo(
    () =>
      on
        ? { items, hasMore: state.cursor !== null, loading: !state.loaded && pending, answered: state.loaded || failed, cursor: state.cursor, refetch }
        : OFF,
    [on, items, state.cursor, state.loaded, pending, failed, refetch],
  );
}

/** Sign-out, and tests: forget every public lane, poster and cached read. Also runs on `resetHighlightStore()`. */
export function resetPublicReelLanes(): void {
  generation += 1;
  lanes.clear();
  posters.clear();
  locallySeen.clear();
  inFlight.clear();
  lastRead.clear();
  for (const l of laneListeners) l();
  for (const l of seenListeners) l();
}

onHighlightStoreReset(resetPublicReelLanes);

/** Test-only: suites that test refresh WIRING (not the dedupe) turn the throttle off. */
export function __setPublicReadThrottleForTests(ms: number): void {
  throttleMs = ms;
}
