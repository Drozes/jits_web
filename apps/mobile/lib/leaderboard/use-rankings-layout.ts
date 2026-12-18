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

/** The admin switcher's choices: a layout, or `server` (no override). */
export type RankingsLayoutChoice = RankingsLayout | "server";

/**
 * How long the list waits for the server's layout before it shows `classic`
 * (the server value then applies from the next visit, never mid-view).
 */
export const RANKINGS_LAYOUT_WAIT_MS = 1500;

// The server's layout, read once per app session (a change lands on the next launch).
let cachedServer: RankingsLayout | null = null;

/** Test seam: forget the session's server layout. */
export function resetRankingsLayoutCache(): void {
  cachedServer = null;
}

export interface RankingsLayoutState {
  /** The layout to draw: admin override, else the server's, else `classic`. */
  layout: RankingsLayout;
  /** False until the layout is settled (the screen holds its skeleton). */
  ready: boolean;
  isAdmin: boolean;
  /** The switcher's current choice (`server` when there is no override). */
  choice: RankingsLayoutChoice;
  /** Admins only: store or clear (`server`) the local override. */
  setChoice: (choice: RankingsLayoutChoice) => void;
}

function useServerLayout(): { layout: RankingsLayout | null; done: boolean } {
  const [state, setState] = React.useState(() => ({ layout: cachedServer, done: cachedServer != null }));
  React.useEffect(() => {
    if (cachedServer != null) return;
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      setState({ layout: null, done: true });
    }, RANKINGS_LAYOUT_WAIT_MS);
    getRankingsSettings(supabase)
      .then((r) => {
        if (r.ok) cachedServer = r.data.layout;
        if (settled) return;
        settled = true;
        setState({ layout: r.ok ? r.data.layout : null, done: true });
      })
      .catch(() => undefined);
    return () => {
      settled = true;
      clearTimeout(timer);
    };
  }, []);
  return state;
}

function useAdminOverride(isAdmin: boolean) {
  // `read` marks a finished storage read, so an admin flag that turns true
  // after mount never shows the server layout before the override lands.
  const [state, setState] = React.useState<{ value: RankingsLayout | null; read: boolean }>({ value: null, read: false });
  React.useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    AsyncStorage.getItem(RANKINGS_LAYOUT_OVERRIDE_KEY)
      .then((v) => {
        if (!cancelled) setState({ value: isRankingsLayout(v) ? v : null, read: true });
      })
      .catch(() => {
        if (!cancelled) setState({ value: null, read: true });
      });
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);
  const set = React.useCallback(
    (choice: RankingsLayoutChoice) => {
      if (!isAdmin) return;
      if (choice === "server") {
        setState({ value: null, read: true });
        AsyncStorage.removeItem(RANKINGS_LAYOUT_OVERRIDE_KEY).catch(() => undefined);
        return;
      }
      setState({ value: choice, read: true });
      AsyncStorage.setItem(RANKINGS_LAYOUT_OVERRIDE_KEY, choice).catch(() => undefined);
    },
    [isAdmin],
  );
  return { override: isAdmin ? state.value : null, done: !isAdmin || state.read, set };
}

/**
 * The Rankings layout (PFA M-2, CONTRACT 6): an admin's local override
 * (AsyncStorage `rankings-layout-override:v1`, read only when `useIsAdmin()`
 * is true), otherwise the server setting (`getRankingsSettings`), otherwise
 * `classic`. The server sets the layout for everyone through admin tooling;
 * the in-app switcher only changes the admin's own phone.
 */
export function useRankingsLayout(): RankingsLayoutState {
  const isAdmin = useIsAdmin();
  const server = useServerLayout();
  const admin = useAdminOverride(isAdmin);
  const layout = admin.override ?? server.layout ?? DEFAULT_RANKINGS_LAYOUT;
  const ready = admin.done && (admin.override != null || server.done);
  return { layout, ready, isAdmin, choice: admin.override ?? "server", setChoice: admin.set };
}
