// End-to-end tests of the CLI with an in-memory Trello (mock fetch) and an in-memory bd.

import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { loadCredentials, TrelloClient } from "../lib/trello.mjs";
import { main } from "../trello-sync.mjs";
import { cardByName, FIXTURES, linkedScenario, loadBeads, loadBoard, mockBd, mockTrello } from "./helpers.mjs";

const SECRET_KEY = "keySECRET123abc";
const SECRET_TOKEN = "tokenSECRET456def";
const REPOS = ["--repo", "jits_web=/fake/jits_web", "--repo", "jr_be=/fake/jr_be"];

function harness({ board = loadBoard(), db = loadBeads(), failFirst, failWrite, failStatusUpdate, env, wrapFetch = (f) => f, memberId } = {}) {
  // Tests set hooks.actions to override /cards/{id}/actions answers mid-sequence.
  const hooks = { actions: null };
  const dir = mkdtempSync(join(tmpdir(), "trello-sync-test-"));
  const trello = mockTrello(board, { failFirst, failWrite, memberId, actions: (...a) => hooks.actions?.(...a) });
  const bd = mockBd(db, { failStatusUpdate });
  const lines = [];
  const deps = {
    fetch: wrapFetch(trello.fetch, board),
    runner: bd.runner,
    env: env ?? { TRELLO_API_KEY: SECRET_KEY, TRELLO_TOKEN: SECRET_TOKEN },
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
  return { run, trello, bd, output, plan, log, deps, board, db, lines, hooks };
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
  assert.match(moved.desc, /Done: `jits-a4fw`/);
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
  assert.match(android.desc, /Engineering: Open: `jits-mafl\.4`/);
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
  assert.match(card.desc, new RegExp(`Deferred \\(idea\\): \`${created.id}\``));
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
  assert.match(card.desc, /^Thomas: needs Play Store listing too\.\n\n---\n\*\*Summary/);
  const n = writeCount(h);
  assert.equal(await h.run("link", card.shortLink, "jits-mafl", "--apply"), 0);
  assert.equal(writeCount(h), n, "re-linking is a no-op");

  assert.equal(await h.run("unlink", card.shortLink, "--apply"), 0);
  assert.equal(card.desc, "Thomas: needs Play Store listing too.");
  assert.deepEqual(card.idLabels, []);
  assert.equal(h.db.jits_web.find((b) => b.id === "jits-mafl").external_ref, "");
});

const APPROVED_SETUP = [
  "list In Progress",
  "list Blocked",
  "list Done",
  "label Mobile blue",
  "label Web sky",
  "label Backend purple",
  "label Marketing pink",
  "label Launch blocker red",
  "label Needs decision orange",
  "label Bug yellow",
  "label Linked to beads black",
];

test("config: setup-board's dry run against the fixture creates exactly Blocked, Done and the approved labels, nothing else", async () => {
  const h = harness();
  assert.equal(await h.run("setup-board", "--board-fixture", join(FIXTURES, "board.json")), 0);
  assert.equal(h.trello.calls.length, 0);
  const would = h.lines
    .join("\n")
    .split("\n")
    .filter((l) => /WOULD/.test(l))
    .map((l) => {
      const list = l.match(/create list "(.+)" \(role/);
      if (list) return `list ${list[1]}`;
      const label = l.match(/create label "(.+)" \((\w+)\)/);
      return label ? `label ${label[1]} ${label[2]}` : `unexpected: ${l}`;
    });
  assert.deepEqual(would, APPROVED_SETUP);
});

test("config: approved board structure (lists with roles, labels with routing)", () => {
  const raw = JSON.parse(readFileSync(new URL("../config.json", import.meta.url), "utf8"));
  assert.deepEqual(
    Object.entries(raw.lists).map(([n, s]) => [n, s.role]),
    [
      ["Current Sprint", "sprint"],
      ["In Progress", "in_progress"],
      ["Critical Bug Fixes", "bug"],
      ["Ideas", "idea"],
      ["Social Media, Marketing & Community", "marketing"],
      ["Blocked", "blocked"],
      ["Done", "done"],
    ],
  );
  assert.equal(raw.lists.Blocked.create, true);
  assert.equal(raw.lists.Done.create, true);
  assert.equal(raw.labels.Mobile.repo, "jits_web");
  assert.equal(raw.labels.Web.repo, "jits_web");
  assert.equal(raw.labels.Backend.repo, "jr_be");
  assert.equal(raw.labels.Marketing.beadLabel, "marketing");
  assert.equal(raw.labels["Launch blocker"].beadLabel, "launch-blocker");
  assert.equal(raw.labels["Needs decision"].beadLabel, "needs-decision");
  assert.deepEqual(raw.linkedLabel, { name: "Linked to beads", color: "black" });
});

test("setup-board creates missing lists and labels once, including Blocked", async () => {
  const h = harness();
  assert.equal(await h.run("setup-board"), 0);
  assert.equal(writeCount(h), 0);
  assert.equal(await h.run("setup-board", "--apply"), 0);
  const created = h.trello.writes().map((c) => (c.path === "/1/lists" ? `list ${c.body.name}` : `label ${c.body.name} ${c.body.color}`));
  assert.deepEqual(created, APPROVED_SETUP);
  assert.ok(h.board.lists.some((l) => l.name === "Blocked"));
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

// ---- review fixes ---------------------------------------------------------------------

const noSecret = (h, ...secrets) => {
  for (const line of h.lines) for (const s of secrets) assert.ok(!line.includes(s), `output leaked a credential: ${line}`);
};

test("B1: a token with a trailing newline is trimmed and works; nothing leaks", async () => {
  const h = harness({ env: { TRELLO_API_KEY: `${SECRET_KEY}\r\n`, TRELLO_TOKEN: `${SECRET_TOKEN}\n` } });
  assert.equal(await h.run("plan"), 0);
  assert.equal(h.trello.calls[0].authorization, `OAuth oauth_consumer_key="${SECRET_KEY}", oauth_token="${SECRET_TOKEN}"`);
  noSecret(h, SECRET_KEY, SECRET_TOKEN);
});

test("B1: a token with an embedded newline is rejected with a generic error that never quotes it", async () => {
  const bad = "tok\nenSECRET999";
  const h = harness({ env: { TRELLO_API_KEY: SECRET_KEY, TRELLO_TOKEN: bad } });
  assert.equal(await h.run("plan"), 1);
  assert.equal(h.trello.calls.length, 0, "nothing was sent");
  assert.match(h.output(), /credentials are malformed/);
  noSecret(h, SECRET_KEY, "enSECRET999", bad);
  assert.throws(() => loadCredentials({ env: { TRELLO_API_KEY: "a b", TRELLO_TOKEN: "c" } }), (e) => !e.message.includes("a b"));
});

test("B1: a network error never repeats the underlying message (which can quote the header)", async () => {
  const h = harness({
    wrapFetch: () => async (_url, init) => {
      throw new TypeError(`Headers.append: "${init.headers.Authorization}" is an invalid header value.`);
    },
  });
  assert.equal(await h.run("plan"), 1);
  assert.match(h.output(), /Trello GET \/1\/boards\/1WBeyrpN: network error/);
  noSecret(h, SECRET_KEY, SECRET_TOKEN);
});

test("B1: an HTTP error body that echoed a credential is scrubbed", async () => {
  const client = new TrelloClient({
    credentials: { key: SECRET_KEY, token: SECRET_TOKEN },
    fetch: async () => ({ status: 401, ok: false, headers: { get: () => null }, text: async () => `invalid token ${SECRET_TOKEN}` }),
  });
  await assert.rejects(client.getBoard("x"), (e) => !e.message.includes(SECRET_TOKEN) && e.message.includes("***"));
});

test("S1: create succeeds but the deferred status fails: recorded, reported, card untouched, no move later", async () => {
  const board = loadBoard();
  board.labels.push({ id: "l".repeat(24), name: "Linked to beads", color: "sky" });
  const h = harness({ board, failStatusUpdate: true });
  await h.run("plan", "--json");
  const card = cardByName(h.board, "Bluetooth");
  const id = `create:${card.shortLink}`;
  assert.equal(await h.run("apply", "--approve", id, "--apply"), 1, "nonzero exit when an item failed");
  const created = h.db.jits_web.find((b) => b.external_ref === `trello:${card.shortLink}`);
  assert.ok(created, "the bead exists");
  assert.equal(created.status, "open");
  assert.match(h.output(), /DONE .*create feature/);
  assert.match(h.output(), new RegExp(`FAIL .*created ${created.id} but status not set to deferred`));
  assert.equal(card.desc, "", "card description untouched");
  assert.deepEqual(card.idLabels, [], "card label untouched");
  const logged = h.log().map((e) => e.action);
  assert.deepEqual(logged, ["bead.create", "failed"]);
  // Next plan: the open bead on an Ideas card is a proposal to defer it, never a move.
  await h.run("plan", "--json");
  const p = h.plan();
  assert.ok(!p.updates.some((u) => u.kind === "move" && u.card.shortLink === card.shortLink));
  assert.ok(p.proposals.some((x) => x.id === `status:${card.shortLink}:deferred`));
});

test("S2: a create whose spec changed since the plan was saved is skipped", async () => {
  const h = harness();
  await h.run("plan", "--json");
  const card = cardByName(h.board, "Bluetooth");
  const saved = h.plan();
  saved.proposals.find((x) => x.id === `create:${card.shortLink}`).priority = 0; // what the person approved
  writeFileSync(h.deps.planFile, JSON.stringify(saved));
  assert.equal(await h.run("apply", "--approve", `create:${card.shortLink}`, "--apply"), 0);
  assert.equal(writeCount(h), 0);
  assert.match(h.output(), /changed since the plan was saved/);
});

test("S2: a link whose bead changed status since the plan was saved is skipped", async () => {
  const board = loadBoard();
  const h = harness({ board });
  await h.run("plan", "--json");
  const card = cardByName(h.board, "Android version");
  const id = `link:${card.shortLink}:jits-mafl.4`;
  assert.ok(h.plan().proposals.some((x) => x.id === id));
  h.db.jits_web.find((b) => b.id === "jits-mafl.4").status = "closed"; // closed after the plan
  assert.equal(await h.run("apply", "--approve", id, "--apply"), 0);
  assert.equal(writeCount(h), 0);
  assert.match(h.output(), /changed since the plan was saved/);
});

test("S3: description writes start from the live description, keeping text typed after the fetch", async () => {
  const { board, db } = linkedScenario();
  const card = cardByName(board, "Android version");
  let typed = false;
  const h = harness({
    board,
    db,
    wrapFetch: (f, b) => async (url, init) => {
      // Thomas edits the card after the board snapshot, just before the tool's live read.
      if ((init?.method ?? "GET") === "GET" && new URL(url).pathname === `/1/cards/${card.id}` && !typed) {
        b.cards.find((c) => c.id === card.id).desc = "Thomas: added just now.";
        typed = true;
      }
      return f(url, init);
    },
  });
  await h.run("plan", "--json");
  assert.equal(await h.run("apply", "--approve", `block:${card.shortLink}`, "--apply"), 0);
  assert.ok(typed);
  assert.match(card.desc, /^Thomas: added just now\.\n\n---\n\*\*Summary/);
});

test("S4: an over-limit description is skipped at apply time too", async () => {
  const { board, db } = linkedScenario();
  const card = cardByName(board, "Android version");
  const h = harness({
    board,
    db,
    wrapFetch: (f, b) => async (url, init) => {
      if ((init?.method ?? "GET") === "GET" && new URL(url).pathname === `/1/cards/${card.id}`) {
        b.cards.find((c) => c.id === card.id).desc = "y".repeat(16350); // grew after the plan
      }
      return f(url, init);
    },
  });
  await h.run("plan", "--json");
  assert.equal(await h.run("apply", "--approve", `block:${card.shortLink}`, "--apply"), 0);
  assert.ok(!h.trello.writes().some((c) => c.body && "desc" in c.body));
  assert.match(h.output(), /would exceed Trello's 16384 characters/);
});

test("S4: one failing item is recorded as failed, the rest still run, and the exit code is 1", async () => {
  const { board, db } = linkedScenario();
  const bad = cardByName(board, "User profiles");
  const h = harness({ board, db, failWrite: (method, path, body) => method === "PUT" && path === `/cards/${bad.id}` && body?.idList });
  await h.run("plan", "--json");
  assert.equal(await h.run("apply", "--approve", "all-updates", "--apply"), 1);
  assert.match(h.output(), new RegExp(`FAIL  \\[move:${bad.shortLink}\\]`));
  assert.ok(h.log().some((e) => e.action === "failed" && e.id === `move:${bad.shortLink}`));
  assert.match(cardByName(h.board, "Android version").desc, /`jits-mafl\.4`/, "other cards were still updated");
  assert.match(h.output(), /an earlier action on card/, "the failed card's other updates are skipped");
});

test("S5: POST is not retried on 5xx; PUT is; a duplicate label add counts as success", async () => {
  let n = 0;
  const post = new TrelloClient({
    credentials: { key: "k", token: "t" },
    sleep: async () => {},
    fetch: async () => {
      n++;
      return { status: 502, ok: false, headers: { get: () => null }, text: async () => "bad gateway" };
    },
  });
  await assert.rejects(post.createList("b", "Done"), /HTTP 502/);
  assert.equal(n, 1, "POST sent once");

  let m = 0;
  const put = new TrelloClient({
    credentials: { key: "k", token: "t" },
    sleep: async () => {},
    fetch: async () => (++m === 1 ? { status: 503, ok: false, headers: { get: () => null }, text: async () => "" } : { status: 200, ok: true, headers: { get: () => null }, text: async () => "{}" }),
  });
  await put.moveCard("c", "l");
  assert.equal(m, 2, "PUT retried");

  const board = loadBoard();
  const card = board.cards[0];
  card.idLabels = ["l".repeat(24)];
  const t = mockTrello(board);
  const client = new TrelloClient({ credentials: { key: "k", token: "t" }, fetch: t.fetch });
  assert.equal(await client.addLabel(card.id, "l".repeat(24)), null);
  assert.deepEqual(card.idLabels, ["l".repeat(24)]);
});

test("N3: all-updates ignores a non-update id placed in a hand-edited plan's updates", async () => {
  const h = harness();
  await h.run("plan", "--json");
  const saved = h.plan();
  const create = saved.proposals.find((x) => x.kind === "create");
  saved.updates.push(create);
  writeFileSync(h.deps.planFile, JSON.stringify(saved));
  assert.equal(await h.run("apply", "--approve", "all-updates", "--apply"), 0);
  assert.equal(h.bd.writes().length, 0);
});

test("N5: the board request does not ask for members", async () => {
  const h = harness();
  await h.run("plan");
  assert.equal(h.trello.calls[0].query.members, undefined);
});

test("PUT bodies only ever carry idList, desc, or exactly {idList, desc} (a move with its placement line)", async () => {
  const { board, db } = linkedScenario();
  const h = harness({ board, db });
  await h.run("plan", "--json");
  const p = h.plan();
  const approve = ["all-updates", ...p.proposals.filter((x) => x.kind === "status").map((x) => x.id), ...p.cards.filter((c) => c.recommendedId).map((c) => c.recommendedId)].join(",");
  assert.equal(await h.run("apply", "--approve", approve, "--apply"), 0);
  const puts = h.trello.calls.filter((c) => c.method === "PUT");
  assert.ok(puts.length > 0);
  const allowed = new Set(["desc", "idList", "desc,idList"]);
  let combined = 0;
  for (const c of puts) {
    const keys = Object.keys(c.body).sort().join(",");
    assert.ok(allowed.has(keys), JSON.stringify(c.body));
    if (keys === "desc,idList") {
      combined++;
      assert.match(c.body.desc, /Placed by sync: .+ \(move unknown\)/, "the move carries its placement line");
    }
  }
  assert.ok(combined > 0, "moves send the placement line in the same PUT");
});

test("placement round trip: a sync move records the list; once the bead is unblocked the card moves back", async () => {
  const { board, db } = linkedScenario();
  const card = cardByName(board, "Android version");
  const bead = db.jits_web.find((b) => b.id === "jits-mafl.4");
  bead.status = "blocked";
  const h = harness({ board, db });
  await h.run("plan", "--json");
  assert.equal(h.plan().updates.find((u) => u.id === `move:${card.shortLink}`).to, "Blocked");
  assert.equal(await h.run("apply", "--approve", "all-updates", "--apply"), 0);
  assert.equal(card.idList, h.board.lists.find((l) => l.name === "Blocked").id);
  assert.match(card.desc, /Placed by sync: Blocked/);

  bead.status = "in_progress"; // engineering unblocked it and is working on it
  await h.run("plan", "--json");
  const p = h.plan();
  assert.equal(p.updates.find((u) => u.id === `move:${card.shortLink}`).to, "In Progress");
  assert.ok(!p.proposals.some((x) => x.id === `status:${card.shortLink}:blocked`), "never proposes undoing the unblock");
  assert.equal(await h.run("apply", "--approve", "all-updates", "--apply"), 0);
  assert.equal(card.idList, h.board.lists.find((l) => l.name === "In Progress").id);
  assert.match(card.desc, /Placed by sync: In Progress/);
  assert.equal(bead.status, "in_progress", "the bead was not touched");

  const n = writeCount(h);
  await h.run("plan", "--json");
  assert.equal(await h.run("apply", "--approve", "all-updates", "--apply"), 0);
  assert.equal(writeCount(h), n, "idempotent");
});

test("placement: a card a person moved into Blocked keeps a status proposal and is not moved", async () => {
  const { board, db } = linkedScenario();
  const h = harness({ board, db });
  const card = cardByName(h.board, "Android version");
  card.desc = "";
  // First sync places the card in Current Sprint.
  db.jits_web.find((b) => b.id === "jits-mafl.4").status = "blocked";
  await h.run("plan", "--json");
  await h.run("apply", "--approve", "all-updates", "--apply");
  db.jits_web.find((b) => b.id === "jits-mafl.4").status = "open";
  await h.run("plan", "--json");
  await h.run("apply", "--approve", "all-updates", "--apply");
  assert.match(card.desc, /Placed by sync: Current Sprint/);
  // Thomas drags it into Blocked.
  h.trello.humanMove(card.id, h.board.lists.find((l) => l.name === "Blocked").id);
  await h.run("plan", "--json");
  const p = h.plan();
  assert.ok(!p.updates.some((u) => u.id === `move:${card.shortLink}`));
  const prop = p.proposals.find((x) => x.id === `status:${card.shortLink}:blocked`);
  assert.equal(prop.recommended, true, "the marker names another list, so a person moved it");
});

for (const [list, deadStatus, liveStatus, to] of [
  ["Done", "closed", "open", "closed"],
  ["Blocked", "blocked", "open", "blocked"],
]) {
  for (const clearFirst of [true, false]) {
    test(`stale marker (${list}, clear ${clearFirst ? "applied" : "not applied"}): out-then-back by a person is a recommended status proposal, not a move`, async () => {
      const { board, db } = linkedScenario();
      const h = harness({ board, db });
      const card = cardByName(h.board, "Android version"); // Current Sprint
      const bead = h.db.jits_web.find((b) => b.id === "jits-mafl.4");
      const listId = (name) => h.board.lists.find((l) => l.name === name).id;
      // 1. The tool moves the card into the list.
      bead.status = deadStatus;
      await h.run("plan", "--json");
      await h.run("apply", "--approve", "all-updates", "--apply");
      assert.equal(card.idList, listId(list));
      assert.match(card.desc, new RegExp(`Placed by sync: ${list} \\(move act\\d+\\)`));
      // 2. Engineering reopens/unblocks; Thomas drags the card to Current Sprint himself.
      bead.status = liveStatus;
      h.trello.humanMove(card.id, listId("Current Sprint"));
      await h.run("plan", "--json");
      let p = h.plan();
      assert.ok(!p.drift.some((d) => d.card.shortLink === card.shortLink), "in sync: open bead in the sprint");
      const clear = p.updates.find((u) => u.id === `block:${card.shortLink}`);
      assert.ok(clear, "a block update clears the stale marker");
      assert.match(clear.block, /Placed by sync: none \(a person (?:has moved this card since|moved this card out of "[^"]+")\)/);
      if (clearFirst) {
        await h.run("apply", "--approve", "all-updates", "--apply");
        assert.doesNotMatch(card.desc, /\(move act/, "the claim is gone");
      }
      // 3. Weeks later Thomas moves the card back into the list.
      h.trello.humanMove(card.id, listId(list));
      await h.run("plan", "--json");
      p = h.plan();
      assert.ok(!p.updates.some((u) => u.id === `move:${card.shortLink}`), "all-updates would not revert Thomas");
      const prop = p.proposals.find((x) => x.id === `status:${card.shortLink}:${to}`);
      assert.ok(prop, "status proposal");
      // Either the "moved by a person" line (clear applied) or the tool's marker with a newer
      // move action (clear not applied) proves a person chose the list: recommended.
      assert.equal(prop.recommended, true, "a person moved it");
      assert.equal(prop.note, undefined);
      const before = card.idList;
      await h.run("apply", "--approve", "all-updates", "--apply");
      assert.equal(card.idList, before, "the card stays where Thomas put it");
      assert.equal(bead.status, liveStatus, "the bead is untouched");
    });
  }
}

// ---- re-review 3: only a verified move action counts -------------------------------------

/** Linked "Android version" (Current Sprint, jits-mafl.4) with a mutable bead and list helper. */
function moveScenario(opts = {}) {
  const { board, db } = linkedScenario();
  const h = harness({ board, db, ...opts });
  const card = cardByName(h.board, "Android version");
  const bead = h.db.jits_web.find((b) => b.id === "jits-mafl.4");
  const listId = (name) => h.board.lists.find((l) => l.name === name).id;
  return { h, card, bead, listId };
}

const PERSON_LINE = /Placed by sync: none \(a person (?:has moved this card since|moved this card out of "[^"]+")\)/;

for (const [name, actions] of [
  ["empty actions response", () => []],
  ["an older move into the same list", (_id, newest) => [{ ...newest, id: "actOLD", date: "2020-01-01T00:00:00.000Z" }]],
  ["the newest move went to another list", (_id, newest) => [{ ...newest, id: "actELSE", data: { listAfter: { id: "someOtherList" } } }]],
  ["the newest move was made by another member", (_id, newest) => [{ ...newest, id: "actOTHER", idMemberCreator: "memHUMAN" }]],
  ["a throwing read (HTTP 500)", () => 500],
]) {
  test(`unverified move action (${name}): move succeeds, placement unknown, later proposal not recommended, never "person moved"`, async () => {
    const { h, card, bead, listId } = moveScenario();
    bead.status = "blocked";
    await h.run("plan", "--json");
    h.hooks.actions = actions;
    assert.equal(await h.run("apply", "--approve", "all-updates", "--apply"), 0, "the move is not a failure");
    h.hooks.actions = null;
    assert.equal(card.idList, listId("Blocked"));
    assert.ok(h.log().some((e) => e.action === "trello.move"), "the move is recorded");
    assert.match(h.output(), /placement recorded as unknown/);
    assert.match(card.desc, /Placed by sync: Blocked \(move unknown\)/);
    // Engineering unblocks the bead: the tool cannot prove it placed the card, so no move,
    // and the proposal to re-block is not recommended.
    bead.status = "in_progress";
    await h.run("plan", "--json");
    const p = h.plan();
    assert.ok(!p.updates.some((u) => u.id === `move:${card.shortLink}`));
    const prop = p.proposals.find((x) => x.id === `status:${card.shortLink}:blocked`);
    assert.equal(prop.recommended, false);
    assert.match(prop.note, /could not be confirmed/);
    for (const u of p.updates.filter((x) => x.kind === "block")) assert.doesNotMatch(u.block, PERSON_LINE);
    await h.run("apply", "--approve", "all-updates", "--apply");
    assert.match(card.desc, /Placed by sync: Blocked \(move unknown\)/, "the unknown marker is kept, not rewritten");
    assert.equal(bead.status, "in_progress");
  });
}

test("verified move: the action is checked against /members/me, the target list and the time of the PUT", async () => {
  const { h, card, bead } = moveScenario();
  bead.status = "blocked";
  const me = () => h.trello.calls.filter((c) => c.path === "/1/members/me").length;
  await h.run("plan", "--json");
  assert.ok(me() <= 1, "at most once in the plan run");
  const before = me();
  await h.run("apply", "--approve", "all-updates", "--apply");
  assert.match(card.desc, /Placed by sync: Blocked \(move act\d+\)/);
  const q = h.trello.calls.find((c) => c.path.endsWith("/actions")).query;
  assert.equal(q.filter, "updateCard:idList,moveCardToBoard");
  assert.equal(q.limit, "1");
  assert.equal(me() - before, 1, "member id read once per run");
});

test("a round trip through another board (moveCardToBoard) counts as a newer move: recommended proposal", async () => {
  const { h, card, bead } = moveScenario();
  bead.status = "blocked";
  await h.run("plan", "--json");
  await h.run("apply", "--approve", "all-updates", "--apply");
  bead.status = "in_progress";
  h.hooks.actions = () => [{ id: "actBOARD", type: "moveCardToBoard", date: new Date().toISOString(), data: {} }];
  await h.run("plan", "--json");
  const p = h.plan();
  assert.ok(!p.updates.some((u) => u.id === `move:${card.shortLink}`));
  assert.equal(p.proposals.find((x) => x.id === `status:${card.shortLink}:blocked`).recommended, true);
});

test("a failed latest-move read during plan warns, treats the placement as unknown and does not abort", async () => {
  const { h, card, bead } = moveScenario();
  bead.status = "blocked";
  await h.run("plan", "--json");
  await h.run("apply", "--approve", "all-updates", "--apply");
  bead.status = "in_progress";
  h.hooks.actions = () => 500;
  assert.equal(await h.run("plan", "--json"), 0);
  const p = h.plan();
  assert.ok(p.warnings.some((w) => w.kind === "move-read-failed" && w.card === card.shortLink));
  assert.ok(!p.updates.some((u) => u.id === `move:${card.shortLink}`));
  const prop = p.proposals.find((x) => x.id === `status:${card.shortLink}:blocked`);
  assert.equal(prop.recommended, false);
  for (const u of p.updates.filter((x) => x.kind === "block")) assert.doesNotMatch(u.block, PERSON_LINE);
});

// ---- re-review 4: move and placement line are one write ----------------------------------

test("marker write skipped (live description unreadable): the card still moves, the old marker is not taken for a person's move", async () => {
  let failDescRead = false;
  const wrapFetch = (f) => async (url, init = {}) => {
    const u = new URL(url);
    // Only the read before the move fails; later reads (the block item) work again.
    if (init.method === "PUT" && init.body?.includes('"idList"')) failDescRead = false;
    if (failDescRead && (init.method ?? "GET") === "GET" && /^\/1\/cards\/[^/]+$/.test(u.pathname)) {
      return { status: 500, ok: false, headers: { get: () => null }, text: async () => "server error" };
    }
    return f(url, init);
  };
  const { h, card, bead, listId } = moveScenario({ wrapFetch });
  // Two verified tool moves: into Blocked, then back to Current Sprint (marker: Current Sprint).
  bead.status = "blocked";
  await h.run("plan", "--json");
  await h.run("apply", "--approve", "all-updates", "--apply");
  bead.status = "open";
  await h.run("plan", "--json");
  await h.run("apply", "--approve", "all-updates", "--apply");
  assert.match(card.desc, /Placed by sync: Current Sprint \(move act\d+\)/);
  // Blocked again, but the description cannot be read: move without the marker.
  bead.status = "blocked";
  await h.run("plan", "--json");
  failDescRead = true;
  const putsBefore = h.trello.calls.filter((c) => c.method === "PUT").length;
  assert.equal(await h.run("apply", "--approve", "all-updates", "--apply"), 0);
  failDescRead = false;
  assert.equal(card.idList, listId("Blocked"));
  const movePut = h.trello.calls.filter((c) => c.method === "PUT").slice(putsBefore).find((c) => c.path === `/1/cards/${card.id}`);
  assert.deepEqual(Object.keys(movePut.body), ["idList"]);
  assert.match(h.output(), /placement line not written .*could not read the live description/);
  assert.match(card.desc, /Placed by sync: Current Sprint \(move act\d+\)/, "the old marker is still there");
  // Engineering unblocks: card in Blocked, marker says Current Sprint, latest move by the
  // token's member -> unknown: no move, no recommended re-block, marker not rewritten.
  bead.status = "in_progress";
  await h.run("plan", "--json");
  const p = h.plan();
  assert.ok(!p.updates.some((u) => u.id === `move:${card.shortLink}`));
  const prop = p.proposals.find((x) => x.id === `status:${card.shortLink}:blocked`);
  assert.equal(prop.recommended, false);
  for (const u of p.updates.filter((x) => x.kind === "block")) assert.doesNotMatch(u.block, PERSON_LINE);
});

test("marker write skipped (description over Trello's limit): the card moves with an idList-only PUT and later proposals are not recommended", async () => {
  const { h, card, bead, listId } = moveScenario();
  card.desc = "x".repeat(16384 - 40); // room for no synced section
  bead.status = "blocked";
  await h.run("plan", "--json");
  const putsBefore = h.trello.calls.filter((c) => c.method === "PUT").length;
  assert.equal(await h.run("apply", "--approve", "all-updates", "--apply"), 0);
  assert.equal(card.idList, listId("Blocked"));
  const puts = h.trello.calls.filter((c) => c.method === "PUT").slice(putsBefore).filter((c) => c.path === `/1/cards/${card.id}`);
  assert.deepEqual(Object.keys(puts[0].body), ["idList"]);
  assert.ok(puts.every((c) => !("desc" in c.body)), "no description write");
  assert.match(h.output(), /placement line not written .*exceed/);
  bead.status = "in_progress";
  await h.run("plan", "--json");
  const prop = h.plan().proposals.find((x) => x.id === `status:${card.shortLink}:blocked`);
  assert.equal(prop.recommended, false);
});

test("marker write failed: a failed combined PUT moves nothing; a failed id fill-in leaves (move unknown)", async () => {
  // 1. The one PUT carrying idList + desc fails: the card is not moved and nothing is half-done.
  {
    const { h, card, bead, listId } = moveScenario({ failWrite: (m, _p, body) => m === "PUT" && body.idList && body.desc !== undefined });
    const before = card.desc;
    bead.status = "blocked";
    await h.run("plan", "--json");
    assert.equal(await h.run("apply", "--approve", "all-updates", "--apply"), 1);
    assert.equal(card.idList, listId("Current Sprint"));
    assert.equal(card.desc, before);
  }
  // 2. The follow-up desc write with the verified id fails: the move stands, marker unknown.
  {
    const { h, card, bead, listId } = moveScenario({ failWrite: (m, _p, body) => m === "PUT" && !body.idList && /\(move act\d+\)/.test(body.desc ?? "") });
    bead.status = "blocked";
    await h.run("plan", "--json");
    assert.equal(await h.run("apply", "--approve", "all-updates", "--apply"), 0);
    assert.equal(card.idList, listId("Blocked"));
    assert.match(card.desc, /Placed by sync: Blocked \(move unknown\)/);
    assert.match(h.output(), /could not write the move id/);
    bead.status = "in_progress";
    await h.run("plan", "--json");
    const p = h.plan();
    assert.ok(!p.updates.some((u) => u.id === `move:${card.shortLink}`));
    assert.equal(p.proposals.find((x) => x.id === `status:${card.shortLink}:blocked`).recommended, false);
  }
});

test("N-c: a create whose description changed since the plan was saved is skipped", async () => {
  const h = harness();
  await h.run("plan", "--json");
  const card = cardByName(h.board, "Bluetooth");
  card.desc = "Thomas added details after the plan.";
  assert.equal(await h.run("apply", "--approve", `create:${card.shortLink}`, "--apply"), 0);
  assert.equal(writeCount(h), 0);
  assert.match(h.output(), /changed since the plan was saved/);
});

// ---- In Progress list and summaries (2026-12-09) ----------------------------------------

test("setup-board creates In Progress right after Current Sprint and moves no existing list", async () => {
  const h = harness();
  const before = h.board.lists.map((l) => ({ ...l }));
  assert.equal(await h.run("setup-board"), 0);
  assert.match(h.output(), /WOULD .*create list "In Progress" \(role in_progress\) after "Current Sprint"/);
  assert.equal(await h.run("setup-board", "--apply"), 0);
  const post = h.trello.writes().find((c) => c.path === "/1/lists" && c.body.name === "In Progress");
  assert.equal(post.body.pos, (16384 + 32768) / 2, "between Current Sprint and Critical Bug Fixes");
  for (const name of ["Blocked", "Done"]) assert.equal(h.trello.writes().find((c) => c.body?.name === name).body.pos, "bottom");
  assert.ok(!h.trello.writes().some((c) => c.method === "PUT"), "no existing list renamed or moved");
  for (const l of before) assert.deepEqual(h.board.lists.find((x) => x.id === l.id), l);
  const n = writeCount(h);
  assert.equal(await h.run("setup-board", "--apply"), 0);
  assert.equal(writeCount(h), n, "second run creates nothing");
});

test("positionAfter: midpoint, past the last list, bottom when missing", async () => {
  const { positionAfter } = await import("../lib/setup.mjs");
  const lists = [
    { name: "B", pos: 300 },
    { name: "A", pos: 100 },
    { name: "Gone", pos: 200, closed: true },
  ];
  assert.equal(positionAfter(lists, "A"), 200, "closed lists are ignored");
  assert.equal(positionAfter(lists, "b"), 300 + 16384);
  assert.equal(positionAfter(lists, "Nope"), "bottom");
});

test("config: a list's after must name a configured list", async () => {
  const { normalizeConfig } = await import("../lib/config.mjs");
  const raw = JSON.parse(readFileSync(new URL("../config.json", import.meta.url), "utf8"));
  raw.lists["In Progress"].after = "Nowhere";
  assert.throws(() => normalizeConfig(raw), /after "Nowhere" is not a configured list/);
});

test("summary: shows the sections; --what/--how dry run writes nothing; --apply keeps the rest of the description", async () => {
  const db = loadBeads();
  const bead = db.jits_web.find((b) => b.id === "jits-mafl.4");
  const original = bead.description;
  const h = harness({ db });
  assert.equal(await h.run("summary", "jits-mafl.4"), 0);
  assert.match(h.output(), /## What it is\n\(missing\)/);
  assert.equal(await h.run("summary", "jits-mafl.4", "--what", "The app on Android phones."), 0);
  assert.equal(h.bd.writes().length, 0);
  assert.match(h.output(), /WOULD \[summary:jits-mafl\.4\] set "What it is" on jits-mafl\.4: 0 line\(s\) removed, 3 added/);
  assert.equal(await h.run("summary", "jits-mafl.4", "--what", "The app on Android phones.", "--how", "Install it from Google Play.", "--apply"), 0);
  const w = h.bd.writes();
  assert.equal(w.length, 1);
  assert.equal(w[0].args[0], "update");
  assert.ok(w[0].args[2].startsWith("--description="));
  assert.equal(bead.description, `${original}\n\n## What it is\nThe app on Android phones.\n\n## How it works\nInstall it from Google Play.`);
  assert.equal(h.trello.calls.length, 0, "summary never talks to Trello");
  assert.equal(await h.run("summary", "jits-mafl.4", "--what", "The app on Android phones.", "--apply"), 0);
  assert.equal(h.bd.writes().length, 1, "unchanged text writes nothing");
  assert.equal(h.log().filter((e) => e.action === "bead.summary").length, 1);
});

test("summary: usage errors exit 2 (no bead, unknown prefix, empty text)", async () => {
  const h = harness();
  assert.equal(await h.run("summary"), 2);
  assert.equal(await h.run("summary", "abc-1", "--what", "x"), 2);
  assert.equal(await h.run("summary", "jits-mafl.4", "--what", "  "), 2);
  assert.equal(await h.run("summary", "jits-nope", "--what", "x"), 1);
  assert.equal(h.bd.writes().length, 0);
});

test("apply all-updates upgrades an old-format section on the board, then is idempotent", async () => {
  const { board, db } = linkedScenario();
  const card = cardByName(board, "Android version");
  card.desc = [
    "Thomas: needs Play Store listing too.",
    "",
    "---",
    "**Engineering (synced from beads)**",
    "- `jits-mafl.4` · Open · P1 · Android QA, testing and tuning",
    "_Synced from beads by trello-sync. Edits in this section are overwritten._",
  ].join("\n");
  const h = harness({ board, db });
  await h.run("plan", "--json");
  assert.ok(h.plan().updates.some((u) => u.id === `block:${card.shortLink}` && u.replaces));
  assert.equal(await h.run("apply", "--approve", "all-updates", "--apply"), 0);
  assert.match(card.desc, /^Thomas: needs Play Store listing too\.\n\n---\n\*\*Summary \(synced from beads\)\*\*\nEngineering: /, "no What it is until it is written (no fallback)");
  assert.doesNotMatch(card.desc, /Engineering \(synced from beads\)/);
  assert.match(card.desc, /Engineering: Open: `jits-mafl\.4`/);
  await h.run("plan", "--json");
  assert.ok(!h.plan().updates.some((u) => u.id === `block:${card.shortLink}`));
});

test("in progress round trip through apply: Current Sprint -> In Progress -> (reopened) Current Sprint", async () => {
  const { board, db } = linkedScenario();
  const card = cardByName(board, "Android version");
  const bead = db.jits_web.find((b) => b.id === "jits-mafl.4");
  const h = harness({ board, db });
  const listId = (name) => h.board.lists.find((l) => l.name === name).id;
  bead.status = "in_progress";
  await h.run("plan", "--json");
  assert.equal(await h.run("apply", "--approve", "all-updates", "--apply"), 0);
  assert.equal(card.idList, listId("In Progress"));
  assert.match(card.desc, /Placed by sync: In Progress \(move act\d+\)/);
  bead.status = "open";
  await h.run("plan", "--json");
  assert.equal(h.plan().updates.find((u) => u.id === `move:${card.shortLink}`).to, "Current Sprint");
  assert.equal(await h.run("apply", "--approve", "all-updates", "--apply"), 0);
  assert.equal(card.idList, listId("Current Sprint"));
  assert.equal(h.bd.writes().length, 0, "beads are never written by all-updates");
});

test("summary dry run prints the removed and added lines and keeps text after the section", async () => {
  const db = loadBeads();
  const bead = db.jits_web.find((b) => b.id === "jits-mafl.4");
  bead.description = "Intro.\n\n## What it is\nOld what.\n\nEngineering notes paragraph, no heading.\n- acceptance 1";
  const before = bead.description;
  const h = harness({ db });
  assert.equal(await h.run("summary", "jits-mafl.4", "--what", "New what."), 0);
  assert.match(h.output(), /\n {2}- Old what\.\n {2}\+ New what\./);
  assert.equal(bead.description, before, "dry run");
  assert.equal(await h.run("summary", "jits-mafl.4", "--what", "New what.", "--apply"), 0);
  assert.equal(bead.description, "Intro.\n\n## What it is\nNew what.\n\nEngineering notes paragraph, no heading.\n- acceptance 1");
  assert.equal(await h.run("summary", "jits-mafl.4", "--how", "One.\n\nTwo.", "--apply"), 2, "multi-paragraph text is refused");
});

test("summary --apply aborts when the description changed after it was read (compare-and-swap)", async () => {
  const db = loadBeads();
  const bead = db.jits_web.find((b) => b.id === "jits-mafl.4");
  const h = harness({ db });
  const inner = h.deps.runner;
  let shows = 0;
  h.deps.runner = (args, o) => {
    if (args[0] === "show" && ++shows === 2) bead.description += "\n\nTyped by someone else.";
    return inner(args, o);
  };
  assert.equal(await h.run("summary", "jits-mafl.4", "--what", "X.", "--apply"), 1);
  assert.match(h.output(), /changed while the summary was being prepared; nothing written/);
  assert.equal(h.bd.writes().length, 0);
  assert.match(bead.description, /Typed by someone else\.$/);
});

test("summary refuses a description over bd's 65535-byte limit with a clear error", async () => {
  const db = loadBeads();
  db.jits_web.find((b) => b.id === "jits-mafl.4").description = "é".repeat(32760); // 65520 bytes
  const h = harness({ db });
  assert.equal(await h.run("summary", "jits-mafl.4", "--what", "A short summary.", "--apply"), 1);
  assert.match(h.output(), /over bd's 65535-byte limit/);
  assert.equal(h.bd.writes().length, 0);
});

// Re-review blocker: a card a PERSON put into In Progress and later took out stays out.
for (const variant of ["no placement line", "old person-moved line", "no synced section"]) {
  test(`person in, person out of In Progress (${variant}): the card is not dragged back`, async () => {
    const { board, db } = linkedScenario();
    const card = cardByName(board, "Android version"); // Current Sprint, jits-mafl.4 open
    const bead = db.jits_web.find((b) => b.id === "jits-mafl.4");
    if (variant === "old person-moved line") {
      card.desc = `Thomas's note.\n\n---\n**Summary (synced from beads)**\nEngineering: Open: \`jits-mafl.4\`\nPlaced by sync: none (a person moved this card out of "Done")\n_Synced from beads by trello-sync. Edits in this section are overwritten._`;
    }
    const h = harness({ board, db });
    const listId = (name) => h.board.lists.find((l) => l.name === name).id;
    // 1. Thomas drags the card into In Progress; the proposal is approved.
    h.trello.humanMove(card.id, listId("In Progress"));
    if (variant === "no synced section") {
      bead.status = "in_progress"; // engineering started it; nothing was ever written on the card
    } else {
      await h.run("plan", "--json");
      assert.ok(h.plan().proposals.some((x) => x.id === `status:${card.shortLink}:in_progress`));
      assert.equal(await h.run("apply", "--approve", `status:${card.shortLink}:in_progress`, "--apply"), 0);
      assert.equal(bead.status, "in_progress");
    }
    // 2. Thomas takes it back out to Current Sprint (the same member as the token in one case).
    h.trello.humanMove(card.id, listId("Current Sprint"), variant === "no placement line" ? "memTOOL" : "memHUMAN");
    await h.run("plan", "--json");
    const p = h.plan();
    assert.ok(!p.updates.some((u) => u.id === `move:${card.shortLink}`), "no move back to In Progress");
    const d = p.drift.find((x) => x.card.shortLink === card.shortLink);
    assert.equal(d.resolution, "kept");
    assert.equal(await h.run("apply", "--approve", "all-updates", "--apply"), 0);
    assert.equal(card.idList, listId("Current Sprint"), "all-updates leaves it where Thomas put it");
  });
}

test("a linked sprint card's latest move is read only while an In Progress list exists", async () => {
  const { board, db } = linkedScenario();
  const card = cardByName(board, "Android version");
  const h = harness({ board, db });
  await h.run("plan", "--json");
  assert.ok(h.trello.calls.some((c) => c.path === `/1/cards/${card.id}/actions`));
  const { board: b2, db: d2 } = linkedScenario();
  b2.lists = b2.lists.filter((l) => l.name !== "In Progress");
  const h2 = harness({ board: b2, db: d2 });
  await h2.run("plan", "--json");
  assert.ok(!h2.trello.calls.some((c) => c.path.endsWith("/actions")), "no extra reads without In Progress");
});

test("a move out of In Progress that is the tool's own verified move does not block following the work", async () => {
  const { board, db } = linkedScenario();
  const card = cardByName(board, "Android version");
  const bead = db.jits_web.find((b) => b.id === "jits-mafl.4");
  const h = harness({ board, db });
  bead.status = "in_progress";
  await h.run("plan", "--json");
  await h.run("apply", "--approve", "all-updates", "--apply"); // tool: Sprint -> In Progress
  bead.status = "open";
  await h.run("plan", "--json");
  await h.run("apply", "--approve", "all-updates", "--apply"); // tool: In Progress -> Sprint
  bead.status = "in_progress";
  await h.run("plan", "--json");
  assert.equal(h.plan().updates.find((u) => u.id === `move:${card.shortLink}`).to, "In Progress");
});
