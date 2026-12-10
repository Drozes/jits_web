// Type labels: a configured label with a beadType ("Bug" -> bug) drives both directions.
//   Trello -> beads: an unlinked card carrying the label gets a CREATE of that bead type.
//   beads -> Trello: a linked card with a bead of that type gets the label (add-only).

import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { normalizeConfig } from "../lib/config.mjs";
import { buildPlan, labelSlug } from "../lib/plan.mjs";
import { formatPlan } from "../lib/report.mjs";
import { main } from "../trello-sync.mjs";
import { addLabel, allBeads, cardByName, linkedScenario, listByName, loadBeads, loadBoard, mockBd, mockTrello, rawConfig, testConfig } from "./helpers.mjs";

const byId = (plan, id) => [...plan.updates, ...plan.proposals].find((x) => x.id === id);
const UNNAMED_YELLOW = "66f1a2b30000000000000003"; // the fixture board's colour-only yellow label

/** Put a board label on a card the way Trello returns it (idLabels plus labels[]). */
function tag(card, label) {
  card.idLabels = [...(card.idLabels ?? []), label.id];
  card.labels = [...(card.labels ?? []), { id: label.id, name: label.name, color: label.color }];
}

function harness({ board, db }) {
  const dir = mkdtempSync(join(tmpdir(), "trello-sync-type-label-"));
  const trello = mockTrello(board);
  const bd = mockBd(db);
  const lines = [];
  const deps = {
    fetch: trello.fetch,
    runner: bd.runner,
    env: { TRELLO_API_KEY: "k", TRELLO_TOKEN: "t" },
    keychain: () => "",
    sleep: async () => {},
    stdout: (s) => lines.push(s),
    stderr: (s) => lines.push(`ERR ${s}`),
    planFile: join(dir, ".plan.json"),
    logFile: join(dir, "sync-log.jsonl"),
  };
  const run = (...args) => main([...args, "--repo", "jits_web=/fake/jits_web", "--repo", "jr_be=/fake/jr_be"], deps);
  return { run, trello, bd, board, db, output: () => lines.join("\n"), plan: () => JSON.parse(readFileSync(deps.planFile, "utf8")) };
}

// ---- config ----------------------------------------------------------------------------

test("config: Bug is declared like the other labels (yellow) with beadType bug", () => {
  assert.deepEqual(rawConfig().labels.Bug, { beadType: "bug", color: "yellow" });
  const c = testConfig();
  assert.deepEqual(c.labels.Bug, { beadLabel: null, repo: null, color: "yellow", beadType: "bug" });
  assert.equal(c.labels.Mobile.beadType, null, "labels without beadType carry null");
});

test("config: a blank or non-string beadType is rejected", () => {
  const base = { ...rawConfig(), beadsRepos: { jits_web: "/fake/jits_web", jr_be: "/fake/jr_be" } };
  for (const bad of ["", "  ", 7]) {
    assert.throws(() => normalizeConfig({ ...base, labels: { Bug: { beadType: bad, color: "yellow" } } }), /beadType must be a non-empty string/);
  }
});

test("labelSlug makes id-safe segments", () => {
  assert.equal(labelSlug("Bug"), "bug");
  assert.equal(labelSlug(" Needs decision "), "needs-decision");
});

// ---- Trello -> beads -------------------------------------------------------------------

test("an unlinked card with the Bug label gets a bug CREATE in any list; role status and priority are kept", () => {
  const board = loadBoard();
  const bug = addLabel(board, "Bug", "yellow");
  const sprint = cardByName(board, "Android version");
  const idea = cardByName(board, "Bluetooth");
  const mkt = cardByName(board, "Website updates");
  for (const c of [sprint, idea, mkt]) tag(c, bug);
  const plan = buildPlan({ board, beads: allBeads(), config: testConfig() });

  const s = byId(plan, `create:${sprint.shortLink}`);
  assert.deepEqual([s.type, s.typeReason, s.status, s.priority], ["bug", 'card label "Bug"', "open", 1]);
  const i = byId(plan, `create:${idea.shortLink}`);
  assert.deepEqual([i.type, i.status, i.priority], ["bug", "deferred", 3], "an idea stays deferred, only the type changes");
  assert.ok(i.labels.includes("idea"));
  const m = byId(plan, `create:${mkt.shortLink}`);
  assert.equal(m.type, "bug");
  assert.ok(m.labels.includes("marketing"));
  assert.ok(!m.labels.includes("bug"), "the Bug label sets the type, it adds no bead label");

  // Linking proposals are unaffected: the Android card still recommends its strong link.
  const summary = plan.cards.find((c) => c.card.shortLink === sprint.shortLink);
  assert.equal(summary.recommendation, "LINK");
  assert.match(summary.recommendedId, /:jits-mafl\.4$/);

  assert.match(formatPlan(plan), /CREATE in \S+ \([^)]*\): bug \(card label "Bug"\) P1/);
});

test("without the Bug label the type still comes from the list role (Critical Bug Fixes -> bug, Ideas -> feature)", () => {
  const board = loadBoard();
  addLabel(board, "Bug", "yellow");
  const plan = buildPlan({ board, beads: allBeads(), config: testConfig() });
  const reg = byId(plan, `create:${cardByName(board, "Registration").shortLink}`);
  assert.equal(reg.type, "bug");
  assert.equal(reg.typeReason, undefined);
  assert.equal(byId(plan, `create:${cardByName(board, "Bluetooth").shortLink}`).type, "feature");
});

test("the unnamed yellow label is not the Bug label: no bug type from it", () => {
  const board = loadBoard();
  const yellow = board.labels.find((l) => l.id === UNNAMED_YELLOW);
  assert.deepEqual([yellow.name, yellow.color], ["", "yellow"]);
  const idea = cardByName(board, "Bluetooth");
  tag(idea, yellow);
  const plan = buildPlan({ board, beads: allBeads(), config: testConfig() });
  assert.equal(byId(plan, `create:${idea.shortLink}`).type, "feature");
});

test("the label name matches case-insensitively and trimmed, like the other labels", () => {
  const board = loadBoard();
  const odd = addLabel(board, " bug ", "yellow");
  const idea = cardByName(board, "Bluetooth");
  tag(idea, odd);
  const plan = buildPlan({ board, beads: allBeads(), config: testConfig() });
  assert.equal(byId(plan, `create:${idea.shortLink}`).type, "bug");
  assert.ok(!plan.warnings.some((w) => w.kind === "missing-label" && w.labels.includes("Bug")));
});

// ---- beads -> Trello -------------------------------------------------------------------

test("a linked card whose bead is a bug gets a label:<card>:bug update; other linked cards do not", () => {
  const { board, db } = linkedScenario();
  const bugLabel = board.labels.find((l) => l.name === "Bug");
  const plan = buildPlan({ board, beads: allBeads(db), config: testConfig() });
  const reg = cardByName(board, "Registration"); // linked to jits-nvw3 (issue_type bug)
  const u = byId(plan, `label:${reg.shortLink}:bug`);
  assert.deepEqual(
    { kind: u.kind, label: u.label, labelId: u.labelId, beadType: u.beadType, beads: u.beads },
    { kind: "label", label: "Bug", labelId: bugLabel.id, beadType: "bug", beads: ["jits-nvw3"] },
  );
  assert.ok(byId(plan, `label:${reg.shortLink}`), "the Linked to beads label update is still there");
  const bugUpdates = plan.updates.filter((x) => x.id.endsWith(":bug")).map((x) => x.card.shortLink);
  assert.deepEqual(bugUpdates, [reg.shortLink], "only cards with a bug bead");
  assert.match(formatPlan(plan), /add label "Bug" \(bug bead: jits-nvw3\)/);
});

test("any one bug bead among several linked beads is enough", () => {
  const { board, db } = linkedScenario();
  const android = cardByName(board, "Android version"); // jits-mafl.4 (task)
  db.jr_be.find((b) => b.id === "jr_be-3lh").external_ref = `trello:${android.shortLink}`; // a bug
  const plan = buildPlan({ board, beads: allBeads(db), config: testConfig() });
  assert.deepEqual(byId(plan, `label:${android.shortLink}:bug`).beads, ["jr_be-3lh"]);
});

test("a card that already has the Bug label gets no update; a person's Bug label on a non-bug card is left alone", () => {
  const { board, db } = linkedScenario();
  const bugLabel = board.labels.find((l) => l.name === "Bug");
  const reg = cardByName(board, "Registration");
  const android = cardByName(board, "Android version"); // task bead only
  tag(reg, bugLabel);
  tag(android, bugLabel);
  const plan = buildPlan({ board, beads: allBeads(db), config: testConfig() });
  assert.equal(plan.updates.filter((x) => x.id.endsWith(":bug")).length, 0);
  // Nothing in the plan would take a label off a card.
  assert.ok(plan.updates.every((x) => x.kind !== "label" || x.labelId !== undefined));
});

test("unlinked cards never get the Bug label from beads", () => {
  const board = loadBoard();
  addLabel(board, "Bug", "yellow");
  addLabel(board, "Linked to beads");
  const plan = buildPlan({ board, beads: allBeads(), config: testConfig() });
  assert.equal(plan.updates.length, 0);
});

test("no Bug label on the board (only the unnamed yellow one): no update, a missing-label warning", () => {
  const { board, db } = linkedScenario();
  board.labels = board.labels.filter((l) => l.name !== "Bug");
  assert.ok(board.labels.some((l) => l.id === UNNAMED_YELLOW));
  const plan = buildPlan({ board, beads: allBeads(db), config: testConfig() });
  assert.equal(plan.updates.filter((x) => x.id.endsWith(":bug")).length, 0);
  assert.deepEqual(plan.warnings.find((w) => w.kind === "missing-label").labels, ["Bug"]);
});

test("duplicate Bug labels: the first one on the board is used by plan and apply alike", async () => {
  const { board, db } = linkedScenario();
  const first = board.labels.find((l) => l.name === "Bug");
  addLabel(board, "Bug", "red");
  const plan = buildPlan({ board, beads: allBeads(db), config: testConfig() });
  const reg = cardByName(board, "Registration");
  assert.equal(byId(plan, `label:${reg.shortLink}:bug`).labelId, first.id);
  const h = harness({ board, db });
  await h.run("plan", "--json");
  assert.equal(await h.run("apply", "--approve", `label:${reg.shortLink}:bug`, "--apply"), 0);
  assert.ok(reg.idLabels.includes(first.id));
});

// ---- apply and setup-board -------------------------------------------------------------

test("apply all-updates adds the Bug label once; a second run and unlink never remove it", async () => {
  const { board, db } = linkedScenario();
  const bugLabel = board.labels.find((l) => l.name === "Bug");
  const h = harness({ board, db });
  const reg = cardByName(h.board, "Registration");
  assert.equal(await h.run("plan", "--json"), 0);
  assert.ok(h.plan().updates.some((u) => u.id === `label:${reg.shortLink}:bug`));
  assert.equal(await h.run("apply", "--approve", "all-updates", "--apply"), 0);
  assert.equal(h.bd.writes().length, 0, "no bead writes");
  const bugAdds = h.trello.writes().filter((c) => c.method === "POST" && c.path.endsWith("/idLabels") && c.body.value === bugLabel.id);
  assert.deepEqual(bugAdds.map((c) => c.path.split("/")[3]), [reg.id], "Bug label added to the bug card only");
  assert.ok(reg.idLabels.includes(bugLabel.id));

  const n = h.trello.writes().length;
  assert.equal(await h.run("plan", "--json"), 0);
  assert.ok(!h.plan().updates.some((u) => u.kind === "label"), "nothing left to label");
  assert.equal(await h.run("apply", "--approve", "all-updates", "--apply"), 0);
  assert.equal(h.trello.writes().length, n, "second apply is a no-op");

  assert.equal(await h.run("unlink", reg.shortLink, "--apply"), 0);
  assert.ok(reg.idLabels.includes(bugLabel.id), "unlink takes off Linked to beads, never Bug");
  assert.ok(!h.trello.calls.some((c) => c.method === "DELETE" && c.path.endsWith(`/idLabels/${bugLabel.id}`)));
});

test("apply dry run reports the Bug label add and writes nothing", async () => {
  const { board, db } = linkedScenario();
  const h = harness({ board, db });
  const reg = cardByName(h.board, "Registration");
  await h.run("plan", "--json");
  assert.equal(await h.run("apply", "--approve", `label:${reg.shortLink}:bug`), 0);
  assert.equal(h.trello.writes().length, 0);
  assert.match(h.output(), new RegExp(`WOULD \\[label:${reg.shortLink}:bug\\] add label "Bug" on card ${reg.shortLink}`));
});

test("setup-board is a no-op when Bug exists next to the unnamed yellow label", async () => {
  const { board, db } = linkedScenario();
  assert.ok(board.labels.some((l) => l.id === UNNAMED_YELLOW), "unnamed yellow is still on the board");
  assert.ok(listByName(board, "Done") && listByName(board, "Blocked") && listByName(board, "In Progress"));
  const h = harness({ board, db });
  const before = board.labels.length;
  assert.equal(await h.run("setup-board", "--apply"), 0);
  assert.equal(h.trello.writes().length, 0);
  assert.equal(board.labels.length, before);
  assert.match(h.output(), /every configured list and label already exists/);
});

test("setup-board creates Bug when only the unnamed yellow label exists (it is not mistaken for Bug)", async () => {
  const { board, db } = linkedScenario();
  board.labels = board.labels.filter((l) => l.name !== "Bug");
  const h = harness({ board, db });
  assert.equal(await h.run("setup-board", "--apply"), 0);
  const created = h.trello.writes().map((c) => [c.path, c.body.name, c.body.color]);
  assert.deepEqual(created, [["/1/labels", "Bug", "yellow"]]);
  assert.equal(board.labels.find((l) => l.id === UNNAMED_YELLOW).name, "", "the unnamed label is not renamed");
});

test("fixture sanity: the bug beads the scenario relies on", () => {
  const db = loadBeads();
  assert.equal(db.jits_web.find((b) => b.id === "jits-nvw3").issue_type, "bug");
  assert.equal(db.jr_be.find((b) => b.id === "jr_be-3lh").issue_type, "bug");
});
