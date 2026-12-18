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
 * athlete mid-signup). Enforced at runtime too: `updateMyAthleteProfile`
 * builds its payload from this list only, so a caller passing a wider object
 * (a spread row, an `as` cast) cannot smuggle another column into the write.
 */
export const ATHLETE_PROFILE_COLUMNS = [
  "first_name",
  "last_name",
  "display_name",
  "date_of_birth",
  "gender",
  "current_weight",
  "instagram_handle",
] as const;

export type AthleteProfileFields = Pick<AthleteUpdate, (typeof ATHLETE_PROFILE_COLUMNS)[number]>;

/** Only the allowlisted columns of `fields`, with undefined values dropped (null is kept: it clears a column). */
export function pickAthleteProfileFields(fields: AthleteProfileFields): AthleteProfileFields {
  const source = fields as Record<string, unknown>;
  const payload: Record<string, unknown> = {};
  for (const key of ATHLETE_PROFILE_COLUMNS) {
    if (source[key] !== undefined) payload[key] = source[key];
  }
  return payload as AthleteProfileFields;
}

/**
 * Save some of the signed-in athlete's own profile columns and return the
 * updated row in the guard projection (`ATHLETE_GUARD_SELECT`, as
 * `getCurrentAthlete` reads it), selected back from the same UPDATE. Mobile
 * passes it to `refreshAthlete` as the fallback for that call's own re-read
 * (it does not replace the read). It reflects BEFORE UPDATE triggers
 * (an activation by `handle_athlete_activation` shows as `status: "active"`).
 * RLS only lets an athlete update their own row. Used by the new signup's
 * step screens (specs/signup-gk section 5, About you and Your game).
 * An empty payload (nothing allowlisted and defined) writes nothing: the row
 * is read back instead, so the caller still gets the current guard row and
 * no `update({})` reaches the server (or fires the UPDATE triggers).
 */
export async function updateMyAthleteProfile(
  supabase: Client,
  athleteId: string,
  fields: AthleteProfileFields,
): Promise<Result<AthleteGuardRow>> {
  const payload = pickAthleteProfileFields(fields);
  const { data, error } =
    Object.keys(payload).length === 0
      ? await supabase.from("athletes").select(ATHLETE_GUARD_SELECT).eq("id", athleteId).single()
      : await supabase.from("athletes").update(payload).eq("id", athleteId).select(ATHLETE_GUARD_SELECT).single();
  if (error) return { ok: false, error: mapPostgrestError(error) };
  return { ok: true, data: data as unknown as AthleteGuardRow };
}
