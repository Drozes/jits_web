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
// A section runs from its heading line to the next markdown heading (any level) or the end of
// the description. Everything else in the description is engineering text and is never
// changed: setSection rewrites only the body of one section, or appends the section at the
// end. `bd update --description` replaces the whole field, so a write is read, setSection,
// write back (Beads.setDescription).
//
// The card shows the summaries of one ANCHOR bead (see pickAnchor).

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
const ANY_HEADING = /^#{1,6}[ \t]/;

/** Caps on what reaches the card (the card description has a hard 16384 limit). */
export const WHAT_MAX = 500;
export const HOW_MAX = 1000;
export const FALLBACK_MAX = 200;

/** Line ranges of a section: { head, start, end } (line indexes; body is lines[start..end)) or null. */
function locate(lines, key) {
  const head = lines.findIndex((l) => HEADING_RE[key].test(l.replace(/\r$/, "")));
  if (head === -1) return null;
  let end = head + 1;
  while (end < lines.length && !ANY_HEADING.test(lines[end])) end++;
  return { head, start: head + 1, end };
}

/** { what, how }: the trimmed text of each section, or null when it is absent or empty. */
export function parseSummary(description) {
  const lines = String(description ?? "").split("\n");
  const out = {};
  for (const key of Object.keys(SECTIONS)) {
    const at = locate(lines, key);
    const text = at ? lines.slice(at.start, at.end).join("\n").trim() : "";
    out[key] = text || null;
  }
  return out;
}

/** The description without the summary sections (the engineering text). */
export function engineeringText(description) {
  let lines = String(description ?? "").split("\n");
  for (const key of Object.keys(SECTIONS)) {
    const at = locate(lines, key);
    if (at) lines = [...lines.slice(0, at.head), ...lines.slice(at.end)];
  }
  return lines.join("\n").trim();
}

/**
 * Return `description` with section `key` ("what" | "how") set to `text`. An existing
 * section keeps its heading and gets the new body; a missing "how" goes right after "what"
 * when that exists; otherwise the section is appended at the end. Text outside the section
 * is kept byte for byte.
 */
export function setSection(description, key, text) {
  if (!SECTIONS[key]) throw new Error(`unknown summary section "${key}"`);
  const body = String(text ?? "").trim();
  if (!body) throw new Error(`summary text for "${SECTIONS[key]}" is empty`);
  if (body.split("\n").some((l) => ANY_HEADING.test(l))) throw new Error("summary text must not contain markdown headings");
  const desc = String(description ?? "");
  const lines = desc.split("\n");
  const at = locate(lines, key);
  if (at) {
    // Keep one blank line before whatever followed the section.
    const rest = lines.slice(at.end);
    const tail = rest.length ? ["", ...rest] : [];
    return [...lines.slice(0, at.start), ...body.split("\n"), ...tail].join("\n");
  }
  const block = [SECTIONS[key], ...body.split("\n")];
  if (key === "how") {
    const what = locate(lines, "what");
    if (what) {
      const rest = lines.slice(what.end);
      // Trim the blank lines at the end of "what" so the spacing stays one blank line.
      let e = what.end;
      while (e > what.start && !lines[e - 1].trim()) e--;
      return [...lines.slice(0, e), "", ...block, ...(rest.length ? ["", ...rest] : [])].join("\n");
    }
  }
  const trimmed = desc.replace(/\s+$/, "");
  return trimmed ? `${trimmed}\n\n${block.join("\n")}` : block.join("\n");
}

/** Strip common markdown so a description reads as plain text. */
export function plainText(md) {
  return String(md ?? "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s{0,3}>\s?/gm, "")
    .replace(/^\s*(?:[-*+]|\d+[.)])\s+/gm, "")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(^|[^\w*])[*_]([^*_\n]+)[*_](?=[^\w*]|$)/g, "$1$2")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

const clip = (t, max) => (t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t);

/** First sentence of the engineering text, plain, at most FALLBACK_MAX characters; "" if none. */
export function fallbackWhat(description) {
  const text = plainText(engineeringText(description));
  if (!text) return "";
  const m = text.match(/^(.+?[.!?])(?:\s|$)/);
  return clip(m ? m[1] : text, FALLBACK_MAX);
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
 *   2. Otherwise the linked bead (lowest id) whose description has "## What it is".
 *   3. Otherwise the linked bead with the lowest id.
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
  const sorted = [...linked].sort((a, b) => compareIds(a.id, b.id));
  const withWhat = sorted.find((b) => parseSummary(b.description).what);
  if (withWhat) return { bead: withWhat, reason: "linked bead with a summary" };
  return { bead: sorted[0], reason: "lowest linked id" };
}

/**
 * Everything the card section needs from the summaries:
 *   { anchor, anchorReason, anchorLinked, what, whatSource ("section"|"fallback"|null), how,
 *     missing: ["what"?, "how"?] }
 * `closed` is the card's aggregate status being closed: only then is "how" shown or missed.
 */
export function cardSummary(linked, allBeads, { closed = false, preferRepo = null, prefixes = {} } = {}) {
  const { bead: anchor, reason } = pickAnchor(linked, allBeads, { preferRepo, prefixes });
  if (!anchor) return null;
  const parsed = parseSummary(anchor.description);
  const missing = [];
  let what = parsed.what ? clip(oneParagraph(parsed.what), WHAT_MAX) : null;
  let whatSource = what ? "section" : null;
  if (!what) {
    missing.push("what");
    const fb = fallbackWhat(anchor.description);
    if (fb) {
      what = fb;
      whatSource = "fallback";
    }
  }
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
    whatSource,
    how,
    missing,
  };
}

/** Collapse a section to one paragraph (the card section is line-structured). */
function oneParagraph(text) {
  return String(text).replace(/\s+/g, " ").trim();
}
