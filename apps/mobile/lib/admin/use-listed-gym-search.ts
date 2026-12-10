import * as React from "react";
import { supabase } from "@/lib/supabase/client";
import { searchGyms, type GymSearchRow } from "@jits/shared/api/gyms";

export const LISTED_SEARCH_DEBOUNCE_MS = 250;

export interface UseListedGymSearchResult {
  results: GymSearchRow[];
  loading: boolean;
  failed: boolean;
  /** Runs the current query again (after a failure). */
  retry: () => void;
}

/**
 * The merge picker's search (spec 5.5 item 5): `search_gyms` with
 * `p_listed_only`, ranked around `city` (the group's city), debounced. Only
 * the newest query's answer is kept, and nothing is set after unmount.
 * A query under 2 characters shows nothing.
 */
export function useListedGymSearch(query: string, city: string | null): UseListedGymSearchResult {
  const [results, setResults] = React.useState<GymSearchRow[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);
  const retry = React.useCallback(() => setAttempt((n) => n + 1), []);

  React.useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setLoading(false);
      setFailed(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      void searchGyms(supabase, { query: q, city, listedOnly: true, limit: 20 })
        .catch(() => null)
        .then((res) => {
          if (cancelled) return;
          if (res?.ok) {
            // Listed only, belt and braces (the merge target must be active).
            setResults(res.data.filter((r) => r.is_listed));
            setFailed(false);
          } else {
            setResults([]);
            setFailed(true);
          }
          setLoading(false);
        });
    }, LISTED_SEARCH_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, city, attempt]);

  return { results, loading, failed, retry };
}
