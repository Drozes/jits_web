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
//   label:<card>:<label>    beads->Trello: add a type label (config labels with a beadType,
//                           e.g. "Bug") because a linked bead has that type; never removed
//   link:<card>:<beadId>    Trello->beads: link an unlinked card to an existing bead
//   create:<card>           Trello->beads: create a bead for an unlinked card and link it
//   status:<card>:<status>  Trello->beads: a person put a linked card in a list that disagrees
//                           with its beads (Done, Blocked, In Progress, Ideas, or a working
//                           list for a deferred bead); set the linked beads' status
//
// Status rule: beads win only where the bead side is unambiguous engineering news (a bead
// closed, blocked while a Blocked list exists, or work started while an In Progress list
// exists): the card is moved. Every other disagreement is a person's planning decision on
// the board and becomes a status proposal; the card is never moved back out of a list
// someone put it in (closed and blocked excepted, as before; for in progress a person who
// took the card out of In Progress wins).

import { DESC_MAX, findBlock, keptPlacement, placementState, readPlacement, renderBlock, upsertBlock, userText } from "./block.mjs";
import { rankBeads } from "./similarity.mjs";
import { aggregateStatus, normalizeStatus } from "./status.mjs";
import { cardSummary } from "./summary.mjs";

export { aggregateStatus, normalizeStatus };

const ACTIVE = new Set(["open", "in_progress", "blocked"]);
const UPDATE_KINDS = new Set(["move", "block", "label"]);
const CLOSED_PENALTY = 0.8;

export const isUpdateId = (id) => UPDATE_KINDS.has(String(id).split(":")[0]);

/** The card summary for a set of linked beads (summary.mjs), with this config's preferences. */
export function summaryFor(bs, allBeads, config) {
  return cardSummary(bs, allBeads, { closed: aggregateStatus(bs) === "closed", preferRepo: config.defaultRepo, prefixes: config.prefixes });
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
  // Informational notes (not problems): cards whose plain-language summary still has to be
  // written in the anchor bead (kind "summary-missing").
  const info = [];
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
  // Labels are matched by trimmed, case-insensitive name; unnamed labels (Trello's default
  // colour-only labels) never match. With duplicate names the first one wins, as in apply.
  const labelByName = new Map();
  for (const l of board.labels ?? []) {
    const key = (l.name ?? "").trim().toLowerCase();
    if (key && !labelByName.has(key)) labelByName.set(key, l);
  }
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
  // Configured labels that stand for a bead type (beadType), with their board label if present.
  const typeLabels = Object.entries(config.labels)
    .filter(([, spec]) => spec.beadType)
    .map(([name, spec]) => ({ name, beadType: spec.beadType, label: labelByName.get(name.trim().toLowerCase()) ?? null }));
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
  const activeBeads = beads.filter((b) => ACTIVE.has(normalizeStatus(b.status)));
  // Candidates for linking: beads with no external reference at all (a bead holds one ref).
  const linkable = beads.filter((b) => !b.external_ref);

  const listFor = (role) => listForRoleMap.get(role) ?? null;
  const WORKING = ["sprint", "bug", "marketing"];
  const hasInProgress = () => Boolean(listFor("in_progress"));
  const acceptable = (status) => {
    if (status === "closed") return ["done"];
    if (status === "deferred") return ["idea"];
    if (status === "blocked") return listFor("blocked") ? ["blocked"] : [...WORKING, "blocked", "in_progress"];
    // Started work belongs in In Progress; Critical Bug Fixes and Marketing are categories
    // a person curates, so their cards stay put (only Current Sprint cards move on).
    if (status === "in_progress") return hasInProgress() ? ["in_progress", "bug", "marketing"] : WORKING;
    return WORKING;
  };
  /**
   * Decide how to resolve a card whose list disagrees with its beads:
   *   { move: role }                      beads win (bead closed, blocked with a Blocked list, or a
   *                                       Current Sprint card whose work started, with an In
   *                                       Progress list)
   *   { keep: true }                      a person took the card out of In Progress while the
   *                                       work goes on: left where they put it, nothing proposed
   *   { to: status, affected: beads[] }   propose the bead status the card's list implies
   */
  const resolve = (role, agg, bs, movedOutOfInProgress = false) => {
    if (agg === "closed") return { move: "done" };
    if (agg === "blocked" && role !== "done" && role !== "idea") return { move: "blocked" };
    if (agg === "in_progress" && role === "sprint" && hasInProgress()) {
      // A person took the card out of In Progress while the work is still going: their
      // choice stands (no move, no bead change). Otherwise the card follows the work.
      return movedOutOfInProgress ? { keep: true } : { move: "in_progress" };
    }
    const to = { done: "closed", blocked: "blocked", idea: "deferred", in_progress: "in_progress" }[role] ?? (agg === "deferred" ? "open" : null);
    if (!to) return {};
    const affected = bs.filter((b) => {
      const s = normalizeStatus(b.status);
      if (to === "open") return s === "deferred";
      if (to === "deferred") return ACTIVE.has(s);
      if (to === "in_progress") return s === "open" || s === "deferred";
      return s !== to && s !== "closed";
    });
    return affected.length ? { to, affected } : {};
  };
  /** The list role the beads' status implies, for a card the tool itself placed. */
  const impliedRole = (agg) => {
    if (agg === "closed") return "done";
    if (agg === "deferred") return "idea";
    if (agg === "blocked" && listFor("blocked")) return "blocked";
    if (agg === "in_progress" && hasInProgress()) return "in_progress";
    return config.reopenRole;
  };
  const inProgressName = () => listFor("in_progress")?.name.trim().toLowerCase() ?? null;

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
      const placement = readPlacement(card.desc);
      // "tool": the marker names this list, its move action is verified and still the card's
      // latest list move. "person": a person evidently chose the list. "unknown": cannot tell.
      const pstate = placementState(placement, card, list.name, board.toolMemberId ?? null);
      const toolPlaced = pstate === "tool";
      if (card.latestListMoveError) {
        warn("move-read-failed", `Card ${card.shortLink} "${card.name}": could not read its latest list move; treated as placement unknown.`, {
          card: card.shortLink,
        });
      }
      if (agg === null) {
        const odd = bs.filter((b) => normalizeStatus(b.status) === null).map((b) => `${b.id} (${b.status})`);
        warn("unknown-status", `Card ${card.shortLink} "${card.name}": unknown bead status ${odd.join(", ")}; list left as is.`, {
          card: card.shortLink,
        });
      } else if (!acceptable(agg).includes(role)) {
        // The tool put the card in this list (its placement line says so) and the beads have
        // since moved on (reopened, unblocked, ...): beads win, the card follows them.
        // Otherwise a person chose this list and the bead change is only proposed.
        // The card left In Progress after the tool put it there (the line names In Progress, or
        // says a person moved it out of In Progress) and the tool did not move it out itself
        // (pstate is not "tool"): whoever moved it, the work is still going on, so the card is
        // left where it is rather than dragged back.
        // Also when the card's latest list move came out of In Progress (data.listBefore, read by
        // attachLatestListMoves) and is not the tool's verified move: a person put it in In
        // Progress and took it out again, which no placement line records.
        const placedList = placement?.personMoved ? placement.from : placement?.list;
        const ipList = listFor("in_progress");
        const notInIp = list.id !== ipList?.id;
        const lineSaysIp = Boolean(placedList) && placedList.trim().toLowerCase() === inProgressName();
        const moveSaysIp =
          Boolean(ipList) && !card.latestListMoveError && card.latestListMoveFrom === ipList.id && card.latestListMoveId !== (placement?.actionId ?? null);
        const outOfInProgress = pstate !== "tool" && notInIp && (lineSaysIp || moveSaysIp);
        // The latest move could not be read: the tool cannot rule out that a person took the
        // card out of In Progress, so it does not move it in (fails safe; the plan warns).
        const moveUnreadable = Boolean(ipList) && notInIp && Boolean(card.latestListMoveError);
        const r = toolPlaced ? { move: impliedRole(agg) } : resolve(role, agg, bs, outOfInProgress || moveUnreadable);
        if (r.keep) {
          drift.push({
            card: ref,
            beadStatus: agg,
            resolution: "kept",
            note:
              !outOfInProgress
                ? `could not read the card's latest list move, so a person may have taken it out of "${listFor("in_progress").name}"; beads ${agg}; left where it is`
                : pstate === "person"
                  ? `card moved out of "${listFor("in_progress").name}" by a person; beads still ${agg}; left where the person put it`
                  : `card left "${listFor("in_progress").name}" and the tool cannot confirm it moved it; beads still ${agg}; left where it is`,
          });
        } else if (r.to) {
          const id = `status:${card.shortLink}:${r.to}`;
          // Recommended only on evidence that a person chose this list (the marker says so,
          // names another list, or a newer move than the tool's exists). No placement line, or
          // one that cannot be checked: we cannot tell who moved it.
          const certain = pstate === "person";
          proposals.push({
            id,
            kind: "status",
            card: ref,
            to: r.to,
            beads: r.affected.map(beadRef),
            recommended: certain,
            ...(certain
              ? {}
              : {
                  note:
                    pstate === "unknown"
                      ? "placement uncertain: the tool's move into this list could not be confirmed; check whether a person moved it before approving"
                      : "placement uncertain: no record of the tool moving this card; check whether a person moved it before approving",
                }),
          });
          drift.push({ card: ref, beadStatus: agg, resolution: "proposal", id, note: `card is in "${list.name}" but beads say ${agg}` });
        } else if (r.move) {
          const toList = listFor(r.move);
          if (!toList) {
            drift.push({ card: ref, beadStatus: agg, resolution: "no-list", note: `beads say ${agg} but there is no list with role ${r.move} on the board` });
          } else {
            const id = `move:${card.shortLink}`;
            updates.push({ id, kind: "move", card: ref, from: list.name, to: toList.name, toListId: toList.id, beadStatus: agg });
            // The tool had put the card in the target list and a person took it out while the
            // beads stayed closed/blocked: show the tug-of-war rather than hide it.
            const tug = Boolean(placement?.list) && placement.list.trim().toLowerCase() === toList.name.trim().toLowerCase();
            const note = tug
              ? `card moved out of "${toList.name}"${pstate === "person" ? " by a person" : ""}; beads still ${agg}; moving back`
              : `beads say ${agg}; card belongs in "${toList.name}"`;
            drift.push({ card: ref, beadStatus: agg, resolution: "update", id, note, ...(tug ? { tugOfWar: true } : {}) });
          }
        }
      }
      const found = findBlock(card.desc);
      if (found.state === "malformed") {
        warn("malformed-block", `Card ${card.shortLink} "${card.name}": ${found.reason}; fix the description by hand.`, { card: card.shortLink });
      } else {
        // Keep the placement line while it holds or cannot be checked; once a person evidently
        // moved the card it becomes the "moved by a person" line. A move rewrites it (apply.mjs).
        const summary = summaryFor(bs, beads, config);
        const desired = renderBlock(bs, { placedIn: keptPlacement(placement, pstate), summary });
        if (summary?.missing.length) {
          const what = summary.missing.includes("what");
          const how = summary.missing.includes("how");
          const parts = [what && '"## What it is"', how && '"## How it works"'].filter(Boolean).join(" and ");
          info.push({
            kind: "summary-missing",
            card: ref,
            anchor: summary.anchor,
            anchorRepo: summary.anchorRepo,
            anchorReason: summary.anchorReason,
            missing: summary.missing,
            message: `Card ${card.shortLink} "${card.name}": anchor ${summary.anchor} (${summary.anchorReason}) has no ${parts}${what ? "; the card shows no plain-language text until it is written" : ""}. Write it with: trello-sync summary ${summary.anchor}${what ? ' --what "..."' : ""}${how ? ' --how "..."' : ""}`,
          });
        }
        const current = found.state === "ok" ? card.desc.slice(found.start, found.end) : null;
        if (current !== desired) {
          if (upsertBlock(card.desc ?? "", desired).length > DESC_MAX) {
            warn("desc-too-long", `Card ${card.shortLink} "${card.name}": the synced section would push the description past Trello's ${DESC_MAX} characters; not written.`, {
              card: card.shortLink,
            });
          } else {
            updates.push({ id: `block:${card.shortLink}`, kind: "block", card: ref, beads: bs.map((b) => b.id), block: desired, replaces: current !== null });
          }
        }
      }
      if (linkedLabel && !(card.idLabels ?? []).includes(linkedLabel.id)) {
        updates.push({ id: `label:${card.shortLink}`, kind: "label", card: ref, label: linkedLabel.name, labelId: linkedLabel.id });
      }
      // Type labels (e.g. "Bug"): added when any linked bead has the label's type. Never
      // removed here or anywhere else: people may put the label on cards without such a bead.
      for (const t of typeLabels) {
        if (!t.label || (card.idLabels ?? []).includes(t.label.id)) continue;
        const matching = bs.filter((b) => String(b.issue_type ?? "").trim().toLowerCase() === t.beadType.toLowerCase());
        if (!matching.length) continue;
        updates.push({
          id: `label:${card.shortLink}:${labelSlug(t.name)}`,
          kind: "label",
          card: ref,
          label: t.label.name,
          labelId: t.label.id,
          beadType: t.beadType,
          beads: matching.map((b) => b.id),
        });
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
    // Linking a closed bead moves the card to Done, so for cards outside Done closed beads
    // rank lower (score x CLOSED_PENALTY for ordering) and are never the recommendation.
    const isClosed = (b) => normalizeStatus(b.status) === "closed";
    const sortKey = (c) => (role !== "done" && isClosed(c.bead) ? c.score * CLOSED_PENALTY : c.score);
    const candidates = rankBeads(text, linkable, { limit: 25, minScore: config.similarity.candidateMin })
      .sort((a, b) => sortKey(b) - sortKey(a) || a.bead.id.localeCompare(b.bead.id))
      .slice(0, config.similarity.candidates);
    const ids = [];
    for (const c of candidates) {
      const id = `link:${card.shortLink}:${c.bead.id}`;
      const note = role !== "done" && isClosed(c.bead) ? "closed: linking will move the card to Done" : undefined;
      proposals.push({ id, kind: "link", card: ref, bead: beadRef(c.bead), score: c.score, ...(note ? { note } : {}) });
      ids.push(id);
    }
    let create = null;
    if (role !== "done") {
      // Repo routing never cites a closed bead that was ranked down.
      const openCandidates = candidates.filter((c) => !isClosed(c.bead));
      create = createSpec({ card, role, cardLabels, candidates: openCandidates, config, configLabel });
      proposals.push({ id: `create:${card.shortLink}`, kind: "create", card: ref, ...create });
      ids.push(`create:${card.shortLink}`);
    }

    const ignoredLabel = cardLabels.find((n) => config.ignore.labels.some((x) => x.toLowerCase() === n.toLowerCase()));
    const ignoredTitle = config.ignore.titlePatterns.find((re) => re.test(card.name));
    const top = candidates.find((c) => role === "done" || !isClosed(c.bead)) ?? null;
    const shipped = role !== "done" ? candidates.find((c) => isClosed(c.bead) && c.score >= config.similarity.linkThreshold) : null;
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
    } else if (shipped) {
      // Only closed work matches strongly: possibly already shipped. Nothing is recommended;
      // CREATE and the closed links stay listed as options. Ideas and marketing cards are
      // waved off (IGNORE); cards in live-work lists (sprint, bug, blocked) are flagged for a
      // person to REVIEW, so current work is never dismissed on a similarity score.
      if (role === "idea" || role === "marketing") {
        recommendation = "IGNORE";
        reason = `looks shipped (${shipped.bead.id} closed, score ${shipped.score})`;
      } else {
        recommendation = "REVIEW";
        reason = `may already be shipped (${shipped.bead.id} closed, score ${shipped.score}); decide by hand`;
      }
    } else if (role === "done") {
      recommendation = "IGNORE";
      reason = "already in Done and no strong bead match";
    } else {
      recommendation = "CREATE";
      recommendedId = `create:${card.shortLink}`;
      reason = top ? `best match ${top.bead.id} is weak (score ${top.score})` : candidates.length ? "only weak closed beads match" : "no similar bead";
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
      info: info.length,
    },
    warnings,
    info,
    updates,
    proposals,
    overlaps,
    drift,
    cards: cardSummaries,
  };
}

/** The id segment for a type label: "Bug" -> "bug", "Needs decision" -> "needs-decision". */
export const labelSlug = (name) =>
  String(name ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

function createSpec({ card, role, cardLabels, candidates, config, configLabel }) {
  const d = config.roleDefaults[role];
  const labels = new Set([...(d.labels ?? []), ...config.beadLabelsOnCreate]);
  let repo = null;
  let repoReason = null;
  // A card label with a beadType (e.g. "Bug") sets the bead type whatever list the card is in.
  let type = d.type;
  let typeReason = null;
  for (const n of cardLabels) {
    const m = configLabel(n);
    if (!typeReason && m?.beadType) {
      type = m.beadType;
      typeReason = `card label "${n}"`;
    }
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
    type,
    ...(typeReason ? { typeReason } : {}),
    priority: d.priority,
    status: d.status,
    labels: [...labels].sort(),
    externalRef: `${config.externalRefPrefix}${card.shortLink}`,
    description: `${body ? body + "\n\n" : ""}From Trello card: ${link}`,
  };
}

