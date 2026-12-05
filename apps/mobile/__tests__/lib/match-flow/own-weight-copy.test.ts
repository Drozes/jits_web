/**
 * The own-weight face-off's words without a TKS id (slice B): each shipped
 * string is pinned to its shipped source, so the reuse cannot drift; the
 * pending PM-TKS-47 ids fall back to the drawn sentence until the generated
 * deck module carries them; no string has a long dash, "!" or an emoji (X-01).
 */
import { readFileSync } from "fs";
import { join } from "path";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { OWN_WEIGHT_SHIPPED, deckText, type DeckLine } from "@/lib/match-flow/own-weight-copy";
import { noContestLine } from "@/lib/match-flow/own-weight-rules";
import type { WeightFlagView } from "@jits/shared/api/timekeeper";

const APP = join(__dirname, "../../..");
const src = (rel: string) => readFileSync(join(APP, rel), "utf8");
const LONG_DASH = String.fromCharCode(0x2014);

describe("shipped strings, pinned to their sources", () => {
  const body = src("components/match-flow/faceoff/faceoff-body.tsx");
  it.each([
    [OWN_WEIGHT_SHIPPED.bothTapReady],
    [OWN_WEIGHT_SHIPPED.bothReady],
    [OWN_WEIGHT_SHIPPED.nobodyRecording],
    ["SAME DIVISION"],
    ["LBS APART"],
    ["DIVISIONS"],
  ])("%s", (text) => {
    expect(body).toContain(text);
  });

  it("the opponent's choice line matches the shipped template", () => {
    expect(body).toContain("`${oppName} · CHOOSING`");
    expect(body).toContain("`${oppName} RECORDING`");
    expect(body).toContain("`${oppName} NOT RECORDING`");
    expect(OWN_WEIGHT_SHIPPED.recordingChoice("D. OKAFOR", null)).toBe("D. OKAFOR · CHOOSING");
    expect(OWN_WEIGHT_SHIPPED.recordingChoice("D. OKAFOR", true)).toBe("D. OKAFOR RECORDING");
    expect(OWN_WEIGHT_SHIPPED.recordingChoice("D. OKAFOR", false)).toBe("D. OKAFOR NOT RECORDING");
  });

  it("the gap strip's parts, as the shipped face-off builds them", () => {
    expect(OWN_WEIGHT_SHIPPED.divisionsApart(1)).toBe("1 DIVISION APART");
    expect(OWN_WEIGHT_SHIPPED.divisionsApart(2)).toBe("2 DIVISIONS APART");
    expect(OWN_WEIGHT_SHIPPED.lbsApart("1.1")).toBe("1.1 LBS APART");
  });

  it("MATCH OVER, RATING, LBS from their files", () => {
    expect(src("components/match-flow/steps/result-waiting.tsx")).toContain(`<Mono>${OWN_WEIGHT_SHIPPED.matchOver}</Mono>`);
    expect(src("components/match-flow/fight/fight-ui.tsx")).toContain(`label = "${OWN_WEIGHT_SHIPPED.rating}"`);
    expect(src("components/match-flow/faceoff/faceoff-top.tsx")).toContain(OWN_WEIGHT_SHIPPED.lbs);
  });

  it("no long dash, exclamation mark or emoji (X-01)", () => {
    const all = [
      OWN_WEIGHT_SHIPPED.bothTapReady,
      OWN_WEIGHT_SHIPPED.bothReady,
      OWN_WEIGHT_SHIPPED.nobodyRecording,
      OWN_WEIGHT_SHIPPED.saveAndReady,
      OWN_WEIGHT_SHIPPED.matchOver,
      OWN_WEIGHT_SHIPPED.rating,
      OWN_WEIGHT_SHIPPED.recordingChoice("A", null),
    ];
    for (const s of all) {
      expect(s.includes(LONG_DASH)).toBe(false);
      expect(s).not.toMatch(/!|\p{Extended_Pictographic}/u);
    }
  });
});

describe("deckText", () => {
  it("renders an id with its values", () => {
    expect(deckText({ id: "TKS-V11", params: { athleteB: "D. Okafor" } })).toBe(C["TKS-V11"]({ athleteB: "D. Okafor" }));
    expect(deckText({ id: "TKS-N03", params: {} })).toBe(C["TKS-N03"]);
  });

  it("an id the generated module does not carry yet falls back to the drawn line (PM-TKS-47, a request)", () => {
    const fallback: DeckLine = { id: "TKS-215", params: { athleteA: "M. Reyes" } };
    const kept: DeckLine = { id: "TKS-V23", params: { athleteA: "M. Reyes" } };
    const has = Object.prototype.hasOwnProperty.call(C, "TKS-V23");
    const want = has
      ? "M. Reyes cancelled after you kept your weight. This doesn't count against you."
      : "M. Reyes cancelled after your re-weigh. This doesn't count against you.";
    expect(deckText(kept, fallback)).toBe(want);
  });

  it("every line the NO CONTEST rule can return renders non-empty (REVIEW-B-r1 m-8)", () => {
    const outcomes = ["cancelled", "cancelled_no_answer", "no_answer", "faceoff_timeout", null] as const;
    const answers = ["reweighed", "kept", null] as const;
    const roles = [
      ["me", "opp"],
      ["opp", "me"],
    ] as const;
    for (const outcome of outcomes)
      for (const answer of answers)
        for (const [flaggerId, subjectId] of roles) {
          const f = { status: "closed", flaggerId, subjectId, outcome, answer } as unknown as WeightFlagView;
          const { line, fallback } = noContestLine(f, "me", { me: "M. Reyes", opponent: "D. Okafor" });
          const text = deckText(line, fallback);
          expect([line.id, text.length > 0]).toEqual([line.id, true]);
        }
  });
});
