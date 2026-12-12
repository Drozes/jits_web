import * as React from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { dismissMatchUploadReminder } from "./upload-control";
import { REMINDER_DISMISS_RETENTION_MS } from "./upload-persistence";

/**
 * Matches whose upload reminder the server confirmed stopped for an athlete
 * on this phone ("I didn't film this", or a Discard before any byte went up;
 * jits-8pyo), per athlete and match. Persisted next to the Discard markers
 * so the Film status row keeps its settled copy after a cold start, and
 * dropped after 3 days (reminders end on their own by then). The server
 * keeps the real state (`dismiss_match_upload_reminder` is idempotent).
 *
 * Only a dismiss the server TOOK is recorded here: the upload manager
 * writes it (`markReminderDismissedHere`) when the RPC answers, and keeps an
 * unanswered one in its pending list for the next resume sweep.
 */
export const REMINDER_DISMISSED_PREFIX = "elo-video-reminder-dismissed::";

const keyOf = (athleteId: string, matchId: string) => `${athleteId}::${matchId}`;
const marks = new Set<string>();
/** Athletes whose markers were read from disk (or could not be: then known empty). */
const loadedFor = new Set<string>();
const loading = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();
let version = 0;

function emit(): void {
  version += 1;
  for (const l of listeners) l();
}

/** Record a confirmed dismiss (memory now, disk in the background). Never throws. */
export async function markReminderDismissedHere(athleteId: string, matchId: string, now = Date.now()): Promise<void> {
  if (!marks.has(keyOf(athleteId, matchId))) {
    marks.add(keyOf(athleteId, matchId));
    emit();
  }
  try {
    await AsyncStorage.setItem(REMINDER_DISMISSED_PREFIX + keyOf(athleteId, matchId), JSON.stringify({ at: now }));
  } catch {
    // Best effort: the in-memory mark still covers this session.
  }
}

/** Read this athlete's markers from disk once per process, dropping expired ones. */
export function loadReminderDismissals(athleteId: string, now = Date.now()): Promise<void> {
  const running = loading.get(athleteId);
  if (running) return running;
  const p = (async () => {
    try {
      const prefix = `${REMINDER_DISMISSED_PREFIX}${athleteId}::`;
      const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(prefix));
      for (const k of keys) {
        let at = NaN;
        try {
          const raw = await AsyncStorage.getItem(k);
          at = raw ? Number((JSON.parse(raw) as { at?: unknown }).at) : NaN;
        } catch {
          // Unparseable: dropped below.
        }
        if (!Number.isFinite(at) || now - at > REMINDER_DISMISS_RETENTION_MS) {
          await AsyncStorage.removeItem(k).catch(() => undefined);
          continue;
        }
        marks.add(k.slice(REMINDER_DISMISSED_PREFIX.length));
      }
    } catch {
      // Unreadable storage: no markers. The row can offer the action again;
      // a second dismiss is harmless (the RPC is idempotent).
    }
    loadedFor.add(athleteId);
    emit();
  })();
  loading.set(athleteId, p);
  return p;
}

export function wasReminderDismissedHere(athleteId: string | null | undefined, matchId: string | null | undefined): boolean {
  return !!athleteId && !!matchId && marks.has(keyOf(athleteId, matchId));
}

/**
 * "I didn't film this": stop the upload reminder for the signed-in athlete's
 * angle of `matchId`. Resolves true when the server took it (the manager
 * then records it here); false keeps it pending for the next sweep. Never
 * throws.
 */
export function dismissReminderHere(matchId: string): Promise<boolean> {
  return dismissMatchUploadReminder(matchId);
}

/**
 * The viewer's confirmed dismiss for a match: true or false once this
 * athlete's markers are read, null while they load (the row then offers no
 * "I didn't film this", so it never flashes after a cold start).
 */
export function useReminderDismissedHere(athleteId: string | null | undefined, matchId: string | null | undefined): boolean | null {
  React.useEffect(() => {
    if (athleteId) void loadReminderDismissals(athleteId);
  }, [athleteId]);
  const subscribe = React.useCallback((l: () => void) => {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  const get = React.useCallback(() => version, []);
  React.useSyncExternalStore(subscribe, get, get);
  if (!athleteId || !matchId) return null;
  if (wasReminderDismissedHere(athleteId, matchId)) return true;
  return loadedFor.has(athleteId) ? false : null;
}

/** Test-only: forget the in-memory state (as an app restart does); disk is kept. */
export function __resetReminderDismissalsForTests(): void {
  marks.clear();
  loadedFor.clear();
  loading.clear();
  emit();
}
