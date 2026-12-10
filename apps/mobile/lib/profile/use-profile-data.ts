import * as React from "react";
import { supabase } from "@/lib/supabase/client";
import { getAthleteStatsRpc, getMatchHistory, type AthleteStatsRpc } from "@jits/shared/api/queries";
import type { MatchHistoryRow } from "@jits/shared/types/composites";
import { useCachedResource, type CancelToken } from "@/lib/cache/use-cached-resource";
import { toast } from "@/components/ui/toast";
import { sumEloThisMonth } from "./elo-this-month";

interface ProfilePayload {
  stats: AthleteStatsRpc | null;
  gymName: string | null;
  /** The gym's status (`unlisted` shows NOT LISTED YET, jits-6mk1.5). */
  gymStatus: string | null;
  eloThisMonth: number;
  history: MatchHistoryRow[];
}

const EMPTY: ProfilePayload = { stats: null, gymName: null, gymStatus: null, eloThisMonth: 0, history: [] };

export interface UseProfileDataOptions {
  /**
   * Skip the "Could not load profile" toast. For a screen that reads the
   * stats as a side input and refetches them in the background (the Matches
   * tab: refocus, match exit, pull, which has its own C-E2 toast), where a
   * failed read must stay quiet. The Profile tab keeps the toast.
   */
  quiet?: boolean;
}

export function useProfileData(
  athleteId: string | undefined,
  primaryGymId: string | null | undefined,
  options: UseProfileDataOptions = {},
) {
  const quiet = options.quiet === true;
  const { data, isLoading, isStale, error, refetch } = useCachedResource<ProfilePayload>(
    `profile:${athleteId ?? "anon"}`,
    async (_signal: CancelToken) => {
      if (!athleteId) return EMPTY;

      // Stats, gym name, and match history are all keyed only by athleteId and
      // mutually independent, so fetch all three concurrently in one Promise.all
      // rather than a parallel pair followed by a serial leg.
      const [stats, gymResult, history] = await Promise.all([
        getAthleteStatsRpc(supabase, athleteId),
        primaryGymId
          ? supabase.from("gyms").select("name, status").eq("id", primaryGymId).maybeSingle()
          : Promise.resolve({ data: null }),
        getMatchHistory(supabase, athleteId),
      ]);

      // Derive "ELO this month" from the same history array.
      const eloThisMonth = sumEloThisMonth(history.map((m) => ({ at: m.completed_at, delta: m.elo_delta })));

      return {
        stats,
        gymName: (gymResult.data as { name: string } | null)?.name ?? null,
        gymStatus: (gymResult.data as { status?: string } | null)?.status ?? null,
        eloThisMonth,
        history,
      };
    },
    [athleteId, primaryGymId],
  );

  React.useEffect(() => {
    if (error && !quiet) toast.error("Could not load profile");
  }, [error, quiet]);

  return {
    stats: data?.stats ?? null,
    gymName: data?.gymName ?? null,
    gymStatus: data?.gymStatus ?? null,
    eloThisMonth: data?.eloThisMonth ?? 0,
    history: data?.history ?? [],
    isLoading,
    // Warm background revalidate keeps data on screen; mirror it to the pull-to-refresh spinner.
    refreshing: isStale,
    onRefresh: refetch,
  };
}
