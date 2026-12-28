import * as React from "react";
import { supabase } from "@/lib/supabase/client";
import { getDashboardSummary } from "@jits/shared/api/queries";
import type { DashboardSummary } from "@jits/shared/types/composites";
import { useCachedResource } from "@/lib/cache/use-cached-resource";
import { toast } from "@/components/ui/toast";
import { isRefreshFailedUp } from "@/lib/home-feed/refresh-notice";

export interface DashboardData {
  summary: DashboardSummary;
}

/** The one cache key for `get_dashboard_summary`, shared by Home and Your numbers. */
export function dashboardCacheKey(athleteId: string | undefined): string {
  return `dashboard:${athleteId}`;
}

export interface UseDashboardSummaryOptions {
  /**
   * Skip the "Could not load dashboard" toast. The Your numbers sheet shows
   * its own inline error; Home keeps the toast.
   */
  quiet?: boolean;
}

/**
 * The athlete's dashboard summary (stats, rank, recent matches, activity)
 * through ONE cache entry, so Home and the header's Your numbers sheet share
 * a single read: whichever mounts second paints warm and revalidates.
 */
export function useDashboardSummary(athleteId: string | undefined, options: UseDashboardSummaryOptions = {}) {
  const quiet = options.quiet === true;
  const { data, isLoading, isValidating, error, refresh } = useCachedResource<DashboardData>(
    dashboardCacheKey(athleteId),
    async (_signal) => ({ summary: await getDashboardSummary(supabase) }),
    [athleteId],
  );

  // No athlete id means signed out (or not signed in yet): the read that
  // follows a sign-out fails for want of a session while Home is still
  // mounted under another screen (the invite claim's "Not you?",
  // jits-643p.18), and that failure is no news to anyone. A read that
  // started for a signed-in athlete is dropped on sign-out anyway (the key
  // changes and `useCachedResource` cancels it), so a signed-in athlete's
  // real failures still toast. Read through a ref, never a dependency: a
  // sign-in must not replay the signed-out error it replaces.
  const signedIn = React.useRef(false);
  signedIn.current = athleteId !== undefined && athleteId !== "";
  React.useEffect(() => {
    // Not over the new Home's "Could not refresh", which answers the same pull.
    if (error && !quiet && signedIn.current && !isRefreshFailedUp()) toast.error("Could not load dashboard");
  }, [error, quiet]);

  return { data, isLoading, isValidating, error, refresh };
}
