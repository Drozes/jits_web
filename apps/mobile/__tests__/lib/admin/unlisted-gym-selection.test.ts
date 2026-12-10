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
  // The server's created_at, derived from waiting_days (oldest = most days).
  created_at: new Date(Date.UTC(2026, 11, 10) - days * 86_400_000).toISOString(),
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
  it("an athlete tie on the same day goes to the smaller gym_id (server order)", () => {
    const at = "2026-12-09T10:00:00.000Z";
    const x = entry("x", 2, 1, { created_at: at });
    const w = entry("w", 2, 1, { created_at: at });
    expect(effectiveSurvivor([x, w], null)?.gym_id).toBe("w");
    const earlier = entry("z", 2, 1, { created_at: "2026-12-09T09:00:00.000Z" });
    expect(effectiveSurvivor([x, w, earlier], null)?.gym_id).toBe("z");
    const unknown = entry("a", 2, 1, { created_at: null });
    expect(effectiveSurvivor([unknown, x], null)?.gym_id).toBe("x");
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
  it("a same-day tie goes to the smaller gym_id (created_at, then gym_id)", () => {
    const s = entry("s", 3, 1);
    const at = "2026-12-01T12:00:00.000Z";
    const later = entry("m", 1, 9, { created_at: at, staff_claim: jo });
    const first = entry("k", 1, 9, { created_at: at, staff_claim: max });
    expect(publishClaimant([s, later, first], s)).toEqual(max);
  });
  it("counts only claimants still on their entry (they move to the survivor)", () => {
    const s = entry("s", 3, 1, { staff_claim: jo, athletes: [{ id: "x1", display_name: "X", status: "active" }] });
    const o = entry("o", 1, 9, { staff_claim: max, athletes: [{ id: "p2", display_name: "Max", status: "active" }] });
    expect(publishClaimant([s, o], s)).toEqual(max);
    const gone = entry("o", 1, 9, { staff_claim: max, athletes: [] });
    expect(publishClaimant([s, gone], s)).toBeNull();
  });
  it("a claimant who moved to another ticked entry still counts", () => {
    const alice = { id: "al", display_name: "Alice" };
    const a = entry("a", 2, 5, { staff_claim: alice, athletes: [{ id: "x1", display_name: "X", status: "active" }] });
    const b = entry("b", 3, 1, { athletes: [{ id: "al", display_name: "Alice", status: "active" }] });
    expect(publishClaimant([a, b], b)).toEqual(alice);
    expect(publishClaimant([a, b], a)).toEqual(alice);
    expect(publishClaimant([a], a)).toBeNull();
  });
});

describe("prefill", () => {
  it("title-cases the busiest entry's name and takes its city and Instagram", () => {
    const g = group([entry("a", 1, 5), entry("b", 4, 1, { name: "ronin bjj", instagram_handle: "roninbjj" })]);
    expect(prefillFrom(g)).toEqual({ name: "Ronin BJJ", cityLabel: "Toronto, ON, Canada", instagram: "roninbjj" });
  });
});
