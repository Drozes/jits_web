/**
 * Pure rules of the Home feed (specs/home-feed 4.3 and 5.3). The server owns
 * the order: nothing here sorts. What this decides is what may change under
 * a person who is reading.
 */
import type { HomePost, HomeReel, HomeSession } from "@jits/shared/api/home-feed";
import { publicReelItem, type ReelItem } from "@/lib/highlight/reel-types";

/** A block (either way) hides another athlete's post at once; your own stays. */
export function isPostBlocked(post: HomePost, blocked: ReadonlySet<string>): boolean {
  if (post.relation === "own" || blocked.size === 0) return false;
  if (post.athletes.some((a) => !a.isViewer && blocked.has(a.athleteId))) return true;
  const { subject, opponent } = post.reel;
  return blocked.has(subject.athleteId) || (!!opponent && blocked.has(opponent.athleteId));
}

export function visiblePosts(posts: readonly HomePost[], blocked: ReadonlySet<string>): HomePost[] {
  return posts.filter((p) => !isPostBlocked(p, blocked));
}

/** A later page: added at the end, never twice. */
export function appendPage(shown: readonly HomePost[], page: readonly HomePost[]): HomePost[] {
  const have = new Set(shown.map((p) => p.id));
  const out = [...shown];
  for (const post of page) {
    if (have.has(post.id)) continue;
    have.add(post.id);
    out.push(post);
  }
  return out;
}

/** Where the last post already shown stands in `fresh`; -1 when none does. */
function lastShownAt(shown: readonly HomePost[], fresh: readonly HomePost[]): number {
  const have = new Set(shown.map((p) => p.id));
  for (let i = fresh.length - 1; i >= 0; i--) if (have.has(fresh[i].id)) return i;
  return -1;
}

/**
 * The fresh page's posts behind everything shown. They push nothing down, so
 * they are not news: a later page, or a re-read paging on, adds them below.
 */
export function olderPosts(shown: readonly HomePost[], fresh: readonly HomePost[]): HomePost[] {
  const last = lastShownAt(shown, fresh);
  return last < 0 ? [] : fresh.slice(last + 1);
}

/**
 * The loaded posts past a fresh page that holds no news: a re-read stops at
 * the server's page ceiling, and the list must not shrink to it. Empty unless
 * the page is exactly the head of what is shown (`gone` posts aside).
 */
export function tailBeyond(
  shown: readonly HomePost[],
  fresh: readonly HomePost[],
  gone: (post: HomePost) => boolean,
): HomePost[] {
  const base = shown.filter((p) => !gone(p));
  const isHead = base.length > fresh.length && fresh.every((p, i) => p.id === base[i].id);
  return isHead ? base.slice(fresh.length) : [];
}

/**
 * The fresh list, keeping the posts a block currently hides in their places
 * (the server no longer sends them), so an unblock brings them back at once.
 */
export function replaceKeepingBlocked(
  shown: readonly HomePost[],
  fresh: readonly HomePost[],
  blocked: ReadonlySet<string>,
): HomePost[] {
  const out = [...fresh];
  const ids = new Set(fresh.map((p) => p.id));
  let after: string | null = null;
  for (const post of shown) {
    if (!ids.has(post.id) && isPostBlocked(post, blocked)) {
      const at: number = after == null ? 0 : out.findIndex((p) => p.id === after) + 1;
      out.splice(at, 0, post);
      ids.add(post.id);
    }
    if (ids.has(post.id)) after = post.id;
  }
  return out;
}

/** Deep equality of the server's plain data (objects, arrays, primitives). */
export function isSameData(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every((k) => isSameData(left[k], right[k]));
}

export const sameItems = <T>(a: readonly T[], b: readonly T[]): boolean =>
  a.length === b.length && a.every((v, i) => v === b[i]);

/** `fresh`, handing back the shown object for every post that did not change. */
export function reuseEqual(shown: readonly HomePost[], fresh: readonly HomePost[]): HomePost[] {
  const have = new Map(shown.map((p) => [p.id, p]));
  return fresh.map((post) => {
    const prev = have.get(post.id);
    return prev && isSameData(prev, post) ? prev : post;
  });
}

/**
 * Newer data for the posts already shown, in the SAME order, for a reader who
 * is further down: nothing is added, removed, moved between sessions or made
 * another height. So only what is drawn over the cover (and the reel behind
 * it) is taken; names, method and rating wait for the next replace. A
 * session's counts refresh by its key, except in `heldSessions`: there they
 * count posts not yet shown. Unchanged posts keep their object, and a list
 * with no news is returned as it was.
 */
export function updateInPlace(
  shown: readonly HomePost[],
  fresh: readonly HomePost[],
  heldSessions: ReadonlySet<string> = new Set(),
): HomePost[] {
  const next = new Map(fresh.map((p) => [p.id, p]));
  const sessions = new Map(fresh.map((p) => [p.session.key, p.session]));
  let changed = false;
  const out = shown.map((post) => {
    const counts = heldSessions.has(post.session.key) ? undefined : sessions.get(post.session.key);
    const session = counts && !isSameData(counts, post.session) ? counts : post.session;
    const newer = next.get(post.id) ?? post;
    const candidate = { ...post, relation: newer.relation, reel: newer.reel, alternates: newer.alternates, session };
    if (isSameData(post, candidate)) return post;
    changed = true;
    return candidate;
  });
  return changed ? out : (shown as HomePost[]);
}

/**
 * The shown posts a fresh first page proves the server no longer returns
 * (specs/home-feed 5.3). Proof is the page being the whole feed; or the post's
 * own session being in the page, a later shown post standing there too, and no
 * known session having gained posts or changed place (a friend's new reel
 * lifts a whole session, and what only moved down is not gone). A post a
 * block hides is not "gone": the block filter owns it.
 */
export function removedByServer(
  shown: readonly HomePost[],
  fresh: readonly HomePost[],
  complete: boolean,
  blocked: ReadonlySet<string>,
): string[] {
  const at = new Map(fresh.map((p, i) => [p.id, i]));
  const missing = (p: HomePost) => !at.has(p.id) && !isPostBlocked(p, blocked);
  if (complete) return shown.filter(missing).map((p) => p.id);
  const known = new Set(shown.map((p) => p.session.key));
  if (newPosts(shown, fresh, blocked).some((p) => known.has(p.session.key))) return [];
  let last = -1;
  for (const post of shown) {
    const i = at.get(post.id);
    if (i === undefined) continue;
    if (i < last) return [];
    last = i;
  }
  const inPage = new Set(fresh.map((p) => p.session.key));
  return shown
    .filter((p, i) => missing(p) && inPage.has(p.session.key) && shown.slice(i + 1).some((q) => at.has(q.id)))
    .map((p) => p.id);
}

/**
 * Posts in `fresh` the person has not been given yet that stand before the
 * last one they have. An older post filling the page after a removal is not
 * news. A page with none of theirs in it is news from end to end.
 */
function newPosts(shown: readonly HomePost[], fresh: readonly HomePost[], blocked: ReadonlySet<string>): HomePost[] {
  const have = new Set(shown.map((p) => p.id));
  const last = lastShownAt(shown, fresh);
  return visiblePosts(last < 0 ? fresh : fresh.slice(0, last), blocked).filter((p) => !have.has(p.id));
}

export function countNewPosts(
  shown: readonly HomePost[],
  fresh: readonly HomePost[],
  blocked: ReadonlySet<string>,
): number {
  return newPosts(shown, fresh, blocked).length;
}

/** The sessions with posts in `fresh` still to be shown. */
export function newPostSessions(
  shown: readonly HomePost[],
  fresh: readonly HomePost[],
  blocked: ReadonlySet<string>,
): Set<string> {
  return new Set(newPosts(shown, fresh, blocked).map((p) => p.session.key));
}

export interface SessionSection {
  /** Unique within the list, even if a session were ever split. */
  key: string;
  session: HomeSession;
  data: HomePost[];
}

/** Consecutive posts of one session become one section; a later page extends it. */
export function groupSessions(posts: readonly HomePost[]): SessionSection[] {
  const sections: SessionSection[] = [];
  const used = new Map<string, number>();
  for (const post of posts) {
    const last = sections[sections.length - 1];
    if (last && last.session.key === post.session.key) {
      last.data.push(post);
      continue;
    }
    const n = used.get(post.session.key) ?? 0;
    used.set(post.session.key, n + 1);
    sections.push({ key: n === 0 ? post.session.key : `${post.session.key}#${n}`, session: post.session, data: [post] });
  }
  return sections;
}

/** Every reel of a post, in the order the viewer plays them. */
export function postReels(post: HomePost): HomeReel[] {
  return [post.reel, ...post.alternates];
}

/** A post's reel as the viewer's lane item. */
export function toReelItem(post: HomePost, reel: HomeReel, posterUrl: string | null): ReelItem {
  const item = publicReelItem(reel, posterUrl);
  if (!reel.isOwn) return item;
  const opponent = post.athletes.find((a) => !a.isViewer);
  // Own reels resolve their playback from the own-reel reads, as everywhere else.
  return {
    highlightId: item.highlightId,
    matchId: item.matchId,
    matchVideoId: item.matchVideoId,
    source: "own",
    isOwn: true,
    version: item.version,
    durationS: item.durationS,
    posterPath: item.posterPath,
    posterUrl,
    opponentName: opponent?.displayName ?? null,
    readyAt: item.readyAt,
    unseen: item.unseen,
  };
}

export interface FeedReel {
  post: HomePost;
  item: ReelItem;
}

/** The viewer's list: feed order, a post's further reels right behind it. */
export function feedReels(
  posts: readonly HomePost[],
  posterUrl: (path: string | null) => string | null,
): FeedReel[] {
  return posts.flatMap((post) =>
    postReels(post).map((reel) => ({ post, item: toReelItem(post, reel, posterUrl(reel.posterPath)) })),
  );
}
