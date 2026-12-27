/**
 * The Home feed's lists, one per scope, outside React so the stories viewer
 * can page the same list the screen draws (specs/home-feed 5.3).
 *
 * "New posts never move the reading position": a fresh first page replaces
 * the list only while the reader is at the top (or asked for it). Otherwise
 * the shown posts are updated where they stand and the fresh page is held
 * until they ask (`applyHeld`), scroll state being told through
 * `setFeedAtTop`. A post that goes away while they read (removed by the
 * server, or its athlete blocked) keeps its place until the list is next
 * replaced: the sticky day heading is the list's scroll anchor, so nothing
 * else would hold the position. Sign-out drops everything, reads in flight
 * included.
 */
import * as React from "react";
import { getHomeFeed, type HomeCursor, type HomePost, type HomeScope } from "@jits/shared/api/home-feed";
import { supabase } from "@/lib/supabase/client";
import { onHighlightStoreReset } from "@/lib/highlight/reset-registry";
import { signPublicPosters } from "@/lib/highlight/use-public-reel-lane";
import { getBlockedIds, subscribeBlocks } from "@/lib/moderation/block-store";
import {
  appendPage,
  isPostBlocked,
  isSameData,
  postReels,
  removedByServer,
  replaceKeepingBlocked,
  reuseEqual,
  sameItems,
  updateInPlace,
} from "./feed-model";
import { refreshHomeFlags } from "./use-home-flags";

export const FEED_PAGE_SIZE = 10;
/** The server's ceiling: a re-read covers as much of the list as it can. */
const FEED_MAX_PAGE = 30;
/** Automatic re-reads closer together than this are skipped. */
export const FEED_READ_THROTTLE_MS = 2000;
/** Pages with nothing to draw (or nothing new) read in a row before giving up. */
export const FEED_EMPTY_PAGES = 5;

interface HeldPage {
  posts: HomePost[];
  cursor: HomeCursor | null;
}

export interface FeedState {
  status: "loading" | "ready" | "error";
  posts: HomePost[];
  /** A fresh first page waiting for the reader; null when there is none. */
  held: HeldPage | null;
  cursor: HomeCursor | null;
  hasGym: boolean;
  loadingMore: boolean;
  loadMoreFailed: boolean;
  posters: ReadonlyMap<string, string | null>;
  /** Shown posts the server no longer returns: drawn as placeholders. */
  removed: ReadonlySet<string>;
  /** Shown posts blocked while being read: placeholders while the block holds. */
  kept: ReadonlySet<string>;
}

const NONE: ReadonlySet<string> = new Set();

const EMPTY: FeedState = {
  status: "loading",
  posts: [],
  held: null,
  cursor: null,
  hasGym: false,
  loadingMore: false,
  loadMoreFailed: false,
  posters: new Map(),
  removed: NONE,
  kept: NONE,
};

interface Feed {
  state: FeedState;
  atTop: boolean;
  /** Bumped whenever the list is replaced: an older page read is dropped. */
  epoch: number;
  lastReadAt: number;
  inflight: Promise<void> | null;
  /** The next apply replaces the list whatever the reading position. */
  force: boolean;
  more: Promise<HomePost[] | null> | null;
  /** A signal or a pull landed during the read in flight: read once more. */
  again: boolean;
  againForce: boolean;
  /** Where the latest successful first page ends; null until one lands. */
  fresh: { cursor: HomeCursor | null } | null;
  /** Poster paths already re-signed after a load error. */
  retried: Set<string>;
}

const feeds = new Map<string, Feed>();
const listeners = new Set<() => void>();
let generation = 0;
let rememberedScope: HomeScope = "for_you";

const keyOf = (athleteId: string, scope: HomeScope) => `${athleteId}:${scope}`;

function feedFor(athleteId: string, scope: HomeScope): Feed {
  const key = keyOf(athleteId, scope);
  let feed = feeds.get(key);
  if (!feed) {
    feed = {
      state: EMPTY,
      atTop: true,
      epoch: 0,
      lastReadAt: 0,
      inflight: null,
      force: false,
      more: null,
      again: false,
      againForce: false,
      fresh: null,
      retried: new Set(),
    };
    feeds.set(key, feed);
  }
  return feed;
}

function emit(): void {
  for (const l of listeners) l();
}

/** A read with no news changes nothing, so no row redraws. */
function patch(feed: Feed, next: Partial<FeedState>): void {
  const keys = Object.keys(next) as (keyof FeedState)[];
  if (keys.every((k) => Object.is(next[k], feed.state[k]))) return;
  feed.state = { ...feed.state, ...next };
  emit();
}

function timeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}

/** Signed poster URLs for these posts, merged over the ones already held. */
async function signFor(feed: Feed, posts: readonly HomePost[]): Promise<ReadonlyMap<string, string | null>> {
  const paths = posts.flatMap((p) => postReels(p).map((r) => r.posterPath));
  const signed = await signPublicPosters(paths);
  let changed = false;
  const next = new Map(feed.state.posters);
  for (const [path, url] of signed) {
    // A failed re-sign keeps the URL already on screen.
    if (url === null && next.has(path)) continue;
    if (next.get(path) !== url) {
      next.set(path, url);
      changed = true;
    }
  }
  return changed ? next : feed.state.posters;
}

/** The first page, reading past pages that hold nothing drawable (a kind this build does not know). */
async function fetchFirstPage(scope: HomeScope, limit: number) {
  let res = await getHomeFeed(supabase, { scope, limit, timeZone: timeZone() });
  for (let i = 1; i < FEED_EMPTY_PAGES && res.ok && res.data.enabled; i++) {
    const { items, nextCursor } = res.data;
    if (items.length > 0 || !nextCursor) break;
    res = await getHomeFeed(supabase, { scope, limit, cursor: nextCursor, timeZone: timeZone() });
  }
  return res;
}

const keep = <T>(before: T, after: T): T => (isSameData(before, after) ? before : after);

async function readFirstPage(athleteId: string, scope: HomeScope, feed: Feed): Promise<void> {
  const gen = generation;
  const limit = Math.min(FEED_MAX_PAGE, Math.max(FEED_PAGE_SIZE, feed.state.posts.length));
  const res = await fetchFirstPage(scope, limit);
  if (gen !== generation) return;
  if (!res.ok || !res.data.enabled) {
    // The server says the feed is off: ask the flags again.
    if (res.ok) void refreshHomeFlags(athleteId);
    feed.force = false;
    if (feed.state.posts.length === 0) patch(feed, { status: "error" });
    return;
  }
  const { items, nextCursor, hasGym } = res.data;
  const posters = await signFor(feed, [...items, ...feed.state.posts]);
  if (gen !== generation) return;
  // Gave up with nothing drawable and more to come: a retry footer, never a dead end.
  const capped = items.length === 0 && nextCursor !== null;
  const shown = feed.state.posts;
  if (capped && shown.length > 0) {
    feed.force = false;
    patch(feed, { status: "ready", hasGym });
    return;
  }
  feed.fresh = { cursor: nextCursor };
  // Decided now, after the awaits: the reader may have scrolled meanwhile.
  const replace = feed.force || feed.atTop || shown.length === 0;
  feed.force = false;
  const cursor = keep(feed.state.cursor, nextCursor);
  if (replace) {
    const merged = replaceKeepingBlocked(shown, reuseEqual(shown, items), getBlockedIds());
    const same = sameItems(merged, shown) && feed.state.removed.size === 0 && feed.state.kept.size === 0;
    if (!same) {
      feed.epoch += 1;
      feed.more = null;
    }
    patch(feed, {
      status: "ready",
      posts: same ? shown : merged,
      removed: NONE,
      kept: NONE,
      held: null,
      cursor,
      hasGym,
      loadingMore: same ? feed.state.loadingMore : false,
      loadMoreFailed: capped,
      posters,
    });
    return;
  }
  const have = new Set(shown.map((p) => p.id));
  const returned = new Set(items.map((p) => p.id));
  const gone = removedByServer(shown, items, nextCursor === null, getBlockedIds());
  const removed = new Set([...feed.state.removed, ...gone].filter((id) => !returned.has(id)));
  const held = items.some((p) => !have.has(p.id)) ? { posts: reuseEqual(shown, items), cursor } : null;
  patch(feed, {
    status: "ready",
    posts: updateInPlace(shown, items),
    removed: sameItems([...removed], [...feed.state.removed]) ? feed.state.removed : removed,
    held: keep(feed.state.held, held),
    hasGym,
    posters,
  });
}

export interface RefreshFeedOptions {
  /** Replace the list wherever the reader is (pull to refresh, Try again). */
  force?: boolean;
  /** Skip the throttle (a real signal: a match ended, a reel became ready). */
  signal?: boolean;
}

/**
 * Re-reads the first page. Calls while one is in flight share it; a signal or
 * a pull among them is remembered and read once more, because the read in
 * flight may predate its news.
 */
export function refreshFeed(athleteId: string, scope: HomeScope, options: RefreshFeedOptions = {}): Promise<void> {
  const feed = feedFor(athleteId, scope);
  if (feed.inflight) {
    if (options.signal || options.force) {
      feed.again = true;
      feed.againForce ||= !!options.force;
    }
    return feed.inflight;
  }
  if (options.force) feed.force = true;
  const now = Date.now();
  if (!options.force && !options.signal && now - feed.lastReadAt < FEED_READ_THROTTLE_MS) return Promise.resolve();
  if (feed.state.status === "error" && feed.state.posts.length === 0) patch(feed, { status: "loading" });
  const gen = generation;
  const run = (async () => {
    do {
      feed.again = false;
      if (feed.againForce) {
        feed.force = true;
        feed.againForce = false;
      }
      feed.lastReadAt = Date.now();
      await readFirstPage(athleteId, scope, feed).catch(() => {
        if (feed.state.posts.length === 0) patch(feed, { status: "error" });
      });
    } while (feed.again && gen === generation);
    // Cleared here, in the same turn as the last check, so no signal slips between.
    feed.inflight = null;
  })();
  feed.inflight = run;
  return run;
}

/** Shows the held page (the "new highlights" button, a scope switch). */
export function applyHeld(athleteId: string, scope: HomeScope): void {
  const feed = feedFor(athleteId, scope);
  const held = feed.state.held;
  if (!held) return;
  feed.epoch += 1;
  feed.more = null;
  const shown = feed.state.posts;
  patch(feed, {
    posts: replaceKeepingBlocked(shown, reuseEqual(shown, held.posts), getBlockedIds()),
    cursor: held.cursor,
    held: null,
    removed: NONE,
    kept: NONE,
    loadingMore: false,
    loadMoreFailed: false,
  });
}

/** A scope switch draws the list anew, so the places kept for gone posts go. */
export function dropPlaceholders(athleteId: string, scope: HomeScope): void {
  const feed = feedFor(athleteId, scope);
  const { posts, removed, kept } = feed.state;
  if (removed.size === 0 && kept.size === 0) return;
  patch(feed, { posts: posts.filter((p) => !removed.has(p.id)), removed: NONE, kept: NONE });
}

async function readMore(athleteId: string, scope: HomeScope, feed: Feed): Promise<HomePost[] | null> {
  const gen = generation;
  const epoch = feed.epoch;
  const stale = () => gen !== generation || epoch !== feed.epoch;
  const fail = () => {
    patch(feed, { loadingMore: false, loadMoreFailed: true });
    return null;
  };
  const added: HomePost[] = [];
  let cursor = feed.state.cursor;
  let reread = false;
  patch(feed, { loadingMore: true, loadMoreFailed: false });
  // A page with nothing to add is not an end: read on, a few pages at most.
  for (let i = 0; i < FEED_EMPTY_PAGES && cursor && added.length === 0; i++) {
    const res = await getHomeFeed(supabase, { scope, limit: FEED_PAGE_SIZE, cursor, timeZone: timeZone() });
    if (stale()) return null;
    if (!res.ok && res.error.code === "INVALID_ARGUMENTS" && !reread) {
      // The cursor no longer fits (the viewer's gym changed, say): read the
      // first page again, by the usual rules, and page on from where it ends.
      reread = true;
      feed.fresh = null;
      await refreshFeed(athleteId, scope, { signal: true });
      if (stale()) return null;
      const fresh = feed.fresh as Feed["fresh"];
      if (!fresh) return fail();
      cursor = fresh.cursor;
      patch(feed, { cursor, loadingMore: true });
      continue;
    }
    if (!res.ok) return fail();
    const posters = await signFor(feed, res.data.items);
    if (stale()) return null;
    const posts = appendPage(feed.state.posts, res.data.items);
    added.push(...posts.slice(feed.state.posts.length));
    cursor = res.data.nextCursor;
    const back = res.data.items.filter((p) => feed.state.removed.has(p.id)).map((p) => p.id);
    patch(feed, {
      posts: posts.length === feed.state.posts.length ? feed.state.posts : posts,
      removed: back.length ? new Set([...feed.state.removed].filter((id) => !back.includes(id))) : feed.state.removed,
      cursor,
      posters,
    });
  }
  if (added.length === 0 && cursor) return fail();
  patch(feed, { loadingMore: false });
  return added;
}

/**
 * The next page, appended. Resolves with the posts added (empty at the end),
 * or null when the read failed or was overtaken by a re-read.
 */
export function loadMoreFeed(athleteId: string, scope: HomeScope): Promise<HomePost[] | null> {
  const feed = feedFor(athleteId, scope);
  if (feed.more) return feed.more;
  if (!feed.state.cursor) return Promise.resolve([]);
  const run: Promise<HomePost[] | null> = readMore(athleteId, scope, feed)
    .catch(() => {
      patch(feed, { loadingMore: false, loadMoreFailed: true });
      return null;
    })
    .finally(() => {
      if (feed.more === run) feed.more = null;
    });
  feed.more = run;
  return run;
}

/** A cover that failed to load (an expired URL, say): sign it again, once. */
export async function resignPoster(athleteId: string, scope: HomeScope, path: string): Promise<void> {
  const feed = feedFor(athleteId, scope);
  if (feed.retried.has(path)) return;
  feed.retried.add(path);
  const gen = generation;
  // An endless age makes the signer skip its cached URL.
  const url = (await signPublicPosters([path], Number.POSITIVE_INFINITY)).get(path);
  if (gen !== generation || !url) return;
  patch(feed, { posters: new Map(feed.state.posters).set(path, url) });
}

/**
 * A block that lands while the reader is further down leaves the post's place
 * (at the top the block filter simply drops it).
 */
let knownBlocked = getBlockedIds();
subscribeBlocks(() => {
  const before = knownBlocked;
  const now = getBlockedIds();
  knownBlocked = now;
  if (now === before) return;
  for (const feed of feeds.values()) {
    if (feed.atTop) continue;
    const newly = feed.state.posts.filter((p) => isPostBlocked(p, now) && !isPostBlocked(p, before));
    if (newly.length > 0) patch(feed, { kept: new Set([...feed.state.kept, ...newly.map((p) => p.id)]) });
  }
});

export function getFeedState(athleteId: string, scope: HomeScope): FeedState {
  return feeds.get(keyOf(athleteId, scope))?.state ?? EMPTY;
}

export function setFeedAtTop(athleteId: string, scope: HomeScope, atTop: boolean): void {
  feedFor(athleteId, scope).atTop = atTop;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useFeedState(athleteId: string, scope: HomeScope): FeedState {
  const get = () => getFeedState(athleteId, scope);
  return React.useSyncExternalStore(subscribe, get, get);
}

/** The switch's choice, kept for the app session. */
export function getRememberedScope(): HomeScope {
  return rememberedScope;
}

export function rememberScope(scope: HomeScope): void {
  rememberedScope = scope;
}

export function resetHomeFeed(): void {
  generation += 1;
  feeds.clear();
  rememberedScope = "for_you";
  emit();
}

onHighlightStoreReset(resetHomeFeed);
