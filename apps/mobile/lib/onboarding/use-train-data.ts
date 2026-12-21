import * as React from "react";
import { getGymCitySuggestions } from "@jits/shared/api/gyms";
import { getManagedGyms } from "@jits/shared/api/queries";
import type { GymAccess } from "@/lib/profile-setup/gym-instagram";
import { buildCitySuggestions, FALLBACK_CITY_SUGGESTIONS } from "@/lib/profile-setup/use-setup-data";
import { supabase } from "@/lib/supabase/client";

export interface TrainData {
  /** City suggestions shown before typing (the busiest gym cities, else the metro list). */
  cities: string[];
  /** Who may change a gym's Instagram handle (the Gym Instagram field). */
  access: GymAccess;
}

/**
 * The reads "Where you train" needs, as the old wizard's `useSetupData` made
 * them: the City suggestions and the gym manager access. Both fall back
 * quietly (the metro list, no managed gyms), so the screen never waits on
 * them: worst case a manager sees their gym's handle read-only.
 */
export function useTrainData(athleteId: string | null, platformRole: string | null | undefined): TrainData {
  const [cities, setCities] = React.useState<string[]>(() => [...FALLBACK_CITY_SUGGESTIONS]);
  const [managedGymIds, setManaged] = React.useState<string[]>([]);

  React.useEffect(() => {
    let cancelled = false;
    void getGymCitySuggestions(supabase)
      .catch(() => null)
      .then((res) => {
        if (!cancelled) setCities(buildCitySuggestions(res));
      });
    if (athleteId) {
      void getManagedGyms(supabase, athleteId)
        .catch(() => [])
        .then((rows) => {
          if (!cancelled) setManaged(rows.map((g) => g.gymId));
        });
    }
    return () => {
      cancelled = true;
    };
  }, [athleteId]);

  const isAdmin = platformRole === "admin" || platformRole === "founder";
  const access = React.useMemo(() => ({ managedGymIds, isAdmin }), [managedGymIds, isAdmin]);
  return { cities, access };
}
