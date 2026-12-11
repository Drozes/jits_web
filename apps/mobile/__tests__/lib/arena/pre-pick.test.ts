/**
 * The pre-pick rules (P-TKS-01 frame 1, D-15, B-08, REVIEW-3 #12): the
 * default ticks, the toggle with its cap of two, and each row's sublines.
 *
 * Source: apps/mobile/lib/arena/pre-pick.ts
 */
import type { TimekeeperCandidateCard } from "@jits/shared/api/timekeeper";
import { defaultPrePicks, MAX_PRE_PICKS, prePickSublines, togglePrePick } from "@/lib/arena/pre-pick";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";

function card(id: string, over: Partial<TimekeeperCandidateCard> = {}): TimekeeperCandidateCard {
  return {
    athleteId: id,
    displayName: id,
    profilePhotoUrl: null,
    avatarUrl: null,
    isLive: true,
    distanceBand: "on_the_mat",
    friendOf: null,
    sameGym: false,
    timedForChallengerCount: 0,
    timedForOpponentCount: 0,
    pickedBy: null,
    busyAs: null,
    queueStatus: null,
    ...over,
  };
}

describe("defaultPrePicks: recent timekeepers here now, at most two", () => {
  it.each([
    ["the board: J. Cruz live is ticked, R. Lima offline is not", [card("cruz"), card("lima", { isLive: false })], ["cruz"]],
    ["nobody recent", [], []],
    ["every recent person offline", [card("a", { isLive: false }), card("b", { isLive: false })], []],
    ["three live: the two most recent", [card("a"), card("b"), card("c")], ["a", "b"]],
    ["offline first keeps the server order of the live ones", [card("a", { isLive: false }), card("b"), card("c")], ["b", "c"]],
    ["live but not on the mat still counts as here now", [card("a", { distanceBand: null })], ["a"]],
  ])("%s", (_l, recent, expected) => {
    expect(defaultPrePicks({ recent })).toEqual(expected);
  });

  it("never ticks anyone from HERE NOW alone (only recent timekeepers are pre-ticked)", () => {
    expect(defaultPrePicks({ recent: [] })).toEqual([]);
  });

  it("the cap is two (B-08, too_many_picks above it)", () => {
    expect(MAX_PRE_PICKS).toBe(2);
  });
});

describe("togglePrePick", () => {
  it.each([
    ["tick the first", [], "a", ["a"]],
    ["tick the second after the first", ["a"], "b", ["a", "b"]],
    ["untick the first moves the second up", ["a", "b"], "a", ["b"]],
    ["untick the only one", ["a"], "a", []],
    ["a third tick is refused at the cap", ["a", "b"], "c", ["a", "b"]],
  ])("%s", (_l, picks, id, expected) => {
    expect(togglePrePick(picks as string[], id as string)).toEqual(expected);
  });

  it("never returns the same array (a refused tick is a fresh copy)", () => {
    const picks = ["a", "b"];
    const out = togglePrePick(picks, "c");
    expect(out).not.toBe(picks);
    expect(out).toEqual(picks);
  });
});

describe("prePickSublines", () => {
  it.each([
    ["live on the mat, timed 4", card("a", { timedForChallengerCount: 4 }), [C["TKS-013"], "TIMED 4 OF YOUR MATCHES"]],
    ["offline, timed 1", card("a", { isLive: false, timedForChallengerCount: 1 }), [C["TKS-018"], "TIMED 1 OF YOUR MATCHES"]],
    ["live on the mat, never timed", card("a"), ["ON THE MAT"]],
    ["live on another band, never timed: nothing", card("a", { distanceBand: "under_2km" }), []],
    ["offline, never timed", card("a", { isLive: false }), ["OFFLINE"]],
    ["the opponent's count never shows from the challenger's side", card("a", { timedForOpponentCount: 9 }), ["ON THE MAT"]],
  ])("%s", (_l, c, expected) => {
    expect(prePickSublines(c)).toEqual(expected);
  });
});
