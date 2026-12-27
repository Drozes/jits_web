/**
 * The Home feed's lists, one per scope, outside React so the stories viewer
 * can page the same list the screen draws (specs/home-feed 5.3).
 *
 * "New posts never move the reading position": a fresh first page replaces
 * the list only while the reader is at the top (or asked for it). Otherwise
 * the shown posts are updated where they stand and the fresh page is held
 * until they ask (`applyHeld`), scroll state being told through
 * `setFeedAtTop`. Sign-out drops everything, including reads in flight.
 */
import * as React from "react";
import { getHomeFeed, type HomeCursor, type HomePost, type HomeScope } from "@jits/shared/api/home-feed";
import { supabase } from "@/lib/supabase/client";
import { onHighlightStoreReset } from "@/lib/highlight/reset-registry";
import { signPublicPosters } from "@/lib/highlight/use-public-reel-lane";
import { getBlockedIds } from "@/lib/moderation/block-store";
import { appendPage, postReels, replaceKeepingBlocked, updateInPlace } from "./feed-model";
import { refreshHomeFlags } from "./use-home-flags";

export const FEED_PAGE_SIZE = 10;
/** The server's ceiling: a re-read covers as much of the list as it can. */
const FEED_MAX_PAGE = 30;
/** Automatic re-reads closer together than this are skipped. */
export const FEED_READ_THROTTLE_MS = 2000;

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
}

const EMPTY: FeedState = {
  status: "loading",
  posts: [],
  held: null,
  cursor: null,
  hasGym: false,
  loadingMore: false,
  loadMoreFailed: false,
  posters: new Map(),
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
    feed = { state: EMPTY, atTop: true, epoch: 0, lastReadAt: 0, inflight: null, force: false, more: null };
    feeds.set(key, feed);
  }
  return feed;
}

function emit(): void {
  for (const l of listeners) l();
}

function patch(feed: Feed, next: Partial<FeedState>): void {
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

async function readFirstPage(athleteId: string, scope: HomeScope, feed: Feed): Promise<void> {
  const gen = generation;
  const limit = Math.min(FEED_MAX_PAGE, Math.max(FEED_PAGE_SIZE, feed.state.posts.length));
  const res = await getHomeFeed(supabase, { scope, limit, timeZone: timeZone() });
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
  // Decided now, after the awaits: the reader may have scrolled meanwhile.
  const replace = feed.force || feed.atTop || feed.state.posts.length === 0;
  feed.force = false;
  if (replace) {
    feed.epoch += 1;
    feed.more = null;
    patch(feed, {
      status: "ready",
      posts: replaceKeepingBlocked(feed.state.posts, items, getBlockedIds()),
      held: null,
      cursor: nextCursor,
      hasGym,
      loadingMore: false,
      loadMoreFailed: false,
      posters,
    });
    return;
  }
  const have = new Set(feed.state.posts.map((p) => p.id));
  patch(feed, {
    status: "ready",
    posts: updateInPlace(feed.state.posts, items),
    held: items.some((p) => !have.has(p.id)) ? { posts: items, cursor: nextCursor } : null,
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

/** Re-reads the first page. Calls while one is in flight share it. */
export function refreshFeed(athleteId: string, scope: HomeScope, options: RefreshFeedOptions = {}): Promise<void> {
  const feed = feedFor(athleteId, scope);
  if (options.force) feed.force = true;
  if (feed.inflight) return feed.inflight;
  const now = Date.now();
  if (!options.force && !options.signal && now - feed.lastReadAt < FEED_READ_THROTTLE_MS) return Promise.resolve();
  feed.lastReadAt = now;
  if (feed.state.status === "error" && feed.state.posts.length === 0) patch(feed, { status: "loading" });
  const run = readFirstPage(athleteId, scope, feed)
    .catch(() => {
      if (feed.state.posts.length === 0) patch(feed, { status: "error" });
    })
    .finally(() => {
      feed.inflight = null;
    });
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
  patch(feed, {
    posts: replaceKeepingBlocked(feed.state.posts, held.posts, getBlockedIds()),
    cursor: held.cursor,
    held: null,
    loadingMore: false,
    loadMoreFailed: false,
  });
}

async function readMore(scope: HomeScope, feed: Feed): Promise<HomePost[] | null> {
  const gen = generation;
  const epoch = feed.epoch;
  const stale = () => gen !== generation || epoch !== feed.epoch;
  const added: HomePost[] = [];
  let cursor = feed.state.cursor;
  patch(feed, { loadingMore: true, loadMoreFailed: false });
  // A page of posts already shown (the list was re-read) is not an end:
  // read on, a few pages at most.
  for (let i = 0; i < 3 && cursor && added.length === 0; i++) {
    let res = await getHomeFeed(supabase, { scope, limit: FEED_PAGE_SIZE, cursor, timeZone: timeZone() });
    if (!res.ok && res.error.code === "INVALID_ARGUMENTS") {
      res = await getHomeFeed(supabase, { scope, limit: FEED_MAX_PAGE, timeZone: timeZone() });
    }
    if (stale()) return null;
    if (!res.ok) {
      patch(feed, { loadingMore: false, loadMoreFailed: true });
      return null;
    }
    const posters = await signFor(feed, res.data.items);
    if (stale()) return null;
    const posts = appendPage(feed.state.posts, res.data.items);
    added.push(...posts.slice(feed.state.posts.length));
    cursor = res.data.nextCursor;
    patch(feed, { posts, cursor, posters });
  }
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
  const run: Promise<HomePost[] | null> = readMore(scope, feed)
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
