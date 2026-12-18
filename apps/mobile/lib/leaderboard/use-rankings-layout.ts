import * as React from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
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

/** The last server layout this phone saw, applied at the next mount (PFA M-2). */
export const RANKINGS_LAYOUT_SERVER_KEY = "rankings-layout-server:v1";

/** The admin switcher's choices: a layout, or `server` (no override). */
export type RankingsLayoutChoice = RankingsLayout | "server";

// Session memory. `known` is the server layout a mount should draw: the
// persisted value once read, replaced by the fresh server value once fetched
// (null: nothing stored yet, draw classic). The server is asked once per app
// session; a failed ask is "no change" (the persisted value stays) and is not
// retried until the next launch.
let known: RankingsLayout | null = null;
let knownLoaded = false;
let persistedRead: Promise<RankingsLayout | null> | null = null;
let fetchStarted = false;

/** Test seam: forget the session's server layout memory. */
export function resetRankingsLayoutCache(): void {
  known = null;
  knownLoaded = false;
  persistedRead = null;
  fetchStarted = false;
}

/** The persisted server layout (read once per session). */
function loadPersisted(): Promise<RankingsLayout | null> {
  if (!persistedRead) {
    persistedRead = AsyncStorage.getItem(RANKINGS_LAYOUT_SERVER_KEY)
      .then((v) => (isRankingsLayout(v) ? v : null))
      .catch(() => null)
      .then((v) => {
        // A fetch that already landed is newer than what was on disk.
        if (!knownLoaded) known = v;
        knownLoaded = true;
        return v;
      });
  }
  return persistedRead;
}

function refreshServerLayout(): void {
  if (fetchStarted) return;
  fetchStarted = true;
  getRankingsSettings(supabase)
    .then((r) => {
      if (!r.ok) return;
      known = r.data.layout;
      knownLoaded = true;
      AsyncStorage.setItem(RANKINGS_LAYOUT_SERVER_KEY, r.data.layout).catch(() => undefined);
    })
    .catch(() => undefined);
}

export interface RankingsLayoutState {
  /** The layout to draw: admin override, else the last server layout seen, else `classic`. */
  layout: RankingsLayout;
  isAdmin: boolean;
  /** The switcher's current choice (`server` when there is no override). */
  choice: RankingsLayoutChoice;
  /** Admins only: store or clear (`server`) the local override. */
  setChoice: (choice: RankingsLayoutChoice) => void;
}

/**
 * The server layout for this mount. It never waits on the network: the
 * first mount draws classic until the persisted value is read (a local
 * storage read, before the list data lands in practice), later mounts draw
 * the session memory at once. The server fetch runs in the background and
 * only updates the memory and the persisted value, so a new layout applies
 * on the next mount and never swaps in mid-view.
 */
function useServerLayout(): { layout: RankingsLayout | null; adoptLatest: () => void } {
  const [layout, setLayout] = React.useState<RankingsLayout | null>(() => (knownLoaded ? known : null));
  React.useEffect(() => {
    refreshServerLayout();
    if (knownLoaded) return;
    let cancelled = false;
    // The first mount draws what was persisted, even when the fetch beat
    // the storage read: a fresh server value always waits for the next mount.
    void loadPersisted().then((persisted) => {
      if (!cancelled) setLayout(persisted);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  // An admin picking `Server` sees the latest server layout at once.
  const adoptLatest = React.useCallback(() => setLayout(known), []);
  return { layout, adoptLatest };
}

function useAdminOverride(isAdmin: boolean, onServer: () => void) {
  const [value, setValue] = React.useState<RankingsLayout | null>(null);
  // Once the admin picks, a storage read that lands later is stale.
  const chosen = React.useRef(false);
  React.useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    AsyncStorage.getItem(RANKINGS_LAYOUT_OVERRIDE_KEY)
      .then((v) => {
        if (!cancelled && !chosen.current) setValue(isRankingsLayout(v) ? v : null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);
  const set = React.useCallback(
    (choice: RankingsLayoutChoice) => {
      if (!isAdmin) return;
      chosen.current = true;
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
  return { override: isAdmin ? value : null, set };
}

/**
 * The Rankings layout (PFA M-2, CONTRACT 6): an admin's local override
 * (AsyncStorage `rankings-layout-override:v1`, read only when `useIsAdmin()`
 * is true), otherwise the server setting (`getRankingsSettings`, persisted
 * in `rankings-layout-server:v1` and applied from the next mount), otherwise
 * `classic`. Nothing here holds the list: it paints at once with what is
 * known. The server sets the layout for everyone through admin tooling; the
 * in-app switcher only changes the admin's own phone, and applies at once.
 */
export function useRankingsLayout(): RankingsLayoutState {
  const isAdmin = useIsAdmin();
  const server = useServerLayout();
  const admin = useAdminOverride(isAdmin, server.adoptLatest);
  const layout = admin.override ?? server.layout ?? DEFAULT_RANKINGS_LAYOUT;
  return { layout, isAdmin, choice: admin.override ?? "server", setChoice: admin.set };
}
