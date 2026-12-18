import * as React from "react";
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
import { toast } from "@/components/ui";

/**
 * The viewer's friend relationship with one athlete (PFA M-1, contract 5 and
 * 6): read once per athlete, changed optimistically by the profile's
 * relationship button, rolled back with the server's message when a write
 * fails. One write at a time.
 */

export type RelationshipAction = "send" | "cancel" | "accept" | "decline" | "unfriend";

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
          : await declineFriendRequest(supabase, athleteId);
  if (!res.ok) return { ok: false, message: res.error.message };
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
 */
export function useRelationship(athleteId: string | null): UseRelationshipResult {
  const [relationship, setRelationship] = React.useState<Relationship | null>(null);
  const [busy, setBusy] = React.useState(false);
  const relRef = React.useRef<Relationship | null>(null);
  const busyRef = React.useRef(false);
  const seq = React.useRef(0);

  const commit = React.useCallback((next: Relationship | null) => {
    relRef.current = next;
    setRelationship(next);
  }, []);

  const read = React.useCallback(
    (id: string, mine: number) => {
      void getAthleteRelationship(supabase, id)
        .then((res) => {
          // A write started since: its own settle read wins.
          if (mine !== seq.current || busyRef.current) return;
          commit(res.ok ? res.data : relRef.current ?? RELATIONSHIP_OFF);
        })
        .catch(() => {
          if (mine === seq.current && !relRef.current) commit(RELATIONSHIP_OFF);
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
      busyRef.current = true;
      setBusy(true);
      commit(optimisticRelationship(prev, action));
      void run(athleteId, action)
        .catch((): Outcome => ({ ok: false, message: action === "unfriend" ? UNFRIEND_FAILED : "Something went wrong." }))
        .then((out) => {
          if (mine !== seq.current) return;
          busyRef.current = false;
          setBusy(false);
          if (!out.ok) {
            commit(prev);
            toast.error(out.message);
            return;
          }
          if (out.next && relRef.current) commit({ ...relRef.current, ...out.next });
          if (action === "accept" || action === "unfriend" || out.next?.status === "friends") notifyFriendsChanged();
          // Settle what the optimistic state cannot know (a new cooldown, the request id).
          read(athleteId, mine);
        });
    },
    [athleteId, commit, read],
  );

  return { relationship, busy, act };
}
