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
  /** First load only: a refresh keeps the rows and the count on screen. */
  isLoading: boolean;
  /** Safe copy for the screen, never PostgREST's raw text. */
  error: string | null;
  reload: () => void;
  /** The athlete whose hide/unhide is between the confirm and the save finishing; its controls are disabled. */
  pendingId: string | null;
  /** Mark an athlete pending from the moment the confirm opens (`null` clears it, e.g. on Cancel). */
  setPendingId: (athleteId: string | null) => void;
  /** Hide or unhide one athlete; reloads the list on success and clears `pendingId`. Returns the error copy, or null. */
  setHidden: (athleteId: string, hidden: boolean) => Promise<string | null>;
}

/** Only these curated domain messages are shown as is; every other code gets the fallback copy. */
const SHOWN_CODES = new Set(["NOT_ADMIN", "ATHLETE_NOT_FOUND"]);

export function rankingErrorCopy(code: string, message: string, fallback: string): string {
  if (code === "RPC_MISSING") return RANKING_HIDDEN_OUTDATED;
  return SHOWN_CODES.has(code) ? message : fallback;
}

/**
 * Admin > Members: athletes hidden from the Rankings ladder and rank numbers
 * (jits-022u, jr_be `admin_list_ranking_hidden` / `admin_set_ranking_hidden`).
 * Cancellation flag gates state writes like the other admin hooks.
 */
export function useRankingHidden(): UseRankingHidden {
  const [rows, setRows] = React.useState<RankingHiddenAthlete[]>([]);
  const [loaded, setLoaded] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [tick, setTick] = React.useState(0);
  const [pendingId, setPendingId] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await adminListRankingHidden(supabase);
      if (cancelled) return;
      if (result.ok) {
        setRows(result.data);
        setError(null);
      } else {
        setRows([]);
        setError(rankingErrorCopy(result.error.code, result.error.message, "Couldn't load hidden athletes. Try again."));
      }
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [tick]);

  const reload = React.useCallback(() => setTick((n) => n + 1), []);

  const setHidden = React.useCallback(
    async (athleteId: string, hidden: boolean) => {
      setPendingId(athleteId);
      const result = await adminSetRankingHidden(supabase, { athleteId, hidden });
      setPendingId(null);
      if (!result.ok) {
        return rankingErrorCopy(result.error.code, result.error.message, "Couldn't save. Try again.");
      }
      reload();
      return null;
    },
    [reload],
  );

  const hiddenIds = React.useMemo(() => new Set(rows.map((r) => r.id)), [rows]);

  return { rows, hiddenIds, isLoading: !loaded, error, reload, pendingId, setPendingId, setHidden };
}
