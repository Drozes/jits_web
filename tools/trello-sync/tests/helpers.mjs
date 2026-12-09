// Test doubles: an in-memory Trello API behind a fetch function, and an in-memory bd.
// Nothing here touches the network or a real beads database.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { normalizeConfig } from "../lib/config.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const FIXTURES = join(HERE, "fixtures");
const readJson = (name) => JSON.parse(readFileSync(join(FIXTURES, name), "utf8"));

export const loadBoard = () => readJson("board.json");
export const loadBeads = () => ({ jits_web: readJson("beads-jits_web.json"), jr_be: readJson("beads-jr_be.json") });
export const rawConfig = () => JSON.parse(readFileSync(join(HERE, "..", "config.json"), "utf8"));
export const testConfig = (patch = {}) =>
  normalizeConfig({ ...rawConfig(), ...patch, beadsRepos: { jits_web: "/fake/jits_web", jr_be: "/fake/jr_be" } });

/** All beads tagged with their repo, as Beads.listAll() returns them. */
export const allBeads = (db = loadBeads()) =>
  Object.entries(db).flatMap(([repo, arr]) => arr.map((b) => ({ ...b, repo, labels: b.labels ?? [] })));

export const cardByName = (board, prefix) => board.cards.find((c) => c.name.startsWith(prefix));
export const listByName = (board, name) => board.lists.find((l) => l.name === name);

/** Add a list (e.g. Done) and a label to a board in place. */
export function addList(board, name) {
  const l = { id: `list${board.lists.length + 1}`.padEnd(24, "0"), name, closed: false, pos: 99999 };
  board.lists.push(l);
  return l;
}
export function addLabel(board, name, color = "sky") {
  const l = { id: `label${board.labels.length + 1}`.padEnd(24, "0"), idBoard: board.id, name, color };
  board.labels.push(l);
  return l;
}

/**
 * In-memory Trello. `fetch` serves the board and applies writes to it; `calls` records
 * every request ({method, path, body, authorization}).
 */
/**
 * `actions(cardId, newest)` overrides the /cards/{id}/actions answer (return an array, or a
 * number for an HTTP error status) to simulate odd Trello responses.
 */
export function mockTrello(board, { failFirst = [], failWrite = () => false, actions = null, memberId = "memTOOL" } = {}) {
  const calls = [];
  const fails = [...failFirst];
  let n = 0;
  // cardId -> list-move actions, oldest first (Trello's updateCard:idList actions).
  const moves = new Map();
  const recordMove = (cardId, listAfter, idMemberCreator = memberId, listBefore = null) =>
    moves.set(cardId, [
      ...(moves.get(cardId) ?? []),
      {
        id: `act${String(++n).padStart(6, "0")}`,
        type: "updateCard",
        date: new Date().toISOString(),
        idMemberCreator,
        data: { listAfter: { id: listAfter }, ...(listBefore ? { listBefore: { id: listBefore } } : {}) },
      },
    ]);
  const json = (status, body, headers = {}) => ({
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (k) => headers[k.toLowerCase()] ?? null },
    text: async () => (body === undefined ? "" : JSON.stringify(body)),
  });
  const fetch = async (url, init = {}) => {
    const u = new URL(url);
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ method, path: u.pathname, query: Object.fromEntries(u.searchParams), body, authorization: init.headers?.Authorization });
    if (fails.length) return json(fails.shift(), { error: "API_TOKEN_LIMIT_EXCEEDED" }, { "retry-after": "0" });
    const p = u.pathname.replace(/^\/1/, "");
    if (method !== "GET" && failWrite(method, p, body)) return json(400, "invalid value for desc");
    let m;
    if (method === "GET" && (m = p.match(/^\/boards\/([^/]+)$/))) {
      if (m[1] !== board.shortLink && m[1] !== board.id) return json(404, "board not found");
      return json(200, structuredClone(board));
    }
    if (method === "GET" && /^\/boards\/[^/]+\/cards\/open$/.test(p)) return json(200, []);
    if (method === "PUT" && (m = p.match(/^\/cards\/([^/]+)$/))) {
      const c = board.cards.find((x) => x.id === m[1]);
      if (!c) return json(404, "card not found");
      const before = c.idList;
      Object.assign(c, body);
      if (body.idList) recordMove(c.id, body.idList, memberId, before);
      return json(200, c);
    }
    if (method === "GET" && (m = p.match(/^\/cards\/([^/]+)\/actions$/))) {
      const list = moves.get(m[1]) ?? [];
      if (actions) {
        const r = actions(m[1], list.at(-1) ?? null, list);
        if (r !== undefined)
          return typeof r === "number" ? json(r, "server error") : json(200, r);
      }
      return json(200, list.length ? [list.at(-1)] : []);
    }
    if (method === "GET" && p === "/members/me") {
      return memberId ? json(200, { id: memberId }) : json(404, "not found");
    }
    if (method === "GET" && (m = p.match(/^\/cards\/([^/]+)$/))) {
      const c = board.cards.find((x) => x.id === m[1]);
      if (!c) return json(404, "card not found");
      return json(200, { id: c.id, desc: c.desc });
    }
    if (method === "POST" && (m = p.match(/^\/cards\/([^/]+)\/idLabels$/))) {
      const c = board.cards.find((x) => x.id === m[1]);
      // Like the real API: adding a label that is already on the card is a 400.
      if ((c.idLabels ?? []).includes(body.value)) return { ...json(400, undefined), text: async () => "that label is already on the card" };
      c.idLabels = [...(c.idLabels ?? []), body.value];
      return json(200, c.idLabels);
    }
    if (method === "DELETE" && (m = p.match(/^\/cards\/([^/]+)\/idLabels\/([^/]+)$/))) {
      const c = board.cards.find((x) => x.id === m[1]);
      c.idLabels = (c.idLabels ?? []).filter((x) => x !== m[2]);
      return json(200, []);
    }
    if (method === "POST" && p === "/lists") {
      const l = { id: `newlist${++n}`.padEnd(24, "0"), name: body.name, closed: false, pos: 1e6 };
      board.lists.push(l);
      return json(200, l);
    }
    if (method === "POST" && p === "/labels") {
      const l = { id: `newlabel${++n}`.padEnd(24, "0"), name: body.name, color: body.color, idBoard: board.id };
      board.labels.push(l);
      return json(200, l);
    }
    return json(404, `no route ${method} ${p}`);
  };
  const writes = () => calls.filter((c) => c.method !== "GET");
  /** A person drags a card to another list in the Trello UI (a new list-move action). */
  const humanMove = (cardId, listId, member = "memHUMAN") => {
    const c = board.cards.find((x) => x.id === cardId);
    const before = c.idList;
    c.idList = listId;
    recordMove(cardId, listId, member, before);
  };
  return { fetch, calls, writes, board, humanMove, moves };
}

/**
 * In-memory bd. Supports list, show, update (--external-ref/--status/--description=), close
 * and create.
 * `failStatusUpdate: true` makes every `update --status` fail (exit 1).
 */
export function mockBd(db = loadBeads(), { failStatusUpdate = false } = {}) {
  const calls = [];
  const repoOf = (cwd) => cwd.split("/").pop();
  let seq = 0;
  const runner = (args, { cwd }) => {
    calls.push({ args, cwd });
    const repo = repoOf(cwd);
    const issues = db[repo];
    if (!issues) return { status: 1, stdout: "", stderr: `no beads database at ${cwd}` };
    const flag = (name) => {
      const i = args.indexOf(name);
      return i === -1 ? undefined : args[i + 1];
    };
    const [cmd] = args;
    const find = (id) => issues.find((i) => i.id === id);
    if (cmd === "list") return { status: 0, stdout: JSON.stringify(issues), stderr: "" };
    if (cmd === "show") {
      const b = find(args[1]);
      return b ? { status: 0, stdout: JSON.stringify([b]), stderr: "" } : { status: 1, stdout: "", stderr: `issue ${args[1]} not found` };
    }
    if (cmd === "update") {
      const b = find(args[1]);
      if (!b) return { status: 1, stdout: "", stderr: `issue ${args[1]} not found` };
      if (failStatusUpdate && flag("--status")) return { status: 1, stdout: "", stderr: "database is locked" };
      if (flag("--external-ref") !== undefined) b.external_ref = flag("--external-ref");
      if (flag("--status")) b.status = flag("--status");
      const desc = args.find((a) => a.startsWith("--description="));
      if (desc !== undefined) b.description = desc.slice("--description=".length);
      return { status: 0, stdout: JSON.stringify([b]), stderr: "" };
    }
    if (cmd === "close") {
      const b = find(args[1]);
      b.status = "closed";
      b.close_reason = flag("--reason");
      return { status: 0, stdout: JSON.stringify([b]), stderr: "" };
    }
    if (cmd === "create") {
      const prefix = repo === "jr_be" ? "jr_be-" : "jits-";
      const b = {
        id: `${prefix}new${++seq}`,
        title: flag("--title"),
        description: flag("--description") ?? "",
        status: "open",
        priority: Number(flag("--priority")),
        issue_type: flag("--type"),
        labels: (flag("--labels") ?? "").split(",").filter(Boolean),
        external_ref: flag("--external-ref"),
      };
      issues.push(b);
      return { status: 0, stdout: JSON.stringify(b), stderr: "" };
    }
    return { status: 1, stdout: "", stderr: `mock bd: unsupported ${cmd}` };
  };
  const writes = () => calls.filter((c) => c.args[0] !== "list" && c.args[0] !== "show");
  return { runner, calls, writes, db };
}

/**
 * A board after setup-board (Done, Blocked, the configured labels) with a set of linked
 * card/bead pairs covering every list role and every drift case:
 *   Android version        Current Sprint  <- jits-mafl.4 open          in sync, needs block+label
 *   User profiles...       Current Sprint  <- jits-a4fw closed           beads win: move to Done
 *   Registration...        Critical Bug Fixes       <- jits-nvw3 open bug         in sync
 *   ELO RATED Seasons      Ideas           <- jits-02vo.9 deferred       in sync
 *   Gi version...          Ideas           <- jits-k3m1 in_progress      beads win: move to Current Sprint
 *   Automation pathways... Marketing       <- jr_be-dd4 open             in sync
 *   Erase dummy data       Done (Thomas)   <- jr_be-p9x open             Trello-led: propose close
 *   Statistics page        Blocked         <- jits-r75.2 open            Trello-led: propose blocked
 *   Merit based...         Current Sprint  <- jits-d7n deferred*         Trello-led: propose open
 * (*jits-d7n is set to deferred for this scenario.)
 */
export function linkedScenario() {
  const board = loadBoard();
  const db = loadBeads();
  const done = addList(board, "Done");
  const blocked = addList(board, "Blocked");
  addList(board, "In Progress").pos = 20000; // between Current Sprint and Critical Bug Fixes
  for (const n of ["Mobile", "Web", "Backend", "Marketing", "Launch blocker", "Needs decision"]) addLabel(board, n);
  addLabel(board, "Bug", "yellow");
  addLabel(board, "Linked to beads");
  const link = (cardPrefix, beadId) => {
    const card = cardByName(board, cardPrefix);
    const bead = [...db.jits_web, ...db.jr_be].find((b) => b.id === beadId);
    bead.external_ref = `trello:${card.shortLink}`;
    return card;
  };
  link("Android version", "jits-mafl.4");
  link("User profiles", "jits-a4fw");
  link("Registration", "jits-nvw3");
  link("ELO RATED Seasons", "jits-02vo.9");
  link("Gi version", "jits-k3m1");
  link("Automation pathways", "jr_be-dd4");
  link("Erase dummy data", "jr_be-p9x").idList = done.id;
  link("Statistics page", "jits-r75.2").idList = blocked.id;
  link("Merit based", "jits-d7n").idList = listByName(board, "Current Sprint").id; // Thomas pulled it in
  db.jits_web.find((b) => b.id === "jits-d7n").status = "deferred";
  return { board, db };
}
