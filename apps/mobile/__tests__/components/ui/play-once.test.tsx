/**
 * Play-once persistence (Adding Flare, jits-pddd.4 review): result moments
 * play once per result across app restarts.
 *
 * - The keys live in one AsyncStorage entry (`motion:played:v1`, key ->
 *   epoch ms), loaded at import without awaiting and written through.
 * - The map keeps only the newest PLAYED_CAP keys.
 * - The recency guard: an old result is not fresh unless this athlete just
 *   confirmed it here; an unknown completion time counts as fresh.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe("persisted played keys", () => {
  it("a key already in storage at launch has played", async () => {
    await AsyncStorage.setItem("motion:played:v1", JSON.stringify({ "verdict:M9": 1 }));
    let mod: typeof import("@/components/ui/elo-system/play-once") | undefined;
    jest.isolateModules(() => {
      mod = require("@/components/ui/elo-system/play-once");
    });
    await mod!.playedLoaded;
    expect(mod!.hasPlayed("verdict:M9")).toBe(true);
    expect(mod!.hasPlayed("verdict:M10")).toBe(false);
  });

  it("writes new keys through, newest PLAYED_CAP only", async () => {
    let mod: typeof import("@/components/ui/elo-system/play-once") | undefined;
    jest.isolateModules(() => {
      mod = require("@/components/ui/elo-system/play-once");
    });
    await mod!.playedLoaded;
    const now = jest.spyOn(Date, "now");
    for (let i = 0; i < mod!.PLAYED_CAP + 5; i++) {
      now.mockReturnValue(1_000 + i);
      mod!.markPlayed(`k${i}`);
    }
    now.mockRestore();
    await Promise.resolve();
    const stored = JSON.parse((await AsyncStorage.getItem(mod!.PLAYED_STORAGE_KEY)) ?? "{}");
    expect(Object.keys(stored)).toHaveLength(mod!.PLAYED_CAP);
    expect(stored.k0).toBeUndefined();
    expect(stored[`k${mod!.PLAYED_CAP + 4}`]).toBe(1_000 + mod!.PLAYED_CAP + 4);
  });
});

describe("isResultFresh", () => {
  it("fresh within five minutes, or when confirmed here, or when unknown", () => {
    const { isResultFresh, markResultFresh, RESULT_FRESH_MS } = require("@/components/ui/elo-system/play-once");
    const now = Date.parse("2026-10-01T12:00:00Z");
    expect(isResultFresh("A", "2026-10-01T11:58:00Z", now)).toBe(true);
    expect(isResultFresh("A", new Date(now - RESULT_FRESH_MS - 1).toISOString(), now)).toBe(false);
    expect(isResultFresh("A", null, now)).toBe(true);
    markResultFresh("B");
    expect(isResultFresh("B", "2026-09-01T00:00:00Z", now)).toBe(true);
  });
});

/**
 * X-07 (D-8, CONTRACT.md part 2 section 6.6): the payoff rule per match. The
 * two-athlete rule ("fresh") is the shipped `isResultFresh`, unchanged; only
 * timekeeper mode ("first_view") plays on the first view of an old result.
 */
describe("isPayoffEligible (X-07)", () => {
  const now = Date.parse("2026-12-05T20:00:00Z");
  const old = "2026-12-05T08:00:00Z"; // 12 hours before now
  const recent = "2026-12-05T19:57:00Z"; // 3 minutes before now

  it.each([
    ["fresh, completed 3 min ago", "fresh", "R1", recent, true],
    ["fresh, completed 12 h ago (the shipped freshness rule holds: no payoff)", "fresh", "R2", old, false],
    ["fresh, unknown completion time", "fresh", "R3", null, true],
    ["first_view, completed 3 min ago", "first_view", "R4", recent, true],
    ["first_view, completed 12 h ago (timekeeper mode: the first view plays)", "first_view", "R5", old, true],
    ["first_view, unknown completion time", "first_view", "R6", null, true],
  ] as const)("%s", (_label, rule, matchId, completedAt, expected) => {
    const { isPayoffEligible, __resetFreshForTests } = require("@/components/ui/elo-system/play-once") as typeof import("@/components/ui/elo-system/play-once");
    __resetFreshForTests();
    expect(isPayoffEligible(rule, matchId, completedAt, now)).toBe(expected);
  });

  it("the legacy rule is exactly isResultFresh, including a confirm in this run (negative control for first_view)", () => {
    const { isPayoffEligible, isResultFresh, markResultFresh, __resetFreshForTests } =
      require("@/components/ui/elo-system/play-once") as typeof import("@/components/ui/elo-system/play-once");
    __resetFreshForTests();
    for (const completedAt of [old, recent, null, "not a date"]) {
      expect(isPayoffEligible("fresh", "L1", completedAt, now)).toBe(isResultFresh("L1", completedAt, now));
    }
    markResultFresh("L2");
    expect(isPayoffEligible("fresh", "L2", old, now)).toBe(true);
    expect(isResultFresh("L2", old, now)).toBe(true);
  });
});
