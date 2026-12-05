/**
 * `isAllowedBackward` (lib/match-flow/step-transitions.ts): the only
 * backward steps beyond the initial correction (timekeeper mode spec 6.2,
 * A5; D-8 retired A8; TEST-PLAN 3.2, M1). The truth table: every (from, to) pair, for an
 * athlete and the timekeeper of a timekeeper-mode match and for a
 * two-athlete match, against the snapshots that prove or do not prove a move.
 */
import { isAllowedBackward } from "@/lib/match-flow/step-transitions";
import type { MatchSnapshot, ReconcileRoles } from "@/lib/match-flow/reconcile";
import { MATCH_STEPS, type MatchStep } from "@/lib/match-flow/step-router";

const ME = "me-1";
const OPP = "opp-1";
const athletes = [{ athleteId: ME }, { athleteId: OPP }] as const;

// `caps` is required on the routing input (REVIEW-FOUNDATION-r1 M3).
const OWN = { weightRules: "own_only" as const };
const LEGACY = { weightRules: "legacy_check" as const };
const TK_ATHLETE: ReconcileRoles = { mode: "timekeeper", viewer: "opponent", me: { athleteId: ME }, athletes, caps: OWN };
const TK_TIMEKEEPER: ReconcileRoles = { mode: "timekeeper", viewer: "timekeeper", me: null, athletes, caps: OWN };
const SELF_RUN: ReconcileRoles = { mode: "self_run", viewer: "challenger", me: { athleteId: ME }, athletes, caps: LEGACY };
/** The match-loop bot's roles: no mode, the two-athlete flow. */
const BOT: ReconcileRoles = { me: { athleteId: ME }, athletes, caps: LEGACY };

/** Pending, nobody seated: a pre-start drop-out (A5). */
const DROPPED: MatchSnapshot = { status: "pending", confirmedAthleteIds: [], timekeeperId: null };
/** Completed, edited after the verdict was reached on count 0, my confirmation gone (A8). */
const EDITED: MatchSnapshot = {
  status: "completed",
  confirmedAthleteIds: [OPP],
  timekeeperId: "tk-1",
  resultEditCount: 1,
  summaryEditCount: 0,
};

const pairs = MATCH_STEPS.flatMap((from) => MATCH_STEPS.map((to) => [from, to] as [MatchStep, MatchStep]));

describe("isAllowedBackward", () => {
  it("allows weight or ready back to crew for a timekeeper-mode athlete after a pre-start drop-out", () => {
    expect(isAllowedBackward("weight", "crew", DROPPED, TK_ATHLETE)).toBe(true);
    expect(isAllowedBackward("ready", "crew", DROPPED, TK_ATHLETE)).toBe(true);
  });

  it("D-8: never summary back to confirm, even after an edit reset the athlete's confirmation", () => {
    expect(isAllowedBackward("summary", "confirm", EDITED, TK_ATHLETE)).toBe(false);
  });

  it("allows nothing else for a timekeeper-mode athlete, whatever the snapshot", () => {
    for (const [from, to] of pairs) {
      if (to === "crew" && (from === "weight" || from === "ready")) continue;
      for (const s of [DROPPED, EDITED]) expect(isAllowedBackward(from, to, s, TK_ATHLETE)).toBe(false);
    }
  });

  it.each([
    ["the timekeeper", TK_TIMEKEEPER],
    ["a two-athlete match", SELF_RUN],
    ["the match-loop bot (no mode)", BOT],
  ])("allows nothing at all for %s", (_label, roles) => {
    for (const [from, to] of pairs) {
      for (const s of [DROPPED, EDITED]) expect(isAllowedBackward(from, to, s, roles)).toBe(false);
    }
  });

  describe("back to crew needs the drop-out in the snapshot", () => {
    it.each<[string, MatchSnapshot]>([
      ["a timekeeper is seated", { ...DROPPED, timekeeperId: "tk-1" }],
      ["the match started", { ...DROPPED, status: "in_progress" }],
      ["the match was cancelled", { ...DROPPED, status: "cancelled" }],
    ])("not when %s", (_label, s) => {
      expect(isAllowedBackward("weight", "crew", s, TK_ATHLETE)).toBe(false);
      expect(isAllowedBackward("ready", "crew", s, TK_ATHLETE)).toBe(false);
    });
  });

});

describe("isAllowedBackward: the own-weight rules (D-8, D-9)", () => {
  const OWN: ReconcileRoles = { ...TK_ATHLETE, caps: { weightRules: "own_only" } };
  const OWN_TWO_ATHLETE: ReconcileRoles = { ...SELF_RUN, caps: { weightRules: "own_only" } };

  it("timekeeper mode routes on the mode: the caps value changes nothing there", () => {
    const legacyCaps: ReconcileRoles = { ...TK_ATHLETE, caps: LEGACY };
    for (const [from, to] of pairs) {
      for (const s of [DROPPED, EDITED]) {
        expect(isAllowedBackward(from, to, s, legacyCaps)).toBe(isAllowedBackward(from, to, s, OWN));
      }
    }
  });

  it("keeps the pre-start drop-out back to crew", () => {
    expect(isAllowedBackward("ready", "crew", DROPPED, OWN)).toBe(true);
    expect(isAllowedBackward("weight", "crew", DROPPED, OWN)).toBe(true);
  });

  it("a two-athlete own-weight match moves back nowhere", () => {
    for (const [from, to] of pairs) {
      expect(isAllowedBackward(from, to, EDITED, OWN_TWO_ATHLETE)).toBe(false);
      expect(isAllowedBackward(from, to, DROPPED, OWN_TWO_ATHLETE)).toBe(false);
    }
  });
});
