import assert from "node:assert/strict";
import { test } from "node:test";

import { aggregateStatus, buildPlan } from "../lib/plan.mjs";
import { formatPlan } from "../lib/report.mjs";
import { addLabel, allBeads, cardByName, linkedScenario, loadBoard, testConfig } from "./helpers.mjs";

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
  assert.deepEqual(labels.labels, ["Mobile", "Web", "Backend", "Marketing", "Linked to beads"]);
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
  // In-progress bead on an Ideas card: move to Current Sprint.
  assert.equal(byId(plan, `move:${sl("Gi version")}`).to, "Current Sprint");
  // In-sync pairs get no move.
  for (const p of ["Android version", "Registration", "ELO RATED Seasons", "Automation pathways"]) {
    assert.equal(byId(plan, `move:${sl(p)}`), undefined, p);
  }
  // Every linked card gets its synced section and label.
  const block = byId(plan, `block:${sl("User profiles")}`);
  assert.match(block.block, /`jits-a4fw` · Done · P1/);
  assert.match(block.block, /Shipped: Shipped in OTA be389c6c/);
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

test("formatPlan renders all four sections", () => {
  const text = formatPlan(planLinked().plan);
  for (const h of ["(a) beads -> Trello", "(b) Trello -> beads", "(c) Overlap", "(d) Drift"]) assert.ok(text.includes(h), h);
  assert.match(text, /DRY RUN/);
});
