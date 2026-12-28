/**
 * The Home feed's lists, one per scope, outside React so the stories viewer
 * can page the same list the screen draws (specs/home-feed 5.3).
 *
 * "New posts never move the reading position": nothing above a reader who has
 * scrolled changes height, because nothing else holds their place (the list
 * sets no maintainVisibleContentPosition). A fresh first page replaces the
 * list only while they are at the top. Otherwise the shown posts are updated
 * where they stand and the fresh page is held until they ask (`applyHeld`),
 * scroll state being told through `setFeedAtTop`. A post that goes away while
 * they read (removed by the server, or its athlete blocked) keeps its place
 * until the list is next replaced. Sign-out drops everything, reads in flight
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
  countNewPosts,
  newPostSessions,
  olderPosts,
  postReels,
  removedByServer,
  replaceKeepingBlocked,
  reuseEqual,
  sameItems,
  tailBeyond,
  updateInPlace,
  visiblePosts,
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

/** How a re-read ended. "none": nothing was asked, or the answer no longer counts. */
export type ReadOutcome = "read" | "failed" | "none";

interface Feed {
  state: FeedState;
  atTop: boolean;
  /** Bumped whenever the list is replaced: an older page read is dropped. */
  epoch: number;
  lastReadAt: number;
  inflight: Promise<ReadOutcome> | null;
  more: Promise<HomePost[] | null> | null;
  /** A signal or a pull landed during the read in flight: read once more. */
  again: boolean;
  /** The latest successful first page; null until one lands. */
  fresh: HeldPage | null;
  /** Poster URLs that need no further re-sign after a load error. */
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
      more: null,
      again: false,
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

async function readFirstPage(athleteId: string, scope: HomeScope, feed: Feed): Promise<ReadOutcome> {
  const gen = generation;
  const limit = Math.min(FEED_MAX_PAGE, Math.max(FEED_PAGE_SIZE, feed.state.posts.length));
  const res = await fetchFirstPage(scope, limit);
  if (gen !== generation) return "none";
  if (!res.ok || !res.data.enabled) {
    // The server says the feed is off: ask the flags again.
    if (res.ok) void refreshHomeFlags(athleteId);
    if (feed.state.posts.length === 0) patch(feed, { status: "error" });
    return res.ok ? "none" : "failed";
  }
  const { items, nextCursor, hasGym } = res.data;
  const posters = await signFor(feed, [...items, ...feed.state.posts]);
  if (gen !== generation) return "none";
  // Gave up with nothing drawable and more to come: a retry footer, never a dead end.
  const capped = items.length === 0 && nextCursor !== null;
  const shown = feed.state.posts;
  if (capped && shown.length > 0) {
    patch(feed, { status: "ready", hasGym });
    return "read";
  }
  feed.fresh = { posts: items, cursor: nextCursor };
  // Decided now, after the awaits: the reader may have scrolled meanwhile, a
  // pull to refresh included.
  if (feed.atTop || shown.length === 0) {
    const blocked = getBlockedIds();
    const gone = (p: HomePost) => feed.state.removed.has(p.id) || isPostBlocked(p, blocked);
    const tail = nextCursor ? tailBeyond(shown, items, gone) : [];
    const page = [...reuseEqual(shown, items), ...updateInPlace(tail, items)];
    const merged = replaceKeepingBlocked(shown, page, blocked);
    // A kept tail keeps the cursor behind it.
    const cursor = tail.length ? feed.state.cursor : keep(feed.state.cursor, nextCursor);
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
    return "read";
  }
  const cursor = keep(feed.state.cursor, nextCursor);
  const returned = new Set(items.map((p) => p.id));
  const gone = removedByServer(shown, items, nextCursor === null, getBlockedIds());
  const removed = new Set([...feed.state.removed, ...gone].filter((id) => !returned.has(id)));
  const news = countNewPosts(shown, items, getBlockedIds()) > 0;
  const held = news ? { posts: reuseEqual(shown, items), cursor } : null;
  patch(feed, {
    status: "ready",
    posts: updateInPlace(shown, items, newPostSessions(shown, items, getBlockedIds())),
    removed: sameItems([...removed], [...feed.state.removed]) ? feed.state.removed : removed,
    held: keep(feed.state.held, held),
    hasGym,
    posters,
  });
  return "read";
}

export interface RefreshFeedOptions {
  /** Skip the throttle (a real signal: a match ended, a reel became ready, a pull). */
  signal?: boolean;
}

/**
 * Re-reads the first page. Calls while one is in flight share it; a signal
 * among them is remembered and read once more, because the read in flight may
 * predate its news. Resolves with how the last of those reads ended.
 */
export function refreshFeed(
  athleteId: string,
  scope: HomeScope,
  options: RefreshFeedOptions = {},
): Promise<ReadOutcome> {
  const feed = feedFor(athleteId, scope);
  if (feed.inflight) {
    if (options.signal) feed.again = true;
    return feed.inflight;
  }
  if (!options.signal && Date.now() - feed.lastReadAt < FEED_READ_THROTTLE_MS) return Promise.resolve("none");
  if (feed.state.status === "error" && feed.state.posts.length === 0) patch(feed, { status: "loading" });
  const gen = generation;
  const run = (async () => {
    let outcome: ReadOutcome = "none";
    do {
      feed.again = false;
      feed.lastReadAt = Date.now();
      outcome = await readFirstPage(athleteId, scope, feed).catch((): ReadOutcome => {
        if (feed.state.posts.length === 0) patch(feed, { status: "error" });
        return gen === generation ? "failed" : "none";
      });
    } while (feed.again && gen === generation);
    // Cleared here, in the same turn as the last check, so no signal slips between.
    feed.inflight = null;
    return outcome;
  })();
  feed.inflight = run;
  return run;
}

/**
 * The reader is at the top or asked (the "new highlights" button, a scope
 * switch): shows the held page. With none, the places kept for gone posts go.
 */
export function applyHeld(athleteId: string, scope: HomeScope): void {
  const feed = feedFor(athleteId, scope);
  const held = feed.state.held;
  if (!held) {
    dropPlaceholders(athleteId, scope);
    return;
  }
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

/** The list is drawn anew (at the top, a scope switch): kept places go. */
function dropPlaceholders(athleteId: string, scope: HomeScope): void {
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
      // The fresh page's older posts go below: paging on from its end (or
      // having no cursor left) would otherwise strand them behind the button.
      const posts = appendPage(feed.state.posts, olderPosts(feed.state.posts, fresh.posts));
      added.push(...posts.slice(feed.state.posts.length));
      patch(feed, { posts: added.length ? posts : feed.state.posts, cursor, loadingMore: true });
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

/**
 * A cover that failed to load (an expired URL, say): sign it again. Once per
 * failed URL, and only a signing that worked counts. The URL it gives is not
 * signed again either, or a broken image would loop.
 */
export async function resignPoster(athleteId: string, scope: HomeScope, path: string): Promise<void> {
  const feed = feedFor(athleteId, scope);
  const failed = feed.state.posters.get(path);
  if (!failed || feed.retried.has(failed)) return;
  const gen = generation;
  // An endless age makes the signer skip its cached URL.
  const url = (await signPublicPosters([path], Number.POSITIVE_INFINITY)).get(path);
  if (gen !== generation || !url) return;
  feed.retried.add(failed).add(url);
  patch(feed, { posters: new Map(feed.state.posters).set(path, url) });
}

/**
 * A block that lands while the reader is further down leaves the post's place
 * (at the top the block filter simply hides it).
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
  const feed = feedFor(athleteId, scope);
  feed.atTop = atTop;
  if (atTop) return;
  // A post hidden by a block must not come back above a reader who has moved
  // down: it leaves the list, and an unblock brings it back as a new post.
  const blocked = getBlockedIds();
  const posts = visiblePosts(feed.state.posts, blocked);
  if (posts.length === feed.state.posts.length) return;
  patch(feed, { posts: feed.state.posts.filter((p) => feed.state.kept.has(p.id) || !isPostBlocked(p, blocked)) });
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
