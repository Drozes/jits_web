// End-to-end tests of the CLI with an in-memory Trello (mock fetch) and an in-memory bd.

import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { loadCredentials, TrelloClient } from "../lib/trello.mjs";
import { main } from "../trello-sync.mjs";
import { cardByName, FIXTURES, linkedScenario, loadBeads, loadBoard, mockBd, mockTrello } from "./helpers.mjs";

const SECRET_KEY = "key-SECRET-123";
const SECRET_TOKEN = "token-SECRET-456";
const REPOS = ["--repo", "jits_web=/fake/jits_web", "--repo", "jr_be=/fake/jr_be"];

function harness({ board = loadBoard(), db = loadBeads(), failFirst } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "trello-sync-test-"));
  const trello = mockTrello(board, { failFirst });
  const bd = mockBd(db);
  const lines = [];
  const deps = {
    fetch: trello.fetch,
    runner: bd.runner,
    env: { TRELLO_API_KEY: SECRET_KEY, TRELLO_TOKEN: SECRET_TOKEN },
    keychain: () => "",
    sleep: async () => {},
    stdout: (s) => lines.push(s),
    stderr: (s) => lines.push(`ERR ${s}`),
    planFile: join(dir, ".plan.json"),
    logFile: join(dir, "sync-log.jsonl"),
  };
  const run = (...args) => main([...args, ...REPOS], deps);
  const output = () => lines.join("\n");
  const plan = () => JSON.parse(readFileSync(deps.planFile, "utf8"));
  const log = () => (existsSync(deps.logFile) ? readFileSync(deps.logFile, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
  return { run, trello, bd, output, plan, log, deps, board, db, lines };
}

const writeCount = (h) => h.trello.writes().length + h.bd.writes().length;

test("plan --json writes the plan file and makes zero writes", async () => {
  const h = harness();
  assert.equal(await h.run("plan", "--json"), 0);
  assert.equal(writeCount(h), 0);
  const plan = h.plan();
  assert.equal(plan.counts.cards, 21);
  assert.ok(plan.proposals.length > 21);
  assert.match(h.output(), /\(b\) Trello -> beads proposals/);
});

test("credentials go only in the Authorization header, never in URLs or output", async () => {
  const h = harness();
  await h.run("plan", "--json");
  for (const c of h.trello.calls) {
    assert.equal(c.authorization, `OAuth oauth_consumer_key="${SECRET_KEY}", oauth_token="${SECRET_TOKEN}"`);
    assert.ok(!JSON.stringify(c.query).includes("SECRET"));
    assert.ok(!c.path.includes("SECRET"));
  }
  assert.ok(!h.output().includes("SECRET"));
  assert.ok(!readFileSync(h.deps.planFile, "utf8").includes("SECRET"));
});

test("status and plan are dry runs; apply without --apply makes zero writes", async () => {
  const { board, db } = linkedScenario();
  const h = harness({ board, db });
  assert.equal(await h.run("status"), 0);
  assert.equal(await h.run("plan", "--json"), 0);
  const ids = [...h.plan().updates, ...h.plan().proposals].map((x) => x.id);
  assert.equal(await h.run("apply", "--plan", h.deps.planFile, "--approve", ids.join(",")), 0);
  assert.equal(writeCount(h), 0, "dry run apply must not write");
  assert.match(h.output(), /WOULD/);
  assert.match(h.output(), /DRY RUN/);
  assert.deepEqual(h.log(), [], "dry runs are not appended to the sync log");
});

test("all-updates applies only beads->Trello updates; links, creates and status changes need explicit ids", async () => {
  const { board, db } = linkedScenario();
  const h = harness({ board, db });
  await h.run("plan", "--json");
  const plan = h.plan();
  assert.equal(await h.run("apply", "--approve", "all-updates", "--apply"), 0);
  assert.equal(h.bd.writes().length, 0, "no bead writes from all-updates");
  const moved = cardByName(h.board, "User profiles");
  assert.equal(moved.idList, h.board.lists.find((l) => l.name === "Done").id);
  assert.match(moved.desc, /`jits-a4fw` · Done/);
  // The Trello-led drift (Erase dummy data in Done, bead open) was NOT applied to beads.
  assert.equal(h.db.jr_be.find((b) => b.id === "jr_be-p9x").status, "open");
  // Unlinked cards were not touched.
  assert.equal(cardByName(h.board, "Bluetooth").desc, "");
  const logged = h.log();
  assert.equal(logged.length, plan.updates.length);
  for (const e of logged) assert.ok(e.ts && e.action && e.id && e.dryRun === false);
});

test("approval filtering: only the named proposal runs", async () => {
  const h = harness({ board: (() => {
    const b = loadBoard();
    b.labels.push({ id: "l".repeat(24), name: "Linked to beads", color: "sky" });
    return b;
  })() });
  await h.run("plan", "--json");
  const android = cardByName(h.board, "Android version");
  const id = `link:${android.shortLink}:jits-mafl.4`;
  assert.ok(h.plan().proposals.some((p) => p.id === id));
  assert.equal(await h.run("apply", "--approve", id, "--apply"), 0);
  assert.deepEqual(h.bd.writes().map((c) => c.args.slice(0, 4)), [["update", "jits-mafl.4", "--external-ref", `trello:${android.shortLink}`]]);
  assert.match(android.desc, /`jits-mafl\.4` · Open · P1 · Android QA/);
  assert.deepEqual(android.idLabels, ["l".repeat(24)]);
  const touched = new Set(h.trello.writes().map((c) => c.path.split("/")[3]));
  assert.deepEqual([...touched], [android.id]);
});

test("unknown approval ids are rejected before any write", async () => {
  const h = harness();
  await h.run("plan", "--json");
  assert.notEqual(await h.run("apply", "--approve", "link:nope:jits-1", "--apply"), 0);
  assert.equal(writeCount(h), 0);
  assert.match(h.output(), /not in the plan file/);
  assert.notEqual(await h.run("apply", "--apply"), 0, "--approve is required");
});

test("create: bead is created with external_ref, labels and role status, then the card is marked", async () => {
  const board = loadBoard();
  board.labels.push({ id: "l".repeat(24), name: "Linked to beads", color: "sky" });
  const h = harness({ board });
  await h.run("plan", "--json");
  const card = cardByName(h.board, "Bluetooth");
  assert.equal(await h.run("apply", "--approve", `create:${card.shortLink}`, "--apply"), 0);
  const created = h.db.jits_web.find((b) => b.external_ref === `trello:${card.shortLink}`);
  assert.ok(created);
  assert.equal(created.issue_type, "feature");
  assert.equal(created.status, "deferred", "idea role creates a deferred bead");
  assert.deepEqual(created.labels.sort(), ["idea", "trello"]);
  assert.match(card.desc, new RegExp(`\`${created.id}\` · Deferred \\(idea\\)`));
  assert.ok(card.idLabels.includes("l".repeat(24)));
});

test("approving a Trello-led status proposal closes the bead", async () => {
  const { board, db } = linkedScenario();
  const h = harness({ board, db });
  await h.run("plan", "--json");
  const card = cardByName(h.board, "Erase dummy data");
  assert.equal(await h.run("apply", "--approve", `status:${card.shortLink}:closed`, "--apply"), 0);
  const bead = h.db.jr_be.find((b) => b.id === "jr_be-p9x");
  assert.equal(bead.status, "closed");
  assert.match(bead.close_reason, /Trello/);
  assert.deepEqual(h.bd.writes().map((c) => c.args[0]), ["close"]);
});

test("idempotent: applying everything twice makes no further changes", async () => {
  const { board, db } = linkedScenario();
  const h = harness({ board, db });
  await h.run("plan", "--json");
  const p = h.plan();
  const approve = [
    "all-updates",
    ...p.proposals.filter((x) => x.kind === "status").map((x) => x.id),
    ...p.cards.filter((c) => c.recommendedId).map((c) => c.recommendedId),
  ].join(",");
  assert.equal(await h.run("apply", "--approve", approve, "--apply"), 0);
  const after1 = writeCount(h);
  assert.ok(after1 > 0);
  assert.equal(await h.run("apply", "--approve", approve, "--apply"), 0);
  assert.equal(writeCount(h), after1, "second apply wrote nothing");
  assert.match(h.output(), /no longer in the fresh plan/);
  // A fresh plan has no beads->Trello updates and no drift left.
  await h.run("plan", "--json");
  assert.equal(h.plan().updates.length, 0);
  assert.equal(h.plan().drift.length, 0);
});

test("link / unlink: dry run by default, refuses a foreign external_ref, unlink restores the description", async () => {
  const board = loadBoard();
  board.labels.push({ id: "l".repeat(24), name: "Linked to beads", color: "sky" });
  const card = cardByName(board, "Android version");
  card.desc = "Thomas: needs Play Store listing too.";
  const h = harness({ board });
  assert.equal(await h.run("link", card.shortUrl, "jits-mafl"), 0);
  assert.equal(writeCount(h), 0);
  assert.match(h.output(), /WOULD .*external_ref = trello:/);

  assert.equal(await h.run("link", card.shortLink, "jr_be-3lh", "--apply"), 0);
  assert.equal(h.bd.writes().length, 0, "jr_be-3lh holds gh-40, not replaced without --force");
  assert.match(h.output(), /pass --force/);

  assert.equal(await h.run("link", card.shortLink, "jits-mafl", "--apply"), 0);
  assert.match(card.desc, /^Thomas: needs Play Store listing too\.\n\n---\n\*\*Engineering/);
  const n = writeCount(h);
  assert.equal(await h.run("link", card.shortLink, "jits-mafl", "--apply"), 0);
  assert.equal(writeCount(h), n, "re-linking is a no-op");

  assert.equal(await h.run("unlink", card.shortLink, "--apply"), 0);
  assert.equal(card.desc, "Thomas: needs Play Store listing too.");
  assert.deepEqual(card.idLabels, []);
  assert.equal(h.db.jits_web.find((b) => b.id === "jits-mafl").external_ref, "");
});

test("setup-board creates missing lists and labels once, never Blocked (create: false)", async () => {
  const h = harness();
  assert.equal(await h.run("setup-board"), 0);
  assert.equal(writeCount(h), 0);
  assert.equal(await h.run("setup-board", "--apply"), 0);
  const created = h.trello.writes().map((c) => `${c.path} ${c.body.name}`);
  assert.deepEqual(created, [
    "/1/lists Done",
    "/1/labels Mobile",
    "/1/labels Web",
    "/1/labels Backend",
    "/1/labels Marketing",
    "/1/labels Linked to beads",
  ]);
  assert.ok(!h.board.lists.some((l) => l.name === "Blocked"));
  const n = writeCount(h);
  assert.equal(await h.run("setup-board", "--apply"), 0);
  assert.equal(writeCount(h), n, "second run creates nothing");
  // Nothing renamed or deleted.
  assert.ok(!h.trello.calls.some((c) => c.method === "DELETE" || c.method === "PUT"));
});

test("429 responses are retried with backoff", async () => {
  const h = harness({ failFirst: [429, 429, 503] });
  assert.equal(await h.run("plan"), 0);
  assert.equal(h.trello.calls.length, 4);
  assert.match(h.output(), /retrying/);
});

test("--board-fixture reads a board file and refuses --apply", async () => {
  const h = harness();
  const file = join(FIXTURES, "board.json");
  assert.equal(await h.run("plan", "--board-fixture", file), 0);
  assert.equal(h.trello.calls.length, 0);
  assert.notEqual(await h.run("setup-board", "--board-fixture", file, "--apply"), 0);
});

test("a beads repo that cannot be read is a warning for plan and a hard stop for apply", async () => {
  const h = harness({ db: { jits_web: loadBeads().jits_web } });
  assert.equal(await h.run("plan", "--json"), 0);
  assert.match(h.output(), /Could not read beads in jr_be/);
  assert.notEqual(await h.run("apply", "--approve", "all-updates", "--apply"), 0);
  assert.equal(writeCount(h), 0);
});

test("loadCredentials prefers env, falls back to the keychain, and errors without either", () => {
  assert.deepEqual(loadCredentials({ env: { TRELLO_API_KEY: "a", TRELLO_TOKEN: "b" }, keychain: () => "x" }), { key: "a", token: "b" });
  assert.deepEqual(loadCredentials({ env: {}, keychain: (s) => (s === "elo-trello-key" ? "k" : "t") }), { key: "k", token: "t" });
  assert.throws(() => loadCredentials({ env: {}, keychain: () => "" }), /credentials not found/);
});

test("boards with 1000+ cards are paged with before=<oldest card id>", async () => {
  const board = loadBoard();
  const base = board.cards[0];
  board.cards = Array.from({ length: 1000 }, (_, i) => ({ ...base, id: (0x66000000 + i).toString(16) + "0".repeat(16), shortLink: `c${i}` }));
  const extra = { ...base, id: "65000000" + "0".repeat(16), shortLink: "old1" };
  const calls = [];
  const fetch = async (url) => {
    const u = new URL(url);
    calls.push(u);
    const body = u.pathname.endsWith("/cards/open") ? [extra] : board;
    return { status: 200, ok: true, headers: { get: () => null }, text: async () => JSON.stringify(body) };
  };
  const client = new TrelloClient({ credentials: { key: "k", token: "t" }, fetch });
  const got = await client.getBoard("1WBeyrpN");
  assert.equal(got.cards.length, 1001);
  assert.equal(calls[1].searchParams.get("before"), "66000000" + "0".repeat(16));
});

test("help and usage errors", async () => {
  const h = harness();
  assert.equal(await h.run("help"), 0);
  assert.equal(await h.run("bogus"), 2);
  assert.equal(await main([], h.deps), 2);
  writeFileSync(h.deps.planFile, "not json");
  assert.equal(await h.run("apply", "--approve", "all-updates"), 2);
});
