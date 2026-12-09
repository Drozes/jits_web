import * as React from "react";
import { getMyTimekeepingStats } from "@jits/shared/api/timekeeper";
import { supabase } from "@/lib/supabase/client";
import { useMatchExitCount } from "@/lib/arena/arena-store";

/**
 * "Timed N matches" (B-46, PM-TKS-11 item 2, acceptance F07.x-b): how many
 * completed timekeeper-mode matches the signed-in athlete timed, from
 * `get_my_timekeeping_stats` (the RPC reads the caller only, so this can
 * never be another athlete's number).
 *
 * Null while unread, on any failed or thrown read (a backend without the RPC
 * answers RPC_MISSING: quietly nothing) and when the count is 0, so the
 * Profile row renders only for a real, positive count. Re-read on every
 * match exit (`useMatchExitCount`), as the Profile screen re-reads its own
 * stats: a timed match ends inside the match screen, and the exit pops back
 * to the mounted Profile tab without a refocus. A slower older read never
 * overwrites a newer one.
 */
export function useTimedMatches(): number | null {
  const [count, setCount] = React.useState<number | null>(null);
  const exits = useMatchExitCount();

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await getMyTimekeepingStats(supabase);
        if (cancelled) return;
        setCount(res.ok && res.data.timedMatches > 0 ? res.data.timedMatches : null);
      } catch {
        if (!cancelled) setCount(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [exits]);

  return count;
}
