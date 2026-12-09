import assert from "node:assert/strict";
import { test } from "node:test";

import { cardSummary, engineeringText, FALLBACK_MAX, fallbackWhat, HOW_MAX, parseSummary, pickAnchor, plainText, setSection, WHAT_MAX } from "../lib/summary.mjs";

const ENG = "Owner decisions 2026-12-09. Backend: jr_be-2n8.\n\n- D1 Home = own reels\n- D2 chips";

test("parseSummary reads both sections; absent or empty sections are null", () => {
  const desc = `${ENG}\n\n## What it is\nPlayers see winners' reels on Home.\n\n## How it works\nOpen Home.\nTap a reel.\n`;
  assert.deepEqual(parseSummary(desc), { what: "Players see winners' reels on Home.", how: "Open Home.\nTap a reel." });
  assert.deepEqual(parseSummary(ENG), { what: null, how: null });
  assert.deepEqual(parseSummary("## What it is\n\n## How it works\n  \n"), { what: null, how: null });
  assert.deepEqual(parseSummary(undefined), { what: null, how: null });
});

test("parseSummary: headings are case-insensitive, allow a colon, CRLF, and a section stops at any heading", () => {
  const desc = "## what it is:\r\nA thing.\r\n### Notes\r\nengineering detail\r\n## HOW IT WORKS\r\nUse it.";
  assert.deepEqual(parseSummary(desc), { what: "A thing.", how: "Use it." });
  assert.equal(parseSummary("# What it is\nnot a level-2 heading").what, null);
});

test("engineeringText drops only the summary sections", () => {
  const desc = `${ENG}\n\n## What it is\nX.\n\n## Design\nkeep me`;
  assert.equal(engineeringText(desc), `${ENG}\n\n## Design\nkeep me`);
});

test("setSection appends a missing section and keeps the engineering text byte for byte", () => {
  const next = setSection(ENG, "what", "Players see winners' reels on Home.");
  assert.equal(next, `${ENG}\n\n## What it is\nPlayers see winners' reels on Home.`);
  assert.ok(next.startsWith(ENG));
  assert.equal(setSection("", "what", "X."), "## What it is\nX.");
  assert.equal(setSection(`${ENG}\n\n\n`, "what", "X."), `${ENG}\n\n## What it is\nX.`, "trailing blank lines collapse to one separator");
});

test("setSection replaces an existing section's body only", () => {
  const desc = `Intro.\n\n## What it is\nOld text.\nSecond old line.\n\n## Design\nkeep me`;
  const next = setSection(desc, "what", "New text.");
  assert.equal(next, "Intro.\n\n## What it is\nNew text.\n\n## Design\nkeep me");
  assert.equal(setSection(next, "what", "New text."), next, "idempotent");
});

test("setSection puts a new How it works right after What it is", () => {
  const desc = `Intro.\n\n## What it is\nA thing.\n\n## Design\nkeep me`;
  assert.equal(setSection(desc, "how", "Use it."), "Intro.\n\n## What it is\nA thing.\n\n## How it works\nUse it.\n\n## Design\nkeep me");
  const tail = setSection("Intro.\n\n## What it is\nA thing.\n", "how", "Use it.");
  assert.equal(tail, "Intro.\n\n## What it is\nA thing.\n\n## How it works\nUse it.");
  assert.deepEqual(parseSummary(tail), { what: "A thing.", how: "Use it." });
});

test("setSection refuses empty text, headings in the text and unknown sections", () => {
  assert.throws(() => setSection(ENG, "what", "  "), /empty/);
  assert.throws(() => setSection(ENG, "how", "ok\n## sneaky"), /headings/);
  assert.throws(() => setSection(ENG, "why", "x"), /unknown/);
});

test("plainText strips markdown", () => {
  assert.equal(plainText("## Title\n**Bold** and _it_ with `code` and [a link](http://x).\n- item"), "Title Bold and it with code and a link. item");
});

test("fallbackWhat: first sentence of the engineering text, plain, capped", () => {
  assert.equal(fallbackWhat("**Players** can save film to Photos. Uses expo-media-library."), "Players can save film to Photos.");
  assert.equal(fallbackWhat("No period here\n\n## What it is\n\n## How it works\nUse it."), "No period here", "summary sections are not engineering text");
  assert.equal(fallbackWhat(""), "");
  const long = fallbackWhat("word ".repeat(100));
  assert.equal(long.length, FALLBACK_MAX);
  assert.ok(long.endsWith("…"));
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
  assert.equal(closed.whatSource, "section");
  assert.equal(closed.how, "Open Home.");
  assert.deepEqual(closed.missing, []);
  const open = cardSummary(linked, [anchor, ...linked], { ...opts, closed: false });
  assert.equal(open.how, null);
  assert.deepEqual(open.missing, []);
});

test("cardSummary: fallback What, no How fallback, both flagged", () => {
  const s = cardSummary([b("jits-1", { description: "Saves film to Photos. Details." })], [], { ...opts, closed: true });
  assert.equal(s.what, "Saves film to Photos.");
  assert.equal(s.whatSource, "fallback");
  assert.equal(s.how, null);
  assert.deepEqual(s.missing, ["what", "how"]);
  const empty = cardSummary([b("jits-1")], [], opts);
  assert.equal(empty.what, null);
  assert.equal(empty.whatSource, null);
});

test("cardSummary caps long sections", () => {
  const d = `## What it is\n${"w".repeat(2000)}\n## How it works\n${"h ".repeat(2000)}`;
  const s = cardSummary([b("jits-1", { description: d })], [], { ...opts, closed: true });
  assert.equal(s.what.length, WHAT_MAX);
  assert.ok(s.how.length <= HOW_MAX);
});
