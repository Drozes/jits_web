/**
 * The signed-in athlete's open friend requests (PFA Track 3, M-3), one store
 * for the Friends screen's Requests section, the bell and the notification
 * settings toggle.
 *
 * - Read through `getFriendRequests()`. While `friend_requests_enabled` is
 *   off the wrapper returns `enabled:false` (and a backend without the RPCs
 *   reads the same), so every consumer hides its friend request UI.
 * - Re-read on every mount of a consumer, on `refresh()`, and when a
 *   `friend_request` / `friend_accepted` push arrives in the foreground
 *   (`notifyFriendRequestsChanged`, raised by the push handler).
 * - Mutations are optimistic: the row leaves the list at once and comes back
 *   if the call fails. A FRIEND_REQUEST_NOT_FOUND means the request is gone
 *   already (expired, cancelled, answered elsewhere), so the row stays gone
 *   and the list is re-read.
 * - While a mutation on an athlete is in flight, every read drops that
 *   athlete's rows: a refresh that reached the server before the mutation
 *   (so it still lists the row) cannot bring the row back. The filter lifts
 *   when the mutation settles; if a read started while it was in flight, that
 *   read (which may answer after the settle, from before the mutation) is
 *   dropped and exactly one fresh read is issued.
 * - A mutation that succeeds raises `notifyFriendRequestsChanged`, so a
 *   mounted profile of that athlete (`lib/athlete/use-relationship.ts`)
 *   re-reads its friend button. The store skips its own raise (its rows are
 *   already patched).
 * - Keyed by athlete: another athlete signing in starts from an empty store.
 */
import * as React from "react";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  declineFriendRequest,
  getFriendRequests,
  type FriendRequest,
  type FriendRequests,
} from "@jits/shared/api/friend-requests";
import type { DomainError, Result } from "@jits/shared/api/errors";
import { supabase } from "@/lib/supabase/client";
import { notifyFriendRequestsChanged, subscribeFriendRequestsChanged } from "./friend-requests-signal";

export interface FriendRequestsState {
  athleteId: string | null;
  /** Null until the first read for this athlete applied. */
  data: FriendRequests | null;
  /** The last read failed (the previous data, if any, is kept). */
  error: boolean;
}

const EMPTY: FriendRequestsState = { athleteId: null, data: null, error: false };

let state: FriendRequestsState = EMPTY;
const listeners = new Set<() => void>();
/** Only the newest read may write (a slow read never overwrites a newer one). */
let readSeq = 0;
let signalUnsubscribe: (() => void) | null = null;
let mounted = 0;
/** True while the store itself raises the signal: its own listener skips that raise. */
let raising = false;
/** Mutations in flight, by the other athlete's id (a count, so overlapping calls nest). */
const pending = new Map<string, number>();
/** Athletes held when a read started: that read may predate their mutation. */
const readDuringHold = new Set<string>();

function holdPending(otherId: string): void {
  pending.set(otherId, (pending.get(otherId) ?? 0) + 1);
}

/**
 * Settle one mutation on `otherId`. Returns true when the last hold on it
 * lifts and a read started while it was held: every read in flight is then
 * dropped (it may answer from before the mutation, and the filter no longer
 * hides the row) and the caller issues one fresh read.
 */
function releasePending(otherId: string): boolean {
  const n = (pending.get(otherId) ?? 0) - 1;
  if (n > 0) {
    pending.set(otherId, n);
    return false;
  }
  pending.delete(otherId);
  if (!readDuringHold.delete(otherId)) return false;
  readSeq += 1;
  return true;
}

/** A read's rows minus every athlete with a mutation in flight. */
function withoutPending(d: FriendRequests): FriendRequests {
  if (pending.size === 0) return d;
  const keep = (r: FriendRequest) => !pending.has(r.athleteId);
  return { ...d, incoming: d.incoming.filter(keep), outgoing: d.outgoing.filter(keep) };
}

function set(next: FriendRequestsState): void {
  state = next;
  for (const fn of [...listeners]) fn();
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function getSnapshot(): FriendRequestsState {
  return state;
}

/** Re-read the open requests for `athleteId` (the current athlete when omitted). */
export async function refreshFriendRequests(athleteId: string | null = state.athleteId): Promise<void> {
  if (!athleteId) return;
  if (state.athleteId !== athleteId) set({ ...EMPTY, athleteId });
  const id = ++readSeq;
  for (const otherId of pending.keys()) readDuringHold.add(otherId);
  const res = await getFriendRequests(supabase);
  if (id !== readSeq || state.athleteId !== athleteId) return;
  if (res.ok) set({ athleteId, data: withoutPending(res.data), error: false });
  else set({ ...state, error: true });
}

function patch(athleteId: string, fn: (d: FriendRequests) => FriendRequests): void {
  if (state.athleteId !== athleteId || !state.data) return;
  // Any read in flight started before this change: it must not undo it.
  readSeq += 1;
  set({ ...state, data: fn(state.data) });
}

const without = (rows: FriendRequest[], otherId: string) => rows.filter((r) => r.athleteId !== otherId);

/** Put a row back where it was (newest first), unless it is already there. */
function restore(rows: FriendRequest[], row: FriendRequest): FriendRequest[] {
  if (rows.some((r) => r.athleteId === row.athleteId)) return rows;
  return [...rows, row].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

type Side = "incoming" | "outgoing";

async function optimistic<T>(
  side: Side,
  otherId: string,
  run: () => Promise<Result<T>>,
): Promise<Result<T>> {
  const athleteId = state.athleteId;
  const row = state.data?.[side].find((r) => r.athleteId === otherId) ?? null;
  if (athleteId) patch(athleteId, (d) => ({ ...d, [side]: without(d[side], otherId) }));
  holdPending(otherId);
  let res: Result<T>;
  let reread = false;
  try {
    res = await run();
  } finally {
    reread = releasePending(otherId);
  }
  // Others showing this pair (a mounted profile's friend button) re-read.
  if (res.ok) {
    raising = true;
    try {
      notifyFriendRequestsChanged();
    } finally {
      raising = false;
    }
  }
  if (!athleteId) return res;
  if (!res.ok) {
    if (res.error.code === "FRIEND_REQUEST_NOT_FOUND") reread = true;
    else if (row) patch(athleteId, (d) => ({ ...d, [side]: restore(d[side], row) }));
  }
  // One read at most, after any restore (a restore drops reads in flight),
  // and only for the athlete still signed in: a read for the one who signed
  // out would reset the store to them and wipe the new athlete's rows.
  if (reread && state.athleteId === athleteId) void refreshFriendRequests(athleteId);
  return res;
}

/** Accept `otherId`'s request to me. */
export function acceptRequest(otherId: string): Promise<Result<{ status: "friends" }>> {
  return optimistic("incoming", otherId, () => acceptFriendRequest(supabase, otherId));
}

/** Decline `otherId`'s request to me (never pushed); `block` also blocks them. */
export function declineRequest(
  otherId: string,
  block = false,
): Promise<Result<{ declined: boolean; blocked: boolean }>> {
  return optimistic("incoming", otherId, () => declineFriendRequest(supabase, otherId, { block }));
}

/** Withdraw my request to `otherId`. */
export function cancelRequest(otherId: string): Promise<Result<{ cancelled: boolean }>> {
  return optimistic("outgoing", otherId, () => cancelFriendRequest(supabase, otherId));
}

export interface UseFriendRequests {
  /** False until loaded, and while the flag is off: hide every friend request UI. */
  enabled: boolean;
  loaded: boolean;
  error: boolean;
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
  refresh: () => Promise<void>;
}

const NO_ROWS: FriendRequest[] = [];

/**
 * The open requests for `athleteId`, read on mount (and whenever the athlete
 * changes). Null athlete: nothing is read and everything is hidden.
 */
export function useFriendRequests(athleteId: string | null | undefined): UseFriendRequests {
  const snap = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const id = athleteId ?? null;

  React.useEffect(() => {
    if (!id) return;
    mounted += 1;
    if (!signalUnsubscribe) {
      signalUnsubscribe = subscribeFriendRequestsChanged(() => {
        if (mounted > 0 && !raising) void refreshFriendRequests();
      });
    }
    void refreshFriendRequests(id);
    return () => {
      mounted -= 1;
    };
  }, [id]);

  const refresh = React.useCallback(() => refreshFriendRequests(id), [id]);
  const mine = id !== null && snap.athleteId === id ? snap : EMPTY;
  const data = mine.data;
  return {
    enabled: data?.enabled === true,
    loaded: data !== null,
    error: mine.error,
    incoming: data?.enabled ? data.incoming : NO_ROWS,
    outgoing: data?.enabled ? data.outgoing : NO_ROWS,
    refresh,
  };
}

/** The message a failed friend request action shows (the DomainError copy, else a plain fallback). */
export function friendRequestErrorMessage(error: DomainError | null | undefined): string {
  return error?.message?.trim() ? error.message : "Something went wrong. Try again.";
}

/** Tests only. */
export function __resetFriendRequestsForTests(): void {
  state = EMPTY;
  readSeq = 0;
  mounted = 0;
  raising = false;
  pending.clear();
  readDuringHold.clear();
  if (signalUnsubscribe) signalUnsubscribe();
  signalUnsubscribe = null;
}
