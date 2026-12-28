/**
 * The new Home's three flags (specs/home-feed 5): `get_home_flags()`.
 *
 * Fail closed, with the last known answer remembered per athlete on the
 * device, so a launch does not flash the old Home:
 * - a server answer always wins (and is remembered);
 * - while it is pending, the remembered answer is used;
 * - with neither, the caller draws a skeleton for at most
 *   HOME_FLAGS_WAIT_MS, then today's Home. An answer that lands after that
 *   does not swap the screen under the athlete: it applies from the next
 *   return to the foreground (or the next launch).
 * A failed read with nothing remembered is off at once.
 */
import * as React from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getHomeFlags, HOME_FLAGS_OFF, type HomeFlags } from "@jits/shared/api/home-feed";
import { supabase } from "@/lib/supabase/client";
import { onHighlightStoreReset } from "@/lib/highlight/reset-registry";
import { useForegroundEffect } from "@/lib/highlight/highlight-store";

export const HOME_FLAGS_WAIT_MS = 1500;

export type HomeFlagsState = { status: "loading" } | { status: "ready"; flags: HomeFlags };

interface Entry {
  server: HomeFlags | null;
  remembered: HomeFlags | null;
  rememberedRead: boolean;
  failed: boolean;
  /** The wait ran out with nothing known: hold today's Home. */
  timedOut: boolean;
  inflight: Promise<void> | null;
  state: HomeFlagsState;
}

const LOADING: HomeFlagsState = { status: "loading" };
const OFF: HomeFlagsState = { status: "ready", flags: HOME_FLAGS_OFF };

const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();

export function homeFlagsStorageKey(athleteId: string): string {
  return `home-flags.${athleteId}`;
}

function sameFlags(a: HomeFlags, b: HomeFlags): boolean {
  return a.feed === b.feed && a.autoplay === b.autoplay && a.nearbyAsk === b.nearbyAsk;
}

function derive(entry: Entry): HomeFlagsState {
  const known = entry.timedOut ? HOME_FLAGS_OFF : (entry.server ?? entry.remembered);
  if (known) {
    const prev = entry.state;
    return prev.status === "ready" && sameFlags(prev.flags, known) ? prev : { status: "ready", flags: known };
  }
  return entry.failed && entry.rememberedRead ? OFF : LOADING;
}

function update(entry: Entry, patch: Partial<Entry>): void {
  Object.assign(entry, patch);
  const next = derive(entry);
  if (next === entry.state) return;
  entry.state = next;
  for (const l of listeners) l();
}

function parseRemembered(raw: string | null): HomeFlags | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<HomeFlags> | null;
    if (!v || typeof v !== "object") return null;
    return { feed: v.feed === true, autoplay: v.autoplay === true, nearbyAsk: v.nearbyAsk === true };
  } catch {
    return null;
  }
}

function entryFor(athleteId: string): Entry {
  let entry = entries.get(athleteId);
  if (entry) return entry;
  const created: Entry = {
    server: null,
    remembered: null,
    rememberedRead: false,
    failed: false,
    timedOut: false,
    inflight: null,
    state: LOADING,
  };
  entries.set(athleteId, created);
  void Promise.resolve(AsyncStorage.getItem(homeFlagsStorageKey(athleteId)))
    .then(parseRemembered, () => null)
    .then((remembered) => {
      if (entries.get(athleteId) === created) update(created, { remembered, rememberedRead: true });
    });
  return created;
}

/** Reads the flags from the server; concurrent calls share one request. */
export function refreshHomeFlags(athleteId: string): Promise<void> {
  const entry = entryFor(athleteId);
  if (entry.inflight) return entry.inflight;
  const run = getHomeFlags(supabase)
    .then((res) => {
      if (entries.get(athleteId) !== entry) return; // Signed out meanwhile.
      if (!res.ok) {
        update(entry, { failed: true });
        return;
      }
      update(entry, { server: res.data, failed: false });
      void Promise.resolve(AsyncStorage.setItem(homeFlagsStorageKey(athleteId), JSON.stringify(res.data))).catch(
        () => {},
      );
    })
    .finally(() => {
      entry.inflight = null;
    });
  entry.inflight = run;
  return run;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useHomeFlags(athleteId: string | undefined): HomeFlagsState {
  const getSnapshot = () => (athleteId ? (entries.get(athleteId)?.state ?? LOADING) : LOADING);
  const state = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  React.useEffect(() => {
    if (!athleteId) return;
    const entry = entryFor(athleteId);
    if (!entry.server) void refreshHomeFlags(athleteId);
  }, [athleteId]);

  const waiting = state.status === "loading";
  React.useEffect(() => {
    if (!athleteId || !waiting) return;
    const timer = setTimeout(() => {
      const entry = entries.get(athleteId);
      if (entry && entry.state.status === "loading") update(entry, { timedOut: true });
    }, HOME_FLAGS_WAIT_MS);
    return () => clearTimeout(timer);
  }, [athleteId, waiting]);

  // A flag turned off (or on) server side applies on the next return.
  useForegroundEffect(() => {
    if (!athleteId) return;
    const entry = entries.get(athleteId);
    if (!entry) return;
    // Only lift the wait-ran-out hold when there is an answer to apply, so a
    // still-unknown flag never brings the skeleton back over today's Home.
    if (entry.server || entry.remembered) update(entry, { timedOut: false });
    void refreshHomeFlags(athleteId);
  });

  return state;
}

export function resetHomeFlags(): void {
  entries.clear();
  for (const l of listeners) l();
}

onHighlightStoreReset(resetHomeFlags);
