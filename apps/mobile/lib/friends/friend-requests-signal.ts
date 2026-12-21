/**
 * "The open friend requests may have changed" (PFA Track 3, M-3). A
 * dependency-free signal, so the push handler (`lib/notifications/handlers.ts`)
 * can raise it without pulling the Supabase client into its module graph.
 * `use-friend-requests.ts` listens and re-reads.
 */

const listeners = new Set<() => void>();

/** Tell the friend requests store to re-read (a friend_request or friend_accepted push arrived). */
export function notifyFriendRequestsChanged(): void {
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch {
      // A listener never breaks the caller (the push handler).
    }
  }
}

/** Subscribe; returns the unsubscribe. */
export function subscribeFriendRequestsChanged(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
