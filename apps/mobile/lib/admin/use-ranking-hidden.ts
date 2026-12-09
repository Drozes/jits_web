import * as React from "react";
import { supabase } from "@/lib/supabase/client";
import {
  adminListRankingHidden,
  adminSetRankingHidden,
  type RankingHiddenAthlete,
} from "@jits/shared/api/rankings";

export const RANKING_HIDDEN_OUTDATED =
  "This needs the latest backend. Hiding athletes from rankings isn't available on this server yet.";

export interface UseRankingHidden {
  rows: RankingHiddenAthlete[];
  hiddenIds: ReadonlySet<string>;
  isLoading: boolean;
  /** Safe copy for the screen, never PostgREST's raw text. */
  error: string | null;
  reload: () => void;
  /** Hide or unhide one athlete; reloads the list on success. Returns the error copy, or null. */
  setHidden: (athleteId: string, hidden: boolean) => Promise<string | null>;
}

function errorCopy(code: string, message: string, fallback: string): string {
  if (code === "RPC_MISSING") return RANKING_HIDDEN_OUTDATED;
  if (code === "UNKNOWN") return fallback;
  return message;
}

/**
 * Admin > Members: athletes hidden from the Rankings ladder and rank numbers
 * (jits-022u, jr_be `admin_list_ranking_hidden` / `admin_set_ranking_hidden`).
 * Cancellation flag gates state writes like the other admin hooks.
 */
export function useRankingHidden(): UseRankingHidden {
  const [rows, setRows] = React.useState<RankingHiddenAthlete[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [tick, setTick] = React.useState(0);

  React.useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    void (async () => {
      const result = await adminListRankingHidden(supabase);
      if (cancelled) return;
      if (result.ok) {
        setRows(result.data);
        setError(null);
      } else {
        setRows([]);
        setError(errorCopy(result.error.code, result.error.message, "Couldn't load hidden athletes. Try again."));
      }
      setIsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [tick]);

  const reload = React.useCallback(() => setTick((n) => n + 1), []);

  const setHidden = React.useCallback(
    async (athleteId: string, hidden: boolean) => {
      const result = await adminSetRankingHidden(supabase, { athleteId, hidden });
      if (!result.ok) {
        return errorCopy(result.error.code, result.error.message, "Couldn't save. Try again.");
      }
      reload();
      return null;
    },
    [reload],
  );

  const hiddenIds = React.useMemo(() => new Set(rows.map((r) => r.id)), [rows]);

  return { rows, hiddenIds, isLoading, error, reload, setHidden };
}
