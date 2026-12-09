import { COUNTDOWN_TICKS, MATCH_SOUNDS_SPIKE_PASSED, matchCuePlan, matchSoundsAvailable } from "@/lib/audio/match-cues";

describe("match sounds capability (plan section 6, slice N)", () => {
  it("is off in this build: the device spike has not passed", () => {
    expect(MATCH_SOUNDS_SPIKE_PASSED).toBe(false);
    expect(matchSoundsAvailable("ios")).toBe(false);
    expect(matchSoundsAvailable("android")).toBe(false);
  });
});

describe("matchCuePlan", () => {
  const GO = 1_000_000;

  it("a 10 s countdown: three ticks one second apart, GO at the clock start, time-up at the end", () => {
    expect(matchCuePlan({ goAtMs: GO, countdownMs: 10_000, endAtMs: GO + 300_000 })).toEqual([
      { cue: "countdown_tick", atMs: GO - 3_000 },
      { cue: "countdown_tick", atMs: GO - 2_000 },
      { cue: "countdown_tick", atMs: GO - 1_000 },
      { cue: "countdown_go", atMs: GO },
      { cue: "time_up", atMs: GO + 300_000 },
    ]);
    expect(COUNTDOWN_TICKS).toBe(3);
  });

  it("the shipped 3 s countdown keeps all three ticks (the first at the countdown's start)", () => {
    const plan = matchCuePlan({ goAtMs: GO, countdownMs: 3_000 });
    expect(plan.map((c) => c.atMs - GO)).toEqual([-3_000, -2_000, -1_000, 0]);
  });

  it("never plans a tick before the countdown began", () => {
    const plan = matchCuePlan({ goAtMs: GO, countdownMs: 1_500 });
    expect(plan).toEqual([
      { cue: "countdown_tick", atMs: GO - 1_000 },
      { cue: "countdown_go", atMs: GO },
    ]);
  });

  it("no time-up without a known end after GO", () => {
    expect(matchCuePlan({ goAtMs: GO, countdownMs: 3_000, endAtMs: null }).some((c) => c.cue === "time_up")).toBe(false);
    expect(matchCuePlan({ goAtMs: GO, countdownMs: 3_000, endAtMs: GO }).some((c) => c.cue === "time_up")).toBe(false);
  });
});
