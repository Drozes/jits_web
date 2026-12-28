/**
 * The data behind Home's cards (timekeeper banners, resume, photo nudge,
 * practice offer, invite), shared by today's Home and the new one so both
 * follow the same rules (specs/home-feed 5.1).
 */
import * as React from "react";
import type { AthleteGuardRow } from "@jits/shared/api/queries";
import { useDashboardSummary } from "@/lib/dashboard/use-dashboard-summary";
import { useRefetchOnRefocus } from "@/lib/cache/use-refocus-refetch";
import { useMatchExitCount } from "@/lib/arena/arena-store";
import { isTimekeepingActive, useMyTimekeepingMatch } from "@/lib/match-flow/timekeeping-match-store";
import { useMyActiveMatch } from "@/lib/match-flow/use-my-active-match";
import { shouldOfferPracticeMatch } from "@/lib/practice/constants";
import { useHasEverPlayed } from "@/lib/practice/use-has-ever-played";
import { usePhotoNudge } from "@/lib/profile/use-photo-nudge";

export function useHomeCards(athlete: AthleteGuardRow) {
  // Shared with the header's Your numbers sheet: one cache entry.
  const { data, isLoading, isValidating, refresh } = useDashboardSummary(athlete.id);
  const { match: activeMatch, refresh: refreshActiveMatch } = useMyActiveMatch(athlete.id);
  const timekeepingMatch = useMyTimekeepingMatch(athlete.id); // A20, refreshed with the one above
  const matchExits = useMatchExitCount();
  useRefetchOnRefocus(refresh, matchExits);
  // "Not now" hides the practice offer at once, before the athlete re-reads.
  const [practiceDismissed, setPracticeDismissed] = React.useState(false);
  const dismissPractice = React.useCallback(() => setPracticeDismissed(true), []);
  // Any real match ever (one that started): the practice offer is only for an
  // athlete who has never played (owner, 2026-10-01). Re-read on every match
  // exit, because this tab stays mounted through a first match.
  const hasEverPlayed = useHasEverPlayed(athlete.id, matchExits);
  // The one-time photo nudge (PFA M-2): after a first ranked match, still no
  // photo, and never beside a card that holds Home's red CTA.
  const stats = data?.summary.stats;
  const nudgeMatches = stats ? stats.wins + stats.losses + stats.draws : 0;
  const nudgeEligible = !athlete.profile_photo_url && nudgeMatches > 0 && !activeMatch && !timekeepingMatch;
  const photoNudge = usePhotoNudge(athlete.id, nudgeEligible);

  const offerPractice =
    !practiceDismissed &&
    shouldOfferPracticeMatch({
      athlete,
      hasActiveMatch: !!activeMatch || isTimekeepingActive(timekeepingMatch),
      statsLoaded: !!stats,
      hasMatches: nudgeMatches > 0,
      hasEverPlayed,
    });

  return {
    athlete,
    data,
    isLoading,
    isValidating,
    refresh,
    refreshActiveMatch,
    activeMatch,
    timekeepingMatch,
    matchExits,
    offerPractice,
    dismissPractice,
    nudgeMatches,
    photoNudge,
  };
}

export type HomeCards = ReturnType<typeof useHomeCards>;
