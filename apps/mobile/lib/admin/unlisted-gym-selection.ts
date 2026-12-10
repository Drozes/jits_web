/**
 * Pure tick, survivor and prefill rules for Admin > Unlisted gyms group
 * detail (spec 5.5 items 3 and 4). Kept out of the hook so each rule is
 * tested on its own.
 */
import type { UnlistedGymEntry, UnlistedGymGroup, UnlistedGymStaffClaim } from "@jits/shared/api/gyms";
import { titleCaseGymName } from "@jits/shared/gyms";

/** Every entry ticked (the default, spec 5.5 item 3). */
export function allTicked(group: UnlistedGymGroup): Set<string> {
  return new Set(group.entries.map((e) => e.gym_id));
}

/**
 * The ticks after a re-read: entries still in the group keep their tick,
 * entries new to the group arrive ticked, entries that left are dropped.
 */
export function carryTicks(prev: ReadonlySet<string>, prevGroup: UnlistedGymGroup | null, next: UnlistedGymGroup): Set<string> {
  const known = new Set(prevGroup?.entries.map((e) => e.gym_id) ?? []);
  const out = new Set<string>();
  for (const e of next.entries) if (!known.has(e.gym_id) || prev.has(e.gym_id)) out.add(e.gym_id);
  return out;
}

export function toggleTick(prev: ReadonlySet<string>, gymId: string): Set<string> {
  const out = new Set(prev);
  if (out.has(gymId)) out.delete(gymId);
  else out.add(gymId);
  return out;
}

export function tickedEntries(group: UnlistedGymGroup | null, ticked: ReadonlySet<string>): UnlistedGymEntry[] {
  return group ? group.entries.filter((e) => ticked.has(e.gym_id)) : [];
}

/** Most athletes first, then the oldest (`waiting_days` DESC), then the server order. */
function bestOf(entries: UnlistedGymEntry[]): UnlistedGymEntry | null {
  let best: UnlistedGymEntry | null = null;
  for (const e of entries) {
    if (!best || e.athlete_count > best.athlete_count || (e.athlete_count === best.athlete_count && e.waiting_days > best.waiting_days)) {
      best = e;
    }
  }
  return best;
}

/**
 * The entry that survives a publish: the admin's `Keep this entry` pick
 * while it is ticked, else the ticked entry with the most athletes.
 */
export function effectiveSurvivor(ticked: UnlistedGymEntry[], chosenId: string | null): UnlistedGymEntry | null {
  return ticked.find((e) => e.gym_id === chosenId) ?? bestOf(ticked);
}

/**
 * The staff claimant a publish would make a manager, mirroring B6: the
 * survivor's claimant, else the oldest other ticked entry's claimant.
 */
export function publishClaimant(ticked: UnlistedGymEntry[], survivor: UnlistedGymEntry | null): UnlistedGymStaffClaim | null {
  if (!survivor) return null;
  if (survivor.staff_claim) return survivor.staff_claim;
  const others = ticked
    .filter((e) => e.gym_id !== survivor.gym_id && e.staff_claim)
    .sort((a, b) => b.waiting_days - a.waiting_days);
  return others[0]?.staff_claim ?? null;
}

export const sumAthletes = (entries: UnlistedGymEntry[]) => entries.reduce((n, e) => n + e.athlete_count, 0);

/** The form's starting values: from the entry with the most athletes, name title-cased (spec 5.5 item 3). */
export function prefillFrom(group: UnlistedGymGroup): { name: string; cityLabel: string; instagram: string } {
  const best = bestOf(group.entries);
  return {
    name: best ? titleCaseGymName(best.name) : "",
    cityLabel: best?.city_label ?? group.city_label ?? "",
    instagram: best?.instagram_handle ?? "",
  };
}
