import * as React from "react";
import { dismissMatchUploadReminder } from "./upload-control";

/**
 * Matches whose upload reminder the athlete stopped on this phone with
 * "I didn't film this" (jits-8pyo), for this app session. The server keeps
 * the real state (`dismiss_match_upload_reminder` is idempotent); this only
 * swaps the Film status row out of its "I didn't film this" action at once.
 */
const dismissed = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;

function emit(): void {
  version += 1;
  for (const l of listeners) l();
}

export function wasReminderDismissedHere(matchId: string | null | undefined): boolean {
  return !!matchId && dismissed.has(matchId);
}

/**
 * Stop the upload reminder for the signed-in athlete's angle of `matchId`.
 * Resolves true when the server took it; never throws.
 */
export async function dismissReminderHere(matchId: string): Promise<boolean> {
  const ok = await dismissMatchUploadReminder(matchId);
  if (ok && !dismissed.has(matchId)) {
    dismissed.add(matchId);
    emit();
  }
  return ok;
}

export function useReminderDismissedHere(matchId: string | null | undefined): boolean {
  const subscribe = React.useCallback((l: () => void) => {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  const get = React.useCallback(() => version, []);
  React.useSyncExternalStore(subscribe, get, get);
  return wasReminderDismissedHere(matchId);
}

/** Test-only: forget every dismissal. */
export function __resetReminderDismissalsForTests(): void {
  dismissed.clear();
  emit();
}
