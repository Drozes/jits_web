/**
 * The data behind the Home "On the mat now" strip (spec 028, section 5.2).
 *
 * `get_home_mat()` is read on focus, every 60 s while focused and in the
 * foreground, on return to the foreground, and (debounced) when the lobby set
 * changes. Before a read, a NON-live viewer with location permission ALREADY
 * granted sends one `browse` reading through the limiter the Arena uses.
 * Nothing here asks for permission by itself, and nothing polls while Home is
 * not focused.
 *
 * A failed read keeps the last good list for 2 minutes. State is tagged with
 * the athlete it was read for, so a sign-out or account switch shows nothing
 * of the previous athlete's.
 */
import * as React from "react";
import { AppState } from "react-native";
import * as Location from "expo-location";
import { getHomeMat, type HomeMat } from "@jits/shared/api/home-mat";
import { supabase } from "@/lib/supabase/client";
import { reportBrowseReading } from "@/lib/arena/browse-reading";
import { useIsArenaLive } from "@/lib/arena/arena-store";
import { readMatchLocationRequired } from "@/lib/arena/match-location-flag";
import { useLobbyIds, useLobbyKnown } from "@/lib/arena/use-lobby-presence";
import { trackPermissionRequest } from "@/lib/permissions/permission-request";
import { isAskDismissed, rememberAskDismissed } from "./ask-dismissal";
import { buildHomeMatView, type HomeMatView, type NearbyPermission } from "./model";

export const HOME_MAT_REFRESH_MS = 60_000;
export const HOME_MAT_DEBOUNCE_MS = 1_500;
/** How long the last good list outlives failed reads (or lost presence). */
export const HOME_MAT_KEEP_MS = 120_000;
/** How long the first presence sync is waited for before the quiet row. */
export const HOME_MAT_PRESENCE_WAIT_MS = 10_000;

export async function readNearbyPermission(): Promise<NearbyPermission> {
  try {
    const p = await Location.getForegroundPermissionsAsync();
    if (p.granted) return "granted";
    return p.canAskAgain ? "askable" : "blocked";
  } catch {
    return "unknown";
  }
}

interface Snapshot {
  owner: string;
  data: HomeMat | null;
  /** When `data` was read. */
  at: number;
  failed: boolean;
}

interface Gate {
  owner: string;
  permission: NearbyPermission;
  dismissed: boolean;
}

export interface UseHomeMat {
  view: HomeMatView;
  /** Show the system prompt (only ever from a tap), then read again. */
  requestNearby: () => Promise<void>;
  /** "Not now": hides the ask for 14 days. */
  dismissAsk: () => void;
}

/** The lobby set, held for a while across a channel loss. */
function usePresentIds(): { presentIds: ReadonlySet<string> | null; presenceFailed: boolean; lobbyKey: string } {
  const lobbyIds = useLobbyIds();
  const known = useLobbyKnown();
  const lastKnown = React.useRef<ReadonlySet<string> | null>(null);
  if (known) lastKnown.current = lobbyIds;
  const [gaveUp, setGaveUp] = React.useState(false);
  React.useEffect(() => {
    if (known) {
      setGaveUp(false);
      return undefined;
    }
    const wait = lastKnown.current ? HOME_MAT_KEEP_MS : HOME_MAT_PRESENCE_WAIT_MS;
    const t = setTimeout(() => setGaveUp(true), wait);
    return () => clearTimeout(t);
  }, [known]);
  const lobbyKey = React.useMemo(() => [...lobbyIds].sort().join(","), [lobbyIds]);
  const presentIds = known ? lobbyIds : gaveUp ? null : lastKnown.current;
  return { presentIds, presenceFailed: !known && gaveUp, lobbyKey };
}

export function useHomeMat(athleteId: string, focused: boolean, nearbyAsk: boolean): UseHomeMat {
  const { presentIds, presenceFailed, lobbyKey } = usePresentIds();
  const isLive = useIsArenaLive();
  const [snapshot, setSnapshot] = React.useState<Snapshot | null>(null);
  const [gate, setGate] = React.useState<Gate | null>(null);

  const inputRef = React.useRef({ athleteId, focused, isLive });
  inputRef.current = { athleteId, focused, isLive };
  const mounted = React.useRef(true);
  const inflight = React.useRef(false);
  const again = React.useRef(false);

  const read = React.useCallback(async () => {
    const { athleteId: owner, focused: isFocused } = inputRef.current;
    if (!isFocused || AppState.currentState === "background") return;
    if (inflight.current) {
      again.current = true;
      return;
    }
    inflight.current = true;
    const stale = () => !mounted.current || inputRef.current.athleteId !== owner;
    try {
      const [permission, dismissed] = await Promise.all([readNearbyPermission(), isAskDismissed(owner)]);
      if (stale()) return;
      setGate({ owner, permission, dismissed });
      // A live viewer already has a fresh go_live reading.
      if (permission === "granted" && !inputRef.current.isLive) {
        try {
          if (await readMatchLocationRequired()) await reportBrowseReading();
        } catch (err) {
          console.warn("[home-mat] browse reading failed:", err instanceof Error ? err.message : "unknown");
        }
      }
      if (stale()) return;
      const res = await getHomeMat(supabase);
      if (stale()) return;
      const now = Date.now();
      if (res.ok) {
        setSnapshot({ owner, data: res.data, at: now, failed: false });
      } else {
        console.warn("[home-mat] get_home_mat failed:", res.error.hint, res.error.message);
        setSnapshot((prev) => {
          const kept = prev && prev.owner === owner && now - prev.at < HOME_MAT_KEEP_MS ? prev : null;
          return { owner, data: kept?.data ?? null, at: kept?.at ?? 0, failed: true };
        });
      }
    } finally {
      inflight.current = false;
      if (again.current && mounted.current) {
        again.current = false;
        void read();
      }
    }
  }, []);

  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const debounce = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  // Focus: read now, then every 60 s, and on every return to the foreground.
  // The poll stops while the app is in the background.
  React.useEffect(() => {
    if (!focused) return undefined;
    let poll: ReturnType<typeof setInterval> | null = null;
    const stop = () => {
      if (poll) clearInterval(poll);
      poll = null;
    };
    const start = () => {
      stop();
      poll = setInterval(() => void read(), HOME_MAT_REFRESH_MS);
    };
    void read();
    if (AppState.currentState !== "background") start();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void read();
        start();
      } else if (state === "background") {
        stop();
      }
    });
    return () => {
      stop();
      sub.remove();
      if (debounce.current) clearTimeout(debounce.current);
      debounce.current = null;
    };
  }, [focused, athleteId, read]);

  // A lobby change: one debounced read for a burst.
  const seenKey = React.useRef(lobbyKey);
  React.useEffect(() => {
    if (seenKey.current === lobbyKey) return;
    seenKey.current = lobbyKey;
    if (!inputRef.current.focused || debounce.current) return;
    debounce.current = setTimeout(() => {
      debounce.current = null;
      void read();
    }, HOME_MAT_DEBOUNCE_MS);
  }, [lobbyKey, read]);

  // Failed reads: the kept list is dropped when its 2 minutes are up.
  React.useEffect(() => {
    if (!snapshot?.failed || !snapshot.data) return undefined;
    const t = setTimeout(
      () => setSnapshot((prev) => (prev === snapshot ? { ...prev, data: null } : prev)),
      Math.max(0, snapshot.at + HOME_MAT_KEEP_MS - Date.now()),
    );
    return () => clearTimeout(t);
  }, [snapshot]);

  const requestNearby = React.useCallback(async () => {
    const owner = inputRef.current.athleteId;
    try {
      const current = await Location.getForegroundPermissionsAsync();
      if (!current.granted && current.canAskAgain) {
        await trackPermissionRequest(() => Location.requestForegroundPermissionsAsync());
      }
    } catch (err) {
      console.warn("[home-mat] location request failed:", err instanceof Error ? err.message : "unknown");
    }
    const permission = await readNearbyPermission();
    if (!mounted.current || inputRef.current.athleteId !== owner) return;
    setGate((prev) => ({ owner, permission, dismissed: prev?.owner === owner ? prev.dismissed : false }));
    if (permission === "granted") await read();
  }, [read]);

  const dismissAsk = React.useCallback(() => {
    const owner = inputRef.current.athleteId;
    setGate((prev) => ({
      owner,
      permission: prev?.owner === owner ? prev.permission : "unknown",
      dismissed: true,
    }));
    void rememberAskDismissed(owner);
  }, []);

  const mine = snapshot?.owner === athleteId ? snapshot : null;
  const myGate = gate?.owner === athleteId ? gate : null;
  const view = buildHomeMatView({
    data: mine?.data ?? null,
    failed: mine?.failed ?? false,
    presentIds,
    presenceFailed,
    selfId: athleteId,
    nearbyAsk,
    permission: myGate?.permission ?? "unknown",
    dismissed: myGate?.dismissed ?? false,
  });

  return { view, requestNearby, dismissAsk };
}
