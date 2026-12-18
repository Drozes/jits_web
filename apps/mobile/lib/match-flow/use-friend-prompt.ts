/**
 * The verdict's friend prompt (PFA Track 3, board SHIP-FR-11): an inline
 * `Add {first name} as a friend?` row. It shows only when ALL hold:
 * - both athletes have confirmed the result (so never on a dispute);
 * - the match is not in timekeeper mode;
 * - `friend_requests_enabled` is on (the relationship read says so);
 * - the relationship is `none` and `canRequest` is true;
 * - it has not been shown before for this opponent (AsyncStorage
 *   `friend-prompt:v1:<opponentId>`, written the first time it shows).
 *
 * Once shown it stays for the rest of this verdict (Add's outcome is drawn in
 * the row) until the athlete dismisses it, or the match side stops holding
 * (a dispute filed later hides it).
 */
import * as React from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  getAthleteRelationship,
  sendFriendRequest,
  type Relationship,
} from "@jits/shared/api/friend-requests";
import { supabase } from "@/lib/supabase/client";
import { toast } from "@/components/ui/toast";
import { friendRequestErrorMessage } from "@/lib/friends/use-friend-requests";
import { notifyFriendRequestsChanged } from "@/lib/friends/friend-requests-signal";
import { notifyFriendsChanged } from "@/lib/invites/use-friend-ids";

export const FRIEND_PROMPT_KEY_PREFIX = "friend-prompt:v1:";

export function friendPromptKey(opponentId: string): string {
  return `${FRIEND_PROMPT_KEY_PREFIX}${opponentId}`;
}

export interface FriendPromptGate {
  bothConfirmed: boolean;
  timekeeperMode: boolean;
  disputed: boolean;
  /** Null until read (or when the read failed). */
  relationship: Relationship | null;
  /** Null until read. */
  alreadyShown: boolean | null;
}

/** The gating matrix, pure. */
export function shouldShowFriendPrompt(g: FriendPromptGate): boolean {
  if (!g.bothConfirmed || g.timekeeperMode || g.disputed) return false;
  if (g.alreadyShown !== false) return false;
  const r = g.relationship;
  return r !== null && r.enabled && r.status === "none" && r.canRequest;
}

/** The first word of a display name ("Luis" from "Luis Ortega"). */
export function promptFirstName(displayName: string | null | undefined): string {
  const first = (displayName ?? "").trim().split(/\s+/)[0];
  return first || "them";
}

export type FriendPromptStatus = "idle" | "sending" | "requested" | "friends";

export interface UseFriendPrompt {
  visible: boolean;
  status: FriendPromptStatus;
  add: () => void;
  dismiss: () => void;
}

/** The match side of the gate, as the verdict knows it. */
export interface FriendPromptMatchGate {
  bothConfirmed: boolean;
  disputed: boolean;
  timekeeperMode: boolean;
}

interface Args extends FriendPromptMatchGate {
  opponentId: string;
}

/** The match side alone: both confirmed, no dispute, not timekeeper mode. */
export function isFriendPromptEligible(g: FriendPromptMatchGate): boolean {
  return g.bothConfirmed && !g.disputed && !g.timekeeperMode;
}

export function useFriendPrompt({ opponentId, bothConfirmed, disputed, timekeeperMode }: Args): UseFriendPrompt {
  const eligible = isFriendPromptEligible({ bothConfirmed, disputed, timekeeperMode });
  const [relationship, setRelationship] = React.useState<Relationship | null>(null);
  const [alreadyShown, setAlreadyShown] = React.useState<boolean | null>(null);
  const [shown, setShown] = React.useState(false);
  const [dismissed, setDismissed] = React.useState(false);
  const [status, setStatus] = React.useState<FriendPromptStatus>("idle");

  // Read only once the match side passes: a timekeeper-mode or disputed
  // verdict never calls the RPC.
  React.useEffect(() => {
    if (!eligible || shown) return;
    let cancelled = false;
    void (async () => {
      let seen = true;
      try {
        seen = (await AsyncStorage.getItem(friendPromptKey(opponentId))) != null;
      } catch {
        // Unreadable storage: treat as shown (never nag twice).
      }
      if (cancelled) return;
      setAlreadyShown(seen);
      if (seen) return;
      const res = await getAthleteRelationship(supabase, opponentId);
      if (!cancelled) setRelationship(res.ok ? res.data : null);
    })();
    return () => {
      cancelled = true;
    };
  }, [eligible, opponentId, shown]);

  const pass = shouldShowFriendPrompt({ bothConfirmed, timekeeperMode, disputed, relationship, alreadyShown });

  // Latch and record the first showing.
  React.useEffect(() => {
    if (!pass || shown) return;
    setShown(true);
    AsyncStorage.setItem(friendPromptKey(opponentId), new Date().toISOString()).catch(() => {});
  }, [pass, shown, opponentId]);

  const add = React.useCallback(() => {
    if (status !== "idle") return;
    setStatus("sending");
    void sendFriendRequest(supabase, opponentId).then((res) => {
      if (!res.ok) {
        setStatus("idle");
        toast.error(friendRequestErrorMessage(res.error));
        return;
      }
      setStatus(res.data.status);
      notifyFriendRequestsChanged();
      if (res.data.status === "friends") notifyFriendsChanged();
    });
  }, [opponentId, status]);

  const dismiss = React.useCallback(() => setDismissed(true), []);

  // The latch keeps it through Add's outcome, but never past the match side:
  // a later dispute (or a switch to timekeeper mode) hides it. The stored
  // shown key stays, so it never comes back for this opponent.
  return { visible: (shown || pass) && eligible && !dismissed, status, add, dismiss };
}
