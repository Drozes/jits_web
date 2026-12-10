/**
 * Gym lifecycle helpers (spec section 4, T1; jits-6mk1.1).
 *
 * `gyms.status`: `active` (listed), `unlisted` (typed by an athlete, "NOT
 * LISTED YET" in copy), `merged` (a redirect to `merged_into_id`, one hop:
 * chains are collapsed server side) and `inactive`.
 *
 * Display rule (owner decision 2.1 item 5): a gym's NAME is public whatever
 * its status, so profiles and ranking rows always show it. Only picking is
 * locked; the server is the authority (`set_my_home_gym`), and
 * `canPickGym` mirrors it so the UI never offers a pick the server refuses.
 */
import { formatGymCityLabel } from "./normalize";

export const GYM_STATUSES = ["active", "unlisted", "merged", "inactive"] as const;
export type GymStatus = (typeof GYM_STATUSES)[number];

export function isGymStatus(v: unknown): v is GymStatus {
  return typeof v === "string" && (GYM_STATUSES as readonly string[]).includes(v);
}

interface WithStatus {
  status?: string | null;
}

/** Listed: in the public picker, the ladder, the Gyms ranking, chat. */
export function isListedGym(gym: WithStatus | null | undefined): boolean {
  return gym?.status === "active";
}

/** Not listed yet: shows the `NOT LISTED YET` tag (GS-5) and the GS-22 info line. */
export function isUnlistedGym(gym: WithStatus | null | undefined): boolean {
  return gym?.status === "unlisted";
}

/** A merged entry: a redirect to `merged_into_id`. */
export function isMergedGym(gym: (WithStatus & { merged_into_id?: string | null }) | null | undefined): boolean {
  return gym?.status === "merged" && !!gym.merged_into_id;
}

export interface GymRef {
  id: string;
  name: string;
  status?: string | null;
  merged_into_id?: string | null;
}

/** `resolve_gym_id`: the redirect target of a merged gym, else the gym's own id. */
export function resolveGymId(gym: Pick<GymRef, "id" | "merged_into_id">): string {
  return gym.merged_into_id ?? gym.id;
}

/**
 * Follows a merged gym to its target through `lookup` (one hop; a few more
 * are tolerated in case a chain was not collapsed yet). Returns the gym
 * itself when it is not merged or the target is unknown.
 */
export function resolveMergedGym<T extends GymRef>(gym: T, lookup: (id: string) => T | null | undefined): T {
  let current = gym;
  for (let hop = 0; hop < 4 && isMergedGym(current); hop++) {
    const next = lookup(current.merged_into_id as string);
    if (!next || next.id === current.id) break;
    current = next;
  }
  return current;
}

/**
 * The name to show for an athlete's gym on profiles and ranking rows: the
 * gym's own name for every status (names are public), the target's name
 * for a merged gym when the target is known.
 */
export function gymDisplayName(
  gym: GymRef | null | undefined,
  lookup?: (id: string) => GymRef | null | undefined,
): string | null {
  if (!gym) return null;
  return (lookup ? resolveMergedGym(gym, lookup) : gym).name;
}

/** GS-21: `{name} ({City, Region})`, or just the name without a city. */
export function formatGymOptionLabel(gym: { name: string; city?: string | null; region?: string | null }): string {
  const place = formatGymCityLabel({ city: gym.city, region: gym.region });
  return place ? `${gym.name} (${place})` : gym.name;
}

export interface GymPickContext {
  /** The caller's athlete id. */
  athleteId: string | null | undefined;
  /** The caller's current `primary_gym_id`. */
  currentGymId?: string | null;
  /**
   * The inviter's current gym id. It must come from `get_my_inviter_gym`
   * (`getMyInviterGym`), which returns a gym only while the inviter is an
   * active athlete on it, so `canPickGym` does not re-check the inviter.
   */
  inviterGymId?: string | null;
}

/**
 * `set_my_home_gym` mode `existing` (jr_be B4 20261211100300), client side:
 * - an `active` gym: everyone;
 * - the caller's current gym when it is `unlisted` or `inactive` (athletes
 *   already on a gym keep it, so re-saving it never fails);
 * - an `unlisted` gym the caller created (a `search_gyms` row's `is_mine`
 *   counts as created: it also covers "already on it", allowed anyway), or
 *   the gym of the caller's active inviter (`ctx.inviterGymId`).
 * Merged gyms are pickable when their target is (pass the resolved gym).
 */
export function canPickGym(
  gym: (GymRef & { created_by?: string | null; is_mine?: boolean | null }) | null | undefined,
  ctx: GymPickContext,
): boolean {
  if (!gym) return false;
  if (gym.status === "active") return true;
  const isCurrent = !!ctx.currentGymId && gym.id === ctx.currentGymId;
  if (gym.status === "inactive") return isCurrent;
  if (gym.status !== "unlisted") return false;
  return (
    isCurrent ||
    gym.is_mine === true ||
    (!!ctx.athleteId && gym.created_by === ctx.athleteId) ||
    (!!ctx.inviterGymId && gym.id === ctx.inviterGymId)
  );
}
