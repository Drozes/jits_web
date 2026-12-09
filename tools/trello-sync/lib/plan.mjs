// Build the sync plan from a Trello board snapshot plus every bead in the configured repos.
//
// Pure: no I/O. The same function produces the plan shown by `plan` and the fresh plan
// `apply` re-derives before writing, so proposal ids are stable across runs as long as the
// underlying state has not changed (ids are built from card short links and bead ids, never
// from counters or timestamps).
//
// Id scheme:
//   move:<card>             beads->Trello: move a linked card to the list its beads' status implies
//   block:<card>            beads->Trello: refresh the tool-owned description section
//   label:<card>            beads->Trello: add the "Linked to beads" label
//   link:<card>:<beadId>    Trello->beads: link an unlinked card to an existing bead
//   create:<card>           Trello->beads: create a bead for an unlinked card and link it
//   status:<card>:<status>  Trello->beads: a person moved a linked card to Done/Blocked (or
//                           pulled an idea into the sprint); set the linked beads' status

import { findBlock, renderBlock, userText } from "./block.mjs";
import { rankBeads } from "./similarity.mjs";

const ACTIVE = new Set(["open", "in_progress", "blocked"]);
const UPDATE_KINDS = new Set(["move", "block", "label"]);

export const isUpdateId = (id) => UPDATE_KINDS.has(String(id).split(":")[0]);

/** Collapse several linked beads into one status for list placement. */
export function aggregateStatus(beads) {
  const s = beads.map((b) => b.status);
  if (s.every((x) => x === "closed")) return "closed";
  if (s.includes("blocked")) return "blocked";
  if (s.includes("in_progress")) return "in_progress";
  if (s.includes("open")) return "open";
  return "deferred";
}

const cardRef = (card, list, role) => ({
  id: card.id,
  shortLink: card.shortLink,
  name: card.name,
  url: card.shortUrl ?? card.url ?? null,
  list: list?.name ?? null,
  role: role ?? null,
});

const beadRef = (b) => ({ id: b.id, repo: b.repo, title: b.title, status: b.status, type: b.issue_type, priority: b.priority });

/**
 * @param {{ board: any, beads: any[], config: ReturnType<import('./config.mjs').normalizeConfig>,
 *           beadErrors?: {repo:string,message:string}[] }} input
 */
export function buildPlan({ board, beads, config, beadErrors = [] }) {
  const warnings = [];
  const warn = (kind, message, extra = {}) => warnings.push({ kind, message, ...extra });
  for (const e of beadErrors) warn("beads-error", `Could not read beads in ${e.repo}: ${e.message}`);

  // ---- lists and labels --------------------------------------------------------------
  const lists = (board.lists ?? []).filter((l) => !l.closed);
  const listByName = new Map(lists.map((l) => [l.name.trim().toLowerCase(), l]));
  const listById = new Map(lists.map((l) => [l.id, l]));
  const roleByListId = new Map();
  const listForRoleMap = new Map();
  for (const [name, spec] of Object.entries(config.lists)) {
    const l = listByName.get(name.trim().toLowerCase());
    if (!l) {
      warn("missing-list", `Configured list "${name}" (role ${spec.role}) is not on the board${spec.create ? "; run setup-board" : ""}.`, {
        list: name,
        role: spec.role,
      });
      continue;
    }
    roleByListId.set(l.id, spec.role);
    if (!listForRoleMap.has(spec.role)) listForRoleMap.set(spec.role, l);
  }
  for (const l of lists) {
    if (!roleByListId.has(l.id)) warn("unmapped-list", `Board list "${l.name}" has no role in config; its cards are skipped.`, { list: l.name });
  }
  const labelByName = new Map((board.labels ?? []).filter((l) => l.name).map((l) => [l.name.trim().toLowerCase(), l]));
  const missingLabels = [];
  for (const name of [...Object.keys(config.labels), config.linkedLabel.name]) {
    if (!labelByName.has(name.trim().toLowerCase())) missingLabels.push(name);
  }
  if (missingLabels.length) {
    warn("missing-label", `Configured labels not on the board: ${missingLabels.map((n) => `"${n}"`).join(", ")}; run setup-board.`, {
      labels: missingLabels,
    });
  }
  const linkedLabel = labelByName.get(config.linkedLabel.name.trim().toLowerCase()) ?? null;
  const configLabel = (name) => {
    const hit = Object.entries(config.labels).find(([n]) => n.trim().toLowerCase() === String(name ?? "").trim().toLowerCase());
    return hit ? hit[1] : null;
  };

  // ---- links -------------------------------------------------------------------------
  const prefix = config.externalRefPrefix;
  const linked = new Map();
  for (const b of beads) {
    if (typeof b.external_ref === "string" && b.external_ref.startsWith(prefix)) {
      const sl = b.external_ref.slice(prefix.length);
      if (!linked.has(sl)) linked.set(sl, []);
      linked.get(sl).push(b);
    }
  }
  const cards = (board.cards ?? []).filter((c) => !c.closed);
  const cardShortLinks = new Set(cards.map((c) => c.shortLink));
  for (const [sl, bs] of linked) {
    if (!cardShortLinks.has(sl)) {
      warn("orphan-link", `${bs.map((b) => b.id).join(", ")} link to Trello card ${sl}, which is not an open card on this board.`, {
        card: sl,
        beads: bs.map((b) => b.id),
      });
    }
  }
  const activeBeads = beads.filter((b) => ACTIVE.has(b.status));
  // Candidates for linking: beads with no external reference at all (a bead holds one ref).
  const linkable = beads.filter((b) => !b.external_ref);

  const listFor = (role) => listForRoleMap.get(role) ?? null;
  const acceptable = (status) => {
    const working = ["sprint", "bug", "marketing"];
    if (status === "closed") return ["done"];
    if (status === "deferred") return ["idea"];
    if (status === "blocked") return listFor("blocked") ? ["blocked"] : [...working, "blocked"];
    return working;
  };
  const primaryRole = (status, bs) => {
    if (status === "closed") return "done";
    if (status === "deferred") return "idea";
    if (status === "blocked" && listFor("blocked")) return "blocked";
    if (bs.some((b) => b.issue_type === "bug") && listFor("bug")) return "bug";
    if (bs.some((b) => (b.labels ?? []).includes("marketing")) && listFor("marketing")) return "marketing";
    return "sprint";
  };

  const updates = [];
  const proposals = [];
  const overlaps = [];
  const drift = [];
  const cardSummaries = [];

  const overlapFor = (card, list, role, exclude) => {
    if (role !== "idea" && role !== "marketing") return;
    const ex = new Set(exclude.map((b) => b.id));
    const hits = rankBeads({ name: card.name, desc: userText(card.desc) }, activeBeads.filter((b) => !ex.has(b.id)), {
      limit: 3,
      minScore: config.similarity.overlapThreshold,
    });
    for (const h of hits) overlaps.push({ card: cardRef(card, list, role), bead: beadRef(h.bead), score: h.score });
  };

  for (const card of cards) {
    const list = listById.get(card.idList);
    const role = roleByListId.get(card.idList) ?? null;
    if (!role) continue;
    const ref = cardRef(card, list, role);
    const bs = linked.get(card.shortLink) ?? [];

    if (bs.length) {
      const agg = aggregateStatus(bs);
      if (!acceptable(agg).includes(role)) {
        // A person moved the card on purpose (into Done or Blocked, or pulled an idea into the
        // sprint): propose the bead status change instead of moving the card back. If no
        // bead would change (e.g. every bead is closed and the card sits in Blocked), beads win.
        const to = role === "done" ? "closed" : role === "blocked" ? "blocked" : role === "sprint" && agg === "deferred" ? "open" : null;
        const affected = to ? bs.filter((b) => (to === "open" ? b.status === "deferred" : b.status !== to && b.status !== "closed")) : [];
        if (affected.length) {
          const id = `status:${card.shortLink}:${to}`;
          proposals.push({ id, kind: "status", card: ref, to, beads: affected.map(beadRef), recommended: true });
          drift.push({ card: ref, beadStatus: agg, resolution: "proposal", id, note: `card is in "${list.name}" but beads say ${agg}` });
        } else {
          const target = primaryRole(agg, bs);
          const toList = listFor(target);
          if (!toList) {
            drift.push({ card: ref, beadStatus: agg, resolution: "no-list", note: `no list with role ${target} on the board` });
          } else {
            const id = `move:${card.shortLink}`;
            updates.push({ id, kind: "move", card: ref, from: list.name, to: toList.name, toListId: toList.id, beadStatus: agg });
            drift.push({ card: ref, beadStatus: agg, resolution: "update", id, note: `beads say ${agg}; card belongs in "${toList.name}"` });
          }
        }
      }
      const found = findBlock(card.desc);
      if (found.state === "malformed") {
        warn("malformed-block", `Card ${card.shortLink} "${card.name}": ${found.reason}; fix the description by hand.`, { card: card.shortLink });
      } else {
        const desired = renderBlock(bs);
        const current = found.state === "ok" ? card.desc.slice(found.start, found.end) : null;
        if (current !== desired) {
          updates.push({ id: `block:${card.shortLink}`, kind: "block", card: ref, beads: bs.map((b) => b.id), block: desired, replaces: current !== null });
        }
      }
      if (linkedLabel && !(card.idLabels ?? []).includes(linkedLabel.id)) {
        updates.push({ id: `label:${card.shortLink}`, kind: "label", card: ref, label: linkedLabel.name, labelId: linkedLabel.id });
      }
      overlapFor(card, list, role, bs);
      cardSummaries.push({ card: ref, linked: bs.map(beadRef), recommendation: "LINKED" });
      continue;
    }

    // ---- unlinked card: propose LINK / CREATE / IGNORE -------------------------------
    if (findBlock(card.desc).state !== "none") {
      warn("stale-block", `Card ${card.shortLink} "${card.name}" has a synced section but no linked bead.`, { card: card.shortLink });
    }
    const text = { name: card.name, desc: userText(card.desc) };
    const cardLabels = (card.labels ?? []).map((l) => l.name).filter(Boolean);
    const candidates = rankBeads(text, linkable, { limit: config.similarity.candidates, minScore: config.similarity.candidateMin });
    const ids = [];
    for (const c of candidates) {
      const id = `link:${card.shortLink}:${c.bead.id}`;
      proposals.push({ id, kind: "link", card: ref, bead: beadRef(c.bead), score: c.score });
      ids.push(id);
    }
    let create = null;
    if (role !== "done") {
      create = createSpec({ card, role, cardLabels, candidates, config, configLabel });
      proposals.push({ id: `create:${card.shortLink}`, kind: "create", card: ref, ...create });
      ids.push(`create:${card.shortLink}`);
    }

    const ignoredLabel = cardLabels.find((n) => config.ignore.labels.some((x) => x.toLowerCase() === n.toLowerCase()));
    const ignoredTitle = config.ignore.titlePatterns.find((re) => re.test(card.name));
    const top = candidates[0];
    let recommendation;
    let reason;
    let recommendedId = null;
    if (ignoredLabel) {
      recommendation = "IGNORE";
      reason = `card has the "${ignoredLabel}" label`;
    } else if (ignoredTitle) {
      recommendation = "IGNORE";
      reason = `ops/admin card (matches ${ignoredTitle})`;
    } else if (top && top.score >= config.similarity.linkThreshold) {
      recommendation = "LINK";
      recommendedId = `link:${card.shortLink}:${top.bead.id}`;
      reason = `strong match with ${top.bead.id} (score ${top.score})`;
    } else if (role === "done") {
      recommendation = "IGNORE";
      reason = "already in Done and no strong bead match";
    } else {
      recommendation = "CREATE";
      recommendedId = `create:${card.shortLink}`;
      reason = top ? `best match ${top.bead.id} is weak (score ${top.score})` : "no similar bead";
    }
    for (const p of proposals) if (p.card.shortLink === card.shortLink && p.kind !== "status") p.recommended = p.id === recommendedId;
    cardSummaries.push({ card: ref, linked: [], recommendation, reason, recommendedId, proposalIds: ids });
    overlapFor(card, list, role, []);
  }

  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    board: { id: board.id, shortLink: board.shortLink ?? config.boardId, name: board.name ?? null, url: board.url ?? null },
    counts: {
      cards: cards.length,
      linkedCards: cardSummaries.filter((c) => c.linked.length).length,
      beads: beads.length,
      linkedBeads: [...linked.values()].reduce((n, bs) => n + bs.length, 0),
      updates: updates.length,
      proposals: proposals.length,
      overlaps: overlaps.length,
      drift: drift.length,
      warnings: warnings.length,
    },
    warnings,
    updates,
    proposals,
    overlaps,
    drift,
    cards: cardSummaries,
  };
}

function createSpec({ card, role, cardLabels, candidates, config, configLabel }) {
  const d = config.roleDefaults[role];
  const labels = new Set([...(d.labels ?? []), ...config.beadLabelsOnCreate]);
  let repo = null;
  let repoReason = null;
  for (const n of cardLabels) {
    const m = configLabel(n);
    if (m?.beadLabel) labels.add(m.beadLabel);
    if (!repo && m?.repo) {
      repo = m.repo;
      repoReason = `card label "${n}"`;
    }
  }
  if (!repo) {
    const hay = `${card.name} ${userText(card.desc)}`.toLowerCase();
    for (const [r, words] of Object.entries(config.repoHints)) {
      const w = words.find((x) => new RegExp(`\\b${x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(hay));
      if (w) {
        repo = r;
        repoReason = `keyword "${w}"`;
        break;
      }
    }
  }
  if (!repo && candidates[0]) {
    repo = candidates[0].bead.repo;
    repoReason = `closest bead ${candidates[0].bead.id} lives there`;
  }
  if (!repo) {
    repo = config.defaultRepo;
    repoReason = "default repo";
  }
  const body = userText(card.desc).trim();
  const link = card.shortUrl ?? card.url ?? `https://trello.com/c/${card.shortLink}`;
  return {
    repo,
    repoReason,
    title: card.name.trim(),
    type: d.type,
    priority: d.priority,
    status: d.status,
    labels: [...labels].sort(),
    externalRef: `${config.externalRefPrefix}${card.shortLink}`,
    description: `${body ? body + "\n\n" : ""}From Trello card: ${link}`,
  };
}

