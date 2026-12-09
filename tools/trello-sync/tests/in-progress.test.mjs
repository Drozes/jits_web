// The In Progress list (role in_progress) and the plain-language summaries in the plan.

import assert from "node:assert/strict";
import { test } from "node:test";

import { LEGACY_STARTS, renderBlock, START, upsertBlock } from "../lib/block.mjs";
import { aggregateStatus, buildPlan, summaryFor } from "../lib/plan.mjs";
import { formatPlan } from "../lib/report.mjs";
import { allBeads, cardByName, linkedScenario, listByName, testConfig } from "./helpers.mjs";

const byId = (plan, id) => [...plan.updates, ...plan.proposals].find((x) => x.id === id);
const plan = (board, db, config = testConfig()) => buildPlan({ board, beads: allBeads(db), config });
const bead = (db, id) => [...db.jits_web, ...db.jr_be].find((b) => b.id === id);

/** Mark a card as placed by the tool in `list` (verified action), latest move `latest` by `by`. */
function place(board, db, card, list, { latest = "actTOOL", by = "memTOOL", personMoved = false, from = null } = {}) {
  const bs = allBeads(db).filter((b) => b.external_ref === `trello:${card.shortLink}`);
  const placedIn = personMoved ? { personMoved: true, from } : { list, actionId: "actTOOL" };
  card.desc = upsertBlock("Thomas's note.", renderBlock(bs, { placedIn, summary: summaryFor(bs, allBeads(db), testConfig()) }));
  card.latestListMoveId = latest;
  card.latestListMoveMember = by;
  board.toolMemberId = "memTOOL";
}

test("aggregate: any in progress and none blocked -> in_progress, even next to closed siblings", () => {
  assert.equal(aggregateStatus([{ status: "in_progress" }, { status: "closed" }, { status: "open" }]), "in_progress");
  assert.equal(aggregateStatus([{ status: "hooked" }, { status: "deferred" }]), "in_progress");
  assert.equal(aggregateStatus([{ status: "in_progress" }, { status: "blocked" }]), "blocked");
});

test("beads -> In Progress: a Current Sprint card whose bead started moves to In Progress", () => {
  const { board, db } = linkedScenario();
  const card = cardByName(board, "Android version");
  bead(db, "jits-mafl.4").status = "in_progress";
  const p = plan(board, db);
  const move = byId(p, `move:${card.shortLink}`);
  assert.equal(move.to, "In Progress");
  assert.equal(move.beadStatus, "in_progress");
  assert.ok(!p.proposals.some((x) => x.id.startsWith(`status:${card.shortLink}`)));
});

test("no In Progress list on the board: in-progress work stays in Current Sprint (in sync)", () => {
  const { board, db } = linkedScenario();
  board.lists = board.lists.filter((l) => l.name !== "In Progress");
  const card = cardByName(board, "Android version");
  bead(db, "jits-mafl.4").status = "in_progress";
  const p = plan(board, db);
  assert.equal(byId(p, `move:${card.shortLink}`), undefined);
  assert.ok(!p.drift.some((d) => d.card.shortLink === card.shortLink));
  assert.ok(p.warnings.some((w) => w.kind === "missing-list" && w.list === "In Progress"));
});

test("Critical Bug Fixes and Marketing cards keep their list when their bead starts", () => {
  const { board, db } = linkedScenario();
  bead(db, "jits-nvw3").status = "in_progress"; // Registration, Critical Bug Fixes
  bead(db, "jr_be-dd4").status = "in_progress"; // Automation pathways, Marketing
  const p = plan(board, db);
  for (const prefix of ["Registration", "Automation pathways"]) {
    const sl = cardByName(board, prefix).shortLink;
    assert.equal(byId(p, `move:${sl}`), undefined, prefix);
    assert.ok(!p.drift.some((d) => d.card.shortLink === sl), prefix);
  }
});

test("a person moves a linked card into In Progress while beads are open: status:<card>:in_progress proposal", () => {
  const { board, db } = linkedScenario();
  const card = cardByName(board, "Android version");
  card.idList = listByName(board, "In Progress").id;
  let p = plan(board, db);
  let prop = byId(p, `status:${card.shortLink}:in_progress`);
  assert.deepEqual(prop.beads.map((b) => b.id), ["jits-mafl.4"]);
  assert.equal(prop.recommended, false, "no placement line: cannot tell who moved it");
  assert.equal(byId(p, `move:${card.shortLink}`), undefined, "the card is never moved back");
  // With evidence (the tool had placed it in Current Sprint; a person moved it since).
  place(board, db, card, "Current Sprint", { latest: "actHUMAN", by: "memHUMAN" });
  p = plan(board, db);
  prop = byId(p, `status:${card.shortLink}:in_progress`);
  assert.equal(prop.recommended, true);
});

test("a person pulls a deferred idea into In Progress: in_progress proposal for the deferred bead", () => {
  const { board, db } = linkedScenario();
  const card = cardByName(board, "ELO RATED Seasons"); // jits-02vo.9 deferred
  card.idList = listByName(board, "In Progress").id;
  const prop = byId(plan(board, db), `status:${card.shortLink}:in_progress`);
  assert.deepEqual(prop.beads.map((b) => b.id), ["jits-02vo.9"]);
});

test("bead reopened (in_progress -> open) on a card the tool put in In Progress: back to Current Sprint", () => {
  const { board, db } = linkedScenario();
  const card = cardByName(board, "Android version");
  card.idList = listByName(board, "In Progress").id;
  place(board, db, card, "In Progress");
  const p = plan(board, db); // jits-mafl.4 is open
  assert.equal(byId(p, `move:${card.shortLink}`).to, "Current Sprint");
  assert.equal(byId(p, `status:${card.shortLink}:in_progress`), undefined, "never proposes undoing the reopen");
});

test("a card the tool put in Done whose bead is reopened as in progress moves to In Progress", () => {
  const { board, db } = linkedScenario();
  const card = cardByName(board, "Android version");
  card.idList = listByName(board, "Done").id;
  bead(db, "jits-mafl.4").status = "in_progress";
  place(board, db, card, "Done");
  assert.equal(byId(plan(board, db), `move:${card.shortLink}`).to, "In Progress");
});

test("person wins: a card a person took out of In Progress stays put while the work goes on", () => {
  const { board, db } = linkedScenario();
  const card = cardByName(board, "Android version"); // in Current Sprint now
  bead(db, "jits-mafl.4").status = "in_progress";
  place(board, db, card, "In Progress", { latest: "actHUMAN", by: "memHUMAN" });
  let p = plan(board, db);
  assert.equal(byId(p, `move:${card.shortLink}`), undefined);
  assert.ok(!p.proposals.some((x) => x.id.startsWith(`status:${card.shortLink}`)), "no bead change proposed either");
  const d = p.drift.find((x) => x.card.shortLink === card.shortLink);
  assert.equal(d.resolution, "kept");
  assert.match(d.note, /moved out of "In Progress" by a person/);
  assert.match(formatPlan(p), /person wins/);
  // The refreshed section remembers which list the person took it out of, so the next plan
  // still leaves it alone.
  const block = byId(p, `block:${card.shortLink}`).block;
  assert.match(block, /Placed by sync: none \(a person moved this card out of "In Progress"\)/);
  card.desc = upsertBlock("Thomas's note.", block);
  p = plan(board, db);
  assert.equal(byId(p, `move:${card.shortLink}`), undefined);
  assert.equal(byId(p, `block:${card.shortLink}`), undefined, "stable");
  assert.equal(p.drift.find((x) => x.card.shortLink === card.shortLink).resolution, "kept");
});

test("a card a person took out of another list (not In Progress) still follows started work", () => {
  const { board, db } = linkedScenario();
  const card = cardByName(board, "Android version");
  bead(db, "jits-mafl.4").status = "in_progress";
  place(board, db, card, "Blocked", { latest: "actHUMAN", by: "memHUMAN" });
  assert.equal(byId(plan(board, db), `move:${card.shortLink}`).to, "In Progress");
});

test("blocked still wins over a person's In Progress", () => {
  const { board, db } = linkedScenario();
  const card = cardByName(board, "Android version");
  card.idList = listByName(board, "In Progress").id;
  bead(db, "jits-mafl.4").status = "blocked";
  assert.equal(byId(plan(board, db), `move:${card.shortLink}`).to, "Blocked");
});

// ---- summaries in the plan ------------------------------------------------------------

/** The Home feed shape: closed children of a jits_web epic and a jr_be epic on one card. */
function homeFeed() {
  const { board, db } = linkedScenario();
  const card = cardByName(board, "User profiles"); // jits-a4fw closed, Current Sprint
  bead(db, "jits-a4fw").external_ref = "";
  db.jits_web.push(
    { id: "jits-kpyo", title: "Home feed epic", status: "open", issue_type: "epic", priority: 1, description: "Owner decisions 2026-12-09 (Mattie). D1 Home." },
    ...[1, 2].map((n) => ({ id: `jits-kpyo.${n}`, parent: "jits-kpyo", title: `W${n}`, status: "closed", priority: 1, description: "", external_ref: `trello:${card.shortLink}` })),
  );
  db.jr_be.push(
    { id: "jr_be-2n8", title: "Backend epic", status: "open", issue_type: "epic", priority: 1, description: "## What it is\nBackend side." },
    ...[1, 2, 4].map((n) => ({ id: `jr_be-2n8.${n}`, parent: "jr_be-2n8", title: `B${n}`, status: "closed", priority: 1, description: "", external_ref: `trello:${card.shortLink}` })),
  );
  card.idList = listByName(board, "Done").id;
  return { board, db, card };
}

test("summary-missing: the anchor (jits_web parent) lacks both sections -> info; no fallback text on the card", () => {
  const { board, db, card } = homeFeed();
  const p = plan(board, db);
  const info = p.info.find((i) => i.card.shortLink === card.shortLink);
  assert.equal(info.kind, "summary-missing");
  assert.equal(info.anchor, "jits-kpyo");
  assert.deepEqual(info.missing, ["what", "how"]);
  assert.match(info.message, /trello-sync summary jits-kpyo --what "\.\.\." --how "\.\.\."/);
  assert.equal(p.counts.info, p.info.length);
  assert.ok(!p.warnings.some((w) => w.kind === "summary-missing"), "info, not a warning");
  const block = byId(p, `block:${card.shortLink}`).block;
  assert.doesNotMatch(block, /What it is|How it works|Owner decisions/, "engineering text never reaches the card as a summary");
  assert.match(block, /Engineering: Done: `jits-kpyo\.1`, `jits-kpyo\.2`, `jr_be-2n8\.1`, `jr_be-2n8\.2`, `jr_be-2n8\.4`$/m, "no 'summary from' while there is no summary text");
  assert.match(formatPlan(p), /\(e\) Card summaries to write in beads/);
});

test("writing the anchor's sections produces a block refresh with What and How, and clears the info", () => {
  const { board, db, card } = homeFeed();
  const before = byId(plan(board, db), `block:${card.shortLink}`).block;
  card.desc = upsertBlock("", before); // as if applied
  assert.equal(byId(plan(board, db), `block:${card.shortLink}`), undefined, "in sync after apply");
  bead(db, "jits-kpyo").description += "\n\n## What it is\nEvery winner's reel shows on Home.\n\n## How it works\nOpen Home, swipe the Highlights row.";
  const p = plan(board, db);
  const u = byId(p, `block:${card.shortLink}`);
  assert.ok(u, "changing the summary text is a block: update");
  assert.equal(u.replaces, true);
  assert.ok(u.block.startsWith(`---\n${START}\n**What it is:** Every winner's reel shows on Home.\n\n**How it works:** Open Home, swipe the Highlights row.\n`), u.block);
  assert.ok(!p.info.some((i) => i.card.shortLink === card.shortLink));
});

test("an open card never misses How it works; a closed one does", () => {
  const { board, db } = linkedScenario();
  const p = plan(board, db);
  const android = p.info.find((i) => i.card.name.startsWith("Android version"));
  assert.deepEqual(android.missing, ["what"]);
  const done = p.info.find((i) => i.card.name.startsWith("User profiles")); // jits-a4fw closed
  assert.deepEqual(done.missing, ["what", "how"]);
});

test("an old-format section on the board is upgraded by a block: refresh, keeping user text and placement", () => {
  const { board, db } = linkedScenario();
  const card = cardByName(board, "Android version");
  card.desc = [
    "Thomas: needs Play Store listing too.",
    "",
    "---",
    LEGACY_STARTS[0],
    "- `jits-mafl.4` · Open · P1 · Android QA, testing and tuning",
    "Placed by sync: Current Sprint (move actTOOL)",
    "_Synced from beads by trello-sync. Edits in this section are overwritten._",
  ].join("\n");
  card.latestListMoveId = "actTOOL";
  card.latestListMoveMember = "memTOOL";
  board.toolMemberId = "memTOOL";
  const u = byId(plan(board, db), `block:${card.shortLink}`);
  assert.equal(u.replaces, true);
  assert.ok(u.block.startsWith(`---\n${START}\nEngineering: Open: \`jits-mafl.4\``), u.block);
  assert.match(u.block, /Placed by sync: Current Sprint \(move actTOOL\)/, "the old placement claim carries over");
  assert.ok(!u.block.includes(LEGACY_STARTS[0]));
});

test("desc limit: a summary that would push the description past 16384 is a warning, not an update", () => {
  const { board, db } = linkedScenario();
  const card = cardByName(board, "Android version");
  card.desc = "x".repeat(16300);
  bead(db, "jits-mafl.4").description = `## What it is\n${"y ".repeat(200)}`;
  const p = plan(board, db);
  assert.equal(byId(p, `block:${card.shortLink}`), undefined);
  assert.ok(p.warnings.some((w) => w.kind === "desc-too-long" && w.card === card.shortLink));
});

test("B1: the token owner (same member as the tool) drags a card out of In Progress: it stays put", () => {
  const { board, db } = linkedScenario();
  const card = cardByName(board, "Android version"); // Current Sprint
  bead(db, "jits-mafl.4").status = "in_progress";
  // Placed in In Progress by the tool (actTOOL); Mattie, whose token the tool uses, moved it.
  place(board, db, card, "In Progress", { latest: "actMATTIE", by: "memTOOL" });
  let p = plan(board, db);
  assert.equal(byId(p, `move:${card.shortLink}`), undefined, "never dragged back");
  assert.ok(!p.proposals.some((x) => x.id.startsWith(`status:${card.shortLink}`)));
  const d = p.drift.find((x) => x.card.shortLink === card.shortLink);
  assert.equal(d.resolution, "kept");
  assert.match(d.note, /cannot confirm it moved it/);
  assert.doesNotMatch(d.note, /moving back/);
  // The placement line is kept (unknown), so every later plan decides the same way.
  assert.equal(byId(p, `block:${card.shortLink}`), undefined);
  p = plan(board, db);
  assert.equal(byId(p, `move:${card.shortLink}`), undefined);
});

test("B1: closed and blocked still pull a card back; the note claims a person only on evidence", () => {
  const { board, db } = linkedScenario();
  const card = cardByName(board, "Android version"); // Current Sprint
  bead(db, "jits-mafl.4").status = "closed";
  place(board, db, card, "Done", { latest: "actMATTIE", by: "memTOOL" });
  let d = plan(board, db).drift.find((x) => x.card.shortLink === card.shortLink);
  assert.equal(d.resolution, "update");
  assert.equal(d.note, 'card moved out of "Done"; beads still closed; moving back');
  place(board, db, card, "Done", { latest: "actHUMAN", by: "memHUMAN" });
  d = plan(board, db).drift.find((x) => x.card.shortLink === card.shortLink);
  assert.equal(d.note, 'card moved out of "Done" by a person; beads still closed; moving back');
});

test("round 3: an unreadable latest move keeps a Current Sprint card out of In Progress (no move, no proposal)", () => {
  const { board, db } = linkedScenario();
  const card = cardByName(board, "Android version"); // Current Sprint, no placement line
  bead(db, "jits-mafl.4").status = "in_progress";
  card.latestListMoveId = null;
  card.latestListMoveError = true;
  const p = plan(board, db);
  assert.equal(byId(p, `move:${card.shortLink}`), undefined);
  assert.ok(!p.proposals.some((x) => x.id.startsWith(`status:${card.shortLink}`)));
  const d = p.drift.find((x) => x.card.shortLink === card.shortLink);
  assert.equal(d.resolution, "kept");
  assert.match(d.note, /could not read the card's latest list move/);
  assert.ok(p.warnings.some((w) => w.kind === "move-read-failed" && w.card === card.shortLink));
  // Closed still wins over an unreadable move (unchanged).
  bead(db, "jits-mafl.4").status = "closed";
  assert.equal(byId(plan(board, db), `move:${card.shortLink}`).to, "Done");
});
