/**
 * Group detail tick, survivor, claimant and prefill rules (jits-6mk1.7,
 * spec 5.5 items 3 and 4).
 */
import type { UnlistedGymEntry, UnlistedGymGroup } from "@jits/shared/api/gyms";
import {
  allTicked,
  carryTicks,
  effectiveSurvivor,
  prefillFrom,
  publishClaimant,
  sumAthletes,
  tickedEntries,
  toggleTick,
} from "@/lib/admin/unlisted-gym-selection";

const entry = (id: string, athletes: number, days: number, extra: Partial<UnlistedGymEntry> = {}): UnlistedGymEntry => ({
  gym_id: id,
  name: `ronin ${id}`,
  city_label: "Toronto, ON, Canada",
  instagram_handle: null,
  athlete_count: athletes,
  waiting_days: days,
  created_at: null,
  staff_claim: null,
  ...extra,
});
const group = (entries: UnlistedGymEntry[]): UnlistedGymGroup => ({
  group_id: entries[0].gym_id,
  entries,
  athlete_count: sumAthletes(entries),
  entry_count: entries.length,
  waiting_days: 3,
  has_staff_claim: false,
  city_label: "Toronto, ON, Canada",
  likely_match: null,
});

describe("ticks", () => {
  it("every entry starts ticked and a toggle flips one", () => {
    const g = group([entry("a", 3, 1), entry("b", 1, 2)]);
    const t = allTicked(g);
    expect([...t]).toEqual(["a", "b"]);
    expect([...toggleTick(t, "a")]).toEqual(["b"]);
    expect([...toggleTick(toggleTick(t, "a"), "a")].sort()).toEqual(["a", "b"]);
  });

  it("a re-read keeps ticks, ticks new entries and drops gone ones", () => {
    const prev = group([entry("a", 3, 1), entry("b", 1, 2)]);
    const next = group([entry("a", 3, 1), entry("c", 1, 0)]);
    expect([...carryTicks(new Set(["b"]), prev, next)]).toEqual(["c"]);
    expect([...carryTicks(new Set(["a"]), prev, next)].sort()).toEqual(["a", "c"]);
  });

  it("tickedEntries keeps the server order", () => {
    const g = group([entry("a", 3, 1), entry("b", 1, 2), entry("c", 2, 2)]);
    expect(tickedEntries(g, new Set(["c", "a"])).map((e) => e.gym_id)).toEqual(["a", "c"]);
    expect(tickedEntries(null, new Set(["a"]))).toEqual([]);
  });
});

describe("survivor", () => {
  const a = entry("a", 1, 5);
  const b = entry("b", 4, 1);
  const c = entry("c", 4, 3);
  it("defaults to the ticked entry with the most athletes, then the oldest", () => {
    expect(effectiveSurvivor([a, b, c], null)?.gym_id).toBe("c");
    expect(effectiveSurvivor([a, b], null)?.gym_id).toBe("b");
    expect(effectiveSurvivor([], null)).toBeNull();
  });
  it("the Keep this entry pick wins while ticked, and falls back when unticked", () => {
    expect(effectiveSurvivor([a, b, c], "a")?.gym_id).toBe("a");
    expect(effectiveSurvivor([b, c], "a")?.gym_id).toBe("c");
  });
});

describe("publish claimant", () => {
  const jo = { id: "p1", display_name: "Jo" };
  const max = { id: "p2", display_name: "Max" };
  it("the survivor's claimant first", () => {
    const s = entry("s", 3, 1, { staff_claim: jo });
    expect(publishClaimant([s, entry("o", 1, 9, { staff_claim: max })], s)).toEqual(jo);
  });
  it("else the oldest other ticked entry's claimant", () => {
    const s = entry("s", 3, 1);
    const young = entry("y", 1, 2, { staff_claim: jo });
    const old = entry("o", 1, 9, { staff_claim: max });
    expect(publishClaimant([s, young, old], s)).toEqual(max);
    expect(publishClaimant([s], s)).toBeNull();
    expect(publishClaimant([], null)).toBeNull();
  });
});

describe("prefill", () => {
  it("title-cases the busiest entry's name and takes its city and Instagram", () => {
    const g = group([entry("a", 1, 5), entry("b", 4, 1, { name: "ronin bjj", instagram_handle: "roninbjj" })]);
    expect(prefillFrom(g)).toEqual({ name: "Ronin BJJ", cityLabel: "Toronto, ON, Canada", instagram: "roninbjj" });
  });
});
