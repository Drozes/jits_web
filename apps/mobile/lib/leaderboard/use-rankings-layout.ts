import * as React from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useIsFocused } from "@react-navigation/native";
import {
  DEFAULT_RANKINGS_LAYOUT,
  getRankingsSettings,
  isRankingsLayout,
  type RankingsLayout,
} from "@jits/shared/api/rankings-settings";
import { useIsAdmin } from "@/lib/auth/hooks";
import { supabase } from "@/lib/supabase/client";

/** The admin's local layout override (PFA M-2). Read only for admins. */
export const RANKINGS_LAYOUT_OVERRIDE_KEY = "rankings-layout-override:v1";

/**
 * The last server layout this phone saw for one athlete (PFA M-2). Keyed by
 * athlete so the next account on this device never paints the previous
 * account's value; a signed-out account's key is simply never read again.
 */
export function rankingsLayoutServerKey(athleteId: string): string {
  return `rankings-layout-server:v1:${athleteId}`;
}

/** The pre-round-4 device-wide key. Never read; removed once per session. */
export const LEGACY_RANKINGS_LAYOUT_SERVER_KEY = "rankings-layout-server:v1";

/**
 * How long the list waits for the LOCAL layout reads (the persisted server
 * layout, and the admin override for admins) before painting with classic.
 * The same cap as the rank read (`RANK_READ_TIMEOUT_MS`); it never waits on
 * the network.
 */
export const RANKINGS_LAYOUT_READ_CAP_MS = 300;

/**
 * The server is asked at most once per this window (Rankings focus and app
 * foreground both ask). The layout is the owner's rollback switch, so a
 * change reaches a running app on its next Rankings visit after a minute.
 */
export const RANKINGS_LAYOUT_REFRESH_MS = 60_000;

/** The admin switcher's choices: a layout, or `server` (no override). */
export type RankingsLayoutChoice = RankingsLayout | "server";

// Session memory for the signed-in athlete. `known` is the server layout a
// mount should draw: the persisted value once read, replaced by the fresh
// server value once fetched (null: nothing stored yet, draw classic). A
// different athlete starts a fresh memory. A failed ask is "no change" (the
// persisted value stays) and is retried after the throttle window.
interface LayoutMemory {
  known: RankingsLayout | null;
  knownLoaded: boolean;
  persistedRead: Promise<RankingsLayout | null> | null;
  inFlight: boolean;
  lastAskAt: number | null;
}
let memory: { athleteId: string; m: LayoutMemory } | null = null;
let legacyCleared = false;
type FreshListener = (athleteId: string, layout: RankingsLayout) => void;
const freshListeners = new Set<FreshListener>();

/** Test seam: forget the session's server layout memory. */
export function resetRankingsLayoutCache(): void {
  memory = null;
  legacyCleared = false;
  freshListeners.clear();
}

/** The memory for `athleteId`, if it is the current one (no side effects). */
function peekMemory(athleteId: string): LayoutMemory | null {
  return memory && memory.athleteId === athleteId ? memory.m : null;
}

/** The memory for `athleteId`; a different athlete drops the previous one. */
function memoryFor(athleteId: string): LayoutMemory {
  if (!memory || memory.athleteId !== athleteId) {
    memory = {
      athleteId,
      m: { known: null, knownLoaded: false, persistedRead: null, inFlight: false, lastAskAt: null },
    };
  }
  return memory.m;
}

/** The athlete's persisted server layout (read once per session). */
function loadPersisted(athleteId: string): Promise<RankingsLayout | null> {
  const m = memoryFor(athleteId);
  if (!legacyCleared) {
    legacyCleared = true;
    AsyncStorage.removeItem(LEGACY_RANKINGS_LAYOUT_SERVER_KEY).catch(() => undefined);
  }
  if (!m.persistedRead) {
    m.persistedRead = AsyncStorage.getItem(rankingsLayoutServerKey(athleteId))
      .then((v) => (isRankingsLayout(v) ? v : null))
      .catch(() => null)
      .then((v) => {
        // A fetch that already landed is newer than what was on disk.
        if (!m.knownLoaded) m.known = v;
        m.knownLoaded = true;
        return v;
      });
  }
  return m.persistedRead;
}

/**
 * Ask the server for the layout, at most once per `RANKINGS_LAYOUT_REFRESH_MS`
 * and never twice at once. A fresh value updates the memory, is persisted
 * for this athlete, and is handed to every mounted Rankings list.
 */
function refreshServerLayout(athleteId: string): void {
  const m = memoryFor(athleteId);
  const now = Date.now();
  if (m.inFlight) return;
  if (m.lastAskAt !== null && now - m.lastAskAt < RANKINGS_LAYOUT_REFRESH_MS) return;
  m.inFlight = true;
  m.lastAskAt = now;
  getRankingsSettings(supabase)
    .then((r) => {
      if (!r.ok) return;
      const layout = r.data.layout;
      m.known = layout;
      m.knownLoaded = true;
      AsyncStorage.setItem(rankingsLayoutServerKey(athleteId), layout).catch(() => undefined);
      for (const listener of Array.from(freshListeners)) listener(athleteId, layout);
    })
    .catch(() => undefined)
    .finally(() => {
      m.inFlight = false;
    });
}

export interface RankingsLayoutState {
  /** The layout to draw: admin override, else the last server layout seen, else `classic`. */
  layout: RankingsLayout;
  isAdmin: boolean;
  /** The switcher's current choice (`server` when there is no override). */
  choice: RankingsLayoutChoice;
  /** Admins only: store or clear (`server`) the local override. */
  setChoice: (choice: RankingsLayoutChoice) => void;
  /**
   * The local reads behind `layout` have landed (the persisted server layout,
   * and for admins the override), or a fresh server value landed first, or
   * `RANKINGS_LAYOUT_READ_CAP_MS` passed. The list holds its skeleton until
   * then, so a stored non-classic layout paints directly with no classic
   * flash. Never waits on the server fetch. Once true it stays true for the
   * mount (a late admin role or a refetch never brings the skeleton back).
   */
  resolved: boolean;
}

interface ServerLayoutState {
  athleteId: string | undefined;
  layout: RankingsLayout | null;
  resolved: boolean;
}

function initialServerState(athleteId: string | undefined): ServerLayoutState {
  const m = athleteId ? peekMemory(athleteId) : null;
  return { athleteId, layout: m?.knownLoaded ? m.known : null, resolved: !!m?.knownLoaded };
}

/**
 * The server layout for this mount. It never waits on the network: the
 * first mount draws classic until the persisted value is read (a local
 * storage read, before the list data lands in practice), later mounts draw
 * the session memory at once. The server is asked when the Rankings tab
 * gains focus and when the app comes to the foreground while it is focused
 * (throttled by `RANKINGS_LAYOUT_REFRESH_MS`); a fresh value is applied to
 * the visible list at once, without the skeleton. A persisted read that
 * lands after the cap (the list already painted) is only remembered.
 */
function useServerLayout(
  athleteId: string | undefined,
  isCapped: () => boolean,
): { layout: RankingsLayout | null; resolved: boolean; adoptLatest: () => void } {
  const [state, setState] = React.useState<ServerLayoutState>(() => initialServerState(athleteId));
  // A different athlete on the same mount (an account switch) never keeps
  // the previous athlete's layout.
  let current = state;
  if (state.athleteId !== athleteId) {
    current = initialServerState(athleteId);
    setState(current);
  }
  const focused = useIsFocused();
  const focusedRef = React.useRef(focused);
  focusedRef.current = focused;

  React.useEffect(() => {
    if (!athleteId) return;
    let cancelled = false;
    const onFresh: FreshListener = (id, layout) => {
      if (cancelled || id !== athleteId) return;
      setState((s) =>
        s.athleteId !== athleteId || (s.layout === layout && s.resolved) ? s : { athleteId, layout, resolved: true },
      );
    };
    freshListeners.add(onFresh);
    if (!memoryFor(athleteId).knownLoaded) {
      void loadPersisted(athleteId).then((persisted) => {
        if (cancelled || isCapped()) return;
        // A fresh server value that landed first wins over the disk.
        setState((s) => (s.athleteId !== athleteId || s.resolved ? s : { athleteId, layout: persisted, resolved: true }));
      });
    }
    return () => {
      cancelled = true;
      freshListeners.delete(onFresh);
    };
  }, [athleteId, isCapped]);

  // Ask on every focus (the first one included), throttled.
  React.useEffect(() => {
    if (athleteId && focused) refreshServerLayout(athleteId);
  }, [athleteId, focused]);

  // Ask when the app comes back to the foreground with Rankings on screen
  // (an unfocused tab asks on its next focus instead).
  React.useEffect(() => {
    if (!athleteId) return;
    const sub = AppState.addEventListener("change", (status) => {
      if (status === "active" && focusedRef.current) refreshServerLayout(athleteId);
    });
    return () => sub.remove();
  }, [athleteId]);

  // An admin picking `Server` sees the latest server layout at once.
  const adoptLatest = React.useCallback(() => {
    if (!athleteId) return;
    const m = peekMemory(athleteId);
    if (!m?.knownLoaded) return;
    setState((s) => (s.athleteId !== athleteId ? s : { ...s, layout: m.known }));
  }, [athleteId]);
  return { layout: current.layout, resolved: current.resolved, adoptLatest };
}

function useAdminOverride(isAdmin: boolean, onServer: () => void, isCapped: () => boolean) {
  const [value, setValue] = React.useState<RankingsLayout | null>(null);
  const [resolved, setResolved] = React.useState(false);
  // Once the admin picks, a storage read that lands later is stale.
  const chosen = React.useRef(false);
  React.useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    AsyncStorage.getItem(RANKINGS_LAYOUT_OVERRIDE_KEY)
      .catch(() => null)
      .then((v) => {
        if (cancelled || chosen.current || isCapped()) return;
        setValue(isRankingsLayout(v) ? v : null);
        setResolved(true);
      });
    return () => {
      cancelled = true;
    };
  }, [isAdmin, isCapped]);
  const set = React.useCallback(
    (choice: RankingsLayoutChoice) => {
      if (!isAdmin) return;
      chosen.current = true;
      setResolved(true);
      if (choice === "server") {
        setValue(null);
        onServer();
        AsyncStorage.removeItem(RANKINGS_LAYOUT_OVERRIDE_KEY).catch(() => undefined);
        return;
      }
      setValue(choice);
      AsyncStorage.setItem(RANKINGS_LAYOUT_OVERRIDE_KEY, choice).catch(() => undefined);
    },
    [isAdmin, onServer],
  );
  return { override: isAdmin ? value : null, resolved, set };
}

/**
 * The Rankings layout (PFA M-2, CONTRACT 6): an admin's local override
 * (AsyncStorage `rankings-layout-override:v1`, read only when `useIsAdmin()`
 * is true), otherwise the server setting (`getRankingsSettings`, persisted
 * per athlete under `rankingsLayoutServerKey(athleteId)`, re-asked on
 * Rankings focus and app foreground at most once a minute, and applied to
 * the visible list when it lands), otherwise `classic`. The list waits only
 * for the local reads (`resolved`, capped at `RANKINGS_LAYOUT_READ_CAP_MS`),
 * never for the server. The server sets the layout for everyone through
 * admin tooling; the in-app switcher only changes the admin's own phone, and
 * applies at once. `athleteId` is the signed-in athlete (undefined while
 * auth loads: nothing is read or asked, and the cap does not start).
 */
export function useRankingsLayout(athleteId: string | undefined): RankingsLayoutState {
  const isAdmin = useIsAdmin();
  // The cap and the paint latch are kept per athlete: an account switch on
  // the same mount starts over, so the next athlete waits for their own
  // stored read (up to the cap) instead of painting classic and then swapping.
  const athleteRef = React.useRef(athleteId);
  athleteRef.current = athleteId;
  // The athlete whose local reads hit the cap (null: none).
  const cappedFor = React.useRef<string | null>(null);
  const [cappedForState, setCappedFor] = React.useState<string | null>(null);
  const isCapped = React.useCallback(() => cappedFor.current !== null && cappedFor.current === athleteRef.current, []);
  const cappedNow = !!athleteId && cappedForState === athleteId;
  const server = useServerLayout(athleteId, isCapped);
  const admin = useAdminOverride(isAdmin, server.adoptLatest, isCapped);
  const localDone = server.resolved && (!isAdmin || admin.resolved);
  React.useEffect(() => {
    if (!athleteId || localDone || cappedFor.current === athleteId) return;
    const timer = setTimeout(() => {
      cappedFor.current = athleteId;
      setCappedFor(athleteId);
    }, RANKINGS_LAYOUT_READ_CAP_MS);
    return () => clearTimeout(timer);
  }, [athleteId, localDone]);
  // Leaving an athlete forgets their cap (a switch back waits again).
  React.useEffect(
    () => () => {
      cappedFor.current = null;
      setCappedFor(null);
    },
    [athleteId],
  );
  // Latched per athlete: once the list painted, a late admin role (its
  // override read now pending) or a server refetch must not send it back to
  // the skeleton. A different athlete is not latched.
  const resolvedFor = React.useRef<string | null>(null);
  const resolved = (!!athleteId && resolvedFor.current === athleteId) || localDone || cappedNow;
  if (resolved && athleteId) resolvedFor.current = athleteId;
  const layout = admin.override ?? server.layout ?? DEFAULT_RANKINGS_LAYOUT;
  return { layout, isAdmin, choice: admin.override ?? "server", setChoice: admin.set, resolved };
}
