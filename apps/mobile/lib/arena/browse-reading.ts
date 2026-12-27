/**
 * The one `browse` presence reading and its limiter, shared by the Arena's
 * nearby lists (`use-arena-nearby.ts`) and the Home strip
 * (`lib/home-mat/use-home-mat.ts`), so the two together send at most one
 * reading every 30 s (the server refuses more often).
 *
 * Only ever with location permission ALREADY granted: this never asks.
 * Coordinates are sent once per reading and are not logged.
 */
import * as Location from "expo-location";
import { reportBrowsePresence } from "@jits/shared/api/location";
import { supabase } from "@/lib/supabase/client";
import { readLocationOnce } from "@/lib/invites/location";
import { getDeviceLocationOwner, recordAcceptedReading } from "@/lib/location/device-location-store";

/** The server's browse rate limit (one per 30 s per athlete). */
export const BROWSE_MIN_INTERVAL_MS = 30_000;

// Module scope, so a remount (tab switch) does not trip the server's limit.
let lastBrowseAt = 0;
/** The reading being sent right now: a second caller waits for it, never sends its own. */
let pending: { at: number; done: Promise<void> } | null = null;

/** Tests only. */
export function __resetBrowseReadingForTests(): void {
  lastBrowseAt = 0;
  pending = null;
}

async function permissionGranted(): Promise<boolean> {
  try {
    return Boolean((await Location.getForegroundPermissionsAsync()).granted);
  } catch {
    return false;
  }
}

async function send(): Promise<void> {
  if (!(await permissionGranted())) return;
  lastBrowseAt = Date.now();
  // Stored only for the athlete the request was made for (N2).
  const athleteId = getDeviceLocationOwner();
  const loc = await readLocationOnce({ ask: false });
  if (loc.status !== "ok") return;
  const res = await reportBrowsePresence(supabase, loc.reading);
  // A refusal (accuracy, rate limit, implausible jump) leaves no fresh
  // reading: the nearby read then says it has no location for the viewer.
  if (!res.ok) console.warn("[location] browse reading failed:", res.error.hint, res.error.message);
  // Accepted: the athlete's last location on the device (instant go-live 4.1).
  else recordAcceptedReading("browse", loc.reading, loc.capturedAt ?? Date.now(), res.data, athleteId);
}

/**
 * One browse reading, unless one was sent in the last 30 s. Resolves once the
 * reading this call depends on is in, so a read that follows can use it.
 */
export function reportBrowseReading(): Promise<void> {
  const now = Date.now();
  // Claimed synchronously: two callers in the same tick send one reading.
  if (pending && now - pending.at < BROWSE_MIN_INTERVAL_MS) return pending.done;
  if (now - lastBrowseAt < BROWSE_MIN_INTERVAL_MS) return Promise.resolve();
  const entry = { at: now, done: Promise.resolve() };
  entry.done = send().finally(() => {
    if (pending === entry) pending = null;
  });
  pending = entry;
  return entry.done;
}
