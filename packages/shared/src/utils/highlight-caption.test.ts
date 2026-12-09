import { describe, it, expect } from "vitest";
import { buildCollabTip, buildHighlightCaption, HIGHLIGHT_CAPTION_MAX, sanitiseCaptionText } from "./highlight-caption";
import type { HighlightCaptionContext } from "../api/highlight-share";

const TAIL = "Tracked on ELO RATED.\n#bjj #jiujitsu #brazilianjiujitsu #elorated";

function ctx(over: Partial<HighlightCaptionContext> = {}): HighlightCaptionContext {
  return {
    athleteName: "Me",
    opponentName: "Ana Souza",
    matchType: "casual",
    outcome: "win",
    eloAfter: null,
    eloDelta: null,
    technique: null,
    playedAt: "2026-09-27T09:00:00Z",
    ...over,
  };
}

type Row = [
  HighlightCaptionContext["outcome"],
  string | null,
  string | null,
  string,
];

// outcome x technique x opponent -> first line (match type covered below).
const FIRST_LINES: Row[] = [
  // The technique is the planner's AI guess: never named (jits-xfvd.18).
  ["win", "armbar", "Ana Souza", "Took the win against Ana Souza."],
  ["win", "armbar", null, "Took the win today."],
  ["win", null, "Ana Souza", "Took the win against Ana Souza."],
  ["win", null, null, "Took the win today."],
  ["draw", null, "Ana Souza", "Went the distance with Ana Souza."],
  ["draw", null, null, "Went the distance today."],
  ["loss", null, "Ana Souza", "Rolled with Ana Souza. Learning every round."],
  ["loss", null, null, "Rolled today. Learning every round."],
  [null, null, "Ana Souza", "On the mats with Ana Souza."],
  [null, null, null, "On the mats today."],
  // A technique is only ever used for a win.
  ["draw", "armbar", "Ana Souza", "Went the distance with Ana Souza."],
  ["loss", "armbar", null, "Rolled today. Learning every round."],
  [null, "armbar", "Ana Souza", "On the mats with Ana Souza."],
];

describe("buildHighlightCaption", () => {
  describe.each(["casual", "ranked"] as const)("%s", (matchType) => {
    // Every match is the same kind: a legacy casual reel reads the same.
    // No ELO recorded (the ctx default): no second line at all.
    it.each(FIRST_LINES)("outcome %s, technique %s, opponent %s", (outcome, technique, opponentName, line1) => {
      expect(buildHighlightCaption(ctx({ matchType, outcome, technique, opponentName }))).toBe(`${line1}\n${TAIL}`);
    });
  });

  it.each([
    [1234, 12, "Now 1234 ELO (+12)."],
    [1234, -8, "Now 1234 ELO (-8)."],
    [1234, 0, "Now 1234 ELO."],
    [1234, null, "Now 1234 ELO."],
  ])("eloAfter %s, delta %s", (eloAfter, eloDelta, line2) => {
    expect(buildHighlightCaption(ctx({ matchType: "ranked", eloAfter, eloDelta })).split("\n")[1]).toBe(line2);
  });

  it("never says casual or ranked: a legacy casual reel reads like any match", () => {
    const caption = buildHighlightCaption(ctx({ matchType: "casual", eloAfter: null, eloDelta: null }));
    expect(caption).not.toMatch(/casual|ranked/i);
  });

  it.each([null, Number.NaN])("drops the ELO line entirely when no ELO was recorded (eloAfter %s)", (eloAfter) => {
    const caption = buildHighlightCaption(ctx({ eloAfter, eloDelta: 12 }));
    expect(caption.split("\n")).toEqual([
      "Took the win against Ana Souza.",
      "Tracked on ELO RATED.",
      "#bjj #jiujitsu #brazilianjiujitsu #elorated",
    ]);
    expect(caption).not.toMatch(/Every roll counts/);
  });

  it("never names the AI technique, however it is written (jits-xfvd.18)", () => {
    const caption = buildHighlightCaption(ctx({ technique: "  Rear   NAKED\tChoke " }));
    expect(caption.split("\n")[0]).toBe("Took the win against Ana Souza.");
    expect(caption.toLowerCase()).not.toMatch(/choke/);
  });

  it("uses names verbatim but trimmed, and a blank name counts as none", () => {
    expect(buildHighlightCaption(ctx({ opponentName: "  João  " })).split("\n")[0]).toBe("Took the win against João.");
    expect(buildHighlightCaption(ctx({ opponentName: "   " })).split("\n")[0]).toBe("Took the win today.");
  });

  it("has four lines when an ELO was recorded, no handles and no URLs", () => {
    const caption = buildHighlightCaption(ctx({ matchType: "ranked", eloAfter: 1500, eloDelta: 3, technique: "kimura" }));
    expect(caption.split("\n")).toHaveLength(4);
    expect(caption).not.toMatch(/@|https?:|www\./);
  });

  it(`never exceeds ${HIGHLIGHT_CAPTION_MAX} characters`, () => {
    const long = "X".repeat(500);
    const caption = buildHighlightCaption(
      ctx({ opponentName: long, technique: long, matchType: "ranked", eloAfter: 99999, eloDelta: -9999 }),
    );
    expect(caption.length).toBeLessThanOrEqual(HIGHLIGHT_CAPTION_MAX);
    expect(caption.endsWith(TAIL)).toBe(true);
    expect(caption.split("\n")[0].endsWith("…")).toBe(true);
    // Every realistic caption is well under the cap and untouched.
    expect(buildHighlightCaption(ctx()).length).toBeLessThan(200);
  });
});

describe("buildCollabTip", () => {
  it("names the opponent", () => {
    expect(buildCollabTip(" Ana ")).toBe(
      "Tag Ana as a collaborator: in Instagram tap Tag people, then Invite collaborator. One post shows on both profiles.",
    );
  });

  it("falls back to 'your opponent'", () => {
    expect(buildCollabTip(null)).toBe(
      "Tag your opponent as a collaborator: in Instagram tap Tag people, then Invite collaborator. One post shows on both profiles.",
    );
    expect(buildCollabTip("  ")).toMatch(/^Tag your opponent as a collaborator: /);
  });
});

describe("sanitiseCaptionText (names and technique)", () => {
  it.each([
    ["@anasouza", "anasouza"],
    ["#1 Ana", "1 Ana"],
    ["Ana @ana_bjj Souza", "Ana ana_bjj Souza"],
    ["＠full-width", "full-width"],
    ["Ana https://evil.example/x Souza", "Ana Souza"],
    ["Ana www.evil.com", "Ana"],
    ["Ana evil.io/path", "Ana evil io/path"],
    ["Ana‮azuoS", "AnaazuoS"],
    ["A​na⁦ So﻿uza⁩", "Ana Souza"],
    ["Ana\u0000\u0007 Souza\n\tJr", "Ana Souza Jr"],
    ["  Ana    Souza  ", "Ana Souza"],
    ["St. Pierre", "St. Pierre"],
    ["Ana evil.com.", "Ana evil com."],
    ["Ana (evil.com)", "Ana (evil com)"],
    ["Ana onlyfans.com, Souza", "Ana onlyfans com, Souza"],
    ['"@handle"', '"handle"'],
    ["Ana evil.dev", "Ana evil dev"],
    ["Ana grab.ai/x", "Ana grab ai/x"],
    ["Ana evil。com", "Ana evil com"],
    ["Ana EVIL.COM", "Ana EVIL COM"],
    ["Ana evil．io", "Ana evil io"],
    ["Arm triangle", "Arm triangle"],
    ["J. Reyes", "J. Reyes"],
    ["Ana.Souza", "Ana Souza"],
    ["evil.com", "evil com"],
    ["@evil.com", "evil com"],
    ["www.evil.com", null],
    ["HTTPS://Evil.com/x", null],
    ["ftp://files", null],
    ["Rear-naked choke!", "Rear-naked choke!"],
    ["(Ana)", "(Ana)"],
    ["@@@", null],
    ["https://only.link", null],
    [null, null],
  ])("%j -> %j", (input, expected) => {
    expect(sanitiseCaptionText(input as string | null)).toBe(expected);
  });

  it("keeps names with an initial in the caption", () => {
    const caption = buildHighlightCaption(ctx({ opponentName: "J. Reyes", technique: "Arm triangle" }));
    expect(caption.split("\n")[0]).toBe("Took the win against J. Reyes.");
  });

  it("applies to the caption's names and the collab tip", () => {
    const caption = buildHighlightCaption(
      ctx({ opponentName: "@ana https://x.co", technique: "#ARM​BAR  from guard" }),
    );
    expect(caption.split("\n")[0]).toBe("Took the win against ana.");
    expect(buildCollabTip("#ana‮")).toMatch(/^Tag ana as a collaborator/);
    expect(buildCollabTip("https://x.com")).toMatch(/^Tag your opponent as a collaborator/);
  });

  it("the ellipsis cut never splits a surrogate pair", () => {
    const emojiName = "🥋".repeat(400);
    const caption = buildHighlightCaption(ctx({ opponentName: emojiName }));
    expect(caption.length).toBeLessThanOrEqual(HIGHLIGHT_CAPTION_MAX);
    const line1 = caption.split("\n")[0];
    expect(line1.endsWith("…")).toBe(true);
    // No lone high surrogate right before the ellipsis.
    const beforeEllipsis = line1.charCodeAt(line1.length - 2);
    expect(beforeEllipsis >= 0xd800 && beforeEllipsis <= 0xdbff).toBe(false);
    expect(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(line1)).toBe(false);
  });
});

describe("buildHighlightCaption: the timekeeper credit (P-TKS-08 frame 4, B-48)", () => {
  const HASHTAG_LINE = "#bjj #jiujitsu #brazilianjiujitsu #elorated";

  it("puts Filmed by @handle after Tracked on ELO RATED. and before the hashtags", () => {
    const text = buildHighlightCaption(ctx({ eloAfter: 1526, eloDelta: 14, filmedBy: "jcruz" }));
    expect(text).toBe(
      ["Took the win against Ana Souza.", "Now 1526 ELO (+14).", "Tracked on ELO RATED.", "Filmed by @jcruz", HASHTAG_LINE].join("\n"),
    );
  });

  it("is absent when the key is absent (the pre-M11 caption, byte for byte)", () => {
    const text = buildHighlightCaption(ctx());
    expect(text).not.toContain("Filmed by");
    expect(text).toBe(`Took the win against Ana Souza.\n${TAIL}`);
  });

  it.each([[undefined], [""], ["has space"], ["a..b"], ["x".repeat(31)]])("drops a missing or malformed credit (%s)", (filmedBy) => {
    expect(buildHighlightCaption(ctx({ filmedBy }))).toBe(`Took the win against Ana Souza.\n${TAIL}`);
  });

  it("stays inside the 400 character cap with the longest handle and a very long name", () => {
    const text = buildHighlightCaption(
      ctx({ opponentName: "Z".repeat(500), eloAfter: 1526, eloDelta: 14, filmedBy: "a".repeat(30) }),
    );
    expect(text.length).toBeLessThanOrEqual(HIGHLIGHT_CAPTION_MAX);
    expect(text).toContain(`Filmed by @${"a".repeat(30)}\n${HASHTAG_LINE}`);
  });
});
