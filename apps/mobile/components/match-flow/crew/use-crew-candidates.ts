import * as React from "react";
import { AppState } from "react-native";
import { supabase } from "@/lib/supabase/client";
import {
  getTimekeeperCandidateSections,
  searchTimekeeperCandidates,
  type CandidateSections,
  type TimekeeperCandidateCard,
} from "@jits/shared/api/timekeeper";
import { searchable } from "./crew-view";

/** HERE NOW "UPDATES LIVE": the sections are read again this often while the finder is up. */
export const CANDIDATES_POLL_MS = 10_000;
/** The server search waits this long after the last keystroke. */
export const SEARCH_DEBOUNCE_MS = 300;

/** Refusals that mean the match moved on under the finder (seated, started, cancelled): re-read the match. */
const MATCH_MOVED = new Set(["MATCH_NOT_PENDING", "NOT_TIMEKEEPER_MODE", "MATCH_CANCELLED", "TIMEKEEPER_ALREADY_SEATED"]);

interface Params {
  matchId: string;
  query: string;
  /** The match moved on: re-read the match now. */
  onStale: () => void;
}

export interface CrewCandidates {
  /** Null until the first read lands. */
  sections: CandidateSections | null;
  loadError: boolean;
  /** Re-read the sections (pull to refresh, Try again). */
  reload: () => Promise<void>;
  refreshing: boolean;
  /** Server results for a query of 3 letters or more; null while no search applies. */
  results: TimekeeperCandidateCard[] | null;
  searching: boolean;
}

/**
 * The finder's people (P-TKS-01 frames 2 and 6): RECENT, HERE NOW and
 * FRIENDS from `get_timekeeper_candidates` (Part 1 3.5), read on mount,
 * every `CANDIDATES_POLL_MS` while up (HERE NOW "UPDATES LIVE"), on the
 * return to the foreground and on a pull; and the server search from 3
 * letters (`search_timekeeper_candidates`, B-17), debounced, its last good
 * answer kept through a `rate_limited` or failed read. A match that moved
 * on is re-read by the wizard.
 */
export function useCrewCandidates({ matchId, query, onStale }: Params): CrewCandidates {
  const [sections, setSections] = React.useState<CandidateSections | null>(null);
  const [loadError, setLoadError] = React.useState(false);
  const [refreshing, setRefreshing] = React.useState(false);
  const [results, setResults] = React.useState<TimekeeperCandidateCard[] | null>(null);
  const [searching, setSearching] = React.useState(false);
  const alive = React.useRef(true);
  const stale = React.useRef(onStale);
  stale.current = onStale;
  React.useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const read = React.useCallback(async () => {
    try {
      const res = await getTimekeeperCandidateSections(supabase, matchId);
      if (!alive.current) return;
      if (res.ok) {
        setSections(res.data);
        setLoadError(false);
      } else if (MATCH_MOVED.has(res.error.code)) stale.current();
      // The list on screen stays; the error shows only before a first read landed.
      else setLoadError(true);
    } catch {
      if (alive.current) setLoadError(true);
    }
  }, [matchId]);

  const reload = React.useCallback(async () => {
    setRefreshing(true);
    await read();
    if (alive.current) setRefreshing(false);
  }, [read]);

  React.useEffect(() => {
    void read();
    const poll = setInterval(() => {
      if (AppState.currentState === "active") void read();
    }, CANDIDATES_POLL_MS);
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") void read();
    });
    return () => {
      clearInterval(poll);
      sub?.remove();
    };
  }, [read]);

  // The server search, from 3 letters, after a short pause in the typing.
  const q = query.trim();
  const active = searchable(q);
  React.useEffect(() => {
    if (!active) {
      setResults(null);
      setSearching(false);
      return;
    }
    let current = true;
    setSearching(true);
    const t = setTimeout(() => {
      void (async () => {
        try {
          const res = await searchTimekeeperCandidates(supabase, matchId, q);
          if (!current || !alive.current) return;
          if (res.ok) setResults(res.data);
          else if (MATCH_MOVED.has(res.error.code)) stale.current();
          // rate_limited or a failed read: the last answer stays.
        } catch {
          // A failed read keeps the last answer.
        } finally {
          if (current && alive.current) setSearching(false);
        }
      })();
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      current = false;
      clearTimeout(t);
    };
  }, [active, q, matchId]);

  return { sections, loadError, reload, refreshing, results: active ? results : null, searching };
}
