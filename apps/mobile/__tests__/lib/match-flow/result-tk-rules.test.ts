/**
 * The timekeeper result form's rules (board P-TKS-07 frames 1 to 3;
 * `l:result-tk-rules.ts`), table by table, each with the state where it must
 * NOT apply. Strings are compared through their deck ids, never retyped.
 */
import type { SubmissionType } from "@jits/shared/types/submission-type";
import {
  FINISH_GROUPS,
  TK_COMMON_FINISH_CODES,
  groupFinishes,
  isTimeUp,
  outcomeTileTag,
  recordButtonLabel,
  tkCommonFinishes,
} from "@/lib/match-flow/result-tk-rules";
import { SHIPPED_COPY, TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";

/** The shipped catalogue (jr_be `20260214015713_match_resolution.sql` seed), as `getSubmissionTypes` orders it. */
const SEED: [string, string, string, number][] = [
  ["rear_naked_choke", "Rear Naked Choke", "choke", 100],
  ["guillotine", "Guillotine Choke", "choke", 110],
  ["darce_choke", "D'Arce Choke", "choke", 120],
  ["anaconda_choke", "Anaconda Choke", "choke", 130],
  ["triangle_choke", "Triangle Choke", "choke", 140],
  ["north_south_choke", "North-South Choke", "choke", 150],
  ["ezekiel_choke", "Ezekiel Choke", "choke", 160],
  ["loop_choke", "Loop Choke", "choke", 170],
  ["armbar", "Armbar", "joint_lock", 200],
  ["kimura", "Kimura", "joint_lock", 210],
  ["americana", "Americana", "joint_lock", 220],
  ["omoplata", "Omoplata", "joint_lock", 230],
  ["wrist_lock", "Wrist Lock", "joint_lock", 240],
  ["mounted_triangle_armbar", "Mounted Triangle Armbar", "joint_lock", 250],
  ["belly_down_armbar", "Belly-Down Armbar", "joint_lock", 260],
  ["heel_hook", "Heel Hook", "leg_lock", 300],
  ["inside_heel_hook", "Inside Heel Hook", "leg_lock", 310],
  ["knee_bar", "Knee Bar", "leg_lock", 320],
  ["toe_hold", "Toe Hold", "leg_lock", 330],
  ["calf_slicer", "Calf Slicer", "leg_lock", 340],
  ["neck_crank", "Neck Crank", "other", 400],
  ["twister", "Twister", "other", 410],
  ["other", "Other Submission", "other", 900],
];
const type = ([code, display_name, category, sort_order]: [string, string, string, number]): SubmissionType =>
  ({ code, display_name, category, sort_order, id: code, status: "active" }) as SubmissionType;
const CATALOGUE = SEED.map(type);
const names = (ts: SubmissionType[]) => ts.map((t) => t.display_name);

describe("tkCommonFinishes: the eight chips of frame 1 (F07.1-c)", () => {
  it("the board's eight, in its order, from the shipped catalogue", () => {
    expect(names(tkCommonFinishes(CATALOGUE))).toEqual([
      "Rear Naked Choke",
      "Armbar",
      "Triangle Choke",
      "Guillotine Choke",
      "Kimura",
      "Heel Hook",
      "Americana",
      "Ezekiel Choke",
    ]);
    expect(TK_COMMON_FINISH_CODES).toHaveLength(8);
  });

  it("negative: never D'Arce (the two-athlete chips' seventh) and never the catch-all Other", () => {
    const codes = tkCommonFinishes(CATALOGUE).map((t) => t.code);
    expect(codes).not.toContain("darce_choke");
    expect(codes).not.toContain("other");
  });

  it("a code the catalogue lacks is skipped and the row fills from the catalogue, still never Other", () => {
    const without = CATALOGUE.filter((t) => t.code !== "kimura" && t.code !== "americana");
    const picked = tkCommonFinishes(without).map((t) => t.code);
    expect(picked).toHaveLength(8);
    expect(picked.slice(0, 6)).toEqual(["rear_naked_choke", "armbar", "triangle_choke", "guillotine", "heel_hook", "ezekiel_choke"]);
    expect(picked.slice(6)).toEqual(["darce_choke", "anaconda_choke"]);
    expect(tkCommonFinishes([type(["other", "Other Submission", "other", 900])])).toEqual([]);
    expect(tkCommonFinishes([])).toEqual([]);
  });
});

describe("isTimeUp: the final clock reached the match length (F07.2-a)", () => {
  it.each([
    ["full time", 360, 360, true],
    ["past full time (never expected; still time up)", 361, 360, true],
    ["one second short", 359, 360, false],
    ["early finish", 252, 360, false],
    ["no clock yet", null, 360, false],
    ["no clock (undefined)", undefined, 360, false],
    ["no match length", 360, 0, false],
    ["not a number", Number.NaN, 360, false],
  ] as const)("%s", (_, ended, duration, expected) => {
    expect(isTimeUp(ended, duration)).toBe(expected);
  });
});

describe("outcomeTileTag: the line under each tile (F07.1-b, C7)", () => {
  it.each([
    ["an athlete, chosen", "athlete", true, SHIPPED_COPY.winner],
    ["an athlete, not chosen", "athlete", false, C["TKS-256"]],
    ["Draw, chosen (frame 2)", "draw", true, SHIPPED_COPY.winner],
    ["Draw, not chosen", "draw", false, C["TKS-258"]],
  ] as const)("%s", (_, kind, selected, expected) => {
    expect(outcomeTileTag(kind, selected)).toBe(expected);
  });

  it("negative: no tile ever reads the retired TAP IF WON", () => {
    for (const kind of ["athlete", "draw"] as const) for (const s of [true, false]) expect(outcomeTileTag(kind, s)).not.toMatch(/TAP/);
  });
});

describe("recordButtonLabel: the primary names the outcome (F07.1-e, M-9)", () => {
  const PENDING = "Record result";
  it.each([
    ["a win with its finish", { outcome: "submission", winnerName: "D. Okafor", finishName: "Guillotine Choke" }, C["TKS-272"]({ name: "D. Okafor", finish: "Guillotine Choke" })],
    ["a draw", { outcome: "draw", winnerName: null, finishName: null }, C["TKS-278"]],
    ["a draw keeps its label whatever finish is still held", { outcome: "draw", winnerName: null, finishName: "Armbar" }, C["TKS-278"]],
    ["negative: nothing chosen", { outcome: null, winnerName: null, finishName: null }, PENDING],
    ["negative: a finish but no winner", { outcome: null, winnerName: null, finishName: "Armbar" }, PENDING],
    ["negative: a winner but no finish", { outcome: "submission", winnerName: "M. Reyes", finishName: null }, PENDING],
    ["negative: a win with no winner name", { outcome: "submission", winnerName: null, finishName: "Armbar" }, PENDING],
  ] as const)("%s", (_, input, expected) => {
    expect(recordButtonLabel(input, PENDING)).toBe(expected);
  });

  it("the longest board case is the deck's sample", () => {
    expect(recordButtonLabel({ outcome: "submission", winnerName: "D. Okafor", finishName: "Guillotine Choke" }, PENDING)).toBe(
      "Record D. Okafor win by Guillotine Choke",
    );
  });
});

describe("groupFinishes: the full list of frame 3 (F07.3-a)", () => {
  it("CHOKES, JOINT LOCKS, LEG LOCKS, OTHER, each in catalogue order, every finish once", () => {
    const groups = groupFinishes(CATALOGUE);
    expect(groups.map((g) => g.title)).toEqual([C["TKS-281"], C["TKS-286"], C["TKS-291"], C["TKS-296"]]);
    expect(groups.map((g) => names(g.types))).toEqual([
      ["Rear Naked Choke", "Guillotine Choke", "D'Arce Choke", "Anaconda Choke", "Triangle Choke", "North-South Choke", "Ezekiel Choke", "Loop Choke"],
      ["Armbar", "Kimura", "Americana", "Omoplata", "Wrist Lock", "Mounted Triangle Armbar", "Belly-Down Armbar"],
      ["Heel Hook", "Inside Heel Hook", "Knee Bar", "Toe Hold", "Calf Slicer"],
      ["Neck Crank", "Twister", "Other Submission"],
    ]);
    expect(groups.flatMap((g) => g.types)).toHaveLength(CATALOGUE.length);
    expect(FINISH_GROUPS.map((g) => g.category)).toEqual(["choke", "joint_lock", "leg_lock", "other"]);
  });

  it("orders by sort_order whatever order the rows arrive in", () => {
    const shuffled = [...CATALOGUE].reverse();
    expect(names(groupFinishes(shuffled)[0].types)[0]).toBe("Rear Naked Choke");
    expect(names(groupFinishes(shuffled)[3].types).at(-1)).toBe("Other Submission");
  });

  it("negative: an empty group is left out, and a category the four do not name joins OTHER", () => {
    const heel = CATALOGUE.filter((t) => /heel/i.test(t.display_name));
    expect(groupFinishes(heel).map((g) => g.title)).toEqual([C["TKS-291"]]);
    const odd = type(["slam", "Slam", "takedown", 500]);
    const groups = groupFinishes([odd, CATALOGUE[0]]);
    expect(groups.map((g) => [g.title, names(g.types)])).toEqual([
      [C["TKS-281"], ["Rear Naked Choke"]],
      [C["TKS-296"], ["Slam"]],
    ]);
    expect(groupFinishes([])).toEqual([]);
  });
});
