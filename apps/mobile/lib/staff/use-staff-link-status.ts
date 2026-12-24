/**
 * The caller's staff status for Connect Claude (`staff_link_status`), read
 * when the screen that uses it gains focus. The gate is the server's answer,
 * never `athletes.platform_role`.
 *
 * `data` is this user's last good answer; `error` is set when the latest read
 * failed (offline, a backend without the function, anything else). Nothing is
 * cached across users or written to disk.
 */
import * as React from "react";
import { useFocusEffect } from "expo-router";
import { getStaffLinkStatus, type DomainError, type StaffLinkStatus } from "@jits/shared/api";
import { useAuth } from "@/lib/auth/hooks";
import { supabase } from "@/lib/supabase/client";

interface State {
  userId: string | null;
  data: StaffLinkStatus | null;
  error: DomainError | null;
}

const EMPTY: State = { userId: null, data: null, error: null };

export function useStaffLinkStatus() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [state, setState] = React.useState<State>(EMPTY);
  const latest = React.useRef(0);

  const refresh = React.useCallback(async () => {
    if (!userId) return;
    const request = ++latest.current;
    const res = await getStaffLinkStatus(supabase);
    // A newer read (or another user's) owns the state.
    if (request !== latest.current) return;
    setState((previous) => {
      if (res.ok) return { userId, data: res.data, error: null };
      return { userId, data: previous.userId === userId ? previous.data : null, error: res.error };
    });
  }, [userId]);

  useFocusEffect(
    React.useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const current = state.userId !== null && state.userId === userId ? state : EMPTY;
  return { data: current.data, error: current.error, refresh };
}
