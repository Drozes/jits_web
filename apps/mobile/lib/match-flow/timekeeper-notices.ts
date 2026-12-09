/**
 * The released-timekeeper notices on Home (P-TKS-02 frames 2b, 2c and 2d;
 * plan 5.4 "Timekeeper-to-athlete step", slice A part): a standby person
 * who was not needed, a seated timekeeper the athletes swapped, and a seat
 * that ended before the start for a reason (C11). A plain store with no
 * reads and no navigation, so the notification handlers can feed it.
 *
 * Fed by:
 *  - the notification handlers, on a `timekeeper_standby_released` or
 *    `timekeeper_seat_ended` push (foreground receipt or tap);
 *  - the standby hook (`use-timekeeper-standby.ts`), when a standby ends
 *    without an ask and without the athlete's own "Not now";
 *  - Home's read of `get_my_timekeeping_match().ended_seat` (a cold start,
 *    or the return from the match screen after the seat ended).
 *
 * Each notice is shown once per (match, kind, reason): a second feed of the
 * same event (the push and the read) is ignored, and a dismissed notice
 * never comes back. Whether the athlete was live going in is the live
 * intent when the notice is built (`getLiveIntent().live`): entering a match
 * takes the athlete offline without changing the intent, and leaving it
 * restores live only when the intent is live, so the intent is the same
 * value the match exit uses. Live going in: the notice says "You're still
 * live"; otherwise it carries a secondary "Go live".
 *
 * Also a tiny signal for the standby hook: the handlers ask it to re-read on
 * a `timekeeper_standby*` push (`requestTimekeeperStandbyRefresh`).
 */
import { useSyncExternalStore } from "react";
import type { EndedSeat } from "@jits/shared/api/timekeeper";
import { getLiveIntent } from "@/lib/arena/arena-store";
import { TIMEKEEPER_COPY as C } from "./timekeeper-copy";

export type SeatEndedReason = EndedSeat["reason"];
export type TimekeeperNoticeKind = "standby_released" | "seat_ended";

export const SEAT_ENDED_REASONS: readonly SeatEndedReason[] = [
  "away_prestart",
  "seat_failed",
  "camera_denied",
  "consent_refused",
  "swapped",
];

export interface TimekeeperNotice {
  key: string;
  kind: TimekeeperNoticeKind;
  matchId: string;
  /** `seat_ended` only. */
  reason: SeatEndedReason | null;
  /** The seated timekeeper's full name (`standby_released`), when known. */
  timekeeperName: string | null;
  /** Live going in (the live intent when the notice was built). */
  live: boolean;
}

export interface TimekeeperNoticeInput {
  kind: TimekeeperNoticeKind;
  matchId: string;
  reason?: SeatEndedReason | null;
  timekeeperName?: string | null;
}

let current: TimekeeperNotice | null = null;
/** Every key ever posted in this process (posted, shown or dismissed): a repeat is ignored. */
const postedKeys = new Set<string>();
const listeners = new Set<() => void>();
/** The seated timekeeper's name per standby match, noted by the standby hook (the release push carries no name). */
const standbyNames = new Map<string, string>();
const standbyRefreshListeners = new Set<() => void>();

function notify(): void {
  for (const l of [...listeners]) l();
}

export function noticeKey(input: Pick<TimekeeperNoticeInput, "kind" | "matchId" | "reason">): string {
  return `${input.kind}:${input.matchId}:${input.reason ?? ""}`;
}

/** Post a notice; a repeat of an event already posted is ignored. Returns whether it was posted. */
export function postTimekeeperNotice(input: TimekeeperNoticeInput): boolean {
  if (!input.matchId) return false;
  if (input.kind === "seat_ended" && !(input.reason && SEAT_ENDED_REASONS.includes(input.reason))) return false;
  const key = noticeKey(input);
  if (postedKeys.has(key)) return false;
  postedKeys.add(key);
  let live = false;
  try {
    live = getLiveIntent().live === true;
  } catch {
    live = false;
  }
  current = {
    key,
    kind: input.kind,
    matchId: input.matchId,
    reason: input.kind === "seat_ended" ? (input.reason ?? null) : null,
    timekeeperName: input.timekeeperName?.trim() ? input.timekeeperName.trim() : null,
    live,
  };
  notify();
  return true;
}

/** The notice to show, or null. */
export function getTimekeeperNotice(): TimekeeperNotice | null {
  return current;
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function useTimekeeperNotice(): TimekeeperNotice | null {
  return useSyncExternalStore(subscribe, getTimekeeperNotice, getTimekeeperNotice);
}

/** Gone for good (Go live, or seen on Home). */
export function dismissTimekeeperNotice(key: string): void {
  if (current?.key !== key) return;
  current = null;
  notify();
}

/** The standby hook notes who is timing a match the athlete stands by for. */
export function noteStandbyTimekeeper(matchId: string, name: string): void {
  if (matchId && name.trim()) standbyNames.set(matchId, name.trim());
}

/** The seated timekeeper's name of a match the athlete stood by for, when known. */
export function standbyTimekeeperName(matchId: string): string | null {
  return standbyNames.get(matchId) ?? null;
}

/** Ask the standby hook to re-read now (a `timekeeper_standby*` push). */
export function requestTimekeeperStandbyRefresh(): void {
  for (const l of [...standbyRefreshListeners]) l();
}

export function subscribeTimekeeperStandbyRefresh(cb: () => void): () => void {
  standbyRefreshListeners.add(cb);
  return () => {
    standbyRefreshListeners.delete(cb);
  };
}

// ---------------------------------------------------------------------------
// Copy (pure): every string comes from the deck.
// ---------------------------------------------------------------------------

/**
 * Splits a deck string into everything before its last sentence and the
 * last sentence ("A. B." gives ["A.", "B."]). Used where the deck holds a
 * sentence only inside a longer entry (requested as ids of their own).
 */
export function splitLastSentence(text: string): [string, string] {
  const i = text.lastIndexOf(". ", text.length - 2);
  if (i < 0) return ["", text];
  return [text.slice(0, i + 1), text.slice(i + 2)];
}

/** "You were away ... asked the next person." (the first sentence of TKS-113). */
export function awayReasonSentence(): string {
  return splitLastSentence(C["TKS-113"])[0];
}

/** "Nothing counts against you." (the last sentence of TKS-113). */
export function nothingCountsSentence(): string {
  return splitLastSentence(C["TKS-113"])[1];
}

/**
 * "The athletes went with someone else. Thanks for being up for it." (TKS-111
 * without TKS-V04). If the deck ever stops ending TKS-111 with TKS-V04, the
 * body is empty rather than the full TKS-111, which would claim "You're
 * still live" next to "Go live" (review A r1 n-1).
 */
export function swappedNotLiveBody(): string {
  const full: string = C["TKS-111"];
  const suffix = ` ${C["TKS-V04"]}`;
  return full.endsWith(suffix) ? full.slice(0, full.length - suffix.length) : "";
}

function seatEndedReasonSentence(reason: SeatEndedReason): string {
  switch (reason) {
    case "away_prestart":
      return awayReasonSentence();
    case "seat_failed":
      return C["TKS-V06"];
    case "camera_denied":
      return C["TKS-V05"];
    case "consent_refused":
      return C["TKS-V07"];
    default:
      return "";
  }
}

export interface NoticeCopy {
  title: string;
  /** One paragraph; empty when nothing is known to say. */
  body: string;
  /** Not live going in: a secondary "Go live" (TKS-114). */
  goLive: boolean;
}

/**
 * The words of a notice (P-TKS-02 frames 2b, 2c, 2d; PM-TKS-11 item 1):
 *  - standby released: "Not needed this time." and "{TK} is timing this
 *    one. Thanks for being up for it." (when the name is known; else
 *    TKS-N22 "Someone else is timing this one. ...", PM-TKS-88 m-7), then
 *    "You're still live, ..." when live, else Go live;
 *  - swapped: "Not needed this time" and TKS-111 when live, else its first
 *    two sentences and Go live;
 *  - any other seat end: TK-K17, the reason's sentence, then "Nothing
 *    counts against you, and you're still live." when live, else "Nothing
 *    counts against you." and Go live.
 */
export function noticeCopy(n: Pick<TimekeeperNotice, "kind" | "reason" | "timekeeperName" | "live">, short: (name: string) => string): NoticeCopy {
  if (n.kind === "standby_released") {
    const parts: string[] = [];
    parts.push(n.timekeeperName ? C["TKS-V03"]({ timekeeper: short(n.timekeeperName) }) : C["TKS-N22"]);
    if (n.live) parts.push(C["TKS-V04"]);
    return { title: C["TKS-V02"], body: parts.join(" "), goLive: !n.live };
  }
  if (n.reason === "swapped") {
    return { title: C["TKS-110"], body: n.live ? C["TKS-111"] : swappedNotLiveBody(), goLive: !n.live };
  }
  const reason = n.reason ? seatEndedReasonSentence(n.reason) : "";
  const tail = n.live ? C["TKS-V08"] : nothingCountsSentence();
  return { title: C["TK-K17"], body: [reason, tail].filter(Boolean).join(" "), goLive: !n.live };
}

/** Test-only: forget every notice, key and listener. */
export function __resetTimekeeperNoticesForTests(): void {
  current = null;
  postedKeys.clear();
  standbyNames.clear();
  listeners.clear();
  standbyRefreshListeners.clear();
}
