/**
 * The finder's pure rules (timekeeper mode, simplified: board P-TKS-01,
 * "Who's timing?"). No React and no reads: the crew step's hooks feed them
 * the timekeeper-mode state (`queue`, `seat`, `find`, `ready`) and the
 * candidate sections, and they return what each part of the screen says.
 *
 *  - the queue: which rows are drawn, in what order, with which mark
 *    (QUEUED, SENT, SEEN, SAID NO, NO ANSWER with one "Ask again", STANDBY);
 *  - the room: up to 3 live names, at most 2 added by one athlete (B-05);
 *  - the relation tags, from the viewer's side (D-13);
 *  - the lines above the list, the queue card's summary, the primary's
 *    label, the seat-failure banner (frame 5) and the empty states.
 *
 * Copy only through deck ids. Names are short names (`M. Reyes`).
 */
import type {
  CandidateSections,
  FriendOf,
  QueueEntryStatus,
  QueueRow,
  SeatEndReason,
  TimekeeperCandidateCard,
} from "@jits/shared/api/timekeeper";
import { shortName } from "@/lib/match-flow/short-name";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";

/** Live queue entries (Part 1 2.3): the ones that hold a place. */
export const LIVE_STATUSES: ReadonlySet<QueueEntryStatus> = new Set(["queued", "asking", "standby", "seated"]);
/** B-05: up to 3 live entries per match. */
export const QUEUE_MAX = 3;
/** B-05: at most 2 live entries added by one athlete. */
export const ADDER_MAX = 2;
/** Search runs on the server from this many letters (B-17, `search_min_chars`). */
export const SEARCH_MIN_CHARS = 3;
/** The seat-failure banner (frame 5) shows for a seat that ended this recently on the server's clock. */
export const SEAT_FAIL_BANNER_MS = 90_000;

export type ViewerSide = "challenger" | "opponent";

/** Who is looking, and the other athlete's short name (`{athlete_b}` from the viewer's side). */
export interface ViewerCtx {
  viewerId: string;
  side: ViewerSide;
  otherId: string;
  otherShort: string;
}

// ---------------------------------------------------------------------------
// The queue
// ---------------------------------------------------------------------------

/** What a queue row shows at its right edge. */
export type QueueMark =
  | { kind: "queued" }
  | { kind: "sent"; at: string | null }
  | { kind: "seen"; at: string | null }
  | { kind: "said_no" }
  | { kind: "no_answer"; askAgain: boolean }
  | { kind: "standby" };

/** True when this person has a later entry in the queue (they were asked again). */
function supersededBy(row: QueueRow, rows: readonly QueueRow[]): boolean {
  return rows.some((r) => r.athleteId === row.athleteId && r.entryId !== row.entryId && r.entryId > row.entryId);
}

/**
 * The rows the queue card draws, by position: every live entry except the
 * seated one (it has its own card, frame 4), and the closed SAID NO and NO
 * ANSWER entries that were not asked again (frame 3b). Removed, skipped,
 * released and ended seats are not rows (an ended seat is the frame 5
 * banner).
 */
export function visibleQueue(rows: readonly QueueRow[] | null | undefined): QueueRow[] {
  const all = rows ?? [];
  return all
    .filter((r) => {
      if (r.status === "seated") return false;
      if (LIVE_STATUSES.has(r.status)) return true;
      if (r.status === "declined" || r.status === "no_answer" || r.status === "update_required") return !supersededBy(r, all);
      return false;
    })
    .sort((a, b) => a.position - b.position || a.entryId - b.entryId);
}

/** How many live entries there are, in all and by each athlete. */
export interface QueueRoom {
  live: number;
  mine: number;
  theirs: number;
  /** Places left in the queue (3 minus the live entries). */
  free: number;
  /** How many more this viewer may add now (their own cap and the free places). */
  myLeft: number;
  /** How many more the other athlete may add now. */
  theirLeft: number;
}

export function queueRoom(rows: readonly QueueRow[] | null | undefined, ctx: Pick<ViewerCtx, "viewerId" | "otherId">): QueueRoom {
  const live = (rows ?? []).filter((r) => LIVE_STATUSES.has(r.status));
  const mine = live.filter((r) => r.addedBy === ctx.viewerId).length;
  const theirs = live.filter((r) => r.addedBy === ctx.otherId).length;
  const free = Math.max(0, QUEUE_MAX - live.length);
  return {
    live: live.length,
    mine,
    theirs,
    free,
    myLeft: Math.max(0, Math.min(ADDER_MAX - mine, free)),
    theirLeft: Math.max(0, Math.min(ADDER_MAX - theirs, free)),
  };
}

/**
 * A row's mark. "Ask again" (B-49) only on a NO ANSWER entry that was never
 * asked again (a re-add is once per match: the person has no `reask` entry),
 * and only while this viewer has room to add.
 */
export function queueMark(row: QueueRow, rows: readonly QueueRow[], room: QueueRoom): QueueMark | null {
  switch (row.status) {
    case "queued":
      return { kind: "queued" };
    case "asking":
      return row.openedAt ? { kind: "seen", at: row.expiresAt } : { kind: "sent", at: row.expiresAt };
    case "standby":
      return { kind: "standby" };
    case "declined":
    case "update_required":
      return { kind: "said_no" };
    case "no_answer": {
      const reasked = rows.some((r) => r.athleteId === row.athleteId && (r.source === "reask" || r.entryId > row.entryId));
      return { kind: "no_answer", askAgain: !reasked && row.source !== "reask" && room.myLeft > 0 };
    }
    default:
      return null;
  }
}

/** The mark's words (upper-case style is the caller's): QUEUED, SENT, SEEN, SAID NO, NO ANSWER, STANDBY. */
export function markWords(mark: QueueMark): string {
  switch (mark.kind) {
    case "queued":
      return C["TKS-053"];
    case "sent":
      return C["TKS-066"];
    case "seen":
      return C["TKS-051"];
    case "said_no":
      return C["TKS-062"];
    case "no_answer":
      return C["TKS-063"];
    case "standby":
      return C["TKS-079"];
  }
}

/** The person asked right now (status `asking`), else the next on standby: the `{bench}` of frame 5. */
export function nowAsking(rows: readonly QueueRow[] | null | undefined): QueueRow | null {
  const all = rows ?? [];
  return all.find((r) => r.status === "asking") ?? all.find((r) => r.status === "standby") ?? null;
}

// ---------------------------------------------------------------------------
// Relation tags (D-13), from the viewer's side
// ---------------------------------------------------------------------------

/** What a person row knows about its relation to the two athletes (a candidate card or a queue row). */
export interface RelationInput {
  timedForChallengerCount: number;
  timedForOpponentCount: number;
  friendOf: FriendOf;
  sameGym: boolean;
  /** Whose pick or add this person is: a side, or null. */
  pickedBy: ViewerSide | null;
  /** The shipped band id ("on_the_mat" or another band); null is NOT NEARBY. Undefined: not known (a queue row). */
  distanceBand?: string | null;
  isLive?: boolean;
}

export interface RelationLines {
  /** ON THE MAT, OFFLINE, or null. */
  location: string | null;
  /** The one relation tag (TIMED, a pick, a friend, MEMBER), or null. */
  relation: string | null;
  /** NOT NEARBY, drawn as a neutral boxed tag (Round 4 D: neutral ink, never amber). */
  notNearby: boolean;
}

export type RelationContext = "candidate" | "queue" | "seated" | "search";

/**
 * The TIMED tag (R-2 counts): the challenger reads "TIMED {n} OF YOUR
 * MATCHES · {m} OF {OPP}'S" (frame 2, 4), the other athlete "TIMED {n} OF
 * {A}'S MATCHES · {m} OF YOURS" (frame 3b); a queue row on the challenger's
 * phone whose other count is 0 reads the short "TIMED {n} OF YOUR MATCHES"
 * (frame 3). Null when neither athlete was timed by this person.
 */
export function timedTag(r: Pick<RelationInput, "timedForChallengerCount" | "timedForOpponentCount">, ctx: Pick<ViewerCtx, "side" | "otherShort">, context: RelationContext): string | null {
  const mine = ctx.side === "challenger" ? r.timedForChallengerCount : r.timedForOpponentCount;
  const theirs = ctx.side === "challenger" ? r.timedForOpponentCount : r.timedForChallengerCount;
  if (mine <= 0 && theirs <= 0) return null;
  if (ctx.side === "opponent") return C["TKS-061"]({ n: String(theirs), m: String(mine), athleteA: ctx.otherShort });
  if (context === "queue" && theirs === 0) return C["TKS-014"]({ n: String(mine) });
  return C["TKS-034"]({ n: String(mine), m: String(theirs), athleteB: ctx.otherShort });
}

/**
 * The lines under a person's name: where they are (ON THE MAT, or OFFLINE
 * for someone not live), then one relation tag in this order: TIMED, whose
 * pick at the same gym ("YOUR PICK · SAME GYM", "{OPP}'S PICK · SAME GYM"),
 * whose friend ("YOUR FRIEND", "{A}'S FRIEND"), and MEMBER for a search
 * result with no relation (frame 6). NOT NEARBY is a separate neutral tag.
 */
export function relationLines(r: RelationInput, ctx: Pick<ViewerCtx, "side" | "otherShort">, context: RelationContext): RelationLines {
  const known = r.distanceBand !== undefined;
  let location: string | null = null;
  if (r.distanceBand === "on_the_mat") location = C["TKS-013"];
  else if (known && r.isLive === false && context !== "search") location = C["TKS-018"];
  let relation = timedTag(r, ctx, context);
  if (!relation && r.pickedBy) {
    // A pick from the same gym says so (TKS-065, TKS-055); any other pick still says whose (TKS-N24, TKS-N25; PM-TKS-88 m-8).
    const mine = r.pickedBy === ctx.side;
    if (r.sameGym) relation = mine ? C["TKS-065"] : C["TKS-055"]({ athleteB: ctx.otherShort });
    else relation = mine ? C["TKS-N24"] : C["TKS-N25"]({ athleteB: ctx.otherShort });
  }
  if (!relation && r.friendOf) {
    const mineToo = r.friendOf === "both" || r.friendOf === ctx.side;
    relation = mineToo ? C["TKS-037"] : C["TK-P5b"](ctx.otherShort);
  }
  if (!relation && context === "search") relation = C["TKS-087"];
  return { location, relation, notNearby: known && r.distanceBand === null };
}

/** A queue row's pick side: who added it. */
export function rowSide(row: Pick<QueueRow, "addedBy" | "pickedBy">, ctx: Pick<ViewerCtx, "viewerId" | "side" | "otherId">): ViewerSide | null {
  if (row.pickedBy) return row.pickedBy;
  if (row.addedBy === ctx.viewerId) return ctx.side;
  if (row.addedBy === ctx.otherId) return ctx.side === "challenger" ? "opponent" : "challenger";
  return null;
}

// ---------------------------------------------------------------------------
// The lines and labels
// ---------------------------------------------------------------------------

/**
 * The lines under "Who's timing?": the challenger reads "Pick up to 3. We
 * ask them one at a time." and, before anyone is queued, "You challenged,
 * you pick. {Opp} can ask too." (frame 2); the other athlete reads "{A} is
 * picking a timekeeper. You can ask someone too." once the challenger has
 * queued someone (frame 3b), otherwise the lead.
 */
export function leadLines(rows: readonly QueueRow[] | null | undefined, ctx: ViewerCtx): string[] {
  const all = rows ?? [];
  if (ctx.side === "challenger") {
    return all.some((r) => LIVE_STATUSES.has(r.status)) ? [C["TKS-027"]] : [C["TKS-027"], C["TKS-028"]({ athleteB: ctx.otherShort })];
  }
  return all.some((r) => r.addedBy === ctx.otherId) ? [C["TKS-058"]({ athleteA: ctx.otherShort })] : [C["TKS-027"]];
}

/**
 * The queue card's line: "1:00 each. If they say no or don't answer, we ask
 * the next one." (frame 3), or, once someone said no and someone did not
 * answer, "{A} said no. {B} didn't answer. {n} places free." (frame 3b)
 * with the most recent of each.
 */
export function queueSummary(rows: readonly QueueRow[], room: QueueRoom): string {
  const latest = (s: QueueEntryStatus[]) =>
    [...rows].filter((r) => s.includes(r.status)).sort((a, b) => (b.closedAt ?? "").localeCompare(a.closedAt ?? "") || b.entryId - a.entryId)[0];
  const no = latest(["declined", "update_required"]);
  const lapsed = latest(["no_answer"]);
  if (no && lapsed && room.free > 0) {
    return C["TKS-060"]({ a: shortName(no.displayName), b: shortName(lapsed.displayName), n: String(room.free) });
  }
  return C["TKS-050"];
}

/** The picks line under the list: "{n} OF YOUR 2 PICKS · {OPP} CAN ADD {k}" (frame 2). */
export function picksLine(room: QueueRoom, picked: number, ctx: Pick<ViewerCtx, "otherShort">): string {
  const k = Math.max(0, Math.min(room.theirLeft, room.free - picked));
  return C["TKS-039"]({ n: String(room.mine + picked), athleteB: ctx.otherShort, k: String(k) });
}

/**
 * The one primary while people are picked: "Ask {Name} + {n}" for two or more
 * picks (frame 2), "Add {Name}" for one (frame 3b). Null with no pick.
 */
export function primaryLabel(pickedNames: readonly string[]): string | null {
  if (pickedNames.length === 0) return null;
  const first = shortName(pickedNames[0]);
  if (pickedNames.length === 1) return C["TKS-068"]({ hereNow: first });
  return C["TKS-040"]({ timekeeper: first, n: String(pickedNames.length - 1) });
}

// ---------------------------------------------------------------------------
// Seat failure (frame 5)
// ---------------------------------------------------------------------------

export type SeatFailure = { kind: "next"; failed: string; next: string } | { kind: "empty"; failed: string };

/** Ended seats that are failures (not the athletes' own swap). */
const FAILED: ReadonlySet<SeatEndReason> = new Set(["left_prestart", "away_prestart", "seat_failed", "camera_denied", "consent_refused"]);

/**
 * A fresh pre-Start seat failure while nobody is seated: "{TK} can't film.
 * We asked {Next}." when the queue asked someone (frame 5, B-10), else the
 * shipped TK-D1 "{name} left. Pick a new timekeeper." (an empty queue). A
 * swap is the athletes' own choice and shows nothing (R-5). Fresh means it
 * ended within `SEAT_FAIL_BANNER_MS` on the server's clock.
 */
export function seatFailure(rows: readonly QueueRow[] | null | undefined, seated: boolean, nowMs: number): SeatFailure | null {
  if (seated) return null;
  const ended = (rows ?? [])
    .filter((r) => r.status === "seat_ended" && r.seatEndReason && FAILED.has(r.seatEndReason) && r.closedAt)
    .sort((a, b) => Date.parse(b.closedAt as string) - Date.parse(a.closedAt as string))[0];
  if (!ended) return null;
  const at = Date.parse(ended.closedAt as string);
  if (!Number.isFinite(at) || nowMs - at > SEAT_FAIL_BANNER_MS) return null;
  const next = nowAsking(rows);
  const failed = shortName(ended.displayName);
  return next ? { kind: "next", failed, next: shortName(next.displayName) } : { kind: "empty", failed };
}

export function seatFailureText(f: SeatFailure): string {
  return f.kind === "next" ? C["TKS-081"]({ timekeeper: f.failed, bench: f.next }) : C["TK-D1"](f.failed);
}

// ---------------------------------------------------------------------------
// The lists
// ---------------------------------------------------------------------------

export interface FinderSections {
  recent: TimekeeperCandidateCard[];
  hereNow: TimekeeperCandidateCard[];
  friends: TimekeeperCandidateCard[];
  /** Nobody recent and nobody here: frame 6 (PULL TO REFRESH, the keep-looking line, Leave match). */
  nobodyHere: boolean;
}

/**
 * The three sections without anyone already in this match's queue (their
 * row is in the queue card, or they said no; a NO ANSWER person is asked
 * again from their queue row).
 */
export function finderSections(s: CandidateSections | null): FinderSections | null {
  if (!s) return null;
  const free = (c: TimekeeperCandidateCard) => c.queueStatus == null;
  const recent = s.recent.filter(free);
  const hereNow = s.hereNow.filter(free);
  const friends = s.friends.filter(free);
  return { recent, hereNow, friends, nobodyHere: recent.length === 0 && hereNow.length === 0 };
}

/** A candidate's pick side. */
export function cardSide(c: Pick<TimekeeperCandidateCard, "pickedBy">): ViewerSide | null {
  return c.pickedBy;
}

/** The search runs from 3 letters (after trimming). */
export function searchable(query: string): boolean {
  return query.trim().length >= SEARCH_MIN_CHARS;
}

/** At or under 2:00 the deadline chip is bold with the full amber rule (MI-1). */
export const DEADLINE_EMPHASIS_S = 120;
