// The tool-owned section of a Trello card description.
//
// Trello renders card descriptions as markdown and shows HTML comments literally, so the
// markers are visible but quiet: a horizontal rule plus a bold heading opens the section,
// and an italic footer closes it. Everything outside START..END belongs to people and is
// never changed. The section is always appended at the end of the description.
//
//   <user text>
//
//   ---
//   **Engineering (synced from beads)**
//   - `jits-abc` · In progress · P1 · Android QA, testing and tuning
//   _Synced from beads by trello-sync. Edits in this section are overwritten._

/**
 * Trello rejects card descriptions longer than this many characters. Compared against the
 * JavaScript string length (UTF-16 code units), which is at least the character count, so
 * the check errs on the safe side for emoji and other astral characters. If Trello still
 * rejects a write, apply records it as a `failed` item and moves on (fails safe).
 */
export const DESC_MAX = 16384;

/** Line inside the synced section recording the list the tool last moved the card into. */
export const PLACED_PREFIX = "Placed by sync: ";

export const START ="**Engineering (synced from beads)**";
export const END = "_Synced from beads by trello-sync. Edits in this section are overwritten._";
const RULE = "---";
const SEP = "\n\n";

const STATUS_TEXT = {
  open: "Open",
  in_progress: "In progress",
  blocked: "Blocked",
  deferred: "Deferred (idea)",
  closed: "Done",
};

/** One-line summary of a close reason, for "what shipped". */
export function shortReason(reason, max = 160) {
  if (!reason) return "";
  const first = String(reason).split(/\r?\n/).find((l) => l.trim()) ?? "";
  const t = first.trim().replace(/\s+/g, " ");
  return t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t;
}

/** Render the owned section body (START..END inclusive) for a set of linked beads. */
export function renderBlock(beads, { placedIn = null } = {}) {
  const lines = [RULE, START];
  const sorted = [...beads].sort((a, b) => a.id.localeCompare(b.id));
  for (const b of sorted) {
    const status = STATUS_TEXT[b.status] ?? b.status;
    const prio = Number.isInteger(b.priority) ? ` · P${b.priority}` : "";
    lines.push(`- \`${b.id}\` · ${status}${prio} · ${b.title.replace(/\s+/g, " ").trim()}`);
    if (b.status === "closed") {
      const why = shortReason(b.close_reason);
      if (why) lines.push(`  Shipped: ${why}`);
    }
  }
  // Where the tool last moved the card. It travels with the card (unlike the local sync log),
  // so a later run can tell a list the tool chose from one a person chose.
  if (placedIn) lines.push(`${PLACED_PREFIX}${placedIn}`);
  lines.push(END);
  return lines.join("\n");
}

/** The list name recorded by the tool's last move, or null (no section or never moved). */
export function readPlacement(desc) {
  const text = desc ?? "";
  const found = findBlock(text);
  if (found.state !== "ok") return null;
  const m = text.slice(found.start, found.end).match(new RegExp(`^${PLACED_PREFIX}(.+?)\\r?$`, "m"));
  return m ? m[1].trim() : null;
}

/**
 * Locate the owned section. Returns:
 *   { state: "none" }                       no section
 *   { state: "ok", start, end, sepStart }   section spans desc.slice(start, end); sepStart is
 *                                            where the separator we inserted begins (<= start)
 *   { state: "malformed", reason }          a START without an END (or vice versa): callers
 *                                            must not touch the card
 */
export function findBlock(desc) {
  const text = desc ?? "";
  const s = text.lastIndexOf(START);
  const e = text.lastIndexOf(END);
  if (s === -1 && e === -1) return { state: "none" };
  if (s === -1 || e === -1 || e < s) return { state: "malformed", reason: "section start/end markers do not pair" };
  if (text.indexOf(START) !== s) return { state: "malformed", reason: "more than one synced section" };
  // Line endings may be \n or \r\n (descriptions edited on some clients come back as CRLF).
  let start = s;
  const rule = text.slice(0, s).match(/(?:^|\n)(---\r?\n)$/);
  if (rule) start = s - rule[1].length;
  const end = e + END.length;
  const sep = text.slice(0, start).match(/(\r?\n){2}$/);
  const sepStart = sep ? start - sep[0].length : start;
  return { state: "ok", start, end, sepStart };
}

/**
 * Return the description with the owned section set to `block` (inserted at the end when
 * absent, replaced in place when present). Throws on a malformed section.
 */
export function upsertBlock(desc, block) {
  const text = desc ?? "";
  const found = findBlock(text);
  if (found.state === "malformed") throw new Error(`malformed synced section: ${found.reason}`);
  if (found.state === "ok") return text.slice(0, found.start) + block + text.slice(found.end);
  if (!text.trim()) return block;
  return text + SEP + block;
}

/** Return the description with the owned section (and the separator we added) removed. */
export function removeBlock(desc) {
  const text = desc ?? "";
  const found = findBlock(text);
  if (found.state === "malformed") throw new Error(`malformed synced section: ${found.reason}`);
  if (found.state === "none") return text;
  return text.slice(0, found.sepStart) + text.slice(found.end);
}

/** The user-owned text only (used for similarity and bead descriptions). */
export function userText(desc) {
  try {
    return removeBlock(desc);
  } catch {
    return desc ?? "";
  }
}
