/**
 * The athlete's own gym as the Profile tab shows it (jits-6mk1.5, spec
 * `specs/gym-signup-private-gyms/spec.md` 5.3).
 *
 * - The name is shown whatever the status (owner decision 2.1 item 5).
 * - `status` drives the `NOT LISTED YET` tag (GS-5) and the GS-22 info line,
 *   which show only while it is `unlisted`.
 * - A merged entry is a redirect (`merged_into_id`). The merge RPC moves its
 *   athletes and the primary-gym guard redirects writes, so a profile should
 *   never point at one; if it somehow does, the target's name and status are
 *   shown (`gymDisplayName`), and the merged row's own name only when the
 *   target cannot be read.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@jits/shared/types/database";
import { gymDisplayName, isMergedGym, type GymRef } from "@jits/shared/gyms";

export interface ProfileGym {
  name: string;
  status: string | null;
}

interface GymRow {
  id: string;
  name: string;
  status: string | null;
  merged_into_id: string | null;
}

type GymReader = SupabaseClient<Database>;

export const PROFILE_GYM_COLUMNS = "id, name, status, merged_into_id";

async function readGymRow(client: GymReader, gymId: string): Promise<GymRow | null> {
  const { data } = await client.from("gyms").select(PROFILE_GYM_COLUMNS).eq("id", gymId).maybeSingle();
  const row = data as GymRow | null;
  return row && typeof row.name === "string" ? row : null;
}

/** Reads the gym by id and follows a merged entry to its target (one hop). Null when unreadable. */
export async function readProfileGym(client: GymReader, gymId: string | null | undefined): Promise<ProfileGym | null> {
  if (!gymId) return null;
  const row = await readGymRow(client, gymId);
  if (!row) return null;
  if (!isMergedGym(row)) return { name: row.name, status: row.status ?? null };

  const target = await readGymRow(client, row.merged_into_id as string);
  const lookup = (id: string): GymRef | null => (target && target.id === id ? target : null);
  const name = gymDisplayName(row, lookup) ?? row.name;
  return { name, status: target ? (target.status ?? null) : row.status };
}
