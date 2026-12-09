// Minimal Trello REST client (https://api.trello.com/1) on global fetch.
//
// Credentials travel ONLY in the Authorization header
// (`OAuth oauth_consumer_key="…", oauth_token="…"`), never in the URL, so request URLs are
// safe to print and log. 429 and 5xx responses are retried with exponential backoff that
// honours Retry-After. Every write goes through one `write()` funnel so tests can assert
// that dry runs make zero write calls.

import { spawnSync } from "node:child_process";

export const API = "https://api.trello.com/1";

/** Read credentials from env, falling back to the macOS Keychain. Never logs them. */
export function loadCredentials({ env = process.env, keychain = readKeychain } = {}) {
  const key = env.TRELLO_API_KEY || keychain("elo-trello-key");
  const token = env.TRELLO_TOKEN || keychain("elo-trello-token");
  if (!key || !token) {
    throw new Error(
      "Trello credentials not found. Set TRELLO_API_KEY and TRELLO_TOKEN, or store them in the " +
        "macOS Keychain as generic passwords with service names elo-trello-key and elo-trello-token.",
    );
  }
  return { key, token };
}

function readKeychain(service) {
  if (process.platform !== "darwin") return "";
  const r = spawnSync("security", ["find-generic-password", "-s", service, "-w"], { encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : "";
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

  async request(method, path, { query, body } = {}) {
    const url = new URL(API + path);
    for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined) url.searchParams.set(k, String(v));
    let attempt = 0;
    for (;;) {
      const res = await this.fetch(url.toString(), {
        method,
        headers: this.headers(body !== undefined),
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (res.status === 429 || res.status >= 500) {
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
        throw new Error(`Trello ${method} ${url.pathname} failed: HTTP ${res.status} ${text.slice(0, 200)}`);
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
        members: "all",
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

  moveCard(cardId, idList) {
    return this.write("PUT", `/cards/${cardId}`, { body: { idList } });
  }
  setCardDesc(cardId, desc) {
    return this.write("PUT", `/cards/${cardId}`, { body: { desc } });
  }
  addLabel(cardId, labelId) {
    return this.write("POST", `/cards/${cardId}/idLabels`, { body: { value: labelId } });
  }
  removeLabel(cardId, labelId) {
    return this.write("DELETE", `/cards/${cardId}/idLabels/${labelId}`);
  }
  createList(boardLongId, name) {
    return this.write("POST", `/lists`, { body: { name, idBoard: boardLongId, pos: "bottom" } });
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
  write(method, path) {
    throw new Error(`--board-fixture is read-only; refusing ${method} ${path}`);
  }
}

/** Accept a bare short link or any trello.com/c/<shortLink>/… URL. */
export function parseShortLink(s) {
  const m = String(s).match(/trello\.com\/c\/([A-Za-z0-9]+)/);
  return m ? m[1] : String(s).trim();
}
