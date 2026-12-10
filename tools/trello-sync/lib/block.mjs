// The tool-owned section of a Trello card description.
//
// Trello renders card descriptions as markdown and shows HTML comments literally, so the
// markers are visible but quiet: a horizontal rule plus a bold heading opens the section,
// and an italic footer closes it. Everything outside START..END belongs to people and is
// never changed. The section is always appended at the end of the description.
//
// It is written for the team, not for engineers: the plain-language "What it is" (and, once
// the work is done, "How it works") from the anchor bead's summary sections (summary.mjs),
// then a compact engineering footer with the linked bead ids and their status.
//
//   <user text>
//
//   ---
//   **Summary (synced from beads)**
//   **What it is:** Players see every winner's highlight reel on Home.
//
//   **How it works:** Open Home and scroll the Highlights row; tap a reel to watch it.
//
//   Engineering: Done: `jits-kpyo.1`, `jr_be-2n8.1` (summary from `jits-kpyo`)
//   Placed by sync: Done (move 5f0a...)
//   _Synced from beads by trello-sync. Edits in this section are overwritten._
//
// Sections written before the summaries existed open with LEGACY_STARTS[0]; they are still
// found, read and replaced in place, so a `block:` refresh upgrades them.

import { aggregateStatus } from "./status.mjs";

/**
 * Trello rejects card descriptions longer than this many characters. Compared against the
 * JavaScript string length (UTF-16 code units), which is at least the character count, so
 * the check errs on the safe side for emoji and other astral characters. If Trello still
 * rejects a write, apply records it as a `failed` item and moves on (fails safe).
 */
export const DESC_MAX = 16384;

/** Line inside the synced section recording the list the tool last moved the card into. */
export const PLACED_PREFIX = "Placed by sync: ";
const PERSON_MOVED = "none (a person has moved this card since)";
// The same claim, naming the list the tool had placed the card in (written when known).
const personMovedFrom = (list) => `none (a person moved this card out of "${list}")`;
const PERSON_MOVED_FROM_RE = /^none \(a person moved this card out of "(.+)"\)$/;
const UNKNOWN = "unknown";

export const START = "**Summary (synced from beads)**";
/** Opening lines of older section formats: recognised by findBlock and replaced on refresh. */
export const LEGACY_STARTS = ["**Engineering (synced from beads)**"];
const STARTS = [START, ...LEGACY_STARTS];
export const END = "_Synced from beads by trello-sync. Edits in this section are overwritten._";
const RULE = "---";
const SEP = "\n\n";

const STATUS_TEXT = {
  open: "Open",
  in_progress: "In progress",
  blocked: "Blocked",
  deferred: "Deferred (idea)",
  closed: "Done",
  hooked: "In progress",
  pinned: "Open",
};

const FOOTER_ORDER = ["In progress", "Blocked", "Open", "Deferred (idea)", "Done"];

/** Natural bead id order: jr_be-uey.2 before jr_be-uey.10. */
export const compareIds = (a, b) => a.localeCompare(b, "en", { numeric: true });

/**
 * Summary text made safe for the section: one paragraph, and no copy of a section marker
 * (which would make the section unparseable).
 */
function safeText(text) {
  let t = String(text ?? "").replace(/\s+/g, " ").trim();
  // Repeat until stable: removing one marker can join the pieces of a nested one
  // ("**Summ**Summary (synced from beads)**ary ...").
  for (let prev = null; prev !== t; ) {
    prev = t;
    for (const m of [...STARTS, END]) t = t.split(m).join("");
    t = t.replace(/\s+/g, " ").trim();
  }
  return t;
}

/**
 * Render the owned section body (START..END inclusive) for a set of linked beads.
 * `summary` is cardSummary()'s result (or null): its `what` heads the section, and its `how`
 * follows only while every linked bead is closed (the card is done).
 */
export function renderBlock(beads, { placedIn = null, summary = null } = {}) {
  const lines = [RULE, START];
  const what = safeText(summary?.what);
  const how = aggregateStatus(beads) === "closed" ? safeText(summary?.how) : "";
  if (what) lines.push(`**What it is:** ${what}`, "");
  if (how) lines.push(`**How it works:** ${how}`, "");
  // Compact footer: bead ids grouped by status (natural id order), most active first.
  const groups = new Map();
  for (const b of [...beads].sort((a, b) => compareIds(a.id, b.id))) {
    const label = STATUS_TEXT[b.status] ?? b.status;
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(`\`${b.id}\``);
  }
  const order = (label) => {
    const i = FOOTER_ORDER.indexOf(label);
    return i === -1 ? FOOTER_ORDER.length : i;
  };
  const ids = [...groups].sort((a, b) => order(a[0]) - order(b[0])).map(([label, list]) => `${label}: ${list.join(", ")}`).join(" · ");
  const from = summary?.anchor && !summary.anchorLinked && (what || how) ? ` (summary from \`${summary.anchor}\`)` : "";
  lines.push(`Engineering: ${ids}${from}`);
  // Where the tool last moved the card, and the id of the Trello action that move created
  // ("unknown" when the tool could not confirm which action its move created). It travels
  // with the card (unlike the local sync log), so a later run can tell a list the tool chose
  // from one a person chose (see placementState). Once a person evidently moves the card,
  // the line becomes PERSON_MOVED (naming the list they moved it out of when known): the
  // claim is gone, the evidence is kept.
  if (placedIn?.list) lines.push(`${PLACED_PREFIX}${placedIn.list} (move ${placedIn.actionId ?? UNKNOWN})`);
  else if (placedIn?.personMoved) lines.push(`${PLACED_PREFIX}${placedIn.from ? personMovedFrom(placedIn.from) : PERSON_MOVED}`);
  lines.push(END);
  return lines.join("\n");
}

/**
 * The tool's last placement recorded in the section: { list, actionId } (actionId null when
 * unknown), { personMoved: true }, or null when there is no section or no placement line.
 */
export function readPlacement(desc) {
  const text = desc ?? "";
  const found = findBlock(text);
  if (found.state !== "ok") return null;
  const m = text.slice(found.start, found.end).match(new RegExp(`^${PLACED_PREFIX}(.+?)(?: \\(move ([^)\\s]+)\\))?\\r?$`, "m"));
  if (!m) return null;
  const claim = m[1].trim();
  if (claim === PERSON_MOVED) return { list: null, actionId: null, personMoved: true, from: null };
  const from = claim.match(PERSON_MOVED_FROM_RE);
  if (from) return { list: null, actionId: null, personMoved: true, from: from[1] };
  return { list: m[1].trim(), actionId: m[2] && m[2] !== UNKNOWN ? m[2] : null };
}

/**
 * What the placement line says about the card's current list:
 *   "tool"    the tool put the card here and nobody has moved it since: the marker names
 *             this list, its action id is verified, and the card's latest list move
 *             (card.latestListMoveId, from attachLatestListMoves) is that action;
 *   "person"  a person evidently chose the list: the line already says so, a newer list move
 *             than the tool's verified one exists, or the card is in a different list than
 *             the marker AND its latest list move was made by someone other than the token's
 *             member (`toolMemberId`);
 *   "unknown" cannot be checked: the marker names this list without a verified action id,
 *             the latest move could not be read, or the card left the marker's list through
 *             a move by the token's own member (or a move whose author is unknown), which is
 *             what a tool move whose marker write failed looks like;
 *   null      no placement line.
 * `card.latestListMoveId` / `card.latestListMoveMember` come from attachLatestListMoves.
 */
export function placementState(placement, card, listName, toolMemberId = null) {
  if (!placement) return null;
  if (placement.personMoved) return "person";
  if (!listName || placement.list.trim().toLowerCase() !== listName.trim().toLowerCase()) {
    const by = card.latestListMoveError ? null : card.latestListMoveMember;
    return by && toolMemberId && by !== toolMemberId ? "person" : "unknown";
  }
  if (!placement.actionId) return "unknown";
  const latest = card.latestListMoveId;
  if (card.latestListMoveError || latest == null) return "unknown";
  return latest === placement.actionId ? "tool" : "person";
}

/** True only for a verified tool placement nobody has changed since (placementState "tool"). */
export function isToolPlaced(placement, card, listName) {
  return placementState(placement, card, listName) === "tool";
}

/**
 * The placement line to keep when rewriting the section: kept as is while it holds or
 * cannot be checked ("tool", "unknown"), the "moved by a person" line (naming the list the
 * card was moved out of, when known) once a person evidently moved the card, else nothing.
 */
export function keptPlacement(placement, state) {
  if (!placement) return null;
  if (state !== "person") return placement;
  // Keep the list the tool had placed the card in, so a later plan still knows which list a
  // person took it out of (plan.mjs: in-progress person-wins rule).
  return { personMoved: true, from: placement.personMoved ? placement.from ?? null : placement.list ?? null };
}

/**
 * The id of `action` if it is the list move the tool just made, else null: an updateCard
 * action into `toListId`, dated no earlier than `since` (taken just before the PUT, minus a
 * small clock-skew allowance), and, when the tool's member id is known, made by that member.
 * Anything else (no action, an older move, someone else's move) leaves the placement unknown.
 */
export const MOVE_CLOCK_SKEW_MS = 5000;
export function verifiedMoveId(action, { toListId, since, memberId = null }) {
  if (!action?.id || action.type !== "updateCard") return null;
  if (action.data?.listAfter?.id !== toListId) return null;
  const at = Date.parse(action.date ?? "");
  if (!Number.isFinite(at) || at < since - MOVE_CLOCK_SKEW_MS) return null;
  if (memberId && action.idMemberCreator && action.idMemberCreator !== memberId) return null;
  return action.id;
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
  // Every occurrence of any opening marker (current or legacy).
  const opens = [];
  for (const m of STARTS) for (let i = text.indexOf(m); i !== -1; i = text.indexOf(m, i + 1)) opens.push(i);
  opens.sort((a, b) => a - b);
  const s = opens.length ? opens.at(-1) : -1;
  const e = text.lastIndexOf(END);
  if (s === -1 && e === -1) return { state: "none" };
  if (s === -1 || e === -1 || e < s) return { state: "malformed", reason: "section start/end markers do not pair" };
  if (opens.length > 1) return { state: "malformed", reason: "more than one synced section" };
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
