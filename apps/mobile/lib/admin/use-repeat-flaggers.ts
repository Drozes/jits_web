import * as React from "react";
import { supabase } from "@/lib/supabase/client";
import { adminListRepeatFlaggers, type RepeatFlagger } from "@jits/shared/api/timekeeper";
import { REPEAT_FLAGGERS_COPY as C } from "./repeat-flaggers-copy";

/** The window the screen lists (B-42: the soft limit counts 7 days). */
export const REPEAT_FLAGGERS_DAYS = 7;

export interface UseRepeatFlaggersResult {
  rows: RepeatFlagger[];
  isLoading: boolean;
  /** The line a failed read shows, chosen by `error.code` (never the server's text). */
  error: string | null;
  /** The server said the caller is not an admin: the screen redirects. */
  notAdmin: boolean;
  reload: () => void;
}

/**
 * Admin-only: athletes with 2 or more flagger-chosen cancels after a weight
 * flag in the last 7 days (`admin_list_repeat_flaggers`, B-42). Built like
 * `useRepeatDisputers`: RPC_MISSING (an older backend) reads as "outdated",
 * NOT_ADMIN redirects, anything else is one plain line. This module imports
 * the timekeeper wrappers, so it is a timekeeper-mode surface for M-R4: it
 * never shows a DomainError's `message`.
 *
 * Nothing is read until `enabled` (the screen passes its admin check), as
 * `useAdminTimekeeperReviews` does, so a non-admin never calls the admin RPC.
 * A cancellation flag gates every state write.
 */
export function useRepeatFlaggers(enabled: boolean): UseRepeatFlaggersResult {
  const [rows, setRows] = React.useState<RepeatFlagger[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [notAdmin, setNotAdmin] = React.useState(false);
  const [tick, setTick] = React.useState(0);

  React.useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setIsLoading(true);
    setError(null);
    (async () => {
      try {
        const result = await adminListRepeatFlaggers(supabase, REPEAT_FLAGGERS_DAYS);
        if (cancelled) return;
        if (result.ok) {
          setRows(result.data);
          setNotAdmin(false);
        } else {
          setRows([]);
          setNotAdmin(result.error.code === "NOT_ADMIN");
          setError(result.error.code === "RPC_MISSING" ? C.outdated : C.loadFailed);
        }
      } catch {
        if (cancelled) return;
        setRows([]);
        setError(C.loadFailed);
      }
      setIsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, tick]);

  const reload = React.useCallback(() => setTick((n) => n + 1), []);
  return { rows, isLoading, error, notAdmin, reload };
}
