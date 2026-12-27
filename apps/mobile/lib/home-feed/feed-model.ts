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
 * Newer data for the posts already shown, in the SAME order: nothing is
 * added, removed or moved between sessions, so no height above the reader
 * changes. A session's counts refresh by its key. Unchanged posts keep their
 * object, and a list with no news is returned as it was.
 */
export function updateInPlace(shown: readonly HomePost[], fresh: readonly HomePost[]): HomePost[] {
  const next = new Map(fresh.map((p) => [p.id, p]));
  const sessions = new Map(fresh.map((p) => [p.session.key, p.session]));
  let changed = false;
  const out = shown.map((post) => {
    const counts = sessions.get(post.session.key);
    const session = counts && !isSameData(counts, post.session) ? counts : post.session;
    const candidate = { ...(next.get(post.id) ?? post), session };
    if (isSameData(post, candidate)) return post;
    changed = true;
    return candidate;
  });
  return changed ? out : (shown as HomePost[]);
}

/**
 * The shown posts a fresh first page proves the server no longer returns
 * (specs/home-feed 5.3): the page reaches past their place and they are not
 * in it. Proof, in order: the page is the whole feed; it holds a later post of
 * the same session (the order inside a session never changes); or it holds any
 * later post, the shown order still stands and no new session has pushed this
 * one down. A post a block hides is not "gone": the block filter owns it.
 */
export function removedByServer(
  shown: readonly HomePost[],
  fresh: readonly HomePost[],
  complete: boolean,
  blocked: ReadonlySet<string>,
): string[] {
  const at = new Map(fresh.map((p, i) => [p.id, i]));
  let last = -1;
  let ordered = true;
  for (const post of shown) {
    const i = at.get(post.id);
    if (i === undefined) continue;
    if (i < last) ordered = false;
    last = i;
  }
  const known = new Set(shown.map((p) => p.session.key));
  // A session nobody has seen, at the head: the server pinned a new one and
  // the old head may simply have moved further down.
  const head = fresh[0]?.session.key;
  const newHead = head !== undefined && !known.has(head);
  const gone: string[] = [];
  shown.forEach((post, i) => {
    if (at.has(post.id) || isPostBlocked(post, blocked)) return;
    const later = shown.slice(i + 1).filter((p) => at.has(p.id));
    const movedDown = newHead && post.session.key === shown[0].session.key;
    const covered =
      complete || later.some((p) => p.session.key === post.session.key) || (ordered && !movedDown && later.length > 0);
    if (covered) gone.push(post.id);
  });
  return gone;
}

/** Posts in `fresh` that the person has not been given yet. */
export function countNewPosts(
  shown: readonly HomePost[],
  fresh: readonly HomePost[],
  blocked: ReadonlySet<string>,
): number {
  const have = new Set(shown.map((p) => p.id));
  return visiblePosts(fresh, blocked).filter((p) => !have.has(p.id)).length;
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
