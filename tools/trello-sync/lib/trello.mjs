// Minimal Trello REST client (https://api.trello.com/1) on global fetch.
//
// Credentials travel ONLY in the Authorization header
// (`OAuth oauth_consumer_key="…", oauth_token="…"`), never in the URL, so request URLs are
// safe to print and log. Network errors are rethrown without the underlying message (undici
// can quote an invalid header value, which would hold the credentials). 429 responses are
// retried with exponential backoff that honours Retry-After; 5xx responses are retried only
// for GET, PUT and DELETE, never for POST: a POST that failed with 5xx may still have been
// applied, so retrying could create a duplicate list or label. Every write goes through one
// `write()` funnel so tests can assert that dry runs make zero write calls.

import { spawnSync } from "node:child_process";

import { findBlock, readPlacement } from "./block.mjs";

export const API = "https://api.trello.com/1";
export { DESC_MAX } from "./block.mjs";

const CREDENTIAL_RE = /^[A-Za-z0-9]+$/;

/**
 * Read credentials from env, falling back to the macOS Keychain. Values are trimmed and must
 * be plain alphanumeric, so a stray newline can never reach the Authorization header.
 * Errors never include the values.
 */
export function loadCredentials({ env = process.env, keychain = readKeychain } = {}) {
  const key = String(env.TRELLO_API_KEY || keychain("elo-trello-key") || "").trim();
  const token = String(env.TRELLO_TOKEN || keychain("elo-trello-token") || "").trim();
  if (!key || !token) {
    throw new Error(
      "Trello credentials not found. Set TRELLO_API_KEY and TRELLO_TOKEN, or store them in the " +
        "macOS Keychain as generic passwords with service names elo-trello-key and elo-trello-token.",
    );
  }
  if (!CREDENTIAL_RE.test(key) || !CREDENTIAL_RE.test(token)) {
    throw new Error("Trello credentials are malformed: the API key and the token must contain only letters and digits.");
  }
  return { key, token };
}

/**
 * Keychain lookup: the item `trello-sync auth` writes (service + account "elo") first, then
 * any item with that service name (for items added by hand under another account).
 */
export function readKeychain(service, { spawn = spawnSync, platform = process.platform } = {}) {
  if (platform !== "darwin") return "";
  for (const args of [
    ["find-generic-password", "-s", service, "-a", "elo", "-w"],
    ["find-generic-password", "-s", service, "-w"],
  ]) {
    const r = spawn("security", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    if (r.status === 0 && String(r.stdout ?? "").trim()) return String(r.stdout).trim();
  }
  return "";
}

const CARD_FIELDS = "name,desc,idList,idLabels,labels,shortLink,shortUrl,url,closed,dateLastActivity";
const PAGE = 1000;

/** Mongo ObjectId creation time (seconds) from its first 8 hex chars. */
const idTime = (id) => parseInt(String(id).slice(0, 8), 16) || 0;

export class TrelloClient {
  /**
   * @param {{ credentials?: {key:string, token:string}, fetch?: typeof fetch,
   *           sleep?: (ms:number)=>Promise<void>, maxRetries?: number, log?: (s:string)=>void }} opts
   */
  constructor({ credentials, fetch: f = globalThis.fetch, sleep, maxRetries = 5, log = () => {} } = {}) {
    this.credentials = credentials;
    this.fetch = f;
    this.sleep = sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.maxRetries = maxRetries;
    this.log = log;
    this.writeCount = 0;
  }

  headers(json) {
    const h = { Accept: "application/json" };
    if (this.credentials) {
      h.Authorization = `OAuth oauth_consumer_key="${this.credentials.key}", oauth_token="${this.credentials.token}"`;
    }
    if (json) h["Content-Type"] = "application/json";
    return h;
  }

  /** Remove the key and token from any text that might be shown or logged (a backstop). */
  scrub(text) {
    let t = String(text ?? "");
    // Real keys and tokens are 32+ chars; the length floor keeps short test values from
    // mangling ordinary words.
    for (const v of [this.credentials?.key, this.credentials?.token]) if (v && v.length >= 8) t = t.split(v).join("***");
    return t;
  }

  async request(method, path, { query, body } = {}) {
    const url = new URL(API + path);
    for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined) url.searchParams.set(k, String(v));
    let attempt = 0;
    for (;;) {
      let res;
      try {
        res = await this.fetch(url.toString(), {
          method,
          headers: this.headers(body !== undefined),
          body: body === undefined ? undefined : JSON.stringify(body),
        });
      } catch {
        // The cause is dropped on purpose: undici quotes invalid header values verbatim.
        throw new Error(`Trello ${method} ${url.pathname}: network error`);
      }
      const retryable = res.status === 429 || (res.status >= 500 && method !== "POST");
      if (retryable) {
        if (attempt >= this.maxRetries) {
          throw new Error(`Trello ${method} ${url.pathname} failed after ${attempt + 1} attempts: HTTP ${res.status}`);
        }
        const ra = Number(res.headers?.get?.("retry-after"));
        const wait = Number.isFinite(ra) && ra > 0 ? ra * 1000 : Math.min(1000 * 2 ** attempt, 20000);
        this.log(`  (Trello HTTP ${res.status}, retrying in ${wait} ms)`);
        await this.sleep(wait);
        attempt++;
        continue;
      }
      const text = await res.text();
      if (!res.ok) {
        // Error bodies are short text or JSON from Trello, truncated to 200 chars here. Trello
        // does not echo credentials back; scrub() removes them anyway as a backstop.
        const body200 = this.scrub(text.slice(0, 200));
        const err = new Error(`Trello ${method} ${url.pathname} failed: HTTP ${res.status} ${body200}`);
        err.status = res.status;
        err.body = body200;
        throw err;
      }
      return text ? JSON.parse(text) : null;
    }
  }

  write(method, path, opts) {
    this.writeCount++;
    return this.request(method, path, opts);
  }

  /** Board with open lists, all labels and open cards (paged past 1000 cards). */
  async getBoard(boardId) {
    const board = await this.request("GET", `/boards/${encodeURIComponent(boardId)}`, {
      query: {
        fields: "name,url,shortLink",
        lists: "open",
        list_fields: "name,pos,closed",
        labels: "all",
        label_fields: "name,color",
        labels_limit: 1000,
        cards: "open",
        card_fields: CARD_FIELDS,
        card_customFieldItems: "false",
      },
    });
    board.cards = await this.pageCards(board, board.cards ?? []);
    return board;
  }

  async pageCards(board, first) {
    const cards = [...first];
    let batch = first;
    const seen = new Set(cards.map((c) => c.id));
    while (batch.length >= PAGE) {
      const oldest = batch.reduce((a, c) => (idTime(c.id) < idTime(a.id) ? c : a));
      batch = await this.request("GET", `/boards/${encodeURIComponent(board.id)}/cards/open`, {
        query: { fields: CARD_FIELDS, limit: PAGE, before: oldest.id },
      });
      batch = (batch ?? []).filter((c) => !seen.has(c.id));
      for (const c of batch) seen.add(c.id);
      cards.push(...batch);
    }
    return cards;
  }

  /** The live description of one card, read right before a description write. */
  async getCardDesc(cardId) {
    const card = await this.request("GET", `/cards/${cardId}`, { query: { fields: "desc" } });
    return card?.desc ?? "";
  }

  /**
   * The card's most recent list move, or null: the newest updateCard:idList or
   * moveCardToBoard action (so a round trip through another board counts as a move).
   */
  async getLatestListMove(cardId) {
    const actions = await this.request("GET", `/cards/${cardId}/actions`, { query: { filter: "updateCard:idList,moveCardToBoard", limit: 1 } });
    const newest = [...(actions ?? [])].sort((a, b) => Date.parse(b.date ?? "") - Date.parse(a.date ?? ""))[0];
    return newest ?? null;
  }

  /** The id of the member the token belongs to (null if it cannot be read); cached per run. */
  async getMemberId() {
    if (this.memberId === undefined) {
      try {
        this.memberId = (await this.request("GET", "/members/me", { query: { fields: "id" } }))?.id ?? null;
      } catch {
        this.memberId = null;
      }
    }
    return this.memberId;
  }

  /** Move a card; with `desc`, the new description goes in the same PUT (one write). */
  moveCard(cardId, idList, desc) {
    return this.write("PUT", `/cards/${cardId}`, { body: desc === undefined ? { idList } : { idList, desc } });
  }
  setCardDesc(cardId, desc) {
    return this.write("PUT", `/cards/${cardId}`, { body: { desc } });
  }
  async addLabel(cardId, labelId) {
    try {
      return await this.write("POST", `/cards/${cardId}/idLabels`, { body: { value: labelId } });
    } catch (e) {
      // Trello answers 400 "that label is already on the card": the desired state holds.
      if (e.status === 400 && /already on the card/i.test(e.body ?? "")) return null;
      throw e;
    }
  }
  removeLabel(cardId, labelId) {
    return this.write("DELETE", `/cards/${cardId}/idLabels/${labelId}`);
  }
  /** `pos`: a number (Trello list position) or "top" / "bottom" (default). */
  createList(boardLongId, name, pos = "bottom") {
    return this.write("POST", `/lists`, { body: { name, idBoard: boardLongId, pos } });
  }
  createLabel(boardLongId, name, color) {
    return this.write("POST", `/labels`, { body: { name, color: color ?? null, idBoard: boardLongId } });
  }
}

/** A read-only stand-in that serves a fixture board and refuses every write. */
export class FixtureTrello extends TrelloClient {
  constructor(board) {
    super({});
    this.board = board;
  }
  async getBoard() {
    return structuredClone(this.board);
  }
  async getCardDesc(cardId) {
    return this.board.cards.find((c) => c.id === cardId)?.desc ?? "";
  }
  async getLatestListMove(cardId) {
    const c = this.board.cards.find((x) => x.id === cardId);
    return c?.latestListMoveId
      ? { id: c.latestListMoveId, idMemberCreator: c.latestListMoveMember ?? null, data: { listBefore: c.latestListMoveFrom ? { id: c.latestListMoveFrom } : undefined } }
      : null;
  }
  async getMemberId() {
    return null;
  }
  write(method, path) {
    throw new Error(`--board-fixture is read-only; refusing ${method} ${path}`);
  }
}

/**
 * Fetch what placementState needs, one small request per card that has a placement marker
 * naming a list (cards without one never need it):
 *   - when the marker has a verified action id and names the card's current list: the id of
 *     the card's latest list move (`card.latestListMoveId`), to see whether it is still the
 *     tool's move;
 *   - when the marker names a different list: who made the card's latest list move
 *     (`card.latestListMoveMember`), so a tool move whose marker write failed is not taken
 *     for a person's move.
 * - `alsoListIds`: linked cards (`linkedShortLinks`; when not given, cards with a synced
 *   section) in these lists (the Current Sprint list, while an In Progress list exists) are
 *   fetched too, even with no marker needing a read, for
 *   the list their latest move came from (`card.latestListMoveFrom`): a card a person dragged
 *   out of In Progress is left alone (plan.mjs), even when no placement line says so.
 * Every fetched card also gets `card.latestListMoveFrom` (data.listBefore.id, or null).
 * Also sets `board.toolMemberId` (the token's member, read once). A failed read for one card
 * does not stop the run: that card gets `latestListMoveError` (placement "unknown", so never
 * tool-placed nor person-moved) and the plan warns about it.
 */
export async function attachLatestListMoves(board, client, { alsoListIds = [], linkedShortLinks = null } = {}) {
  const listName = new Map((board.lists ?? []).map((l) => [l.id, l.name]));
  const also = new Set(alsoListIds);
  for (const card of board.cards ?? []) {
    const p = readPlacement(card.desc);
    const here = listName.get(card.idList);
    if (!here) continue;
    let need = false;
    if (p?.list) need = p.list.trim().toLowerCase() !== here.trim().toLowerCase() || Boolean(p.actionId);
    if (!need && also.has(card.idList)) need = linkedShortLinks ? linkedShortLinks.has(card.shortLink) : findBlock(card.desc).state === "ok";
    if (!need) continue;
    if (board.toolMemberId === undefined) board.toolMemberId = await client.getMemberId();
    try {
      const latest = await client.getLatestListMove(card.id);
      card.latestListMoveId = latest?.id ?? null;
      card.latestListMoveMember = latest?.idMemberCreator ?? null;
      card.latestListMoveFrom = latest?.data?.listBefore?.id ?? null;
    } catch {
      card.latestListMoveId = null;
      card.latestListMoveMember = null;
      card.latestListMoveFrom = null;
      card.latestListMoveError = true;
    }
  }
  return board;
}

/** Accept a bare short link or any trello.com/c/<shortLink>/… URL. */
export function parseShortLink(s) {
  const m = String(s).match(/trello\.com\/c\/([A-Za-z0-9]+)/);
  return m ? m[1] : String(s).trim();
}
