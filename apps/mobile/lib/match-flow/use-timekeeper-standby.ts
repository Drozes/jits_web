/**
 * The standby person's side (P-TKS-02 frame 2b, B-09): the caller's entry
 * with status `standby` in someone's timekeeper queue, read with
 * `get_my_timekeeper_standby`. The hook is mounted ONCE by
 * `<ArenaBootstrap />` for the signed-in athlete; Home's banner reads the
 * store (`useTimekeeperStandbyValue`) and answers "Not now"
 * (`declineStandby`).
 *
 * Reads: on mount, on every return to the foreground, on a
 * `timekeeper_standby*` push (the handlers call
 * `requestTimekeeperStandbyRefresh`), and every `STANDBY_POLL_MS` while a
 * standby is held (the seat reading READY or the hold passing ends it on the
 * server with nothing for this phone to hear but a push).
 *
 * The end of a standby: after the athlete's own "Not now", nothing; else, if
 * a pending request for that match is now addressed to the athlete (the seat
 * failed and the queue asked them), nothing either (the sheet opens on its
 * own); otherwise the "Not needed this time." notice
 * (`timekeeper-notices.ts`). A failed read keeps what is on screen.
 *
 * One read at a time, bounded by `SEND_CEILING_MS` (holistic review
 * MINOR-2): React Native times no request out, so a read with no reply by
 * then is lost, the next trigger (poll, foreground, push) reads again, and
 * the lost read's late reply is dropped rather than laid over a newer one.
 */
import * as React from "react";
import { useTimekeeperEnabled } from "./use-timekeeper-enabled";
import { AppState } from "react-native";
import { supabase } from "@/lib/supabase/client";
import {
  declineTimekeeperStandby,
  getIncomingTimekeeperRequest,
  getMyTimekeeperStandby,
  type TimekeeperStandby,
} from "@jits/shared/api/timekeeper";
import { noteStateServerNow } from "@/components/match-flow/crew/use-seconds-left";
import { withinCeiling } from "./send-timing";
import { noteStandbyTimekeeper, postTimekeeperNotice, subscribeTimekeeperStandbyRefresh } from "./timekeeper-notices";

/** How often a held standby is re-read. */
export const STANDBY_POLL_MS = 5_000;

let standby: TimekeeperStandby | null = null;
/** The athlete the store's value belongs to. */
let owner: string | null = null;
/** Matches whose standby the athlete left with "Not now": their end is not a release. */
const declined = new Set<string>();
const listeners = new Set<() => void>();
/** The readers' refresh (set by the mounted hook). */
let refreshNow: (() => void) | null = null;

function notify(): void {
  for (const l of [...listeners]) l();
}

function write(next: TimekeeperStandby | null): void {
  if (JSON.stringify(next) === JSON.stringify(standby)) return;
  standby = next;
  notify();
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function getSnapshot(): TimekeeperStandby | null {
  return standby;
}

/** The held standby (Home's banner), or null. */
export function useTimekeeperStandbyValue(): TimekeeperStandby | null {
  return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/**
 * "Not now" (B-09): leave the standby. The banner goes at once; a failure
 * brings it back with the next read. Resolves whether the server took it,
 * within `SEND_CEILING_MS`.
 */
export async function declineStandby(matchId: string): Promise<boolean> {
  declined.add(matchId);
  const res = await withinCeiling(() => declineTimekeeperStandby(supabase, matchId));
  // Already not standby (released or asked meanwhile): gone either way.
  const reply = res != null && (res.ok || res.error.code === "NOT_STANDBY");
  if (reply) {
    if (standby?.matchId === matchId) write(null);
  } else {
    declined.delete(matchId);
    refreshNow?.();
  }
  return reply;
}

/**
 * A standby ended: the "Not needed this time." notice, unless the athlete
 * left it or is being asked for that match now. Exported for the tests.
 */
export async function settleEndedStandby(athleteId: string, ended: TimekeeperStandby): Promise<void> {
  if (declined.has(ended.matchId)) return;
  const asked = await Promise.resolve()
    .then(() => getIncomingTimekeeperRequest(supabase, athleteId))
    .catch(() => null);
  // Unknown (a failed read): say nothing rather than claim a release.
  if (!asked || !asked.ok) return;
  if (asked.data?.matchId === ended.matchId) return;
  postTimekeeperNotice({ kind: "standby_released", matchId: ended.matchId, timekeeperName: ended.seated.displayName });
}

/** Mounted once by the Arena owner for the signed-in athlete. */
export function useTimekeeperStandby(athleteId: string): void {
  // Timekeeper mode only: with the flag off or unknown no standby can exist, so nothing is read (review A r1 m-5).
  const enabled = useTimekeeperEnabled().enabled;
  const alive = React.useRef(true);
  const reading = React.useRef(false);

  const read = React.useCallback(() => {
    if (reading.current) return;
    reading.current = true;
    const sentAt = Date.now();
    // Null: no reply within the ceiling (or a throw). The read is lost and the latch opens.
    void withinCeiling(() => getMyTimekeeperStandby(supabase))
      .then((res) => {
        if (!res || !alive.current || owner !== athleteId || !res.ok) return;
        noteStateServerNow(res.data?.serverNow ?? null, sentAt, Date.now());
        const prev = standby;
        if (res.data) noteStandbyTimekeeper(res.data.matchId, res.data.seated.displayName);
        write(res.data);
        if (prev && (!res.data || res.data.matchId !== prev.matchId)) void settleEndedStandby(athleteId, prev);
      })
      .finally(() => {
        reading.current = false;
      });
  }, [athleteId]);

  React.useEffect(() => {
    if (!enabled) return;
    alive.current = true;
    if (owner !== athleteId) {
      owner = athleteId;
      declined.clear();
      write(null);
    }
    refreshNow = read;
    read();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") read();
    });
    const unsubscribe = subscribeTimekeeperStandbyRefresh(read);
    return () => {
      alive.current = false;
      if (refreshNow === read) refreshNow = null;
      sub?.remove();
      unsubscribe();
    };
  }, [athleteId, read, enabled]);

  // While a standby is held, re-read it.
  const held = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot) !== null;
  React.useEffect(() => {
    if (!held) return;
    const t = setInterval(read, STANDBY_POLL_MS);
    return () => clearInterval(t);
  }, [held, read]);
}

/** Test-only: forget the store. */
export function __resetTimekeeperStandbyForTests(): void {
  standby = null;
  owner = null;
  declined.clear();
  listeners.clear();
  refreshNow = null;
}
