import * as React from "react";
import { supabase } from "@/lib/supabase/client";
import { getAthletesStatsRpc } from "@jits/shared/api/queries";
import { getLeaderboard } from "@jits/shared/api/rankings";
import { toast } from "@/components/ui";
import { useCachedResource } from "@/lib/cache/use-cached-resource";

export interface RankedAthlete {
  id: string;
  rank: number;
  displayName: string;
  currentElo: number;
  gymName?: string;
  profilePhotoUrl?: string | null;
  wins: number;
  losses: number;
  isCurrentUser: boolean;
  gender: "M" | "F" | null;
}

export interface RankedGym {
  id: string;
  rank: number;
  name: string;
  totalElo: number;
  averageElo: number;
  memberCount: number;
}

interface LeaderboardPayload {
  athletes: RankedAthlete[];
  gyms: RankedGym[];
}

// gender filter is applied client-side over this same payload, so it is NOT part
// of the key. `isCurrentUser` is baked into the payload, so the cache key includes
// the viewer's athlete id (see the hook below): this keeps each viewer's
// highlighted row correct and prevents a freshly-authed mount from deduping onto
// the earlier unauthed (empty-id) in-flight fetch. Cancellation is handled solely
// by the hook's token guard, so this fetcher never inspects a cancel signal.
async function fetchLeaderboard(
  currentAthleteId: string,
): Promise<LeaderboardPayload> {
  // SEQUENTIAL BY NECESSITY: the stats RPC keys off the athlete IDs returned by
  // the ladder read, so these two stay chained (no Promise.all). There is
  // no wasted await between them — the second fires the instant IDs land.
  // The server owns the ladder (jits-022u): Rating V9 eligibility (active, at
  // least one rated match), athletes an admin hid from rankings, and each
  // row's `rank`. Never renumber rows here.
  const result = await getLeaderboard(supabase);
  if (!result.ok) throw new Error(result.error.message);

  const rows = result.data;
  const statsMap = await getAthletesStatsRpc(
    supabase,
    rows.map((a) => a.id),
  );

  const athletes: RankedAthlete[] = rows.map((a) => {
    const stats = statsMap.get(a.id) ?? { wins: 0, losses: 0, draws: 0 };
    return {
      id: a.id,
      rank: a.rank,
      displayName: a.display_name,
      currentElo: a.current_elo,
      gymName: a.gym_name ?? undefined,
      profilePhotoUrl: a.profile_photo_url,
      gender: a.gender,
      wins: stats.wins,
      losses: stats.losses,
      isCurrentUser: a.id === currentAthleteId,
    };
  });

  // Aggregate gyms
  const gymMap = new Map<
    string,
    { name: string; totalElo: number; memberCount: number }
  >();
  for (const a of rows) {
    if (!a.primary_gym_id) continue;
    const name = a.gym_name ?? "Unknown";
    const entry = gymMap.get(a.primary_gym_id) ?? {
      name,
      totalElo: 0,
      memberCount: 0,
    };
    entry.totalElo += a.current_elo;
    entry.memberCount++;
    gymMap.set(a.primary_gym_id, entry);
  }
  const gyms: RankedGym[] = Array.from(gymMap.entries())
    .map(([id, s]) => ({
      id,
      name: s.name,
      totalElo: s.totalElo,
      memberCount: s.memberCount,
      averageElo: Math.round(s.totalElo / s.memberCount),
    }))
    .sort((a, b) => b.totalElo - a.totalElo)
    .map((g, i) => ({ ...g, rank: i + 1 }));

  return { athletes, gyms };
}

export function useLeaderboardData(currentAthleteId: string | undefined) {
  const { data, isLoading, isStale, error, refresh } =
    useCachedResource<LeaderboardPayload>(
      `leaderboard:${currentAthleteId ?? ""}`,
      () => fetchLeaderboard(currentAthleteId ?? ""),
      [currentAthleteId],
    );

  // Surface fetch errors via the per-tab toast; stale data stays on screen.
  React.useEffect(() => {
    if (error) toast.error("Failed to load leaderboard");
  }, [error]);

  return {
    athletes: data?.athletes ?? null,
    gyms: data?.gyms ?? null,
    // Cold start only: no cached value AND we still have no athlete id resolved.
    isLoading: isLoading || !currentAthleteId,
    isRefreshing: isStale,
    refresh,
  };
}
