import assert from "node:assert/strict";
import { test } from "node:test";

import { aggregateStatus, buildPlan, normalizeStatus, summaryFor } from "../lib/plan.mjs";
import { formatPlan } from "../lib/report.mjs";
import { renderBlock, upsertBlock } from "../lib/block.mjs";
import { addLabel, allBeads, cardByName, linkedScenario, loadBeads, loadBoard, testConfig } from "./helpers.mjs";

const plan0 = () => buildPlan({ board: loadBoard(), beads: allBeads(), config: testConfig() });
const planLinked = () => {
  const { board, db } = linkedScenario();
  return { plan: buildPlan({ board, beads: allBeads(db), config: testConfig() }), board, db };
};
const byId = (plan, id) => [...plan.updates, ...plan.proposals].find((x) => x.id === id);
const summary = (plan, prefix) => plan.cards.find((c) => c.card.name.startsWith(prefix));

test("today's board: missing lists and labels are reported, not fatal", () => {
  const plan = plan0();
  assert.equal(plan.counts.cards, 21);
  const kinds = plan.warnings.map((w) => w.kind);
  assert.ok(kinds.includes("missing-list"));
  assert.ok(plan.warnings.some((w) => w.kind === "missing-list" && w.list === "Done"));
  assert.ok(plan.warnings.some((w) => w.kind === "missing-list" && w.list === "Blocked"));
  const labels = plan.warnings.find((w) => w.kind === "missing-label");
  assert.deepEqual(labels.labels, ["Mobile", "Web", "Backend", "Marketing", "Launch blocker", "Needs decision", "Bug", "Linked to beads"]);
  assert.equal(plan.updates.length, 0, "no linked pairs yet, so nothing is pushed to Trello");
});

test("unlinked cards get LINK / CREATE / IGNORE recommendations", () => {
  const plan = plan0();
  const android = summary(plan, "Android version");
  assert.equal(android.recommendation, "LINK");
  assert.match(android.recommendedId, /^link:.*:jits-mafl\.4$/);
  assert.equal(summary(plan, "Mattie Spoons").recommendation, "IGNORE");
  assert.equal(summary(plan, "Bluetooth").recommendation, "CREATE");
  assert.equal(summary(plan, "Erase dummy data").recommendation, "LINK");
  // Each card gets at most 3 link candidates plus one create option.
  for (const c of plan.cards) assert.ok(c.proposalIds.filter((id) => id.startsWith("link:")).length <= 3);
});

test("create proposals follow the list role", () => {
  const plan = plan0();
  const get = (prefix) => byId(plan, `create:${cardByName(loadBoard(), prefix).shortLink}`);
  const sprint = get("Android version");
  assert.deepEqual([sprint.type, sprint.status, sprint.priority], ["task", "open", 1]);
  const bug = get("Registration");
  assert.deepEqual([bug.type, bug.status], ["bug", "open"]);
  const idea = get("Bluetooth");
  assert.deepEqual([idea.type, idea.status, idea.priority], ["feature", "deferred", 3]);
  assert.ok(idea.labels.includes("idea"));
  const mkt = get("Website updates");
  assert.deepEqual([mkt.type, mkt.status], ["task", "open"]);
  assert.ok(mkt.labels.includes("marketing"));
  assert.equal(mkt.externalRef, `trello:${cardByName(loadBoard(), "Website updates").shortLink}`);
  assert.match(mkt.description, /From Trello card: https:\/\/trello\.com\/c\//);
  assert.equal(get("Automation pathways").repo, "jr_be", "repo hint keyword routes to the backend");
});

test("card labels route the repo and add bead labels", () => {
  const board = loadBoard();
  const backend = addLabel(board, "Backend");
  const card = cardByName(board, "Bluetooth");
  card.labels = [{ id: backend.id, name: "Backend" }];
  card.idLabels = [backend.id];
  const plan = buildPlan({ board, beads: allBeads(), config: testConfig() });
  const c = byId(plan, `create:${card.shortLink}`);
  assert.equal(c.repo, "jr_be");
  assert.equal(c.repoReason, 'card label "Backend"');
  assert.ok(c.labels.includes("backend"));
});

test("cards in Done and Blocked roles: done gets no create; blocked creates a blocked bead", () => {
  const { plan } = planLinked();
  assert.equal(plan.warnings.filter((w) => w.kind === "missing-list").length, 0);
  assert.equal(plan.warnings.filter((w) => w.kind === "missing-label").length, 0);
  const board = loadBoard();
  const done = { id: "d".repeat(24), name: "Done", closed: false };
  const blocked = { id: "b".repeat(24), name: "Blocked", closed: false };
  board.lists.push(done, blocked);
  cardByName(board, "Website updates").idList = done.id;
  cardByName(board, "Talking head").idList = blocked.id;
  const p = buildPlan({ board, beads: allBeads(), config: testConfig() });
  assert.equal(byId(p, `create:${cardByName(board, "Website updates").shortLink}`), undefined);
  assert.equal(summary(p, "Website updates").recommendation, "IGNORE");
  assert.equal(byId(p, `create:${cardByName(board, "Talking head").shortLink}`).status, "blocked");
});

test("linked pairs: beads -> Trello updates (move, block, label)", () => {
  const { plan, board } = planLinked();
  const sl = (p) => cardByName(board, p).shortLink;
  // Closed bead on a Current Sprint card: move to Done.
  const move = byId(plan, `move:${sl("User profiles")}`);
  assert.deepEqual([move.from, move.to], ["Current Sprint", "Done"]);
  // In-progress bead on an Ideas card: a person put it there, so no move (see N4 test).
  assert.equal(byId(plan, `move:${sl("Gi version")}`), undefined);
  // In-sync pairs get no move.
  for (const p of ["Android version", "Registration", "ELO RATED Seasons", "Automation pathways"]) {
    assert.equal(byId(plan, `move:${sl(p)}`), undefined, p);
  }
  // Every linked card gets its synced section and label.
  const block = byId(plan, `block:${sl("User profiles")}`);
  assert.match(block.block, /Engineering: Done: `jits-a4fw`/);
  assert.doesNotMatch(block.block, /Shipped:/, "close reasons (commit-speak) are no longer on the card");
  assert.ok(byId(plan, `label:${sl("Android version")}`));
  assert.equal(plan.counts.linkedCards, 9);
});

test("drift: Trello-led moves become proposals; beads are never changed silently", () => {
  const { plan, board } = planLinked();
  const sl = (p) => cardByName(board, p).shortLink;
  const close = byId(plan, `status:${sl("Erase dummy data")}:closed`);
  assert.equal(close.kind, "status");
  assert.deepEqual(close.beads.map((b) => b.id), ["jr_be-p9x"]);
  assert.equal(byId(plan, `move:${sl("Erase dummy data")}`), undefined, "no move back out of Done");
  assert.ok(byId(plan, `status:${sl("Statistics page")}:blocked`));
  assert.ok(byId(plan, `status:${sl("Merit based")}:open`), "idea pulled into the sprint proposes undeferring");
  const resolutions = Object.fromEntries(plan.drift.map((d) => [d.card.name.slice(0, 12), d.resolution]));
  assert.equal(resolutions["Erase dummy "], "proposal");
  assert.equal(resolutions["User profile"], "update");
});

test("N4/S1: a linked card in Ideas with an active bead proposes deferring the bead; the card is not moved", () => {
  const { plan, board } = planLinked();
  const sl = cardByName(board, "Gi version").shortLink;
  const p = byId(plan, `status:${sl}:deferred`);
  assert.ok(p, "status:<card>:deferred proposal");
  assert.deepEqual(p.beads.map((b) => b.id), ["jits-k3m1"]);
  assert.equal(byId(plan, `move:${sl}`), undefined);
  assert.ok(!plan.updates.some((u) => u.kind === "move" && u.card.shortLink === sl));
});

test("S1: an open bead on a Marketing card is in sync; a deferred bead on a Marketing card proposes open", () => {
  const { board, db } = linkedScenario();
  const sl = cardByName(board, "Automation pathways").shortLink;
  let plan = buildPlan({ board, beads: allBeads(db), config: testConfig() });
  assert.ok(!plan.drift.some((d) => d.card.shortLink === sl));
  db.jr_be.find((b) => b.id === "jr_be-dd4").status = "deferred";
  plan = buildPlan({ board, beads: allBeads(db), config: testConfig() });
  assert.ok(byId(plan, `status:${sl}:open`));
  assert.equal(byId(plan, `move:${sl}`), undefined);
});

test("S6: hooked maps to in_progress, pinned to open; an unknown status warns and never moves", () => {
  assert.equal(normalizeStatus("hooked"), "in_progress");
  assert.equal(normalizeStatus("pinned"), "open");
  assert.equal(normalizeStatus("weird"), null);
  assert.equal(aggregateStatus([{ status: "hooked" }]), "in_progress");
  assert.equal(aggregateStatus([{ status: "pinned" }, { status: "closed" }]), "open");
  assert.equal(aggregateStatus([{ status: "weird" }]), null);
  const { board, db } = linkedScenario();
  db.jits_web.find((b) => b.id === "jits-mafl.4").status = "hooked"; // Android version, Current Sprint
  db.jits_web.find((b) => b.id === "jits-k3m1").status = "weird"; // Gi version, Ideas
  const plan = buildPlan({ board, beads: allBeads(db), config: testConfig() });
  const android = cardByName(board, "Android version").shortLink;
  const gi = cardByName(board, "Gi version").shortLink;
  assert.equal(byId(plan, `move:${android}`).to, "In Progress", "hooked counts as in progress: the card follows the work");
  assert.ok(!plan.proposals.some((x) => x.id.startsWith(`status:${android}`)));
  assert.ok(plan.warnings.some((w) => w.kind === "unknown-status" && w.card === gi));
  assert.ok(![...plan.updates, ...plan.proposals].some((x) => x.id.startsWith(`move:${gi}`) || x.id.startsWith(`status:${gi}`)));
});

test("S7: closed beads are never the recommended link for a card outside Done and carry a note", () => {
  const plan = plan0();
  const board = loadBoard();
  const sl = cardByName(board, "User profiles").shortLink;
  const s = summary(plan, "User profiles");
  assert.notEqual(s.recommendedId, `link:${sl}:jits-a4fw`, "jits-a4fw is closed");
  const p = byId(plan, `link:${sl}:jits-a4fw`);
  assert.ok(p, "still offered as an option");
  assert.equal(p.recommended, false);
  assert.equal(p.note, "closed: linking will move the card to Done");
  for (const x of plan.proposals.filter((y) => y.kind === "link" && y.bead.status === "closed")) {
    assert.ok(!x.recommended, x.id);
  }
  assert.match(formatPlan(plan), /closed: linking will move the card to Done/);
  // Ranking: an open bead with a slightly lower score outranks a closed one.
  const links = plan.proposals.filter((x) => x.kind === "link" && x.card.shortLink === sl);
  const firstOpen = links.findIndex((x) => x.bead.status !== "closed");
  const closedIdx = links.findIndex((x) => x.bead.id === "jits-a4fw");
  if (firstOpen !== -1 && links[firstOpen].score >= links[closedIdx].score * 0.8) assert.ok(firstOpen < closedIdx);
});

test("S7: a card in Done may be recommended a closed bead", () => {
  const board = loadBoard();
  const done = { id: "d".repeat(24), name: "Done", closed: false };
  board.lists.push(done);
  const card = cardByName(board, "User profiles");
  card.idList = done.id;
  const plan = buildPlan({ board, beads: allBeads(), config: testConfig() });
  assert.equal(summary(plan, "User profiles").recommendedId, `link:${card.shortLink}:jits-a4fw`);
  assert.equal(byId(plan, `link:${card.shortLink}:jits-a4fw`).note, undefined);
});

test("S4: a synced section that would push a description past 16384 chars is a warning, not an update", () => {
  const { board, db } = linkedScenario();
  const card = cardByName(board, "Android version");
  card.desc = "x".repeat(16300);
  const plan = buildPlan({ board, beads: allBeads(db), config: testConfig() });
  assert.equal(byId(plan, `block:${card.shortLink}`), undefined);
  assert.ok(plan.warnings.some((w) => w.kind === "desc-too-long" && w.card === card.shortLink));
});

test("a card in Blocked whose beads are all closed is moved to Done (no empty proposal)", () => {
  const { board, db } = linkedScenario();
  db.jits_web.find((b) => b.id === "jits-r75.2").status = "closed";
  const plan = buildPlan({ board, beads: allBeads(db), config: testConfig() });
  const sl = cardByName(board, "Statistics page").shortLink;
  assert.equal(byId(plan, `status:${sl}:blocked`), undefined);
  assert.equal(byId(plan, `move:${sl}`).to, "Done");
});

test("drift with no target list is reported, not crashed on", () => {
  const { board, db } = linkedScenario();
  board.lists = board.lists.filter((l) => l.name !== "Done");
  const plan = buildPlan({ board, beads: allBeads(db), config: testConfig() });
  const d = plan.drift.find((x) => x.card.name.startsWith("User profiles"));
  assert.equal(d.resolution, "no-list");
});

test("overlap warnings flag idea/marketing cards that resemble active beads", () => {
  const plan = plan0();
  const o = plan.overlaps.find((x) => x.card.name.startsWith("Automation pathways"));
  assert.ok(o, "marketing automation card overlaps the auto-reels bead");
  assert.equal(o.bead.id, "jr_be-dd4");
  for (const x of plan.overlaps) assert.ok(["idea", "marketing"].includes(x.card.role));
  for (const x of plan.overlaps) assert.ok(["open", "in_progress", "blocked"].includes(x.bead.status));
});

test("orphan links and unmapped lists are warnings", () => {
  const board = loadBoard();
  board.lists.push({ id: "e".repeat(24), name: "Parking lot", closed: false });
  const beads = allBeads();
  beads[0].external_ref = "trello:GoneCard";
  const plan = buildPlan({ board, beads, config: testConfig() });
  assert.ok(plan.warnings.some((w) => w.kind === "orphan-link" && w.card === "GoneCard"));
  assert.ok(plan.warnings.some((w) => w.kind === "unmapped-list" && w.list === "Parking lot"));
});

test("beads with another external_ref (gh-40, match-loop:…) are never link candidates", () => {
  const plan = plan0();
  for (const p of plan.proposals.filter((x) => x.kind === "link")) {
    assert.notEqual(p.bead.id, "jr_be-3lh");
    assert.notEqual(p.bead.id, "jits-2y8i");
  }
});

test("proposal ids are stable across runs", () => {
  const ids = (p) => [...p.updates, ...p.proposals].map((x) => x.id);
  assert.deepEqual(ids(planLinked().plan), ids(planLinked().plan));
  assert.deepEqual(ids(plan0()), ids(plan0()));
});

test("aggregateStatus", () => {
  assert.equal(aggregateStatus([{ status: "closed" }, { status: "closed" }]), "closed");
  assert.equal(aggregateStatus([{ status: "closed" }, { status: "open" }]), "open");
  assert.equal(aggregateStatus([{ status: "in_progress" }, { status: "blocked" }]), "blocked");
  assert.equal(aggregateStatus([{ status: "deferred" }]), "deferred");
});

// ---- placement (re-review SHOULD-FIX) --------------------------------------------------

/**
 * Give a linked card a synced section whose placement line names `list` with the tool's
 * move action "actTOOL". `latest` is the card's current latest list-move action
 * (default: still the tool's, i.e. nobody moved it since).
 */
function placeCard(board, db, cardPrefix, list, { latest = "actTOOL", by = latest === "actTOOL" ? "memTOOL" : "memHUMAN" } = {}) {
  const card = cardByName(board, cardPrefix);
  const bs = allBeads(db).filter((b) => b.external_ref === `trello:${card.shortLink}`);
  const summary = summaryFor(bs, allBeads(db), testConfig());
  card.desc = upsertBlock("Thomas's note.", renderBlock(bs, { placedIn: { list, actionId: "actTOOL" }, summary }));
  card.latestListMoveId = latest;
  card.latestListMoveMember = by;
  board.toolMemberId = "memTOOL";
  return card;
}

test("placement: a card the tool put in Blocked whose bead was unblocked moves back to Current Sprint", () => {
  const { board, db } = linkedScenario(); // Statistics page in Blocked, jits-r75.2 open
  const card = placeCard(board, db, "Statistics page", "Blocked");
  const plan = buildPlan({ board, beads: allBeads(db), config: testConfig() });
  assert.equal(byId(plan, `move:${card.shortLink}`).to, "Current Sprint");
  assert.equal(byId(plan, `status:${card.shortLink}:blocked`), undefined, "no proposal to re-block the bead");
});

test("placement: a card the tool put in Done whose bead was reopened moves back (reopenRole configurable)", () => {
  const { board, db } = linkedScenario(); // Erase dummy data in Done, jr_be-p9x open
  const card = placeCard(board, db, "Erase dummy data", "Done");
  let plan = buildPlan({ board, beads: allBeads(db), config: testConfig() });
  assert.equal(byId(plan, `move:${card.shortLink}`).to, "Current Sprint");
  assert.equal(byId(plan, `status:${card.shortLink}:closed`), undefined, "no proposal to re-close the bead");
  plan = buildPlan({ board, beads: allBeads(db), config: testConfig({ reopenRole: "bug" }) });
  assert.equal(byId(plan, `move:${card.shortLink}`).to, "Critical Bug Fixes");
  db.jr_be.find((b) => b.id === "jr_be-p9x").status = "deferred";
  plan = buildPlan({ board, beads: allBeads(db), config: testConfig() });
  assert.equal(byId(plan, `move:${card.shortLink}`).to, "Ideas", "a deferred bead goes back to Ideas");
});

test("placement: a person moved the card after the tool (marker names another list): recommended status proposal", () => {
  const { board, db } = linkedScenario();
  const card = placeCard(board, db, "Erase dummy data", "Current Sprint", { latest: "actHUMAN" }); // tool placed it in the sprint; a person moved it to Done
  const plan = buildPlan({ board, beads: allBeads(db), config: testConfig() });
  const p = byId(plan, `status:${card.shortLink}:closed`);
  assert.equal(p.recommended, true);
  assert.equal(p.note, undefined);
  assert.equal(byId(plan, `move:${card.shortLink}`), undefined);
});

test("placement: no placement line means uncertain: the status proposal is not recommended and carries a note", () => {
  const { plan, board } = planLinked();
  for (const prefix of ["Erase dummy data", "Statistics page", "Gi version", "Merit based"]) {
    const p = plan.proposals.find((x) => x.kind === "status" && x.card.shortLink === cardByName(board, prefix).shortLink);
    assert.equal(p.recommended, false, prefix);
    assert.match(p.note, /placement uncertain/);
  }
  assert.match(formatPlan(plan), /note: placement uncertain/);
});

test("placement: the block update keeps a placement line that still holds", () => {
  const { board, db } = linkedScenario();
  const card = placeCard(board, db, "Android version", "Current Sprint");
  db.jits_web.find((b) => b.id === "jits-mafl.4").description = "## What it is\nThe app on Android phones.";
  const plan = buildPlan({ board, beads: allBeads(db), config: testConfig() });
  assert.match(byId(plan, `block:${card.shortLink}`).block, /Placed by sync: Current Sprint \(move actTOOL\)/);
});

test("placement: a person moved the card out and back into the placed list (newer move action): a recommended proposal, not a move", () => {
  for (const [prefix, list, to] of [
    ["Erase dummy data", "Done", "closed"], // in Done, jr_be-p9x open
    ["Statistics page", "Blocked", "blocked"], // in Blocked, jits-r75.2 open
  ]) {
    const { board, db } = linkedScenario();
    const card = placeCard(board, db, prefix, list, { latest: "actHUMAN" });
    const plan = buildPlan({ board, beads: allBeads(db), config: testConfig() });
    assert.equal(byId(plan, `move:${card.shortLink}`), undefined, `${list}: no move`);
    const p = byId(plan, `status:${card.shortLink}:${to}`);
    assert.equal(p.recommended, true, `${list}: a person moved it, so the proposal is recommended`);
    assert.equal(p.note, undefined);
    assert.match(byId(plan, `block:${card.shortLink}`).block, /Placed by sync: none \(a person (?:has moved this card since|moved this card out of "[^"]+")\)/, `${list}: stale marker cleared`);
  }
});

test("placement: a card that left the placed list gets a block update that clears the stale marker", () => {
  const { board, db } = linkedScenario();
  const card = placeCard(board, db, "Android version", "Done", { latest: "actHUMAN" }); // marker says Done, a person moved it to Current Sprint
  const plan = buildPlan({ board, beads: allBeads(db), config: testConfig() });
  assert.equal(byId(plan, `move:${card.shortLink}`), undefined);
  const block = byId(plan, `block:${card.shortLink}`);
  assert.ok(block, "a block update is planned");
  assert.doesNotMatch(block.block, /Placed by sync: Done/);
  assert.match(block.block, /Placed by sync: none \(a person (?:has moved this card since|moved this card out of "[^"]+")\)/);
});

test("placement: a marker naming another list whose latest move is the tool's own member (or unknown) is unknown, not a person's move", () => {
  for (const by of ["memTOOL", null]) {
    const { board, db } = linkedScenario();
    // The tool moved Erase dummy data into Done but its marker write failed: the old marker
    // still says Current Sprint and the latest move was made by the token's member.
    const card = placeCard(board, db, "Erase dummy data", "Current Sprint", { latest: "actX", by });
    const before = card.desc;
    const plan = buildPlan({ board, beads: allBeads(db), config: testConfig() });
    assert.equal(byId(plan, `move:${card.shortLink}`), undefined, String(by));
    const p = byId(plan, `status:${card.shortLink}:closed`);
    assert.equal(p.recommended, false, String(by));
    assert.match(p.note, /could not be confirmed/);
    assert.equal(byId(plan, `block:${card.shortLink}`), undefined, "marker kept, never rewritten to person-moved");
    assert.equal(card.desc, before);
  }
});

test("placement: a marker without an action id (or no fetched action) is unknown: no move, unrecommended proposal, marker kept", () => {
  for (const setup of [
    (card, bs, summary) => (card.desc = upsertBlock("", renderBlock(bs, { placedIn: { list: "Done" }, summary }))), // "(move unknown)"
    (card, bs, summary) => (card.desc = upsertBlock("", renderBlock(bs, { placedIn: { list: "Done", actionId: "actTOOL" }, summary }))), // latest never fetched
  ]) {
    const { board, db } = linkedScenario();
    const card = cardByName(board, "Erase dummy data");
    const bs = allBeads(db).filter((b) => b.external_ref === `trello:${card.shortLink}`);
    setup(card, bs, summaryFor(bs, allBeads(db), testConfig()));
    const before = card.desc;
    const plan = buildPlan({ board, beads: allBeads(db), config: testConfig() });
    assert.equal(byId(plan, `move:${card.shortLink}`), undefined);
    const p = byId(plan, `status:${card.shortLink}:closed`);
    assert.equal(p.recommended, false);
    assert.match(p.note, /could not be confirmed/);
    assert.equal(byId(plan, `block:${card.shortLink}`), undefined, "the marker is kept as is");
    assert.equal(card.desc, before);
  }
});

test("N2: moving a card back that a person took out of Done while its beads stay closed is flagged in drift", () => {
  const { board, db } = linkedScenario();
  // User profiles: jits-a4fw closed; the tool had put it in Done, a person dragged it to the sprint.
  const card = placeCard(board, db, "User profiles", "Done", { latest: "actHUMAN" });
  const plan = buildPlan({ board, beads: allBeads(db), config: testConfig() });
  assert.equal(byId(plan, `move:${card.shortLink}`).to, "Done");
  const d = plan.drift.find((x) => x.card.shortLink === card.shortLink);
  assert.equal(d.note, 'card moved out of "Done" by a person; beads still closed; moving back');
  assert.match(formatPlan(plan), /card moved out of "Done" by a person; beads still closed; moving back/);
});

// ---- re-review nits ---------------------------------------------------------------------

test("N-a: when only a closed bead matches strongly, recommend IGNORE (looks shipped) and keep the options", () => {
  const db = loadBeads();
  db.jits_web.push({ id: "jits-st1", title: "Statistics page", description: "", status: "closed", priority: 2, issue_type: "feature", labels: [], close_reason: "Shipped" });
  const plan = buildPlan({ board: loadBoard(), beads: allBeads(db), config: testConfig() });
  const sl = cardByName(loadBoard(), "Statistics page").shortLink;
  const s = summary(plan, "Statistics page");
  assert.equal(s.recommendation, "IGNORE");
  assert.match(s.reason, /^looks shipped \(jits-st1 closed/);
  assert.equal(s.recommendedId, null);
  assert.equal(byId(plan, `create:${sl}`).recommended, false);
  assert.equal(byId(plan, `link:${sl}:jits-st1`).recommended, false);
});

test("N1: a live-work card (sprint or bug) whose only strong match is closed is REVIEW, never IGNORE", () => {
  const db = loadBeads();
  db.jits_web = db.jits_web.filter((b) => !/^Android/.test(b.title)); // leave only the closed match
  db.jits_web.push({ id: "jits-and0", title: "Android version", description: "", status: "closed", priority: 1, issue_type: "task", labels: [], close_reason: "Shipped" });
  db.jits_web.push({ id: "jits-reg0", title: "Registration cities and gyms dropdown free-form addition", description: "", status: "closed", priority: 1, issue_type: "bug", labels: [] });
  const plan = buildPlan({ board: loadBoard(), beads: allBeads(db), config: testConfig() });
  for (const prefix of ["Android version", "Registration"]) {
    const s = summary(plan, prefix);
    assert.equal(s.recommendation, "REVIEW", prefix);
    assert.match(s.reason, /^may already be shipped \(jits-(and0|reg0) closed/);
    assert.equal(s.recommendedId, null);
    assert.ok(plan.proposals.filter((p) => p.card.shortLink === s.card.shortLink).every((p) => !p.recommended), prefix);
  }
  assert.match(formatPlan(plan), /Recommend REVIEW: may already be shipped/);
});

test("N-b: the CREATE repo reason never cites a closed bead", () => {
  const plan = plan0();
  const closed = new Set(allBeads().filter((b) => b.status === "closed").map((b) => b.id));
  for (const p of plan.proposals.filter((x) => x.kind === "create")) {
    for (const id of closed) assert.ok(!p.repoReason.includes(id), `${p.id}: ${p.repoReason}`);
  }
  // "User profiles" used to cite closed jits-a4fw; now it is routed by an open candidate.
  const up = byId(plan, `create:${cardByName(loadBoard(), "User profiles").shortLink}`);
  assert.doesNotMatch(up.repoReason, /jits-a4fw/);
});

test("formatPlan renders all four sections", () => {
  const text = formatPlan(planLinked().plan);
  for (const h of ["(a) beads -> Trello", "(b) Trello -> beads", "(c) Overlap", "(d) Drift"]) assert.ok(text.includes(h), h);
  assert.match(text, /DRY RUN/);
});
