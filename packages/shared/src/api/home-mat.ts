/**
 * `get_home_mat()` (spec 028, section 4.4): the people the Home strip may
 * show. The client intersects them with the lobby presence set, so this list
 * says who they are to the viewer, not who is on the mat right now.
 *
 * The reply never carries a distance, a band or a coordinate, and the call
 * sends no arguments: the server works from the readings it already holds.
 */
import { obj, rpc, str, num, type Client, type InviteResult } from "./invite-rpc";

/**
 * `off`: the server location feature is off. `none`: no usable reading of the
 * viewer. `nearby`: nearby athletes were evaluated.
 */
export type HomeMatLocation = "off" | "none" | "nearby";

/** Why the person is listed. Server precedence: friend, gym-mate, nearby. */
export type HomeMatRelation = "friend" | "gym_mate" | "nearby";

export interface HomeMatPerson {
  athlete_id: string;
  display_name: string;
  first_name: string | null;
  last_name: string | null;
  /** The raw `athletes.profile_photo_url` value (storage key or SSO URL). */
  profile_photo_url: string | null;
  current_elo: number | null;
  gym_name: string | null;
  relation: HomeMatRelation;
}

export interface HomeMat {
  location: HomeMatLocation;
  /** Server order: friends, then gym-mates, then nearby, each by name. */
  people: HomeMatPerson[];
}

/** A read that never answers is given up on, and counts as a failed read. */
export const HOME_MAT_TIMEOUT_MS = 10_000;

const RELATIONS: readonly string[] = ["friend", "gym_mate", "nearby"];

function parsePerson(value: unknown): HomeMatPerson | null {
  const o = obj(value);
  if (!o) return null;
  const athleteId = str(o.athlete_id);
  const relation = str(o.relation);
  // A relation this build does not know has no label to show: leave them out.
  if (!athleteId || !relation || !RELATIONS.includes(relation)) return null;
  return {
    athlete_id: athleteId,
    display_name: str(o.display_name) ?? "",
    first_name: str(o.first_name),
    last_name: str(o.last_name),
    profile_photo_url: str(o.profile_photo_url),
    current_elo: num(o.current_elo),
    gym_name: str(o.gym_name),
    relation: relation as HomeMatRelation,
  };
}

/** Null for anything that is not a `get_home_mat` answer. */
export function parseHomeMat(data: unknown): HomeMat | null {
  const o = obj(data);
  if (!o || o.ok !== true || !Array.isArray(o.people)) return null;
  // An unknown location value is read as `off`: nothing is asked of the athlete.
  const location: HomeMatLocation = o.location === "none" || o.location === "nearby" ? o.location : "off";
  const seen = new Set<string>();
  const people: HomeMatPerson[] = [];
  for (const raw of o.people) {
    const person = parsePerson(raw);
    if (!person || seen.has(person.athlete_id)) continue;
    seen.add(person.athlete_id);
    people.push(person);
  }
  return { location, people };
}

/** Never throws. */
export function getHomeMat(supabase: Client): Promise<InviteResult<HomeMat>> {
  // `get_home_mat` is newer than the generated database types.
  return rpc(supabase, "get_home_mat" as never, {}, parseHomeMat, { timeoutMs: HOME_MAT_TIMEOUT_MS });
}
