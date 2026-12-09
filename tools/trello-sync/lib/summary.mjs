// Plain-language card summaries, kept in bead descriptions.
//
// bd has no custom fields, so the two summaries live as marked sections inside a bead's
// description (markdown):
//
//   ## What it is
//   One or two sentences for the team: what this is, in plain words.
//
//   ## How it works
//   Two to four sentences on what a user sees and how to use it (written when it ships).
//
// A section is its heading line plus ONE paragraph: the lines after the heading (blank lines
// right after it skipped) up to the first blank line, markdown heading, code fence, list item,
// rule, quote, table row or HTML line. Anything
// after that paragraph is engineering text again, even without a heading of its own, so a
// write can never swallow notes or acceptance criteria that follow a section. Headings inside
// ``` / ~~~ code fences are ignored. setSection rewrites only that paragraph, or appends the
// section at the end, and refuses multi-paragraph text. `bd update --description` replaces
// the whole field, so a write is read, setSection, write back (trello-sync summary).
//
// The card shows the summaries of one ANCHOR bead (see pickAnchor). There is no fallback text:
// without a "## What it is" the card shows only the engineering footer and the plan lists the
// card as summary-missing.

import { repoForBeadId } from "./beads.mjs";
import { compareIds } from "./block.mjs";

export const SECTIONS = {
  what: "## What it is",
  how: "## How it works",
};
const HEADING_RE = {
  what: /^##[ \t]+What it is[ \t]*:?[ \t]*$/i,
  how: /^##[ \t]+How it works[ \t]*:?[ \t]*$/i,
};
const ANY_HEADING = /^\s{0,3}#{1,6}([ \t]|$)/;
const FENCE = /^\s{0,3}(```|~~~)/;
// Lines that start another markdown block: a list item, a thematic break (or a setext
// underline, `---` or `===`), a block quote, a table row or an HTML block. A summary paragraph ends before
// any of them, so the block is kept as engineering text, and summary text may not start a
// line with one.
const BLOCK_START = /^\s{0,3}(?:[-*+][ \t]|\d{1,9}[.)][ \t]|(?:[-*_][ \t]*){3,}$|=+[ \t]*$|>|\||<)/;
const ends = (text) => ANY_HEADING.test(text) || FENCE.test(text) || BLOCK_START.test(text);

/** Caps on what reaches the card (the card description has a hard 16384 limit). */
export const WHAT_MAX = 500;
export const HOW_MAX = 1000;

/** The description's lines: { text (no line ending), start, end } offsets into the string. */
function splitLines(desc) {
  const out = [];
  let start = 0;
  for (;;) {
    const nl = desc.indexOf("\n", start);
    const stop = nl === -1 ? desc.length : nl;
    const end = stop > start && desc[stop - 1] === "\r" ? stop - 1 : stop;
    out.push({ text: desc.slice(start, end), start, end });
    if (nl === -1) return out;
    start = nl + 1;
  }
}

/** Which lines sit inside a code fence (the fence lines themselves count as inside). */
function fenced(lines) {
  let open = false;
  return lines.map(({ text }) => {
    if (FENCE.test(text)) {
      open = !open;
      return true;
    }
    return open;
  });
}

/**
 * Line indexes of a section, or null: { head, bodyStart, end }; the body (one paragraph) is
 * lines[bodyStart..end), and lines[head + 1..bodyStart) are blank lines after the heading.
 */
function locate(lines, key) {
  const inFence = fenced(lines);
  const head = lines.findIndex((l, i) => !inFence[i] && HEADING_RE[key].test(l.text));
  if (head === -1) return null;
  let bodyStart = head + 1;
  while (bodyStart < lines.length && !lines[bodyStart].text.trim()) bodyStart++;
  let end = bodyStart;
  while (end < lines.length && lines[end].text.trim() && !ends(lines[end].text)) end++;
  return { head, bodyStart, end };
}

/** { what, how }: the trimmed paragraph of each section, or null when absent or empty. */
export function parseSummary(description) {
  const lines = splitLines(String(description ?? ""));
  const out = {};
  for (const key of Object.keys(SECTIONS)) {
    const at = locate(lines, key);
    const text = at ? lines.slice(at.bodyStart, at.end).map((l) => l.text).join("\n").trim() : "";
    out[key] = text || null;
  }
  return out;
}

/** Validate summary text: one non-empty paragraph, no headings, fences or other block starts. */
export function checkSummaryText(key, text) {
  if (!SECTIONS[key]) throw new Error(`unknown summary section "${key}"`);
  const body = String(text ?? "").replace(/\r\n/g, "\n").trim();
  if (!body) throw new Error(`summary text for "${SECTIONS[key]}" is empty`);
  const lines = body.split("\n").map((l) => l.trimEnd());
  if (lines.some((l) => !l.trim())) throw new Error(`summary text for "${SECTIONS[key]}" must be one paragraph (no blank lines)`);
  if (lines.some((l) => ANY_HEADING.test(l))) throw new Error("summary text must not contain markdown headings");
  if (lines.some((l) => FENCE.test(l))) throw new Error("summary text must not contain code fences");
  if (lines.some((l) => BLOCK_START.test(l))) {
    throw new Error("summary text must be plain sentences: no line may start a list item, rule, quote, table or HTML");
  }
  return lines;
}

/**
 * Return `description` with section `key` ("what" | "how") set to `text` (one paragraph). An
 * existing section keeps its heading and gets the new paragraph; a missing "how" goes right
 * after "what" when that exists; otherwise the section is appended at the end. Only the
 * section's paragraph (or the inserted lines) change: every other byte, line endings
 * included, is kept. New lines use CRLF only when every line break in the description is CRLF.
 */
export function setSection(description, key, text) {
  const body = checkSummaryText(key, text);
  const desc = String(description ?? "");
  const breaks = desc.match(/\r?\n/g) ?? [];
  const eol = breaks.length && breaks.every((b) => b === "\r\n") ? "\r\n" : "\n";
  const paragraph = body.join(eol);
  const lines = splitLines(desc);
  const splice = (at, endAt, insert) => desc.slice(0, at) + insert + desc.slice(endAt);
  // A blank line is added before whatever directly follows an inserted section.
  const gapAfter = (i) => (i + 1 < lines.length && lines[i + 1].text.trim() ? eol : "");
  const at = locate(lines, key);
  if (at) {
    if (at.end > at.bodyStart) return splice(lines[at.bodyStart].start, lines[at.end - 1].end, paragraph);
    return splice(lines[at.head].end, lines[at.head].end, eol + paragraph + gapAfter(at.head));
  }
  const block = SECTIONS[key] + eol + paragraph;
  if (key === "how") {
    const what = locate(lines, "what");
    if (what) {
      const last = what.end > what.bodyStart ? what.end - 1 : what.head;
      return splice(lines[last].end, lines[last].end, eol + eol + block + gapAfter(last));
    }
  }
  const trimmed = desc.replace(/\s+$/, "");
  return trimmed ? trimmed + eol + eol + block : block;
}

/** Lines removed and added between two descriptions (one changed region), for a dry run. */
export function changedLines(before, after) {
  const a = splitLines(String(before ?? "")).map((l) => l.text);
  const b = splitLines(String(after ?? "")).map((l) => l.text);
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  let j = 0;
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return { removed: a.slice(i, a.length - j), added: b.slice(i, b.length - j) };
}

/** Cut at a word boundary, with an ellipsis. */
export function clip(t, max) {
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const word = cut.replace(/\s+\S*$/, "");
  return (word.length >= max / 2 ? word : cut).trimEnd() + "…";
}

/**
 * The anchor bead whose summaries a card shows, for the beads linked to it. `allBeads` holds
 * every bead read (parents that are not linked are looked up there, read only).
 *
 *   1. Parent epic: in each repo with 2+ linked beads where every linked bead is a child of
 *      one parent P (or is P itself, with at least one child), P is that repo's candidate.
 *      One candidate wins outright; with several, the preferred repo's (config.defaultRepo,
 *      jits_web: the user-facing side) wins, else the one with most linked children, else
 *      the lowest id. A single linked bead never anchors on its parent: one child of a broad
 *      epic is usually a slice of it, and the epic's summary would describe the wrong thing.
 *   2. Otherwise the linked bead whose description has "## What it is" (preferred repo
 *      first, then lowest id).
 *   3. Otherwise the linked bead with the lowest id (preferred repo first).
 *
 * Returns { bead, reason } (bead null only when `linked` is empty).
 */
export function pickAnchor(linked, allBeads, { preferRepo = null, prefixes = {} } = {}) {
  if (!linked.length) return { bead: null, reason: "no linked beads" };
  const byId = new Map(allBeads.map((b) => [b.id, b]));
  const repoOf = (b) => b.repo ?? repoForBeadId(b.id, prefixes);
  const byRepo = new Map();
  for (const b of linked) {
    const r = repoOf(b);
    if (!byRepo.has(r)) byRepo.set(r, []);
    byRepo.get(r).push(b);
  }
  const candidates = [];
  for (const [repo, group] of byRepo) {
    if (group.length < 2) continue;
    // The parent is either shared by every linked bead, or is itself linked with the rest as
    // its children.
    const linkedParent = group.find((b) => group.some((c) => c.parent === b.id));
    const parents = new Set(group.map((b) => b.parent ?? null));
    const p = linkedParent ? linkedParent.id : parents.size === 1 ? [...parents][0] : null;
    if (!p) continue;
    if (!group.every((b) => b.parent === p || b.id === p)) continue;
    const bead = byId.get(p) ?? group.find((b) => b.id === p);
    if (!bead) continue;
    candidates.push({ repo, bead, children: group.filter((b) => b.parent === p).length });
  }
  if (candidates.length) {
    candidates.sort(
      (a, b) =>
        (b.repo === preferRepo) - (a.repo === preferRepo) || b.children - a.children || compareIds(a.bead.id, b.bead.id),
    );
    const c = candidates[0];
    return { bead: c.bead, reason: `parent of ${c.children} linked ${c.repo} bead${c.children === 1 ? "" : "s"}` };
  }
  // Steps 2 and 3 also prefer the preferred repo's beads (the user-facing side).
  const sorted = [...linked].sort((a, b) => (repoOf(b) === preferRepo) - (repoOf(a) === preferRepo) || compareIds(a.id, b.id));
  const withWhat = sorted.find((b) => parseSummary(b.description).what);
  if (withWhat) return { bead: withWhat, reason: "linked bead with a summary" };
  return { bead: sorted[0], reason: "lowest linked id" };
}

/**
 * Everything the card section needs from the summaries:
 *   { anchor, anchorRepo, anchorReason, anchorLinked, what, how, missing: ["what"?, "how"?] }
 * `closed` is the card's aggregate status being closed: only then is "how" shown or missed.
 */
export function cardSummary(linked, allBeads, { closed = false, preferRepo = null, prefixes = {} } = {}) {
  const { bead: anchor, reason } = pickAnchor(linked, allBeads, { preferRepo, prefixes });
  if (!anchor) return null;
  const parsed = parseSummary(anchor.description);
  const missing = [];
  const what = parsed.what ? clip(oneParagraph(parsed.what), WHAT_MAX) : null;
  if (!what) missing.push("what");
  let how = null;
  if (closed) {
    if (parsed.how) how = clip(oneParagraph(parsed.how), HOW_MAX);
    else missing.push("how");
  }
  return {
    anchor: anchor.id,
    anchorRepo: anchor.repo ?? repoForBeadId(anchor.id, prefixes),
    anchorReason: reason,
    anchorLinked: linked.some((b) => b.id === anchor.id),
    what,
    how,
    missing,
  };
}

/** Collapse a section to one paragraph (the card section is line-structured). */
function oneParagraph(text) {
  return String(text).replace(/\s+/g, " ").trim();
}
