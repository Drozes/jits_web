/**
 * The timekeeper's result form (board P-TKS-07 frames 1, 2 and 3; entry
 * policy "sole"), through `ResultStep` with the shipped submit path mocked.
 * One state table per frame, rendered from a fixture and checked by deck id
 * (`TIMEKEEPER_COPY`, `SHIPPED_COPY`, the shipped form's `RESULT_FORM_WORDS`),
 * plus the rules' negative cases and the harness's testIDs.
 */
import * as React from "react";
import { act, fireEvent, render, within } from "@testing-library/react-native";
import { StyleSheet, Text, type StyleProp, type TextStyle } from "react-native";
import type { SubmissionType } from "@jits/shared/types/submission-type";

jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("@/components/ui/toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
/** The mocked theme's Signal Red fill (`accentCta`), to count the primaries. */
const SIGNAL_RED = "#E63946";
jest.mock("@/lib/theme/use-theme", () => ({
  useThemedTokens: () => ({ textTertiary: "#8D929D", textOnAccent: "#0D0F14", bgSecondary: "#15181F", accentCta: "#E63946" }),
  useResolvedColorScheme: () => "dark",
}));
jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  return new Proxy({}, { get: (_t: Record<string, unknown>, p: string) => (p === "__esModule" ? true : () => R.createElement(RN.View, { testID: `icon-${p}` })) });
});

const mockSubmit = jest.fn();
const mockClaimBroadcast = jest.fn();
let mockLoading = false;
jest.mock("@/lib/match-flow/use-record-result", () => ({
  useRecordResult: () => ({ loading: mockLoading, submit: mockSubmit, broadcastResultClaimed: mockClaimBroadcast }),
}));

import { ResultStep } from "@/components/match-flow/steps/result-step";
import { RESULT_FORM_WORDS } from "@/components/match-flow/steps/result-form";
import { SHIPPED_COPY, TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { paletteFor } from "@/lib/theme/palette";

const DARK = paletteFor("dark");
const flat = (node: { props: { style: StyleProp<TextStyle> } }) => StyleSheet.flatten(node.props.style) ?? {};

/** The shipped catalogue (jr_be seed), in `getSubmissionTypes` order. */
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
const TYPES = SEED.map(([code, display_name, category, sort_order]) => ({ code, display_name, category, sort_order, id: code, status: "active" }) as SubmissionType);

/** The board's sample: the challenger M. Reyes left, D. Okafor right; the rated weights and ratings the form must never show. */
const REYES = { athleteId: "ch", displayName: "Marco Reyes", currentElo: 1512, weightLbs: 172.5 };
const OKAFOR = { athleteId: "op", displayName: "Dayo Okafor", currentElo: 1487, weightLbs: 171.4 };

/** Frame 1: ended at 04:12 of a 6 minute match. Frame 2: time up at 06:00. */
const FRAME_1 = { finalElapsedS: 252 };
const FRAME_2 = { finalElapsedS: 360 };

function renderTk(extra: { finalElapsedS?: number | null; initialFinishSeconds?: number; reviewPending?: boolean } = {}) {
  return render(
    <ResultStep
      matchId="M1"
      durationSeconds={360}
      me={REYES}
      opponent={OKAFOR}
      submissionTypes={TYPES}
      onRecorded={jest.fn()}
      entryPolicy="sole"
      submissionLayout="list"
      {...extra}
    />,
  );
}
type Screen = ReturnType<typeof renderTk>;

const selected = (s: Screen, id: string) => s.getByTestId(id).props.accessibilityState?.selected === true;
const recordLabel = (s: Screen) => s.getByTestId("result-record").props.accessibilityLabel as string;
/** The record button's label text (the host text element). */
const recordText = (s: Screen) => within(s.getByTestId("result-record")).getByText(recordLabel(s));
/** Every rendered string, for the no-number scans. */
const allText = (s: Screen) =>
  s
    .UNSAFE_getAllByType(Text)
    .map((t) => (Array.isArray(t.props.children) ? t.props.children.join("") : String(t.props.children ?? "")))
    .join(" | ");

beforeEach(() => {
  jest.clearAllMocks();
  mockLoading = false;
});

describe("frame 1: Record button names the outcome (P-TKS-07/1)", () => {
  function frame1() {
    const s = renderTk(FRAME_1);
    fireEvent.press(s.getByTestId("result-winner-op"));
    fireEvent.press(s.getByTestId("result-submission-guillotine"));
    return s;
  }

  it("F07.1-a: ENDED AT {mm:ss} and the shipped heading Record result, as a plain upper-cased text", () => {
    const s = frame1();
    s.getByText(RESULT_FORM_WORDS.endedAt(252));
    s.getByText("ENDED AT 04:12");
    const title = s.getByText(RESULT_FORM_WORDS.title);
    expect(title.props.className).toMatch(/\buppercase\b/);
    expect(s.queryByTestId("result-form-kicker")).toBeNull();
  });

  it("F07.1-b: WHO WON? with three tiles: the names, SELECT IF WON or WINNER, and Draw with NO WINNER", () => {
    const s = frame1();
    s.getByText(C["TKS-255"]);
    const tiles = ["result-winner-ch", "result-outcome-draw", "result-winner-op"].map((id) => s.getByTestId(id));
    expect(tiles[0]).toHaveTextContent(`M. Reyes${C["TKS-256"]}`);
    expect(tiles[1]).toHaveTextContent(`${SHIPPED_COPY.draw}${C["TKS-258"]}`);
    expect(tiles[2]).toHaveTextContent(`D. Okafor${SHIPPED_COPY.winner}`);
    expect([selected(s, "result-winner-ch"), selected(s, "result-outcome-draw"), selected(s, "result-winner-op")]).toEqual([false, false, true]);
    // The names are drawn upper-cased (the deck stores the source case).
    expect(within(tiles[0]).getByText("M. Reyes").props.className).toMatch(/\buppercase\b/);
    // The shipped spoken names stay ("{name} won", "Draw").
    expect(tiles[0].props.accessibilityLabel).toBe(SHIPPED_COPY.won("Marco Reyes"));
    expect(tiles[1].props.accessibilityLabel).toBe(SHIPPED_COPY.draw);
    // The chosen tile is the one selected treatment, never red.
    expect(flat(tiles[2]).backgroundColor).toBe(DARK.panel);
    expect(flat(tiles[2]).borderColor).toBe(DARK.strong);
    expect(flat(tiles[0]).backgroundColor).toBe(DARK.plate);
  });

  it("F07.1-c: HOW DID IT END? with the eight chips in the board's order, then Other finish", () => {
    const s = frame1();
    s.getByText(RESULT_FORM_WORDS.howDidItEnd);
    const chips = s.getAllByTestId(/^result-submission-/).map((n) => n.props.accessibilityLabel);
    expect(chips).toEqual(["Rear Naked Choke", "Armbar", "Triangle Choke", "Guillotine Choke", "Kimura", "Heel Hook", "Americana", "Ezekiel Choke"]);
    expect(selected(s, "result-submission-guillotine")).toBe(true);
    const other = s.getByTestId("result-other-finish");
    expect(within(other).getByText(C["TKS-269"]).props.className).toMatch(/\buppercase\b/);
    expect(other.props.accessibilityLabel).toBe(C["TKS-A061"]);
    // Negative: the two-athlete search field and the shipped full list are not on this form.
    expect(s.queryByTestId("result-submission")).toBeNull();
    expect(s.queryByTestId("result-submission-list")).toBeNull();
  });

  it("F07.1-d: FINISH TIME prefilled from the match clock, FROM MATCH CLOCK, the edit affordance", () => {
    const s = frame1();
    s.getByText("FINISH TIME");
    expect(s.getByTestId("result-finish-time").props.value).toBe("04:12");
    expect(s.getByTestId("result-finish-time-hint")).toHaveTextContent("FROM MATCH CLOCK");
    s.getByLabelText(C["TKS-A062"]);
    // Editing drops the hint; past the final clock, the shipped WITHIN line.
    fireEvent.changeText(s.getByTestId("result-finish-time"), "4:13");
    expect(s.queryByTestId("result-finish-time-hint")).toBeNull();
    s.getByText("WITHIN 04:12");
    expect(s.getByTestId("result-record")).toBeDisabled();
  });

  it("F07.1-e: the one primary names the outcome and records it", () => {
    const s = frame1();
    expect(recordLabel(s)).toBe(C["TKS-272"]({ name: "D. Okafor", finish: "Guillotine Choke" }));
    expect(recordText(s)).toHaveTextContent("Record D. Okafor win by Guillotine Choke");
    expect(recordText(s).props.className).toMatch(/\buppercase\b/);
    fireEvent.press(s.getByTestId("result-record"));
    expect(mockSubmit).toHaveBeenCalledWith({ outcome: "submission", winnerId: "op", submissionCode: "guillotine", finishTimeStr: "04:12" });
    // The one Signal Red fill on the form.
    type Node = { type: unknown; props: { style?: StyleProp<TextStyle>; testID?: string } };
    const redFills = s.UNSAFE_root.findAll((n: Node) => typeof n.type === "string" && StyleSheet.flatten(n.props.style)?.backgroundColor === SIGNAL_RED);
    expect(redFills.map((n: Node) => n.props.testID)).toEqual(["result-record"]);
  });

  it("F07.1-e (C6): the longest label wraps, never truncates: no numberOfLines, a shrinkable centred line, a button that grows", () => {
    const s = frame1();
    const label = recordText(s);
    expect(label.props.numberOfLines).toBeUndefined();
    expect(label.props.adjustsFontSizeToFit).toBeUndefined();
    expect(flat(label)).toMatchObject({ flexShrink: 1, textAlign: "center" });
    const button = StyleSheet.flatten(s.getByTestId("result-record").props.style);
    expect(button.minHeight).toBe(56);
    expect(button.height).toBeUndefined();
    expect(button.maxHeight).toBeUndefined();
  });

  it("F07.1-e: the label follows the choice: a draw reads Record draw; nothing complete reads Record result and is off", () => {
    const s = renderTk(FRAME_1);
    expect(recordLabel(s)).toBe(RESULT_FORM_WORDS.title);
    expect(s.getByTestId("result-record")).toBeDisabled();
    fireEvent.press(s.getByTestId("result-winner-ch"));
    expect(recordLabel(s)).toBe(RESULT_FORM_WORDS.title);
    expect(s.getByTestId("result-record")).toBeDisabled();
    fireEvent.press(s.getByTestId("result-submission-armbar"));
    expect(recordLabel(s)).toBe(C["TKS-272"]({ name: "M. Reyes", finish: "Armbar" }));
    fireEvent.press(s.getByTestId("result-outcome-draw"));
    expect(recordLabel(s)).toBe(C["TKS-278"]);
    fireEvent.press(s.getByTestId("result-record"));
    expect(mockSubmit).toHaveBeenCalledWith(expect.objectContaining({ outcome: "draw", winnerId: "" }));
  });

  it("F07.1-f: You're recording for {A} and {B}. (TKS-273, replacing TK-R1)", () => {
    const s = frame1();
    expect(s.getByTestId("result-recording-for")).toHaveTextContent(C["TKS-273"]({ athleteA: "M. Reyes", athleteB: "D. Okafor" }));
    expect(s.queryByText(/They confirm it next/)).toBeNull();
  });

  it("X-02: no rating and no weight anywhere on the timekeeper's form", () => {
    const s = frame1();
    const text = allText(s);
    expect(text).not.toMatch(/1512|1487|172\.5|171\.4|LBS/);
    expect(s.queryByText("YOU")).toBeNull();
    expect(s.queryByText("OPPONENT")).toBeNull();
  });

  it("negative: before time up there is no TIME UP line, no FULL TIME and no time-up sentence, even on a draw", () => {
    const s = renderTk(FRAME_1);
    expect(selected(s, "result-outcome-draw")).toBe(false);
    fireEvent.press(s.getByTestId("result-outcome-draw"));
    expect(s.queryByText(C["TKS-274"])).toBeNull();
    expect(s.queryByText(C["TKS-276"])).toBeNull();
    expect(s.queryByTestId("result-time-up-line")).toBeNull();
    // A draw before time up shows the clock it ended on.
    s.getByText(C["TK-R7"]);
    expect(s.getByTestId("result-match-length-value")).toHaveTextContent("04:12");
  });
});

describe("frame 2: time up, Draw preselected (P-TKS-07/2)", () => {
  it("F07.2-a: TIME UP · NO SUBMISSION in place of ENDED AT, with Draw already chosen", () => {
    const s = renderTk(FRAME_2);
    expect(s.getByTestId("result-form-kicker")).toHaveTextContent(C["TKS-274"]);
    expect(s.queryByText(/^ENDED AT/)).toBeNull();
    s.getByText(RESULT_FORM_WORDS.title);
    expect([selected(s, "result-winner-ch"), selected(s, "result-outcome-draw"), selected(s, "result-winner-op")]).toEqual([false, true, false]);
    expect(s.getByTestId("result-winner-ch")).toHaveTextContent(`M. Reyes${C["TKS-256"]}`);
    expect(s.getByTestId("result-outcome-draw")).toHaveTextContent(`${SHIPPED_COPY.draw}${SHIPPED_COPY.winner}`);
    expect(s.getByTestId("result-winner-op")).toHaveTextContent(`D. Okafor${C["TKS-256"]}`);
  });

  it("F07.2-b: MATCH LENGTH, {mm:ss}, FULL TIME; no finishes and no finish time", () => {
    const s = renderTk(FRAME_2);
    s.getByText(C["TK-R7"]);
    expect(s.getByTestId("result-match-length-value")).toHaveTextContent("06:00");
    expect(within(s.getByTestId("result-match-length")).getByText(C["TKS-276"]));
    expect(s.queryByText(RESULT_FORM_WORDS.howDidItEnd)).toBeNull();
    expect(s.queryByTestId("result-finish-time")).toBeNull();
  });

  it("F07.2-c: the time-up sentence (C5), and the retired 'Tap a name instead' line is gone", () => {
    const s = renderTk(FRAME_2);
    expect(s.getByTestId("result-time-up-line")).toHaveTextContent(C["TKS-277"]);
    expect(flat(s.getByTestId("result-time-up-line")).color).toBe(DARK.text2);
    expect(s.queryByText(/Tap a name instead/)).toBeNull();
  });

  it("frame 2: one tap records the draw (Record draw), and TKS-273 stays under it", () => {
    const s = renderTk(FRAME_2);
    expect(recordLabel(s)).toBe(C["TKS-278"]);
    expect(s.getByTestId("result-record")).not.toBeDisabled();
    expect(s.getByTestId("result-recording-for")).toHaveTextContent(C["TKS-273"]({ athleteA: "M. Reyes", athleteB: "D. Okafor" }));
    fireEvent.press(s.getByTestId("result-record"));
    expect(mockSubmit).toHaveBeenCalledWith(expect.objectContaining({ outcome: "draw" }));
  });

  it("the harness's recordDraw: a tap on the preselected Draw keeps it chosen", () => {
    const s = renderTk(FRAME_2);
    fireEvent.press(s.getByTestId("result-outcome-draw"));
    expect(selected(s, "result-outcome-draw")).toBe(true);
    fireEvent.press(s.getByTestId("result-record"));
    expect(mockSubmit).toHaveBeenCalledWith(expect.objectContaining({ outcome: "draw" }));
  });

  it("a buzzer tap: selecting a name brings the finishes back, the finish time at full time", () => {
    const s = renderTk(FRAME_2);
    fireEvent.press(s.getByTestId("result-winner-ch"));
    s.getByText(RESULT_FORM_WORDS.howDidItEnd);
    expect(s.getByTestId("result-finish-time").props.value).toBe("06:00");
    expect(s.queryByTestId("result-time-up-line")).toBeNull();
    fireEvent.press(s.getByTestId("result-submission-armbar"));
    expect(recordLabel(s)).toBe(C["TKS-272"]({ name: "M. Reyes", finish: "Armbar" }));
    fireEvent.press(s.getByTestId("result-record"));
    expect(mockSubmit).toHaveBeenCalledWith({ outcome: "submission", winnerId: "ch", submissionCode: "armbar", finishTimeStr: "06:00" });
  });

  it("time up from this phone's reading before the server's clock is read", () => {
    const s = renderTk({ finalElapsedS: null, initialFinishSeconds: 360 });
    expect(selected(s, "result-outcome-draw")).toBe(true);
    s.getByText(C["TKS-274"]);
  });

  it("the final clock arriving after the form opened still preselects Draw, unless something was chosen", () => {
    const s = renderTk({ finalElapsedS: null, initialFinishSeconds: 300 });
    expect(selected(s, "result-outcome-draw")).toBe(false);
    s.rerender(
      <ResultStep matchId="M1" durationSeconds={360} me={REYES} opponent={OKAFOR} submissionTypes={TYPES} onRecorded={jest.fn()} entryPolicy="sole" finalElapsedS={360} />,
    );
    expect(selected(s, "result-outcome-draw")).toBe(true);

    const chosen = renderTk({ finalElapsedS: null, initialFinishSeconds: 300 });
    fireEvent.press(chosen.getByTestId("result-winner-op"));
    chosen.rerender(
      <ResultStep matchId="M1" durationSeconds={360} me={REYES} opponent={OKAFOR} submissionTypes={TYPES} onRecorded={jest.fn()} entryPolicy="sole" finalElapsedS={360} />,
    );
    expect(selected(chosen, "result-winner-op")).toBe(true);
    expect(selected(chosen, "result-outcome-draw")).toBe(false);
  });

  it("VISUAL-CONFORMANCE m-9: Record is bottom-anchored, the last block of a form that fills the screen, before and after the late Draw preselect", () => {
    const anchored = (r: ReturnType<typeof renderTk>) => {
      const form = r.getByTestId("result-form-tk");
      const block = r.getByTestId("result-record-block");
      expect(form.props.style.flexGrow).toBe(1);
      expect(block.props.style.marginTop).toBe("auto");
      // Nothing below the Record block, so content changes above it are absorbed by the auto margin.
      const kids = (form.children as unknown as { props?: { testID?: string } }[]).filter((c) => typeof c !== "string");
      expect(kids[kids.length - 1]?.props?.testID).toBe("result-record-block");
      within(block).getByTestId("result-record");
    };
    const s = renderTk({ finalElapsedS: null, initialFinishSeconds: 300 });
    anchored(s);
    s.rerender(
      <ResultStep matchId="M1" durationSeconds={360} me={REYES} opponent={OKAFOR} submissionTypes={TYPES} onRecorded={jest.fn()} entryPolicy="sole" finalElapsedS={360} />,
    );
    expect(selected(s, "result-outcome-draw")).toBe(true);
    anchored(s);
  });

  it("negative: one second short of full time is not time up", () => {
    const s = renderTk({ finalElapsedS: 359 });
    expect(selected(s, "result-outcome-draw")).toBe(false);
    expect(s.queryByText(C["TKS-274"])).toBeNull();
    s.getByText(RESULT_FORM_WORDS.endedAt(359));
  });
});

describe("frame 3: Other finish, the full searchable list (P-TKS-07/3)", () => {
  function openSheet() {
    const s = renderTk(FRAME_1);
    fireEvent.press(s.getByTestId("result-winner-op"));
    expect(s.queryByTestId("result-finish-sheet")).toBeNull();
    fireEvent.press(s.getByTestId("result-other-finish"));
    return s;
  }

  it("F07.3-a: the sheet: Other finish, Cancel, Search all finishes, CHOKES, JOINT LOCKS, LEG LOCKS, OTHER with the catalogue names", () => {
    const s = openSheet();
    const sheet = s.getByTestId("result-finish-sheet");
    expect(sheet.props.accessibilityLabel).toBe(C["TKS-A063"]);
    within(sheet).getByText(C["TKS-269"]);
    expect(within(sheet).getByTestId("result-finish-sheet-cancel")).toHaveTextContent(SHIPPED_COPY_CANCEL);
    const search = within(sheet).getByTestId("result-finish-sheet-search");
    expect(search.props.placeholder).toBe(C["TKS-280"]);
    expect(search.props.accessibilityLabel).toBe(C["TKS-280"]);
    const groups = within(sheet).getAllByTestId(/^result-finish-group-/);
    expect(groups.map((g) => g.props.testID)).toEqual([
      "result-finish-group-choke",
      "result-finish-group-joint_lock",
      "result-finish-group-leg_lock",
      "result-finish-group-other",
    ]);
    const headers = [C["TKS-281"], C["TKS-286"], C["TKS-291"], C["TKS-296"]];
    groups.forEach((g, i) => within(g).getByText(headers[i]));
    const rows = (g: (typeof groups)[number]) => within(g).getAllByTestId(/^result-finish-option-/).map((n) => n.props.accessibilityLabel);
    expect(groups.map(rows)).toEqual([
      ["Rear Naked Choke", "Guillotine Choke", "D'Arce Choke", "Anaconda Choke", "Triangle Choke", "North-South Choke", "Ezekiel Choke", "Loop Choke"],
      ["Armbar", "Kimura", "Americana", "Omoplata", "Wrist Lock", "Mounted Triangle Armbar", "Belly-Down Armbar"],
      ["Heel Hook", "Inside Heel Hook", "Knee Bar", "Toe Hold", "Calf Slicer"],
      ["Neck Crank", "Twister", "Other Submission"],
    ]);
    // One scroll for the whole list.
    expect(within(sheet).getAllByTestId("result-finish-sheet-list")).toHaveLength(1);
  });

  it("a tap picks the finish and closes the sheet; the row then names it and the primary does too", () => {
    const s = openSheet();
    fireEvent.press(s.getByTestId("result-finish-option-toe_hold"));
    expect(s.queryByTestId("result-finish-sheet")).toBeNull();
    expect(s.getByTestId("result-other-finish-chosen")).toHaveTextContent("Toe Hold");
    expect(selected(s, "result-other-finish")).toBe(true);
    expect(s.getByTestId("result-other-finish").props.accessibilityValue).toEqual({ text: "Toe Hold" });
    expect(recordLabel(s)).toBe(C["TKS-272"]({ name: "D. Okafor", finish: "Toe Hold" }));
    fireEvent.press(s.getByTestId("result-record"));
    expect(mockSubmit).toHaveBeenCalledWith({ outcome: "submission", winnerId: "op", submissionCode: "toe_hold", finishTimeStr: "04:12" });
  });

  it("a finish from the chips shows as chosen in the list too; the Other finish row stays unchosen", () => {
    const s = renderTk(FRAME_1);
    fireEvent.press(s.getByTestId("result-submission-kimura"));
    expect(selected(s, "result-other-finish")).toBe(false);
    fireEvent.press(s.getByTestId("result-other-finish"));
    expect(selected(s, "result-finish-option-kimura")).toBe(true);
    expect(selected(s, "result-finish-option-armbar")).toBe(false);
  });

  it("the search narrows the groups and keeps their headers; Cancel closes with nothing changed", () => {
    const s = openSheet();
    fireEvent.changeText(s.getByTestId("result-finish-sheet-search"), "heel");
    const groups = s.getAllByTestId(/^result-finish-group-/);
    expect(groups.map((g) => g.props.testID)).toEqual(["result-finish-group-leg_lock"]);
    within(groups[0]).getByText(C["TKS-291"]);
    expect(within(groups[0]).getAllByTestId(/^result-finish-option-/).map((n) => n.props.accessibilityLabel)).toEqual(["Heel Hook", "Inside Heel Hook"]);
    fireEvent.press(s.getByTestId("result-finish-sheet-cancel"));
    expect(s.queryByTestId("result-finish-sheet")).toBeNull();
    expect(recordLabel(s)).toBe(RESULT_FORM_WORDS.title);
    // Reopened, the list is whole again.
    fireEvent.press(s.getByTestId("result-other-finish"));
    expect(s.getAllByTestId(/^result-finish-group-/)).toHaveLength(4);
  });

  it("a search that finds nothing says so and still offers the catch-all Other", () => {
    const s = openSheet();
    fireEvent.changeText(s.getByTestId("result-finish-sheet-search"), "zzz");
    expect(s.queryAllByTestId(/^result-finish-group-/)).toHaveLength(0);
    expect(s.getByTestId("result-finish-sheet-empty")).toHaveTextContent(RESULT_FORM_WORDS.noMatches);
    fireEvent.press(s.getByTestId("result-finish-option-other"));
    expect(s.getByTestId("result-other-finish-chosen")).toHaveTextContent("Other Submission");
  });

  it("negative: the sheet is closed until Other finish is tapped, and no red on it", () => {
    const s = renderTk(FRAME_1);
    expect(s.queryByTestId("result-finish-sheet")).toBeNull();
    fireEvent.press(s.getByTestId("result-other-finish"));
    const cancelText = within(s.getByTestId("result-finish-sheet-cancel")).getByText(SHIPPED_COPY_CANCEL);
    expect(flat(cancelText).color).toBe(DARK.text2);
  });
});

describe("the shipped submit path and the harness's handles", () => {
  it("busy: the shipped busy label at once, the button inert", () => {
    mockLoading = true;
    const s = renderTk(FRAME_2);
    expect(recordLabel(s)).toBe(RESULT_FORM_WORDS.busy);
    expect(s.getByTestId("result-record")).toBeDisabled();
  });

  it("the harness flow: winner, chip, typed finish time, keyboard dropped on the Record result heading, record", () => {
    const s = renderTk(FRAME_1);
    fireEvent.press(s.getByTestId("result-winner-ch"));
    fireEvent.press(s.getByTestId("result-submission-rear_naked_choke"));
    fireEvent.changeText(s.getByTestId("result-finish-time"), "90");
    // The heading is a plain text element (the harness taps the StaticText "Record result").
    expect(s.getByText(RESULT_FORM_WORDS.title).type).toBe("Text");
    fireEvent.press(s.getByTestId("result-record"));
    expect(mockSubmit).toHaveBeenCalledWith({ outcome: "submission", winnerId: "ch", submissionCode: "rear_naked_choke", finishTimeStr: "90" });
  });

  it("TK-D10 under the heading once the result has stalled into admin review, in the attention token", () => {
    const s = renderTk({ ...FRAME_1, reviewPending: true });
    expect(s.getByTestId("result-form-notice")).toHaveTextContent(C["TK-D10"]);
    expect(flat(s.getByTestId("result-form-notice")).color).toBe(DARK.amber);
  });

  it("no claim: another phone's claim never matters and nothing is broadcast", () => {
    const s = renderTk(FRAME_1);
    fireEvent.press(s.getByTestId("result-winner-op"));
    expect(mockClaimBroadcast).not.toHaveBeenCalled();
    act(() => undefined);
    expect(s.queryByTestId("result-waiting")).toBeNull();
  });
});

describe("negative: the two-athlete (claim) form is the shipped one", () => {
  it("TAP THE WINNER, YOU / OPPONENT, no WHO WON?, no Other finish, no TKS-273", () => {
    const s = render(<ResultStep matchId="M1" durationSeconds={360} initialFinishSeconds={252} me={REYES} opponent={OKAFOR} submissionTypes={TYPES} onRecorded={jest.fn()} />);
    s.getByText("TAP THE WINNER");
    s.getByText("YOU");
    s.getByText("OPPONENT");
    expect(s.queryByText(C["TKS-255"])).toBeNull();
    expect(s.queryByTestId("result-form-tk")).toBeNull();
    expect(s.queryByTestId("result-record")).toBeNull();
    fireEvent.press(s.getByTestId("result-winner-ch"));
    expect(s.queryByTestId("result-other-finish")).toBeNull();
    s.getByTestId("result-submission");
    expect(s.getByTestId("result-record")).toHaveTextContent(RESULT_FORM_WORDS.title);
    expect(s.queryByText(/You're recording for M\. Reyes and/)).toBeNull();
  });

  it("negative: a two-athlete form that ended at full time never preselects Draw", () => {
    const s = render(<ResultStep matchId="M1" durationSeconds={360} initialFinishSeconds={360} me={REYES} opponent={OKAFOR} submissionTypes={TYPES} onRecorded={jest.fn()} />);
    s.getByText("TAP THE WINNER");
    expect(s.queryByText("Match ends in a draw")).toBeNull();
    expect(s.queryByText(C["TKS-274"])).toBeNull();
  });
});

/** The shipped generic Cancel the sheet reads (deck S279; see `result-finish-sheet.tsx`). */
const SHIPPED_COPY_CANCEL = "Cancel";
