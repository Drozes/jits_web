// Execute approved plan actions against Trello and beads.
//
// Every action works on an in-memory copy of the board and the beads, re-checks whether it
// is still needed right before writing, and updates that copy afterwards. That is what
// makes `apply` idempotent (a second run finds nothing to do) and lets a dry run report the
// exact writes a real run would make, with zero write calls.
//
// Description writes re-read the card's live description just before the PUT, so text a
// person typed after the board was fetched is kept. One failing action is recorded as
// `failed` and the rest still run.

import { DESC_MAX, findBlock, keptPlacement, placementState, readPlacement, removeBlock, renderBlock, upsertBlock, verifiedMoveId } from "./block.mjs";
import { repoForBeadId, TRELLO_CLOSE_REASON } from "./beads.mjs";
import { buildPlan, isUpdateId, summaryFor } from "./plan.mjs";

const ORDER = ["link", "create", "status", "move", "block", "label"];
const kindOf = (id) => String(id).split(":")[0];

export class Executor {
  /**
   * @param {{ state: {board:any, beads:any[]}, trello: any, beads: import('./beads.mjs').Beads,
   *           config: any, apply: boolean, log: (entry: object) => void }} ctx
   */
  constructor(ctx) {
    this.now = () => Date.now();
    Object.assign(this, ctx);
    this.results = [];
  }

  card(shortLink) {
    const c = this.state.board.cards.find((x) => x.shortLink === shortLink && !x.closed);
    if (!c) throw new Error(`card ${shortLink} is not an open card on the board`);
    return c;
  }
  ref(shortLink) {
    return `${this.config.externalRefPrefix}${shortLink}`;
  }
  linkedTo(shortLink) {
    const ref = this.ref(shortLink);
    return this.state.beads.filter((b) => b.external_ref === ref);
  }
  /** The board label with this name (trimmed, case-insensitive; first match), or null. */
  boardLabel(name) {
    const n = String(name ?? "").trim().toLowerCase();
    if (!n) return null;
    return (this.state.board.labels ?? []).find((l) => (l.name ?? "").trim().toLowerCase() === n) ?? null;
  }
  linkedLabel() {
    return this.boardLabel(this.config.linkedLabel.name);
  }

  record(kind, id, detail, extra = {}) {
    const entry = { ts: new Date().toISOString(), action: kind, id, dryRun: !this.apply, detail, ...extra };
    this.results.push(entry);
    this.log(entry);
  }
  skip(id, reason) {
    const entry = { action: "skip", id, detail: reason };
    this.results.push(entry);
    this.log(entry);
  }
  fail(id, reason, extra = {}) {
    this.record("failed", id, reason, extra);
  }
  get failed() {
    return this.results.filter((r) => r.action === "failed");
  }

  // ---- Trello writes ---------------------------------------------------------------
  async moveCard(id, card, toListId, toName) {
    if (card.idList === toListId) return this.skip(id, `card already in "${toName}"`);
    const since = this.now();
    // Move and placement line travel in ONE write: the section is rebuilt from the live
    // description with "Placed by sync: <list> (move unknown)" and sent in the same PUT as
    // idList, so a moved card can never keep an older marker naming another list. If the
    // section cannot be built (malformed, over the limit, unreadable), the card still moves
    // and later plans treat its placement as unknown (block.mjs placementState).
    const prevList = card.idList;
    let built = null;
    try {
      const desc = this.apply ? await this.trello.getCardDesc(card.id) : card.desc ?? "";
      card.desc = desc;
      card.idList = toListId; // the section is rendered for the card's new list
      built = this.sectionFor(card, desc, { list: toName, actionId: null });
    } catch {
      built = { skip: "could not read the live description" };
    } finally {
      card.idList = prevList;
    }
    const withDesc = built.next !== undefined && built.next !== card.desc ? built.next : undefined;
    if (this.apply) await this.trello.moveCard(card.id, toListId, withDesc);
    card.idList = toListId;
    if (withDesc !== undefined) card.desc = withDesc;
    this.record("trello.move", id, `move card ${card.shortLink} "${card.name}" to "${toName}"${built.skip ? "" : " (with placement line)"}`, {
      card: card.shortLink,
    });
    if (built.skip) {
      this.skip(`${id}#placement`, `placement line not written for card ${card.shortLink} (${built.skip}); later runs treat its placement as unknown`);
    }
    // Then fill in the id of the list-move action this PUT created, accepted only if the
    // newest action is provably this move (verifiedMoveId). Anything else, including a failed
    // read or a failed second write, leaves the line at "(move unknown)": safe.
    let actionId = null;
    if (this.apply) {
      try {
        const memberId = await this.trello.getMemberId();
        actionId = verifiedMoveId(await this.trello.getLatestListMove(card.id), { toListId, since, memberId });
      } catch {
        actionId = null;
      }
      if (!actionId) this.skip(`${id}#placement-id`, `could not confirm the move action for card ${card.shortLink}; placement recorded as unknown`);
    }
    card.latestListMoveId = actionId;
    card.latestListMoveError = false;
    if (actionId && !built.skip) {
      try {
        await this.syncCardBlock(`${id}#placement-id`, card, { placedIn: { list: toName, actionId } });
      } catch {
        this.skip(`${id}#placement-id`, `could not write the move id on card ${card.shortLink}; placement stays unknown`);
      }
    }
  }

  listName(card) {
    return (this.state.board.lists ?? []).find((l) => l.id === card.idList)?.name ?? null;
  }

  /**
   * The description with the synced section for the card's current beads: { next }, or
   * { skip: reason } when it cannot be written. `placedIn` overrides the "Placed by sync"
   * line (set by a move); otherwise the existing line is kept while it holds or cannot be
   * checked, and becomes the "moved by a person" line once a person evidently moved the card.
   */
  sectionFor(card, desc, placedIn) {
    const bs = this.linkedTo(card.shortLink);
    if (findBlock(desc).state === "malformed") return { skip: `card ${card.shortLink} has a malformed synced section` };
    const existing = readPlacement(desc);
    const placement = placedIn ?? keptPlacement(existing, placementState(existing, card, this.listName(card), this.state.board.toolMemberId ?? null));
    const summary = bs.length ? summaryFor(bs, this.state.beads, this.config) : null;
    const next = bs.length ? upsertBlock(desc, renderBlock(bs, { placedIn: placement, summary })) : removeBlock(desc);
    if (next !== desc && next.length > DESC_MAX) {
      return { skip: `card ${card.shortLink}: description would exceed Trello's ${DESC_MAX} characters` };
    }
    return { next, bs };
  }

  /** Write the synced section for the card's current beads (see sectionFor). */
  async syncCardBlock(id, card, { placedIn } = {}) {
    // Real runs start from the live description, not the snapshot taken at the start.
    if (this.apply) card.desc = await this.trello.getCardDesc(card.id);
    const desc = card.desc ?? "";
    const built = this.sectionFor(card, desc, placedIn);
    if (built.skip) return this.skip(id, `${built.skip}; synced section not written`);
    const { next, bs } = built;
    if (next === desc) return this.skip(id, `card ${card.shortLink} synced section already current`);
    if (this.apply) await this.trello.setCardDesc(card.id, next);
    card.desc = next;
    this.record("trello.desc", id, `${bs.length ? "write" : "remove"} synced section on card ${card.shortLink} (${bs.map((b) => b.id).join(", ") || "no beads"})`, {
      card: card.shortLink,
      beads: bs.map((b) => b.id),
    });
  }

  /**
   * Add (present) or remove the label named `name` (default: the "Linked to beads" label).
   * Only the linked label is ever removed (unlink); type labels such as "Bug" are add-only.
   */
  async ensureLabel(id, card, present, name = this.config.linkedLabel.name) {
    const label = this.boardLabel(name);
    if (!label) return this.skip(id, `label "${name}" is not on the board (run setup-board)`);
    const has = (card.idLabels ?? []).includes(label.id);
    if (has === present) return this.skip(id, `card ${card.shortLink} label already ${present ? "set" : "absent"}`);
    if (this.apply) {
      if (present) await this.trello.addLabel(card.id, label.id);
      else await this.trello.removeLabel(card.id, label.id);
    }
    card.idLabels = present ? [...(card.idLabels ?? []), label.id] : (card.idLabels ?? []).filter((x) => x !== label.id);
    this.record(present ? "trello.label.add" : "trello.label.remove", id, `${present ? "add" : "remove"} label "${label.name}" on card ${card.shortLink}`, {
      card: card.shortLink,
    });
  }

  // ---- beads writes ----------------------------------------------------------------
  bead(beadId) {
    const b = this.state.beads.find((x) => x.id === beadId);
    if (!b) {
      const repo = repoForBeadId(beadId, this.config.prefixes);
      throw new Error(`bead ${beadId} not found ${repo ? `in ${repo} (${this.config.repos[repo]})` : "in any configured beads repo (unknown prefix)"}`);
    }
    return b;
  }

  async link(id, shortLink, beadId, { force = false } = {}) {
    const card = this.card(shortLink);
    const b = this.bead(beadId);
    const ref = this.ref(shortLink);
    if (b.external_ref === ref) {
      this.skip(id, `${b.id} already linked to card ${shortLink}`);
    } else if (b.external_ref && !force) {
      return this.skip(id, `${b.id} already has external_ref "${b.external_ref}"; pass --force to replace it`);
    } else {
      if (this.apply) this.beads.setExternalRef(b.repo, b.id, ref);
      const was = b.external_ref;
      b.external_ref = ref;
      this.record("bead.link", id, `set ${b.id} external_ref = ${ref}${was ? ` (was ${was})` : ""}`, { card: shortLink, bead: b.id, repo: b.repo });
    }
    await this.syncCardBlock(`${id}#block`, card);
    await this.ensureLabel(`${id}#label`, card, true);
  }

  async unlink(id, shortLink, beadId) {
    const card = this.card(shortLink);
    const bs = this.linkedTo(shortLink).filter((b) => !beadId || b.id === beadId);
    if (!bs.length) this.skip(id, `no bead${beadId ? ` ${beadId}` : ""} is linked to card ${shortLink}`);
    for (const b of bs) {
      if (this.apply) this.beads.setExternalRef(b.repo, b.id, "");
      b.external_ref = "";
      this.record("bead.unlink", id, `clear external_ref on ${b.id}`, { card: shortLink, bead: b.id, repo: b.repo });
    }
    await this.syncCardBlock(`${id}#block`, card);
    if (!this.linkedTo(shortLink).length) await this.ensureLabel(`${id}#label`, card, false);
  }

  async create(id, p) {
    const card = this.card(p.card.shortLink);
    const already = this.linkedTo(card.shortLink);
    if (already.length) return this.skip(id, `card ${card.shortLink} is already linked to ${already.map((b) => b.id).join(", ")}`);
    // Step 1: create the bead (open). Recorded as soon as bd returns an id, so a later
    // failure can never hide a bead that already exists.
    let newId = `(new ${p.repo} bead)`;
    if (this.apply) newId = this.beads.create(p.repo, { ...p, status: "open" });
    const bead = {
      id: newId,
      repo: p.repo,
      title: p.title,
      description: p.description ?? "",
      status: "open",
      priority: p.priority,
      issue_type: p.type,
      labels: p.labels,
      external_ref: p.externalRef,
    };
    this.state.beads.push(bead);
    this.record("bead.create", id, `create ${p.type} P${p.priority} "${p.title}" in ${p.repo} (labels ${p.labels.join(",")}) linked ${p.externalRef}`, {
      card: card.shortLink,
      bead: newId,
      repo: p.repo,
    });
    // Step 2: the role's status (deferred for ideas, blocked for Blocked).
    if (p.status && p.status !== "open") {
      try {
        if (this.apply) this.beads.setStatus(p.repo, newId, p.status);
        bead.status = p.status;
        this.record("bead.status", id, `set ${newId} status open -> ${p.status}`, { card: card.shortLink, bead: newId, repo: p.repo });
      } catch (e) {
        return this.fail(
          id,
          `created ${newId} but status not set to ${p.status} (${e.message}); card ${card.shortLink} left untouched. Set the status by hand: bd update ${newId} --status ${p.status}`,
          { card: card.shortLink, bead: newId, repo: p.repo },
        );
      }
    }
    await this.syncCardBlock(`${id}#block`, card);
    await this.ensureLabel(`${id}#label`, card, true);
  }

  async status(id, p) {
    const card = this.card(p.card.shortLink);
    for (const ref of p.beads) {
      const b = this.bead(ref.id);
      if (b.status === p.to) {
        this.skip(id, `${b.id} already ${p.to}`);
        continue;
      }
      if (this.apply) this.beads.setStatus(b.repo, b.id, p.to);
      const was = b.status;
      b.status = p.to;
      if (p.to === "closed") b.close_reason = TRELLO_CLOSE_REASON;
      this.record("bead.status", id, `set ${b.id} status ${was} -> ${p.to}`, { card: card.shortLink, bead: b.id, repo: b.repo });
    }
    await this.syncCardBlock(`${id}#block`, card);
  }

  async run(item) {
    switch (item.kind) {
      case "move":
        return this.moveCard(item.id, this.card(item.card.shortLink), item.toListId, item.to);
      case "block":
        return this.syncCardBlock(item.id, this.card(item.card.shortLink));
      case "label":
        return this.ensureLabel(item.id, this.card(item.card.shortLink), true, item.label);
      case "link":
        return this.link(item.id, item.card.shortLink, item.bead.id);
      case "create":
        return this.create(item.id, item);
      case "status":
        return this.status(item.id, item);
      default:
        throw new Error(`unknown action kind ${item.kind}`);
    }
  }
}

/**
 * Resolve `--approve` tokens against a saved plan. `all-updates` expands to every
 * beads->Trello update id (move/block/label) in the saved plan; links, creates and status
 * changes must be named one by one. Throws on an id the saved plan does not contain.
 */
export function resolveApprovals(savedPlan, approve) {
  const tokens = (Array.isArray(approve) ? approve : [approve])
    .flatMap((a) => String(a ?? "").split(","))
    .map((s) => s.trim())
    .filter(Boolean);
  if (!tokens.length) throw new Error("--approve is required (proposal ids, comma-separated, and/or all-updates)");
  const updates = savedPlan.updates ?? [];
  const proposals = savedPlan.proposals ?? [];
  const known = new Set([...updates.map((u) => u.id), ...proposals.map((p) => p.id)]);
  const ids = new Set();
  const unknown = [];
  for (const t of tokens) {
    // Filter by id shape too: a hand-edited plan file must not smuggle a create into updates.
    if (t === "all-updates") updates.filter((u) => isUpdateId(u.id)).forEach((u) => ids.add(u.id));
    else if (known.has(t)) ids.add(t);
    else unknown.push(t);
  }
  if (unknown.length) throw new Error(`not in the plan file: ${unknown.join(", ")} (re-run plan --json and approve ids from it)`);
  return [...ids].sort((a, b) => ORDER.indexOf(kindOf(a)) - ORDER.indexOf(kindOf(b)) || a.localeCompare(b));
}

/**
 * The part of a plan item a person approved. When it differs between the saved plan and
 * the fresh one, the approval no longer covers what would be written.
 */
export function substance(item) {
  switch (item.kind) {
    case "create":
      return JSON.stringify([item.repo, item.type, item.status, item.priority, item.title, [...(item.labels ?? [])].sort(), item.description]);
    case "link":
      return JSON.stringify([item.bead?.id, item.bead?.status]);
    case "status":
      return JSON.stringify([item.to, (item.beads ?? []).map((b) => b.id).sort()]);
    case "move":
      return JSON.stringify([item.to]);
    default:
      return ""; // block/label: always the current beads state, which all-updates approves
  }
}

/**
 * Apply approved ids. The plan is rebuilt from live state first; an approved id missing
 * from the fresh plan was already applied (or the state moved on) and is skipped, and one
 * whose substance changed since the saved plan is skipped too. A failing item is recorded
 * as `failed` and the rest still run.
 */
export async function applyApproved({ savedPlan, approve, state, trello, beads, config, apply, log }) {
  const ids = resolveApprovals(savedPlan, approve);
  const saved = new Map([...(savedPlan.updates ?? []), ...(savedPlan.proposals ?? [])].map((x) => [x.id, x]));
  const fresh = buildPlan({ board: state.board, beads: state.beads, config });
  const byId = new Map([...fresh.updates, ...fresh.proposals].map((x) => [x.id, x]));
  const ex = new Executor({ state, trello, beads, config, apply, log });
  const linkedCards = new Set();
  const failedCards = new Set();
  for (const id of ids) {
    const item = byId.get(id);
    if (!item) {
      ex.skip(id, "no longer in the fresh plan (already applied, or the board/beads changed)");
      continue;
    }
    if (substance(item) !== substance(saved.get(id) ?? item)) {
      ex.skip(id, "changed since the plan was saved; re-run plan --json and approve again");
      continue;
    }
    if (failedCards.has(item.card.shortLink)) {
      ex.skip(id, `an earlier action on card ${item.card.shortLink} failed; skipped`);
      continue;
    }
    // Two approved link/create ids for one card: the first wins unless both are links.
    if (item.kind === "create" && linkedCards.has(item.card.shortLink)) {
      ex.skip(id, `card ${item.card.shortLink} was just linked by another approved id`);
      continue;
    }
    const before = ex.failed.length;
    try {
      await ex.run(item);
    } catch (e) {
      ex.fail(id, e.message, { card: item.card.shortLink });
    }
    if (ex.failed.length > before) failedCards.add(item.card.shortLink);
    if (item.kind === "link" || item.kind === "create") linkedCards.add(item.card.shortLink);
  }
  return { results: ex.results, fresh, failed: ex.failed, approvedUpdates: ids.filter(isUpdateId) };
}
