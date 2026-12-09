#!/usr/bin/env node
/**
 * Mac-side helper for the native spikes (slice N, `tks-handoff/NATIVE-SPIKES.md`).
 * LOCAL ONLY: it refuses any Supabase URL that is not on this Mac.
 *
 *   node tools/native-spikes/spike-server.mjs serve   [--port 8099] [--rate-mbps 4] [--lan-host <ip>] [--out <dir>] [--stack-env <file>]
 *   node tools/native-spikes/spike-server.mjs verify  <runId> [--unlocked-at <ISO time>] [--out <dir>] [--stack-env <file>]
 *   node tools/native-spikes/spike-server.mjs cleanup <runId>  [--stack-env <file>]
 *
 * serve, for the phone on the same Wi-Fi. It listens on every interface (the
 * phone needs the LAN), so it prints a random token when it starts and
 * refuses every request without it (403): header `x-spike-token` or query
 * `token`. The owner types the token into the spike screen. Anyone else on the
 * network gets nothing. `--token <t>` fixes it (tests only).

 *   GET  /health               who am I (no secrets)
 *   GET  /blob?bytes=N&seed=S  N deterministic bytes (AES-128-CTR keystream of S): the test file
 *   POST /ticket               {runId, bytes, mode}: a Supabase signed upload URL for
 *                              match-videos/native-spike/<runId>.mp4 (minted with the
 *                              stack's service key, which never leaves this process).
 *                              mode "direct": the phone PUTs to storage over the LAN;
 *                              mode "relay": the phone PUTs here and this process
 *                              forwards to storage at --rate-mbps, logging the bytes
 *                              that arrive every 5 s (proof of transfer while locked)
 *   PUT  /relay/<runId>        the relay
 *   POST /files/<name>         a file from the phone (the audio spike's video and log)
 *   POST /report/<runId>       the phone's background-upload run log (JSON)
 *   GET  /verify/<runId>       as the verify command
 *
 * verify: downloads the stored object with the service key, hashes it, reads
 * its storage.objects row, and judges it against the expected bytes and the
 * phone's log (plan section 6 pass criteria; printed and written to
 * <out>/runs/<runId>.verify.json). Exit 0 PASS, 1 FAIL, 2 NOT MEASURABLE.
 * The lock is the LONGEST background period that ends after the upload
 * started (clipped to the start). A period still open at the end of the log
 * (iOS ended the app while locked) ends ONLY at the owner's `--unlocked-at
 * <ISO time>`. Without it such a period is NOT MEASURABLE (review R2-1): the
 * landing and the relaunch are reported, but neither proves the phone was
 * still locked (the system session keeps uploading after an unlock, and the
 * app is opened only after one).
 *
 * cleanup: deletes match-videos/native-spike/<runId>.mp4 (never anything else).
 */
import { createCipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { execFileSync } from "node:child_process";
import { appendFileSync, createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";

const BUCKET = "match-videos";
const PREFIX = "native-spike";
const RUN_ID = /^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/;
const FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const DEFAULT_ENV = "/Users/msponagle/code/EloRated/jr_be-tks-integ/.env.jr_be_tks_integ";
const LOCK_MIN_S = 600;
const TOKEN_HEADER = "x-spike-token";
const TOKEN_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

/** Six characters, easy to type on a phone (no 0/o, 1/l/i). */
export function newToken() {
  return Array.from(randomBytes(6), (b) => TOKEN_ALPHABET[b % TOKEN_ALPHABET.length]).join("");
}

export function tokenOk(expected, given) {
  if (typeof given !== "string") return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(given.trim().toLowerCase());
  return a.length === b.length && timingSafeEqual(a, b);
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) out[a.slice(2)] = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true;
    else out._.push(a);
  }
  return out;
}

export function loadStack(envFile) {
  const env = {};
  for (const line of readFileSync(envFile, "utf8").split("\n")) {
    const m = line.match(/^\s*(?:export\s+)?([A-Z_]+)=["']?(.*?)["']?\s*$/);
    if (m) env[m[1]] = m[2];
  }
  const url = new URL(env.SUPABASE_URL ?? "");
  if (!["127.0.0.1", "localhost"].includes(url.hostname)) throw new Error(`refusing a non-local Supabase URL (${url.hostname}); local stacks only`);
  if (!env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("no SUPABASE_SERVICE_ROLE_KEY in the env file");
  const db = env.DATABASE_URL ? new URL(env.DATABASE_URL) : null;
  if (db && !["127.0.0.1", "localhost"].includes(db.hostname)) throw new Error("refusing a non-local DATABASE_URL");
  return { api: `${url.protocol}//${url.host}`, apiPort: url.port || "80", key: env.SUPABASE_SERVICE_ROLE_KEY, db: env.DATABASE_URL ?? null };
}

export function lanHost() {
  for (const name of ["en0", "en1", ...Object.keys(networkInterfaces())]) {
    for (const a of networkInterfaces()[name] ?? []) if (a.family === "IPv4" && !a.internal) return a.address;
  }
  return "127.0.0.1";
}

/** Deterministic test bytes: the AES-128-CTR keystream of a key derived from the seed. */
export function blobStream(seed, bytes) {
  const key = createHash("sha256").update(`native-spike:${seed}`).digest().subarray(0, 16);
  const cipher = createCipheriv("aes-128-ctr", key, Buffer.alloc(16));
  const CHUNK = 1 << 20;
  let left = bytes;
  const zero = Buffer.alloc(CHUNK);
  return new Readable({
    read() {
      if (left <= 0) return this.push(null);
      const n = Math.min(CHUNK, left);
      left -= n;
      this.push(cipher.update(n === CHUNK ? zero : zero.subarray(0, n)));
    },
  });
}

async function digestOf(stream) {
  const md5 = createHash("md5");
  const sha = createHash("sha256");
  let size = 0;
  for await (const chunk of stream) {
    md5.update(chunk);
    sha.update(chunk);
    size += chunk.length;
  }
  return { size, md5: md5.digest("hex"), sha256: sha.digest("hex") };
}

export function expectedDigest(seed, bytes) {
  return digestOf(blobStream(seed, bytes));
}

function objectPath(runId) {
  return `${PREFIX}/${runId}.mp4`;
}

async function mintSignedUpload(stack, runId) {
  const res = await fetch(`${stack.api}/storage/v1/object/upload/sign/${BUCKET}/${objectPath(runId)}`, {
    method: "POST",
    headers: { authorization: `Bearer ${stack.key}`, apikey: stack.key, "x-upsert": "true", "content-type": "application/json" },
    body: "{}",
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`sign HTTP ${res.status}: ${text.slice(0, 300)}`);
  const body = JSON.parse(text);
  return { path: body.url, token: new URL(body.url, "http://x").searchParams.get("token") };
}

function objectRow(stack, runId) {
  if (!stack.db) return null;
  if (!RUN_ID.test(runId)) throw new Error("bad run id");
  const sql = `select json_build_object('created_at', created_at, 'updated_at', updated_at, 'size', (metadata->>'size')::bigint, 'mimetype', metadata->>'mimetype') from storage.objects where bucket_id = '${BUCKET}' and name = '${objectPath(runId)}'`;
  const out = execFileSync("psql", [stack.db, "-Atc", sql], { encoding: "utf8" }).trim();
  return out ? JSON.parse(out) : null;
}

/** Background intervals from the phone's appstate events: [{from, to|null}]. */
export function backgroundIntervals(events) {
  const out = [];
  let open = null;
  for (const e of events ?? []) {
    const m = /^appstate (\w+)/.exec(e.msg);
    if (!m) continue;
    if (m[1] === "background" && open === null) open = e.at;
    if (m[1] === "active" && open !== null) {
      out.push({ from: open, to: e.at });
      open = null;
    }
  }
  if (open !== null) out.push({ from: open, to: null });
  return out;
}

function relayLog(out, runId) {
  const f = join(out, "runs", `${runId}.relay.jsonl`);
  if (!existsSync(f)) return [];
  return readFileSync(f, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l));
}

/**
 * The lock to judge (F2, F4, R2-1): the longest background period that ends
 * after the upload started, clipped to the start. An open period (no
 * `active` after it: the app process ended while locked) ends only at the
 * owner's unlock time; without one it is not measurable, whatever the landing
 * (`landedAt`) or the relaunch say, since both can come after an unlock.
 */
export function lockPeriod(phone, landedAt, unlockedAt = null) {
  const started = phone?.uploadStartedAtMs ?? null;
  if (started === null) return { lock: null, unmeasurable: "the phone log has no upload start" };
  let best = null;
  let unmeasurable = null;
  for (const i of backgroundIntervals(phone.events)) {
    let to = i.to;
    let endSource = "appstate active";
    if (to === null) {
      if (!Number.isFinite(unlockedAt) || unlockedAt <= i.from) {
        const seen = [
          Number.isFinite(phone.relaunchedAtMs) ? `relaunch at ${new Date(phone.relaunchedAtMs).toISOString()}` : null,
          Number.isFinite(landedAt) ? `landing at ${new Date(landedAt).toISOString()}` : null,
        ].filter(Boolean);
        unmeasurable =
          "a background period never ended in the log (the app process ended while locked) and no --unlocked-at was given" +
          (seen.length ? `; ${seen.join(" and ")} cannot stand in for it, both can come after an unlock` : "");
        continue;
      }
      to = unlockedAt;
      endSource = "owner unlock time";
    }
    if (to <= started) continue;
    const from = Math.max(i.from, started);
    const seconds = (to - from) / 1000;
    if (!best || seconds > best.seconds) best = { from, to, seconds, endSource, open: i.to === null };
  }
  if (best && best.seconds >= LOCK_MIN_S) return { lock: best, unmeasurable: null };
  return { lock: best, unmeasurable };
}

/** Pure: the B checks and the verdict (PASS, FAIL, NOT MEASURABLE) from what verify gathered. */
export function judge({ stored, expected, phone, lock, unmeasurable, relay, landedAt }) {
  const bytesAt = (t) => relay.filter((r) => r.kind === "progress" && r.at <= t).reduce((m, r) => Math.max(m, r.bytes), 0);
  const relayWhileLocked = lock && relay.length ? bytesAt(lock.to) - bytesAt(lock.from) : null;
  const relayAttempts = relay.filter((r) => r.kind === "start").length;
  const landedWhileLocked = !!(lock && landedAt && landedAt >= lock.from && landedAt <= lock.to);

  const checks = {
    B1_object_complete: !!stored && !!expected && stored.size === expected.size && stored.md5 === expected.md5 && stored.sha256 === expected.sha256,
    B1_phone_md5_matches: phone?.file?.md5 ? phone.file.md5 === expected?.md5 : null,
    B2_locked_10_min: unmeasurable ? null : !!lock && lock.seconds >= LOCK_MIN_S,
    B3_progress_while_locked: unmeasurable ? null : !lock ? false : relayWhileLocked === null ? landedWhileLocked : relayWhileLocked > 0 || landedWhileLocked,
    B4_app_saw_completion: phone ? phone.result?.status === 200 : null,
  };
  const objectOk = checks.B1_object_complete && checks.B1_phone_md5_matches !== false;
  const verdict = !objectOk ? "FAIL" : checks.B2_locked_10_min === null ? "NOT MEASURABLE" : checks.B2_locked_10_min && checks.B3_progress_while_locked ? "PASS" : "FAIL";
  return { checks, verdict, relayWhileLocked, relayAttempts, landedWhileLocked };
}

export async function verify(stack, out, runId, opts = {}) {
  const phoneFile = join(out, "runs", `${runId}.phone.json`);
  const phone = existsSync(phoneFile) ? JSON.parse(readFileSync(phoneFile, "utf8")) : null;
  const res = await fetch(`${stack.api}/storage/v1/object/${BUCKET}/${objectPath(runId)}`, {
    headers: { authorization: `Bearer ${stack.key}`, apikey: stack.key },
  });
  const stored = res.ok ? await digestOf(Readable.fromWeb(res.body)) : null;
  const row = objectRow(stack, runId);
  const bytes = phone?.file?.size ?? phone?.sizeBytes ?? stored?.size ?? 0;
  const expected = bytes ? await expectedDigest(runId, bytes) : null;
  const relay = relayLog(out, runId);
  const landedAt = row ? Date.parse(row.updated_at ?? row.created_at) : null;
  const unlockedAt = opts.unlockedAt ? Date.parse(opts.unlockedAt) : null;
  const { lock, unmeasurable } = lockPeriod(phone, landedAt, unlockedAt);
  const { checks, verdict, relayWhileLocked, relayAttempts, landedWhileLocked } = judge({ stored, expected, phone, lock, unmeasurable, relay, landedAt });
  const report = {
    runId,
    object: `${BUCKET}/${objectPath(runId)}`,
    verdict,
    checks,
    unmeasurable,
    processEnded: !!phone?.relaunchedAtMs,
    stored,
    expected,
    row,
    phone: phone
      ? { mode: phone.mode, device: phone.device, file: phone.file, uploadStartedAtMs: phone.uploadStartedAtMs ?? null, uploadResolvedAtMs: phone.uploadResolvedAtMs, relaunchedAtMs: phone.relaunchedAtMs ?? null, result: phone.result, error: phone.error }
      : null,
    lock: lock ? { from: new Date(lock.from).toISOString(), to: new Date(lock.to).toISOString(), seconds: Math.round(lock.seconds), endSource: lock.endSource, open: lock.open } : null,
    landedAt: landedAt ? new Date(landedAt).toISOString() : null,
    landedWhileLocked,
    relay: relay.length ? { attempts: relayAttempts, bytesWhileLocked: relayWhileLocked, end: relay.filter((r) => r.kind === "end") } : null,
    note:
      "B4 is informational. B1 to B3 passing with B4 missing and processEnded true means iOS ended the app while it was locked: the upload landed anyway, but the JS promise never resolved, because the legacy module's background session cannot be re-attached after a relaunch. When the app process ended while locked, B2 is NOT MEASURABLE until --unlocked-at (the unlock time from the owner checklist) is given; the landing and the relaunch are never used as the end of the lock.",
  };
  mkdirSync(join(out, "runs"), { recursive: true });
  writeFileSync(join(out, "runs", `${runId}.verify.json`), JSON.stringify(report, null, 2));
  return report;
}

class Throttle extends Transform {
  constructor(bitsPerSecond, onBytes) {
    super();
    this.bps = bitsPerSecond;
    this.start = Date.now();
    this.sent = 0;
    this.onBytes = onBytes;
  }
  _transform(chunk, _enc, cb) {
    this.sent += chunk.length;
    this.onBytes(this.sent);
    const due = this.start + ((this.sent * 8) / this.bps) * 1000;
    setTimeout(() => cb(null, chunk), Math.max(0, due - Date.now()));
  }
}

function serve(opts) {
  const { stack, out, port, rateBps, host, token } = opts;
  const targets = new Map();
  mkdirSync(join(out, "runs"), { recursive: true });
  mkdirSync(join(out, "files"), { recursive: true });
  const serverLog = join(out, "spike-server.log");
  const say = (msg) => {
    const line = `${new Date().toISOString()} ${msg}`;
    console.log(line);
    appendFileSync(serverLog, `${line}\n`);
  };
  const json = (res, status, body) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  };
  const readBody = async (req) => {
    const parts = [];
    for await (const c of req) parts.push(c);
    return Buffer.concat(parts);
  };

  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, "http://x");
    const seg = u.pathname.split("/").filter(Boolean);
    if (!tokenOk(token, req.headers[TOKEN_HEADER] ?? u.searchParams.get("token"))) {
      say(`refused ${req.method} ${u.pathname} from ${req.socket.remoteAddress}: no or wrong token`);
      req.resume();
      return json(res, 403, { error: "token required" });
    }
    try {
      if (req.method === "GET" && u.pathname === "/health") return json(res, 200, { ok: true, host, port, stack: stack.api, out, rateMbps: rateBps / 1e6 });
      if (req.method === "GET" && u.pathname === "/blob") {
        const bytes = Number(u.searchParams.get("bytes"));
        const seed = u.searchParams.get("seed") ?? "";
        if (!RUN_ID.test(seed) || !Number.isInteger(bytes) || bytes <= 0 || bytes > 2 * 1024 ** 3) return json(res, 400, { error: "bad bytes or seed" });
        say(`blob ${seed} ${bytes} bytes`);
        res.writeHead(200, { "content-type": "application/octet-stream", "content-length": String(bytes) });
        return void (await pipeline(blobStream(seed, bytes), res));
      }
      if (req.method === "POST" && u.pathname === "/ticket") {
        const body = JSON.parse((await readBody(req)).toString("utf8") || "{}");
        if (!RUN_ID.test(body.runId ?? "")) return json(res, 400, { error: "bad runId" });
        const mode = body.mode === "direct" ? "direct" : "relay";
        const signed = await mintSignedUpload(stack, body.runId);
        const storageUrl = `${stack.api}/storage/v1${signed.path}`;
        targets.set(body.runId, storageUrl);
        const uploadUrl =
          mode === "direct" ? `http://${host}:${stack.apiPort}/storage/v1${signed.path}` : `http://${host}:${port}/relay/${body.runId}?token=${token}`;
        writeFileSync(join(out, "runs", `${body.runId}.ticket.json`), JSON.stringify({ runId: body.runId, mode, bytes: body.bytes, objectPath: objectPath(body.runId), at: new Date().toISOString() }, null, 2));
        say(`ticket ${body.runId} ${mode} ${body.bytes} bytes`);
        return json(res, 200, { uploadUrl, objectPath: objectPath(body.runId), expiresAt: null, mode });
      }
      if (req.method === "PUT" && seg[0] === "relay" && seg[1]) {
        const runId = seg[1];
        const target = targets.get(runId);
        if (!RUN_ID.test(runId) || !target) return json(res, 404, { error: "no ticket for this run (restart lost it? ask for a new one)" });
        const rlog = join(out, "runs", `${runId}.relay.jsonl`);
        const rec = (o) => appendFileSync(rlog, `${JSON.stringify({ at: Date.now(), ...o })}\n`);
        const length = req.headers["content-length"];
        rec({ kind: "start", contentLength: length ?? null, contentType: req.headers["content-type"] ?? null });
        say(`relay ${runId} start ${length} bytes at ${rateBps / 1e6} Mbps`);
        let last = 0;
        let lastSaid = Date.now();
        let lastBytes = 0;
        const throttle = new Throttle(rateBps, (n) => {
          lastBytes = n;
          if (Date.now() - last >= 5_000) {
            last = Date.now();
            rec({ kind: "progress", bytes: n });
          }
          if (Date.now() - lastSaid >= 60_000) {
            lastSaid = Date.now();
            say(`relay ${runId} ${Math.round(n / 1048576)} MB received`);
          }
        });
        req.on("aborted", () => {
          rec({ kind: "aborted", bytes: lastBytes });
          say(`relay ${runId} phone aborted at ${lastBytes} bytes`);
        });
        const t = new URL(target);
        const fwd = http.request(
          { host: t.hostname, port: t.port, path: `${t.pathname}${t.search}`, method: "PUT", headers: { "content-type": req.headers["content-type"] ?? "video/mp4", "content-length": length, "x-upsert": "true", apikey: stack.key } },
          async (sres) => {
            const text = (await readBody(sres)).toString("utf8");
            rec({ kind: "progress", bytes: lastBytes });
            rec({ kind: "end", status: sres.statusCode, body: text.slice(0, 500) });
            say(`relay ${runId} storage answered ${sres.statusCode} after ${lastBytes} bytes`);
            res.writeHead(sres.statusCode ?? 502, { "content-type": sres.headers["content-type"] ?? "application/json" });
            res.end(text);
          },
        );
        fwd.on("error", (err) => {
          rec({ kind: "end", status: 502, body: String(err) });
          if (!res.headersSent) json(res, 502, { error: String(err) });
        });
        return void (await pipeline(req, throttle, fwd).catch((err) => rec({ kind: "pipe-error", error: String(err) })));
      }
      if (req.method === "POST" && seg[0] === "files" && seg[1]) {
        const name = decodeURIComponent(seg[1]);
        if (!FILE_NAME.test(name)) return json(res, 400, { error: "bad file name" });
        const dest = join(out, "files", name);
        if (existsSync(dest)) {
          req.resume();
          say(`file ${name} refused: already saved (evidence is never overwritten)`);
          return json(res, 409, { error: "already saved", saved: dest });
        }
        await pipeline(req, createWriteStream(dest, { flags: "wx" }));
        say(`file ${name} saved`);
        return json(res, 200, { saved: dest });
      }
      if (req.method === "POST" && seg[0] === "report" && seg[1]) {
        if (!RUN_ID.test(seg[1])) return json(res, 400, { error: "bad runId" });
        const body = (await readBody(req)).toString("utf8");
        JSON.parse(body);
        writeFileSync(join(out, "runs", `${seg[1]}.phone.json`), body);
        say(`report ${seg[1]} saved`);
        return json(res, 200, { ok: true });
      }
      if (req.method === "GET" && seg[0] === "verify" && seg[1]) {
        if (!RUN_ID.test(seg[1])) return json(res, 400, { error: "bad runId" });
        return json(res, 200, await verify(stack, out, seg[1], { unlockedAt: u.searchParams.get("unlockedAt") }));
      }
      return json(res, 404, { error: "not found" });
    } catch (err) {
      say(`error ${req.method} ${u.pathname}: ${String(err)}`);
      if (!res.headersSent) json(res, 500, { error: String(err) });
    }
  });
  server.requestTimeout = 0;
  server.headersTimeout = 60_000;
  server.listen(port, "0.0.0.0", () => {
    say(`spike server on http://${host}:${port} (stack ${stack.api}, relay ${rateBps / 1e6} Mbps, out ${out})`);
    console.log(`\n  TOKEN: ${token}   (type it into the spike screen; health check: http://${host}:${port}/health?token=${token})\n`);
  });
  return server;
}

async function cleanup(stack, runId) {
  if (!RUN_ID.test(runId)) throw new Error("bad run id");
  const res = await fetch(`${stack.api}/storage/v1/object/${BUCKET}`, {
    method: "DELETE",
    headers: { authorization: `Bearer ${stack.key}`, apikey: stack.key, "content-type": "application/json" },
    body: JSON.stringify({ prefixes: [objectPath(runId)] }),
  });
  return { status: res.status, body: (await res.text()).slice(0, 300) };
}

async function main() {
  const a = parseArgs(process.argv.slice(2));
  const cmd = a._[0] ?? "serve";
  const stack = loadStack(a["stack-env"] ?? DEFAULT_ENV);
  const out = a.out ?? `/Users/msponagle/code/EloRated/tks-evidence/${today()}/native-spikes`;
  if (cmd === "serve") {
    const token = typeof a.token === "string" ? a.token.toLowerCase() : newToken();
    serve({ stack, out, port: Number(a.port ?? 8099), rateBps: Number(a["rate-mbps"] ?? 4) * 1e6, host: a["lan-host"] ?? lanHost(), token });
    return;
  }
  if (cmd === "verify") {
    const r = await verify(stack, out, a._[1] ?? "", { unlockedAt: typeof a["unlocked-at"] === "string" ? a["unlocked-at"] : null });
    console.log(
      JSON.stringify({ verdict: r.verdict, checks: r.checks, unmeasurable: r.unmeasurable, processEnded: r.processEnded, lock: r.lock, landedAt: r.landedAt, relay: r.relay && { attempts: r.relay.attempts, bytesWhileLocked: r.relay.bytesWhileLocked } }, null, 2),
    );
    console.log(`report: ${join(out, "runs", `${a._[1]}.verify.json`)}`);
    process.exit(r.verdict === "PASS" ? 0 : r.verdict === "FAIL" ? 1 : 2);
  }
  if (cmd === "cleanup") {
    console.log(JSON.stringify(await cleanup(stack, a._[1] ?? "")));
    return;
  }
  console.error("usage: spike-server.mjs serve|verify <runId>|cleanup <runId> [options]");
  process.exit(2);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(String(err instanceof Error ? err.message : err));
    process.exit(2);
  });
}
