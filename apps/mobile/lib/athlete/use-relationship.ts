import * as React from "react";
import { useFocusEffect } from "expo-router";
import { supabase } from "@/lib/supabase/client";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  declineFriendRequest,
  getAthleteRelationship,
  RELATIONSHIP_OFF,
  sendFriendRequest,
  type Relationship,
} from "@jits/shared/api/friend-requests";
import { removeFriend } from "@jits/shared/api/friends";
import { notifyFriendsChanged } from "@/lib/invites/use-friend-ids";
import { notifyFriendRequestsChanged, subscribeFriendRequestsChanged } from "@/lib/friends/friend-requests-signal";
import { noteBlocked, refreshBlocks } from "@/lib/moderation/block-store";
import { MODERATION_COPY } from "@/lib/moderation/moderation-copy";
import { useForegroundEffect } from "@/lib/highlight/highlight-store";
import { toast } from "@/components/ui";

/**
 * The viewer's friend relationship with one athlete (PFA M-1, contract 5 and
 * 6): read per athlete and again on every focus and foreground, changed
 * optimistically by the profile's relationship button, rolled back with the
 * server's message when a write fails. One write at a time, and a read never
 * lands over a newer write (each act bumps a write counter at its start and
 * its end; a read that started under an older count is dropped).
 *
 * Friend requests signal (`lib/friends/friend-requests-signal.ts`): a write
 * that succeeds raises it, so the bell, its badge and the Friends screen
 * re-read; and the button re-reads when anyone else raises it (the Friends
 * screen accepted or declined this athlete, a friend request push arrived).
 * The hook's own raise is ignored: it is tagged with the write count it was
 * raised under, and the write's settle read already covers it.
 */

/** `decline_block`: Decline and block from the incoming request sheet (board SHIP-FR-17). */
export type RelationshipAction = "send" | "cancel" | "accept" | "decline" | "decline_block" | "unfriend";

/** The state the screen shows the instant an action is tapped. */
export function optimisticRelationship(rel: Relationship, action: RelationshipAction): Relationship {
  switch (action) {
    case "send":
      return { ...rel, status: "outgoing" };
    case "accept":
      return { ...rel, status: "friends", requestId: null };
    case "cancel":
    case "decline":
    case "unfriend":
      return { ...rel, status: "none", requestId: null };
    case "decline_block":
      return { ...rel, status: "blocked", requestId: null, canRequest: false };
  }
}

/** Copy for an unfriend that failed (`remove_friend` does not map to a DomainError). */
export const UNFRIEND_FAILED = "Couldn't unfriend. Check your connection and try again.";

type Outcome = { ok: true; next?: Partial<Relationship> } | { ok: false; message: string };

async function run(athleteId: string, action: RelationshipAction): Promise<Outcome> {
  if (action === "unfriend") {
    const res = await removeFriend(supabase, athleteId);
    return res.ok ? { ok: true } : { ok: false, message: UNFRIEND_FAILED };
  }
  const res =
    action === "send"
      ? await sendFriendRequest(supabase, athleteId)
      : action === "cancel"
        ? await cancelFriendRequest(supabase, athleteId)
        : action === "accept"
          ? await acceptFriendRequest(supabase, athleteId)
          : await declineFriendRequest(supabase, athleteId, action === "decline_block" ? { block: true } : undefined);
  if (!res.ok) return { ok: false, message: res.error.message };
  if (action === "decline_block" && "blocked" in res.data) {
    return { ok: true, next: res.data.blocked ? { status: "blocked", requestId: null, canRequest: false } : { status: "none", requestId: null } };
  }
  // Mutual auto-accept: the athlete had already asked us.
  if (action === "send" && "status" in res.data && res.data.status === "friends") {
    return { ok: true, next: { status: "friends", requestId: null } };
  }
  if (action === "send" && "requestId" in res.data) return { ok: true, next: { requestId: res.data.requestId } };
  return { ok: true };
}

export interface UseRelationshipResult {
  /** Null until the first read lands (and on your own profile). */
  relationship: Relationship | null;
  busy: boolean;
  act: (action: RelationshipAction) => void;
}

/**
 * `athleteId` is null on your own profile and while a block hides the
 * profile: then nothing is read. A failed read reads as off (no button).
 * `athleteName` names them in the toast after Decline and block.
 */
export function useRelationship(athleteId: string | null, athleteName = "this athlete"): UseRelationshipResult {
  const [relationship, setRelationship] = React.useState<Relationship | null>(null);
  const [busy, setBusy] = React.useState(false);
  const relRef = React.useRef<Relationship | null>(null);
  const busyRef = React.useRef(false);
  const seq = React.useRef(0);
  /** Bumped when a write starts and when it settles: a read begun under an older count is stale. */
  const writes = React.useRef(0);
  /** The write count while this hook raises the friend requests signal, else -1. */
  const ownSignal = React.useRef(-1);
  const nameRef = React.useRef(athleteName);
  nameRef.current = athleteName;

  const commit = React.useCallback((next: Relationship | null) => {
    relRef.current = next;
    setRelationship(next);
  }, []);

  const read = React.useCallback(
    (id: string, mine: number) => {
      const w = writes.current;
      const fresh = () => mine === seq.current && w === writes.current && !busyRef.current;
      void getAthleteRelationship(supabase, id)
        .then((res) => {
          // A write started or settled since: a later read (its own settle read) wins.
          if (!fresh()) return;
          commit(res.ok ? res.data : relRef.current ?? RELATIONSHIP_OFF);
        })
        .catch(() => {
          if (fresh() && !relRef.current) commit(RELATIONSHIP_OFF);
        });
    },
    [commit],
  );

  React.useEffect(() => {
    const mine = ++seq.current;
    commit(null);
    busyRef.current = false;
    setBusy(false);
    if (athleteId) read(athleteId, mine);
    return () => {
      seq.current += 1;
    };
  }, [athleteId, read, commit]);

  const act = React.useCallback(
    (action: RelationshipAction) => {
      const prev = relRef.current;
      if (!athleteId || !prev || busyRef.current) return;
      if (action === "send" && !prev.canRequest) return;
      const mine = seq.current;
      writes.current += 1;
      busyRef.current = true;
      setBusy(true);
      commit(optimisticRelationship(prev, action));
      void run(athleteId, action)
        .catch((): Outcome => ({ ok: false, message: action === "unfriend" ? UNFRIEND_FAILED : "Something went wrong." }))
        .then((out) => {
          if (mine !== seq.current) return;
          // Any read begun while this write was in flight may predate it.
          writes.current += 1;
          busyRef.current = false;
          setBusy(false);
          if (!out.ok) {
            commit(prev);
            toast.error(out.message);
            return;
          }
          if (out.next && relRef.current) commit({ ...relRef.current, ...out.next });
          // Decline and block: the block store learns of the block at once (the
          // server confirmed it), so the profile hides like any block even if
          // the re-read below fails.
          const blockedNow = out.next?.status === "blocked";
          if (blockedNow) noteBlocked(athleteId, nameRef.current);
          // The bell, its badge and the Friends screen re-read; this hook skips its own raise.
          ownSignal.current = writes.current;
          try {
            notifyFriendRequestsChanged();
          } finally {
            ownSignal.current = -1;
          }
          if (action === "accept" || action === "unfriend" || out.next?.status === "friends") notifyFriendsChanged();
          if (blockedNow) {
            toast.success(MODERATION_COPY.blocked(nameRef.current));
            notifyFriendsChanged();
            void refreshBlocks();
          }
          // Settle what the optimistic state cannot know (a new cooldown, the request id).
          read(athleteId, mine);
        });
    },
    [athleteId, commit, read],
  );

  // Back on the profile, or back in the app: the athlete may have answered meanwhile.
  const reread = React.useCallback(() => {
    if (athleteId && relRef.current && !busyRef.current) read(athleteId, seq.current);
  }, [athleteId, read]);
  useFocusEffect(reread);
  useForegroundEffect(reread);

  // Someone else changed the requests (the Friends screen, a push): re-read, unless it is this hook's own write.
  React.useEffect(
    () =>
      subscribeFriendRequestsChanged(() => {
        if (ownSignal.current !== -1 && ownSignal.current === writes.current) return;
        reread();
      }),
    [reread],
  );

  return { relationship, busy, act };
}
