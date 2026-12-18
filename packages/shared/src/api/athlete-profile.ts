import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";
import { mapPostgrestError, type Result } from "./errors";
import { ATHLETE_GUARD_SELECT, type AthleteGuardRow } from "./queries";

type Client = SupabaseClient<Database>;
type AthleteUpdate = Database["public"]["Tables"]["athletes"]["Update"];

/**
 * The profile columns a signup step may write. Deliberately narrow: never
 * `status` (trigger-guarded, a client write silently no-ops; activation is
 * `handle_athlete_activation`'s job) and never `primary_gym_id` / `free_agent`
 * (`set_my_home_gym` owns those, and writing them here could activate the
 * athlete mid-signup).
 */
export type AthleteProfileFields = Pick<
  AthleteUpdate,
  "first_name" | "last_name" | "display_name" | "date_of_birth" | "gender" | "current_weight" | "instagram_handle"
>;

/**
 * Save some of the signed-in athlete's own profile columns and return the
 * fresh guard row (the same projection as `getCurrentAthlete`), so the caller
 * can hand it to its auth context without a second read. RLS only lets an
 * athlete update their own row. Used by the new signup's step screens
 * (specs/signup-gk section 5, About you and Your game).
 */
export async function updateMyAthleteProfile(
  supabase: Client,
  athleteId: string,
  fields: AthleteProfileFields,
): Promise<Result<AthleteGuardRow>> {
  const { data, error } = await supabase
    .from("athletes")
    .update(fields)
    .eq("id", athleteId)
    .select(ATHLETE_GUARD_SELECT)
    .single();
  if (error) return { ok: false, error: mapPostgrestError(error) };
  return { ok: true, data: data as unknown as AthleteGuardRow };
}
