import * as React from "react";
import { searchGyms, type GymSearchRow } from "@jits/shared/api/gyms";
import { supabase } from "@/lib/supabase/client";

/** Spec 5.1: queries of 2+ characters are debounced 200 ms. */
export const GYM_SEARCH_DEBOUNCE_MS = 200;
/** Spec 5.1: an empty or 1-character query browses the athlete's city. */
export const GYM_SEARCH_MIN_CHARS = 2;

export interface GymSearchState {
  /** Server order (city, nearby, other): never re-sorted on the client. */
  rows: GymSearchRow[];
  /** A search for the current query is pending (set at once, before the debounce). */
  loading: boolean;
  /** The last search failed (offline or a server error). */
  error: boolean;
}

const IDLE: GymSearchState = { rows: [], loading: false, error: false };

/** The query the server is asked: "" (browse the city) below 2 characters. */
export function effectiveGymQuery(query: string): string {
  const q = query.trim();
  return q.length >= GYM_SEARCH_MIN_CHARS ? q : "";
}

/**
 * The gym picker's search (`search_gyms`, jits-6mk1.3, spec 5.1 and 8.1).
 * `setQuery` is wired to SearchSelect's `onQueryChange`; it marks the state
 * loading at once (J2 review: "No matches." must never flash on stale
 * results), then searches after the debounce. Browse (empty query) runs at
 * once. A reply for an older query or city is dropped. `enabled` false (the
 * picker closed) keeps the last rows and runs nothing.
 */
export function useGymSearch({ city, enabled }: { city: string; enabled: boolean }) {
  const [query, setQueryState] = React.useState<string | null>(null);
  const [state, setState] = React.useState<GymSearchState>(IDLE);
  const effective = query === null ? null : effectiveGymQuery(query);

  // The effective query the effect last ran for: only a NEW one goes loading
  // (a trailing space, or a reopen on the same query, searches nothing).
  const lastRun = React.useRef<string | null>(null);
  const setQuery = React.useCallback((next: string) => {
    setQueryState(next);
    if (effectiveGymQuery(next) === lastRun.current) return;
    setState((s) => (s.loading && !s.error ? s : { ...s, loading: true, error: false }));
  }, []);

  React.useEffect(() => {
    if (!enabled || effective === null) return;
    lastRun.current = effective;
    let cancelled = false;
    const run = async () => {
      const res = await searchGyms(supabase, { query: effective, city: city.trim() || null });
      if (cancelled) return;
      setState(res.ok ? { rows: res.data, loading: false, error: false } : { rows: [], loading: false, error: true });
    };
    const timer = setTimeout(() => void run(), effective ? GYM_SEARCH_DEBOUNCE_MS : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      // Superseded or closed before the reply: the next run is a new search.
      lastRun.current = null;
    };
  }, [enabled, effective, city]);

  return { ...state, query: query ?? "", setQuery };
}
