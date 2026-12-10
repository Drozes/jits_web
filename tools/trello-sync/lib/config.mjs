// Load and validate tools/trello-sync/config.json. No secrets live in config.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";

export const ROLES = ["sprint", "in_progress", "bug", "idea", "marketing", "blocked", "done"];

const ROLE_DEFAULTS = {
  sprint: { type: "task", priority: 1, status: "open", labels: [] },
  in_progress: { type: "task", priority: 1, status: "in_progress", labels: [] },
  bug: { type: "bug", priority: 1, status: "open", labels: [] },
  idea: { type: "feature", priority: 3, status: "deferred", labels: ["idea"] },
  marketing: { type: "task", priority: 2, status: "open", labels: ["marketing"] },
  blocked: { type: "task", priority: 2, status: "blocked", labels: [] },
  done: { type: "task", priority: 3, status: "closed", labels: [] },
};

const expand = (p) => (p.startsWith("~/") ? resolve(homedir(), p.slice(2)) : resolve(p));

/**
 * Normalize a raw config object. `repoOverrides` (name -> path) win over config paths.
 * Throws on structural errors; board-side gaps (missing lists/labels) are reported later.
 */
export function normalizeConfig(raw, { repoOverrides = {} } = {}) {
  const errors = [];
  if (!raw.boardId) errors.push("boardId is required");
  const repos = {};
  for (const [name, path] of Object.entries(raw.beadsRepos ?? {})) repos[name] = expand(repoOverrides[name] ?? path);
  for (const [name, path] of Object.entries(repoOverrides)) if (!repos[name]) repos[name] = expand(path);
  if (!Object.keys(repos).length) errors.push("beadsRepos must name at least one repo");
  const prefixes = raw.beadPrefixes ?? {};
  for (const name of Object.keys(repos)) if (!prefixes[name]) errors.push(`beadPrefixes.${name} is required`);
  const defaultRepo = raw.defaultRepo ?? Object.keys(repos)[0];
  if (!repos[defaultRepo]) errors.push(`defaultRepo "${defaultRepo}" is not in beadsRepos`);

  const lists = {};
  for (const [name, spec] of Object.entries(raw.lists ?? {})) {
    if (!ROLES.includes(spec.role)) errors.push(`lists["${name}"].role must be one of ${ROLES.join(", ")}`);
    lists[name] = { role: spec.role, create: spec.create !== false, after: spec.after ?? null };
  }
  for (const [name, spec] of Object.entries(lists)) {
    if (spec.after && !Object.keys(lists).some((n) => n.trim().toLowerCase() === spec.after.trim().toLowerCase())) {
      errors.push(`lists["${name}"].after "${spec.after}" is not a configured list`);
    }
  }
  const labels = {};
  for (const [name, spec] of Object.entries(raw.labels ?? {})) {
    if (spec.repo && !repos[spec.repo]) errors.push(`labels["${name}"].repo "${spec.repo}" is not in beadsRepos`);
    if (spec.beadType != null && (typeof spec.beadType !== "string" || !spec.beadType.trim())) {
      errors.push(`labels["${name}"].beadType must be a non-empty string (a bead type such as "bug")`);
    }
    // beadType: a card carrying this label gets a CREATE proposal of that bead type, and a
    // linked card whose beads include that type gets this label (added, never removed).
    labels[name] = { beadLabel: spec.beadLabel ?? null, repo: spec.repo ?? null, color: spec.color ?? null, beadType: typeof spec.beadType === "string" ? spec.beadType.trim() || null : null };
  }
  const roleDefaults = {};
  for (const role of ROLES) roleDefaults[role] = { ...ROLE_DEFAULTS[role], ...(raw.roleDefaults?.[role] ?? {}) };
  const reopenRole = raw.reopenRole ?? "sprint";
  if (!["sprint", "bug", "marketing"].includes(reopenRole)) errors.push(`reopenRole must be sprint, bug or marketing`);
  if (errors.length) throw new Error("Invalid trello-sync config:\n  " + errors.join("\n  "));

  return {
    boardId: raw.boardId,
    repos,
    prefixes,
    defaultRepo,
    // Where the tool moves a card it had put in Done/Blocked once its beads are reopened or
    // unblocked.
    reopenRole,
    externalRefPrefix: raw.externalRefPrefix ?? "trello:",
    linkedLabel: { name: raw.linkedLabel?.name ?? "Linked to beads", color: raw.linkedLabel?.color ?? "sky" },
    beadLabelsOnCreate: raw.beadLabelsOnCreate ?? ["trello"],
    lists,
    labels,
    roleDefaults,
    ignore: {
      titlePatterns: (raw.ignore?.titlePatterns ?? []).map((p) => new RegExp(p, "i")),
      labels: raw.ignore?.labels ?? [],
    },
    repoHints: raw.repoHints ?? {},
    similarity: {
      linkThreshold: raw.similarity?.linkThreshold ?? 0.35,
      candidateMin: raw.similarity?.candidateMin ?? 0.1,
      overlapThreshold: raw.similarity?.overlapThreshold ?? 0.25,
      candidates: raw.similarity?.candidates ?? 3,
    },
  };
}

export function loadConfig(path, opts) {
  return normalizeConfig(JSON.parse(readFileSync(path, "utf8")), opts);
}
