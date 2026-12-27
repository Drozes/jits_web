/**
 * The one `browse` presence reading and its limiter, shared by the Arena's
 * nearby lists (`use-arena-nearby.ts`) and the Home strip
 * (`lib/home-mat/use-home-mat.ts`), so the two together send at most one
 * reading every 30 s per athlete (the server refuses more often).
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
/** How long a GPS that just failed to give a fix is left alone. */
export const BROWSE_NO_FIX_BACKOFF_MS = 10_000;

/**
 * `accepted`: the server stored the reading. `refused`: it got the request and
 * did not. `no_fix`: the phone gave no position. `skipped`: nothing was sent
 * for any other reason (limit, no permission, nobody wants it any more).
 */
export type BrowseOutcome = "accepted" | "skipped" | "refused" | "no_fix";

type Owner = string | null;

interface Pending {
  owner: Owner;
  at: number;
  /** One per caller: the reading goes on while any of them still wants it. */
  wanted: (() => boolean)[];
  done: Promise<BrowseOutcome>;
}

// Module scope, so a remount (tab switch) does not trip the server's limit.
/** The last request that went to the server. */
let lastSent: { owner: Owner; at: number } | null = null;
/** The last time the phone gave no fix. */
let lastNoFix: { owner: Owner; at: number } | null = null;
/** The reading being taken right now: a second caller waits for it. */
let pending: Pending | null = null;

/** Tests only. */
export function __resetBrowseReadingForTests(): void {
  lastSent = null;
  lastNoFix = null;
  pending = null;
}

async function permissionGranted(): Promise<boolean> {
  try {
    return Boolean((await Location.getForegroundPermissionsAsync()).granted);
  } catch {
    return false;
  }
}

async function send(entry: Pending): Promise<BrowseOutcome> {
  const { owner } = entry;
  const wanted = () => entry.wanted.some((w) => w());
  if (!(await permissionGranted()) || !wanted()) return "skipped";
  const loc = await readLocationOnce({ ask: false });
  if (loc.status !== "ok") {
    if (loc.status !== "unavailable") return "skipped";
    lastNoFix = { owner, at: Date.now() };
    return "no_fix";
  }
  // The fix took a while: a sign-out, an account switch or a caller that has
  // left the screen since means it is not sent.
  if (getDeviceLocationOwner() !== owner || !wanted()) return "skipped";
  lastSent = { owner, at: Date.now() };
  const res = await reportBrowsePresence(supabase, loc.reading);
  // A refusal (accuracy, rate limit, implausible jump) leaves no fresh
  // reading: the nearby read then says it has no location for the viewer.
  if (!res.ok) {
    console.warn("[location] browse reading failed:", res.error.hint, res.error.message);
    return "refused";
  }
  // Accepted: the athlete's last location on the device (instant go-live 4.1).
  recordAcceptedReading("browse", loc.reading, loc.capturedAt ?? Date.now(), res.data, owner);
  return res.data.ok ? "accepted" : "refused";
}

/**
 * One browse reading for the signed-in athlete, unless one was sent in the
 * last 30 s. Resolves once the reading this call depends on is in, so a read
 * that follows can use it. `stillWanted` is checked before the fix and before
 * the request.
 */
export function reportBrowseReading(stillWanted: () => boolean = () => true): Promise<BrowseOutcome> {
  const owner = getDeviceLocationOwner();
  const now = Date.now();
  // Claimed synchronously: two callers in the same tick send one reading.
  if (pending && pending.owner === owner && now - pending.at < BROWSE_MIN_INTERVAL_MS) {
    pending.wanted.push(stillWanted);
    return pending.done;
  }
  if (lastSent && lastSent.owner === owner && now - lastSent.at < BROWSE_MIN_INTERVAL_MS) {
    return Promise.resolve("skipped");
  }
  if (lastNoFix && lastNoFix.owner === owner && now - lastNoFix.at < BROWSE_NO_FIX_BACKOFF_MS) {
    return Promise.resolve("no_fix");
  }
  const entry: Pending = { owner, at: now, wanted: [stillWanted], done: Promise.resolve("skipped") };
  entry.done = send(entry).finally(() => {
    if (pending === entry) pending = null;
  });
  pending = entry;
  return entry.done;
}
