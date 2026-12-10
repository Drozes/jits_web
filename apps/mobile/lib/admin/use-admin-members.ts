import * as React from "react";
import { supabase } from "@/lib/supabase/client";
import { adminListAthletes, type AdminAthlete } from "@jits/shared/api/queries";

interface UseAdminMembers {
  members: AdminAthlete[];
  isLoading: boolean;
  reload: () => void;
  /** Patch a member's platform_role in-place after a successful role change. */
  patchRole: (athleteId: string, role: AdminAthlete["platform_role"]) => void;
}

/**
 * Loads the full member roster once for the admin Members screen; it feeds
 * the local-filtered member picker. The gym-owner picker searches gyms on
 * the server (`useListedGymSearch`), never a full gym list (jits-jtqh).
 * Cancellation-guarded
 * per the mobile async pattern; `reload()` bumps a nonce to refetch.
 */
export function useAdminMembers(): UseAdminMembers {
  const [members, setMembers] = React.useState<AdminAthlete[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [nonce, setNonce] = React.useState(0);

  React.useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    void (async () => {
      const m = await adminListAthletes(supabase);
      if (cancelled) return;
      setMembers(m);
      setIsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [nonce]);

  const reload = React.useCallback(() => setNonce((n) => n + 1), []);

  const patchRole = React.useCallback(
    (athleteId: string, role: AdminAthlete["platform_role"]) => {
      setMembers((prev) =>
        prev.map((m) =>
          m.id === athleteId ? { ...m, platform_role: role } : m,
        ),
      );
    },
    [],
  );

  return { members, isLoading, reload, patchRole };
}
