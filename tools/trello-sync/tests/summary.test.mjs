import assert from "node:assert/strict";
import { test } from "node:test";

import { cardSummary, changedLines, clip, HOW_MAX, parseSummary, pickAnchor, setSection, WHAT_MAX } from "../lib/summary.mjs";

const ENG = "Owner decisions 2026-12-09. Backend: jr_be-2n8.\n\n- D1 Home = own reels\n- D2 chips";

test("parseSummary: headings are case-insensitive, allow a colon, CRLF, and a section stops at any heading", () => {
  const desc = "## what it is:\r\nA thing.\r\n### Notes\r\nengineering detail\r\n## HOW IT WORKS\r\nUse it.";
  assert.deepEqual(parseSummary(desc), { what: "A thing.", how: "Use it." });
  assert.equal(parseSummary("# What it is\nnot a level-2 heading").what, null);
});

test("setSection appends a missing section and keeps the engineering text byte for byte", () => {
  const next = setSection(ENG, "what", "Players see winners' reels on Home.");
  assert.equal(next, `${ENG}\n\n## What it is\nPlayers see winners' reels on Home.`);
  assert.ok(next.startsWith(ENG));
  assert.equal(setSection("", "what", "X."), "## What it is\nX.");
  assert.equal(setSection(`${ENG}\n\n\n`, "what", "X."), `${ENG}\n\n## What it is\nX.`, "trailing blank lines collapse to one separator");
});

// ---- anchor selection ---------------------------------------------------------------
const b = (id, extra = {}) => ({ id, repo: id.startsWith("jr_be-") ? "jr_be" : "jits_web", status: "closed", description: "", ...extra });
const opts = { preferRepo: "jits_web", prefixes: { jits_web: "jits-", jr_be: "jr_be-" } };

test("anchor: linked children of one epic in each repo -> the jits_web parent (read even though unlinked)", () => {
  const epicW = b("jits-kpyo", { status: "open", description: "## What it is\nHome feed." });
  const epicB = b("jr_be-2n8");
  const linked = [b("jits-kpyo.1", { parent: "jits-kpyo" }), b("jits-kpyo.2", { parent: "jits-kpyo" }), b("jr_be-2n8.1", { parent: "jr_be-2n8" }), b("jr_be-2n8.2", { parent: "jr_be-2n8" }), b("jr_be-2n8.4", { parent: "jr_be-2n8" })];
  const all = [epicW, epicB, ...linked];
  const a = pickAnchor(linked, all, opts);
  assert.equal(a.bead.id, "jits-kpyo", "jits_web wins although jr_be has more children");
  assert.match(a.reason, /parent of 2 linked jits_web beads/);
  // Without a preferred repo the parent with the most linked children wins.
  assert.equal(pickAnchor(linked, all, { ...opts, preferRepo: null }).bead.id, "jr_be-2n8");
});

test("anchor: only one repo has a shared parent -> that parent", () => {
  const linked = [b("jits-022u"), b("jr_be-uey.1", { parent: "jr_be-uey" }), b("jr_be-uey.2", { parent: "jr_be-uey" })];
  assert.equal(pickAnchor(linked, [b("jr_be-uey"), ...linked], opts).bead.id, "jr_be-uey");
});

test("anchor: a single linked child never anchors on its (broad) parent", () => {
  const linked = [b("jits-02vo.4", { parent: "jits-02vo" })];
  assert.equal(pickAnchor(linked, [b("jits-02vo", { description: "## What it is\nThe whole Sept 30 review." }), ...linked], opts).bead.id, "jits-02vo.4");
});

test("anchor: a linked epic with its linked children is the anchor", () => {
  const linked = [b("jits-mafl"), b("jits-mafl.4", { parent: "jits-mafl" })];
  assert.equal(pickAnchor(linked, linked, opts).bead.id, "jits-mafl");
});

test("anchor: children of different parents in one repo do not anchor on either", () => {
  const linked = [b("jits-a.1", { parent: "jits-a" }), b("jits-b.1", { parent: "jits-b", description: "## What it is\nB." })];
  const a = pickAnchor(linked, [b("jits-a"), b("jits-b"), ...linked], opts);
  assert.equal(a.bead.id, "jits-b.1", "falls back to the linked bead with a summary");
  assert.equal(a.reason, "linked bead with a summary");
});

test("anchor: missing parent bead is skipped; else lowest id in natural order", () => {
  const linked = [b("jits-x.10", { parent: "jits-x" }), b("jits-x.2", { parent: "jits-x" })];
  const a = pickAnchor(linked, linked, opts); // jits-x was not read
  assert.equal(a.bead.id, "jits-x.2");
  assert.equal(a.reason, "lowest linked id");
  assert.equal(pickAnchor([], [], opts).bead, null);
});

test("cardSummary: sections from the anchor; How only when closed; missing flags", () => {
  const anchor = b("jits-kpyo", { description: `${ENG}\n\n## What it is\nWinners' reels\non Home.\n\n## How it works\nOpen Home.` });
  const linked = [b("jits-kpyo.1", { parent: "jits-kpyo" }), b("jits-kpyo.2", { parent: "jits-kpyo" })];
  const closed = cardSummary(linked, [anchor, ...linked], { ...opts, closed: true });
  assert.equal(closed.anchor, "jits-kpyo");
  assert.equal(closed.anchorLinked, false);
  assert.equal(closed.what, "Winners' reels on Home.", "collapsed to one paragraph");
  assert.equal(closed.how, "Open Home.");
  assert.deepEqual(closed.missing, []);
  const open = cardSummary(linked, [anchor, ...linked], { ...opts, closed: false });
  assert.equal(open.how, null);
  assert.deepEqual(open.missing, []);
});

test("cardSummary caps long sections", () => {
  const d = `## What it is\n${"w".repeat(2000)}\n## How it works\n${"h ".repeat(2000)}`;
  const s = cardSummary([b("jits-1", { description: d })], [], { ...opts, closed: true });
  assert.equal(s.what.length, WHAT_MAX);
  assert.ok(s.how.length <= HOW_MAX);
});

// ---- one-paragraph sections (review round 1) -------------------------------------------

test("parseSummary reads one paragraph per section; absent or empty sections are null", () => {
  const desc = `${ENG}\n\n## What it is\nPlayers see winners' reels\non Home.\n\nNotes after it, no heading.\n\n## How it works\n\nOpen Home.\n`;
  assert.deepEqual(parseSummary(desc), { what: "Players see winners' reels\non Home.", how: "Open Home." });
  assert.deepEqual(parseSummary(ENG), { what: null, how: null });
  assert.deepEqual(parseSummary("## What it is\n\n## How it works\n  \n"), { what: null, how: null });
  assert.deepEqual(parseSummary(undefined), { what: null, how: null });
});

test("headings inside code fences are ignored, and a fence ends a section", () => {
  const desc = "Intro.\n\n```md\n## What it is\nexample in a fence\n```\n\n## What it is\nReal.\n```\ncode\n```";
  assert.equal(parseSummary(desc).what, "Real.");
  const next = setSection(desc, "what", "New.");
  assert.equal(next, "Intro.\n\n```md\n## What it is\nexample in a fence\n```\n\n## What it is\nNew.\n```\ncode\n```");
});

test("B2 repro: replacing What it is keeps the notes and acceptance criteria that follow it", () => {
  const desc = "Intro.\n\n## What it is\nOld what.\n\nEngineering notes paragraph, no heading.\n- acceptance 1";
  const next = setSection(desc, "what", "New what.");
  assert.equal(next, "Intro.\n\n## What it is\nNew what.\n\nEngineering notes paragraph, no heading.\n- acceptance 1");
  assert.deepEqual(changedLines(desc, next), { removed: ["Old what."], added: ["New what."] });
  assert.equal(setSection(next, "what", "New what."), next, "idempotent");
});

test("setSection appends a missing section and keeps the engineering text byte for byte", () => {
  const next = setSection(ENG, "what", "Players see winners' reels on Home.");
  assert.equal(next, `${ENG}\n\n## What it is\nPlayers see winners' reels on Home.`);
  assert.equal(setSection("", "what", "X."), "## What it is\nX.");
  assert.equal(setSection(`${ENG}\n\n\n`, "what", "X."), `${ENG}\n\n## What it is\nX.`);
});

test("setSection fills an empty section that sits right before a heading", () => {
  assert.equal(setSection("## What it is\n## Design\nkeep", "what", "X."), "## What it is\nX.\n\n## Design\nkeep");
  assert.equal(setSection("## What it is\n\n## Design\nkeep", "what", "X."), "## What it is\nX.\n\n## Design\nkeep");
});

test("setSection puts a new How it works right after What it is, before any notes", () => {
  const desc = "Intro.\n\n## What it is\nA thing.\n\nNotes.\n\n## Design\nkeep me";
  const next = setSection(desc, "how", "Use it.");
  assert.equal(next, "Intro.\n\n## What it is\nA thing.\n\n## How it works\nUse it.\n\nNotes.\n\n## Design\nkeep me");
  assert.deepEqual(parseSummary(next), { what: "A thing.", how: "Use it." });
  assert.equal(setSection("## What it is\nA thing.", "how", "Use it."), "## What it is\nA thing.\n\n## How it works\nUse it.");
});

test("setSection refuses empty or multi-paragraph text, headings, fences and unknown sections", () => {
  assert.throws(() => setSection(ENG, "what", "  "), /empty/);
  assert.throws(() => setSection(ENG, "what", "One.\n\nTwo."), /one paragraph/);
  assert.throws(() => setSection(ENG, "how", "ok\n## sneaky"), /headings/);
  assert.throws(() => setSection(ENG, "how", "ok\n```\nx"), /fences/);
  assert.throws(() => setSection(ENG, "why", "x"), /unknown/);
  assert.equal(setSection("", "how", "Line one\nline two."), "## How it works\nLine one\nline two.", "single newlines are one paragraph");
});

test("setSection preserves CRLF line endings", () => {
  const desc = "Intro.\r\n\r\n## What it is\r\nOld.\r\n\r\nNotes.";
  assert.equal(setSection(desc, "what", "New."), "Intro.\r\n\r\n## What it is\r\nNew.\r\n\r\nNotes.");
  assert.equal(setSection("Intro.\r\nMore.", "what", "X."), "Intro.\r\nMore.\r\n\r\n## What it is\r\nX.");
  assert.equal(setSection("Intro.\nMore.", "what", "X."), "Intro.\nMore.\n\n## What it is\nX.", "LF stays LF");
});

test("clip cuts at a word boundary", () => {
  assert.equal(clip("short", 10), "short");
  assert.equal(clip("alpha beta gamma delta", 12), "alpha beta…");
  assert.equal(clip("x".repeat(30), 10), "x".repeat(9) + "…", "one long word is cut mid-word");
});

test("cardSummary: no fallback text without a What it is section", () => {
  const s = cardSummary([b("jits-1", { description: "Saves film to Photos. From Trello card: https://trello.com/c/abc" })], [], { ...opts, closed: true });
  assert.equal(s.what, null);
  assert.equal(s.how, null);
  assert.deepEqual(s.missing, ["what", "how"]);
});

test("anchor steps 2 and 3 prefer the jits_web bead", () => {
  const linked = [b("jits-z", { description: "## What it is\nW." }), b("jr_be-a", { description: "## What it is\nB." })];
  assert.equal(pickAnchor(linked, linked, opts).bead.id, "jits-z");
  const bare = [b("jr_be-a"), b("jits-z")];
  assert.equal(pickAnchor(bare, bare, opts).bead.id, "jits-z");
  assert.equal(pickAnchor(bare, bare, { ...opts, preferRepo: null }).bead.id, "jits-z", "natural id order: jits- before jr_be-");
});

// ---- re-review: other block starts and line endings ------------------------------------

test("a summary paragraph ends at a list item, rule, quote, table row or HTML line (kept as engineering text)", () => {
  for (const tail of ["- bullet", "* bullet", "+ bullet", "1. step", "2) step", "---\nrule then text", "***", "> quote", "| a | b |", "<details>"]) {
    const desc = `## What it is\nOld line\n${tail}`;
    assert.equal(parseSummary(desc).what, "Old line", tail);
    assert.equal(setSection(desc, "what", "New."), `## What it is\nNew.\n${tail}`, tail);
  }
});

test("summary text may not start a line with a list item, rule, quote, table or HTML", () => {
  for (const bad of ["Intro\n- item", "Intro\n---", "> quoted", "| a |", "<b>x</b>", "Intro\n3. third"]) {
    assert.throws(() => setSection("", "what", bad), /plain sentences/, bad);
  }
  assert.equal(setSection("", "what", "Costs 3.5 dollars - cheap."), "## What it is\nCosts 3.5 dollars - cheap.", "mid-line markers are fine");
});

test("mixed line endings outside the section are kept byte for byte; LF is used for new lines", () => {
  const desc = "A\r\nB\n\n## What it is\nOld.\r\n\r\nNotes\r\n";
  assert.equal(setSection(desc, "what", "New."), "A\r\nB\n\n## What it is\nNew.\r\n\r\nNotes\r\n");
  assert.equal(setSection("A\r\nB\nC", "what", "X\nY"), "A\r\nB\nC\n\n## What it is\nX\nY");
  assert.equal(setSection("A\r\nB", "what", "X\nY"), "A\r\nB\r\n\r\n## What it is\r\nX\r\nY", "all-CRLF stays CRLF");
  assert.equal(setSection("## What it is\r\nA.\r\n\r\nNotes", "how", "Use."), "## What it is\r\nA.\r\n\r\n## How it works\r\nUse.\r\n\r\nNotes");
});

test("round 3: a setext === underline ends the summary paragraph and is kept", () => {
  const desc = "## What it is\nOld\n===\nx";
  assert.equal(parseSummary(desc).what, "Old");
  assert.equal(setSection(desc, "what", "New."), "## What it is\nNew.\n===\nx");
  assert.throws(() => setSection("", "what", "Title\n==="), /plain sentences/);
});
