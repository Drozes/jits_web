/**
 * Every word the Home feed says about a post or a session
 * (specs/home-feed 5.3 and 5.5). Pure: names and numbers in, strings out.
 * No gendered pronouns, no distances, no exclamation marks.
 */
import type { HomeAthlete, HomePost, HomeSession } from "@jits/shared/api/home-feed";

export type FeedPost = Pick<HomePost, "outcome" | "athletes" | "method" | "elapsedS" | "relation" | "ownEloDelta">;

/** A stretch of a title; `athleteId` marks a name that opens a profile. */
export interface TitlePart {
  text: string;
  athleteId?: string;
}

const namePart = (a: HomeAthlete): TitlePart => ({ text: a.displayName, athleteId: a.athleteId });

/** "Nico Ferrowick beat Oz Quillfeather", "You beat Kit Vale", "Bram Tindall beat you", "X drew with Y". */
export function titleParts(post: Pick<HomePost, "outcome" | "athletes">): TitlePart[] {
  const [first, second] = post.athletes;
  const you: TitlePart = { text: "You" };
  if (post.outcome === "draw") {
    if (first.isViewer) return [you, { text: " drew with " }, namePart(second)];
    if (second.isViewer) return [you, { text: " drew with " }, namePart(first)];
    return [namePart(first), { text: " drew with " }, namePart(second)];
  }
  if (first.isViewer) return [you, { text: " beat " }, namePart(second)];
  if (second.isViewer) return [namePart(first), { text: " beat " }, { text: "you" }];
  return [namePart(first), { text: " beat " }, namePart(second)];
}

export function titleText(post: Pick<HomePost, "outcome" | "athletes">): string {
  return titleParts(post)
    .map((p) => p.text)
    .join("");
}

/** A match clock: 231 reads "3:51". */
export function clockText(seconds: number | null): string | null {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return null;
  const s = Math.trunc(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * The second line: "Rear naked choke at 3:51", with fallbacks for a decision
 * or an unknown method, an unknown time and a draw.
 */
export function methodText(post: Pick<HomePost, "outcome" | "method" | "elapsedS">): string | null {
  const time = clockText(post.elapsedS);
  if (post.outcome === "draw") return time ? `Draw at ${time}` : "Draw";
  if (post.method) return time ? `${post.method} at ${time}` : post.method;
  return time ? `Finished at ${time}` : null;
}

export type FeedTag = "Friend" | "You timed";

export function relationTag(relation: HomePost["relation"]): FeedTag | null {
  if (relation === "friend") return "Friend";
  if (relation === "timed_by_you") return "You timed";
  return null;
}

/** The viewer's own rating change, spoken (drawn with the kit's delta format). */
export function ratingSpoken(delta: number): string {
  if (delta > 0) return `Your rating went up ${delta}`;
  if (delta < 0) return `Your rating went down ${Math.abs(delta)}`;
  return "Your rating did not change";
}

/** The length chip: "35s", "1:05". */
export function durationText(seconds: number): string | null {
  const s = Math.round(seconds);
  if (!Number.isFinite(s) || s <= 0) return null;
  return s < 60 ? `${s}s` : (clockText(s) as string);
}

/** "24 seconds", "1 minute 5 seconds". */
export function durationSpoken(seconds: number): string | null {
  const s = Math.round(seconds);
  if (!Number.isFinite(s) || s <= 0) return null;
  const unit = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  if (s < 60) return unit(s, "second");
  const rest = s % 60;
  return rest === 0 ? unit(Math.floor(s / 60), "minute") : `${unit(Math.floor(s / 60), "minute")} ${unit(rest, "second")}`;
}

/**
 * The media's VoiceOver label, saying what the card shows: "Watch Nico
 * Ferrowick beat Oz Quillfeather, Rear naked choke at 3:51, 24 seconds. Friend.
 * New".
 */
export function watchLabel(post: FeedPost, reel: { durationS: number; unseen: boolean }): string {
  const [first, second] = post.athletes;
  let title: string;
  let method: string | null = null;
  if (post.outcome === "draw") {
    // "Watch X drew with Y" is not English: name both, then say it was a draw.
    const names = first.isViewer
      ? `you and ${second.displayName}`
      : second.isViewer
        ? `you and ${first.displayName}`
        : `${first.displayName} and ${second.displayName}`;
    const time = clockText(post.elapsedS);
    title = `${names}, a draw${time ? ` at ${time}` : ""}`;
  } else {
    title = titleText(post);
    if (first.isViewer) title = `y${title.slice(1)}`;
    method = methodText(post);
  }
  const head = [post.relation === "own" ? `Watch your reel: ${title}` : `Watch ${title}`];
  if (method) head.push(method);
  const duration = durationSpoken(reel.durationS);
  if (duration) head.push(duration);
  const tail = [head.join(", ")];
  const tag = relationTag(post.relation);
  if (tag) tail.push(tag);
  if (post.ownEloDelta != null) tail.push(ratingSpoken(post.ownEloDelta));
  if (reel.unseen) tail.push("New");
  return tail.join(". ");
}

const DAY_MS = 86_400_000;

function utcDay(y: number, m: number, d: number): number {
  return Date.UTC(y, m - 1, d);
}

/** "Saturday, December 19" ("short": "Sat, Dec 19"); "Today" and "Yesterday" for those days. */
export function dayHeading(day: string, now: Date = new Date(), form: "long" | "short" = "long"): string {
  const [y, m, d] = day.split("-").map(Number);
  if (!y || !m || !d) return day;
  const then = utcDay(y, m, d);
  const today = utcDay(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const ago = Math.round((today - then) / DAY_MS);
  if (ago === 0) return "Today";
  if (ago === 1) return "Yesterday";
  const options: Intl.DateTimeFormatOptions = { weekday: form, month: form, day: "numeric", timeZone: "UTC" };
  // A year is only worth saying when it is not this one.
  if (y !== now.getFullYear()) options.year = "numeric";
  return new Intl.DateTimeFormat("en-US", options).format(new Date(then));
}

export function highlightCount(n: number): string {
  return n === 1 ? "1 highlight" : `${n} highlights`;
}

/** The session line in its two parts: the gym name may be cut short, the count may not. */
export function sessionLineParts(session: Pick<HomeSession, "gym" | "highlights">) {
  return { gym: session.gym?.name ?? null, count: highlightCount(Math.max(1, session.highlights)) };
}

/** "10th Lantern Marrowby, 3 highlights"; the count alone with no gym. */
export function sessionLine(session: Pick<HomeSession, "gym" | "highlights">): string {
  const { gym, count } = sessionLineParts(session);
  return gym ? `${gym}, ${count}` : count;
}

export function newHighlightsLabel(n: number): string {
  return n === 1 ? "1 new highlight" : `${n} new highlights`;
}
