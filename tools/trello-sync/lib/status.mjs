// Bead status helpers shared by the plan and the synced card section.

const KNOWN = new Set(["open", "in_progress", "blocked", "deferred", "closed"]);
// bd workflow statuses that are not part of the five core ones.
const STATUS_ALIASES = { hooked: "in_progress", pinned: "open" };

/** Map a bead status onto the five core statuses; null when unknown. */
export function normalizeStatus(status) {
  const s = STATUS_ALIASES[status] ?? status;
  return KNOWN.has(s) ? s : null;
}

/**
 * Collapse several linked beads into one status for list placement; null if any is unknown.
 * All closed -> closed; else any blocked -> blocked; else any in progress -> in_progress
 * (closed siblings do not hold it back); else any open -> open; else deferred.
 */
export function aggregateStatus(beads) {
  const s = beads.map((b) => normalizeStatus(b.status));
  if (s.includes(null)) return null;
  if (s.every((x) => x === "closed")) return "closed";
  if (s.includes("blocked")) return "blocked";
  if (s.includes("in_progress")) return "in_progress";
  if (s.includes("open")) return "open";
  return "deferred";
}
