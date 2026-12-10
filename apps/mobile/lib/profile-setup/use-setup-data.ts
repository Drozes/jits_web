import * as React from "react";
import { ATHLETE_STATUS } from "@jits/shared/constants";
import { getManagedGyms } from "@jits/shared/api/queries";
import { getGymCitySuggestions, type GymCitySuggestion, type GymResult } from "@jits/shared/api/gyms";
import { buildGymCityLabel, isMergedGym, isUnlistedGym, resolveMergedGym } from "@jits/shared/gyms";
import type { SelectedGym } from "@/components/profile-setup/types";
import { supabase } from "@/lib/supabase/client";

export interface SetupAthleteRow {
  id: string;
  display_name: string | null;
  first_name: string | null;
  last_name: string | null;
  current_weight: number | null;
  primary_gym_id: string | null;
  status: string;
  gender: string | null;
  date_of_birth: string | null;
  city: string | null;
  free_agent: boolean;
  instagram_handle: string | null;
  platform_role: string | null;
}

export const ATHLETE_READ_FAILED_MESSAGE =
  "Couldn't load your profile. Check your connection and try again.";

export interface GymOption {
  id: string;
  name: string;
  city: string | null;
  /** Stored normalized handle (no @), or null when the gym has none. */
  instagram_handle: string | null;
}

export interface SetupBootstrap {
  athlete: SetupAthleteRow | null;
  gyms: GymOption[];
  /**
   * The athlete's current gym (any status, so an unlisted one shows with its
   * tag in Edit Profile), or null for a free agent or a new signup.
   */
  currentGym: SelectedGym | null;
  cities: string[];
  waiverId: string | null;
  hasAcceptedTos: boolean;
  isEditing: boolean;
  /** Gyms this athlete manages, for the gym Instagram field (read-only vs editable). */
  managedGymIds: string[];
  isAdmin: boolean;
}

/**
 * Legacy City suggestions: distinct, sorted cities of the loaded active gyms
 * (as the web signup page), with a small default list so the picker is never
 * empty. Only used when `gym_city_suggestions` is unavailable or empty.
 */
function buildCityList(gyms: GymOption[]): string[] {
  const cities = Array.from(
    new Set(
      gyms
        .map((g) => g.city?.trim())
        .filter((c): c is string => !!c),
    ),
  ).sort();
  return cities.length > 0 ? cities : ["Toronto", "Vancouver"];
}

/**
 * City suggestions shown before the athlete types (jits-n1f3): the
 * `gym_city_suggestions` labels ("Toronto, ON, Canada", busiest first), the
 * same string a typed search result commits, so `search_gyms` tiers "In your
 * city" from either. An error (an older backend without the RPC) or an empty
 * list falls back to the legacy gym-city list.
 */
export function buildCitySuggestions(
  result: GymResult<GymCitySuggestion[]> | null,
  gyms: GymOption[],
): string[] {
  if (result?.ok) {
    const labels = Array.from(new Set(result.data.map((r) => r.city_label)));
    if (labels.length > 0) return labels;
  }
  return buildCityList(gyms);
}

interface CurrentGymRow {
  id: string;
  name: string;
  city: string | null;
  region: string | null;
  country: string | null;
  status: string;
  instagram_handle: string | null;
  merged_into_id: string | null;
}

const CURRENT_GYM_COLUMNS = "id, name, city, region, country, status, instagram_handle, merged_into_id";

async function readGymRow(gymId: string): Promise<CurrentGymRow | null> {
  const { data } = await supabase.from("gyms").select(CURRENT_GYM_COLUMNS).eq("id", gymId).maybeSingle();
  return (data as CurrentGymRow | null) ?? null;
}

/**
 * The athlete's current gym by id, whatever its status (`gyms_select_all`
 * lets an athlete read every row). A merged entry (a redirect, which the
 * server should never leave on a profile) is shown as its target, so Edit
 * Profile names and saves the gym the athlete is really on (jits-6mk1.5);
 * the wizard seeds `gymId` from the returned id. Null on error: the field
 * then shows no gym and the athlete picks again.
 */
export async function readCurrentGym(gymId: string | null): Promise<SelectedGym | null> {
  if (!gymId) return null;
  let row = await readGymRow(gymId);
  if (row && isMergedGym(row)) {
    const target = await readGymRow(row.merged_into_id as string);
    row = resolveMergedGym(row, (id) => (target && target.id === id ? target : null));
  }
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    cityLabel: buildGymCityLabel(row.city, row.region, row.country),
    // Only `unlisted` is "not listed yet" (the tag and GS-22), as on Profile:
    // an inactive gym, or a merged entry whose target could not be read, is not.
    listed: !isUnlistedGym(row),
    instagramHandle: row.instagram_handle,
  };
}

/**
 * Loads the data the wizard needs at mount time. Mirrors the queries in
 * `apps/web/app/profile/setup/page.tsx`:
 *   - Existing athlete row keyed by `auth_user_id`.
 *   - City suggestions from `gym_city_suggestions` (jits-n1f3), falling back
 *     to the cities of the active gym list on an older backend.
 *   - Active gym list (id, name, city, instagram_handle): the gym picker
 *     searches `search_gyms`, but the wizard still reads stored Instagram
 *     handles from this list (an inviter's gym row carries none). Capped at
 *     PostgREST's 1000 rows, so it is incomplete once gyms are seeded.
 *   - The current gym (any status).
 *   - Active app waiver (`slug = "app-liability-v1"`).
 *   - Whether this athlete already has a waiver acknowledgement.
 *   - The gyms this athlete manages (`gym_managers`), so a manager can edit an
 *     existing gym Instagram handle that a member only sees read-only.
 *
 * The web equivalent runs server-side; on mobile we fetch in a hook so the
 * screen can show a spinner while loading. RLS on these tables is permissive
 * for authenticated users.
 */
export function useSetupData(authUserId: string | null) {
  const [data, setData] = React.useState<SetupBootstrap | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    if (!authUserId) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [{ data: athlete, error: athleteError }, { data: gyms }, { data: waiver }, citySuggestions] =
        await Promise.all([
          supabase
            .from("athletes")
            .select(
              "id, display_name, first_name, last_name, current_weight, primary_gym_id, status, gender, date_of_birth, city, free_agent, instagram_handle, platform_role",
            )
            .eq("auth_user_id", authUserId)
            .maybeSingle(),
          supabase
            .from("gyms")
            .select("id, name, city, instagram_handle")
            .eq("status", "active")
            .order("name"),
          supabase
            .from("waivers")
            .select("id")
            .eq("slug", "app-liability-v1")
            .eq("is_active", true)
            .maybeSingle(),
          // Never fails the load: a throw reads as "unavailable" (fallback).
          getGymCitySuggestions(supabase).catch(() => null),
        ]);

      // A failed athlete read must NOT look like "no row yet": the wizard
      // would take the INSERT path, which RLS refuses (athletes has no INSERT
      // policy), and the athlete is stuck. Surface it on the Try Again state.
      if (athleteError) {
        console.warn("[profile-setup] athlete read failed", athleteError);
        setData(null);
        setError(ATHLETE_READ_FAILED_MESSAGE);
        return;
      }

      let hasAcceptedTos = false;
      if (waiver && athlete) {
        const { data: ack } = await supabase
          .from("waiver_acknowledgements")
          .select("id")
          .eq("athlete_id", athlete.id)
          .eq("waiver_id", waiver.id)
          .limit(1)
          .maybeSingle();
        hasAcceptedTos = !!ack;
      }
      // Returns [] on error: worst case a manager sees their gym's existing
      // handle read-only, never a write the RPC would refuse.
      const managed = athlete ? await getManagedGyms(supabase, athlete.id) : [];
      const currentGym = await readCurrentGym(athlete?.free_agent ? null : (athlete?.primary_gym_id ?? null));
      const role = athlete?.platform_role ?? null;

      const gymList = (gyms as GymOption[] | null) ?? [];
      setData({
        athlete: (athlete as SetupAthleteRow | null) ?? null,
        gyms: gymList,
        currentGym,
        cities: buildCitySuggestions(citySuggestions, gymList),
        waiverId: waiver?.id ?? null,
        hasAcceptedTos,
        isEditing: !!athlete && athlete.status !== ATHLETE_STATUS.PENDING,
        managedGymIds: managed.map((g) => g.gymId),
        isAdmin: role === "admin" || role === "founder",
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : "Failed to load setup.";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [authUserId]);

  React.useEffect(() => {
    load();
  }, [load]);

  return { data, loading, error, reload: load };
}
