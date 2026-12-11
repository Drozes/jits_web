#!/usr/bin/env node
// Seeds the LOCAL Supabase stack (127.0.0.1:54321, db container
// supabase_db_jr_be) with one QA athlete who owns N ready highlight reels, so
// Home shows a "Your highlights" lane the Stories viewer can flick through.
//
//   node tools/qa/stories-stress/seed.mjs [--count 12] [--clean]
//
// - Refuses any URL but the local shared stack. Uses only the local stack's
//   well-known publishable key (no service role, no secrets read from disk).
// - Two throwaway accounts: qa-stories-viewer@elorated.test (signed in on the
//   simulator) and qa-stories-opponent@elorated.test. Their password is
//   generated once and kept in .state/creds.json (git-ignored, mode 600); it is
//   never printed.
// - Rows are written by psql as postgres with session_replication_role=replica
//   so no render / slice / push triggers fire (no worker or edge calls). Every
//   match is completed 3+ days ago (outside the 48 h in-flight window).
// - Media (synthetic, from make-media.sh) is uploaded through Storage as the
//   viewer athlete, under the same RLS the app uses.
// - --clean removes the QA matches, reels and objects and exits.
import { execFileSync } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../..");
const require = createRequire(join(REPO, "package.json"));
const { createClient } = require("@supabase/supabase-js");

const URL = "http://127.0.0.1:54321";
const KEY = "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH"; // local stack's well-known publishable key
const DB = "supabase_db_jr_be";
const BUCKET = "match-videos";
const VIEWER = { email: "qa-stories-viewer@elorated.test", first: "QA", last: "Viewer" };
const OPPONENT = { email: "qa-stories-opponent@elorated.test", first: "QA", last: "Opponent" };

const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const opt = (n, d) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : d;
};
const COUNT = Number(opt("count", "12"));

function sql(text) {
  return execFileSync("docker", ["exec", "-i", DB, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-tA", "-q"], {
    input: text,
    encoding: "utf8",
  }).trim();
}
const lit = (s) => (s === null || s === undefined ? "NULL" : `'${String(s).replace(/'/g, "''")}'`);

function assertLocal() {
  const ports = execFileSync("docker", ["port", "supabase_kong_jr_be"], { encoding: "utf8" });
  if (!/:54321\b/.test(ports)) throw new Error("REFUSING: supabase_kong_jr_be is not the 54321 local stack");
  if (!/^http:\/\/127\.0\.0\.1:54321$/.test(URL)) throw new Error("REFUSING: not the local stack");
}

function password() {
  const dir = join(HERE, ".state");
  const file = join(dir, "creds.json");
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8")).password;
  mkdirSync(dir, { recursive: true });
  const pw = `Qa-${randomBytes(12).toString("base64url")}`;
  writeFileSync(file, JSON.stringify({ email: VIEWER.email, password: pw }, null, 2));
  chmodSync(file, 0o600);
  return pw;
}

async function ensureUser(u, pw) {
  const c = createClient(URL, KEY, { auth: { persistSession: false } });
  const exists = sql(`select id from auth.users where email = ${lit(u.email)}`);
  if (!exists) {
    const { error } = await c.auth.signUp({ email: u.email, password: pw, options: { data: { first_name: u.first, last_name: u.last } } });
    if (error) throw new Error(`signUp ${u.email}: ${error.message}`);
  }
  // Same password every run, confirmed email (local only).
  sql(`update auth.users set encrypted_password = crypt(${lit(pw)}, gen_salt('bf')), email_confirmed_at = coalesce(email_confirmed_at, now()) where email = ${lit(u.email)};`);
  // Activate (the guard trigger only reverts authenticated/anon writes).
  sql(`update public.athletes a set display_name = ${lit(`${u.first} ${u.last}`)}, first_name = ${lit(u.first)}, last_name = ${lit(u.last)},
         current_weight = 170, free_agent = true, gender = 'M', date_of_birth = '1990-01-01',
         looking_for_casual = false, looking_for_ranked = false,
         practice_match_offered_at = coalesce(practice_match_offered_at, now()), practice_match_completed_at = coalesce(practice_match_completed_at, now()),
         ai_processing_consent_at = coalesce(ai_processing_consent_at, now()), ai_processing_consent_version = '2026-10-23'
       from auth.users u where u.id = a.auth_user_id and u.email = ${lit(u.email)};`);
  sql(`insert into public.waiver_acknowledgements (waiver_id, athlete_id)
       select w.id, a.id from public.waivers w, public.athletes a join auth.users u on u.id = a.auth_user_id
        where u.email = ${lit(u.email)} and w.is_active and w.scope = 'app'
       on conflict do nothing;`);
  const row = sql(`select a.id || '|' || a.status from public.athletes a join auth.users u on u.id = a.auth_user_id where u.email = ${lit(u.email)}`);
  const [id, status] = row.split("|");
  if (status !== "active") throw new Error(`${u.email} is ${status}, not active`);
  return id;
}

async function userClient(email, pw) {
  const c = createClient(URL, KEY, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: pw });
  if (error) throw new Error(`signIn ${email}: ${error.message}`);
  return c;
}

const STORAGE = "supabase_storage_jr_be";
const STORAGE_MODE = process.env.STORAGE_MODE ?? "direct";

async function putObject(client, path, file, mime) {
  const bytes = readFileSync(file);
  if (STORAGE_MODE === "api") {
    const { error } = await client.storage.from(BUCKET).upload(path, bytes, { contentType: mime, upsert: false });
    if (error) throw new Error(`upload ${path}: ${error.message}`);
    return;
  }
  // File backend layout: /mnt/<tenant>/<global bucket>/<bucket>/<name>/<version>,
  // content type and cache control in the file's user.supabase.* xattrs.
  const version = randomUUID();
  const dest = `/mnt/stub/stub/${BUCKET}/${path}/${version}`;
  const set = `const x=require('/app/node_modules/fs-xattr');const f=process.argv[1];x.setSync(f,'user.supabase.content-type',process.argv[2]);x.setSync(f,'user.supabase.cache-control','max-age=3600');`;
  execFileSync("docker", ["exec", "-i", STORAGE, "sh", "-c", `mkdir -p "$(dirname "$1")" && cat > "$1"`, "sh", dest], { input: bytes });
  execFileSync("docker", ["exec", STORAGE, "node", "-e", set, dest, mime]);
  const etag = createHash("md5").update(bytes).digest("hex");
  const meta = { eTag: `"${etag}"`, size: bytes.length, mimetype: mime, cacheControl: "max-age=3600", lastModified: new Date().toISOString(), contentLength: bytes.length, httpStatusCode: 200 };
  const owner = sql(`select a.auth_user_id from public.athletes a where a.id = ${lit(path.split("/")[1])}`);
  sql(`set session_replication_role = replica; set storage.allow_delete_query = 'true';
       delete from storage.objects where bucket_id = ${lit(BUCKET)} and name = ${lit(path)};
       insert into storage.objects (bucket_id, name, owner, owner_id, metadata, version)
       values (${lit(BUCKET)}, ${lit(path)}, ${lit(owner)}, ${lit(owner)}, ${lit(JSON.stringify(meta))}::jsonb, ${lit(version)});`);
}

async function clean(viewerId, client) {
  // Every object the viewer owns in the bucket (the seed's reels and posters, orphans of a failed run included).
  const paths = sql(`select coalesce(string_agg(o.name, E'\\n'), '') from storage.objects o
      join public.athletes a on a.auth_user_id::text = o.owner_id where a.id = ${lit(viewerId)} and o.bucket_id = ${lit(BUCKET)};`)
    .split("\n")
    .filter(Boolean);
  if (paths.length && STORAGE_MODE === "api") await client.storage.from(BUCKET).remove(paths);
  if (paths.length && STORAGE_MODE !== "api") {
    for (const p of paths) execFileSync("docker", ["exec", STORAGE, "rm", "-rf", `/mnt/stub/stub/${BUCKET}/${p}`]);
    sql(`set storage.allow_delete_query = 'true'; delete from storage.objects where bucket_id = ${lit(BUCKET)} and name in (${paths.map(lit).join(",")});`);
  }
  sql(`set session_replication_role = replica;
       delete from public.video_highlights where athlete_id = ${lit(viewerId)};
       delete from public.match_videos where uploaded_by = ${lit(viewerId)};
       delete from public.match_participants where match_id in (select match_id from public.match_participants where athlete_id = ${lit(viewerId)});
       delete from public.matches m where m.challenge_id in (select id from public.challenges where challenger_id = ${lit(viewerId)});
       delete from public.challenges where challenger_id = ${lit(viewerId)};`);
  return paths.length;
}

async function main() {
  assertLocal();
  const pw = password();
  const viewerId = await ensureUser(VIEWER, pw);
  const oppId = await ensureUser(OPPONENT, pw);
  const viewer = await userClient(VIEWER.email, pw);
  const removed = await clean(viewerId, viewer);
  if (flag("clean")) {
    console.log(`cleaned: ${removed} storage objects and the QA matches`);
    return;
  }
  const media = join(HERE, ".media");
  if (!existsSync(join(media, `reel-${String(COUNT).padStart(2, "0")}.mp4`))) {
    execFileSync(join(HERE, "make-media.sh"), [String(COUNT)], { stdio: "inherit" });
  }
  const now = Date.now();
  for (let i = 1; i <= COUNT; i++) {
    const idx = String(i).padStart(2, "0");
    const challengeId = randomUUID();
    const matchId = randomUUID();
    const mvId = randomUUID();
    const hId = randomUUID();
    // Newest first: reel 01 is the newest (the first Home tile).
    const completed = new Date(now - 3 * 86400_000 - i * 3600_000).toISOString();
    const started = new Date(Date.parse(completed) - 360_000).toISOString();
    const base = `${matchId}/${viewerId}`;
    const sourcePath = `${base}/${Math.floor(Date.parse(started) / 1000)}.mp4`;
    const reelPath = `${base}/highlights/${hId}-v1.mp4`;
    const posterPath = `${base}/highlights/${hId}-v1.jpg`;
    sql(`set session_replication_role = replica;
      insert into public.challenges (id, challenger_id, opponent_id, match_type, status, created_at, updated_at)
        values (${lit(challengeId)}, ${lit(viewerId)}, ${lit(oppId)}, 'ranked', 'started', ${lit(started)}, ${lit(started)});
      insert into public.matches (id, challenge_id, initiated_by_athlete_id, match_type, result, status, started_at, ended_at, completed_at, created_at, final_elapsed_s)
        values (${lit(matchId)}, ${lit(challengeId)}, ${lit(viewerId)}, 'ranked', 'submission', 'completed', ${lit(started)}, ${lit(completed)}, ${lit(completed)}, ${lit(started)}, 300);
      insert into public.match_participants (match_id, athlete_id, role, outcome, elo_before, elo_after, elo_delta)
        values (${lit(matchId)}, ${lit(viewerId)}, 'competitor', 'win', 1500, 1512, 12),
               (${lit(matchId)}, ${lit(oppId)}, 'competitor', 'loss', 1500, 1488, -12);`);
    // Objects first. STORAGE_MODE=api uploads through Storage as the viewer
    // (the app's path, storage RLS). The default, STORAGE_MODE=direct, writes
    // the file into the local storage container and its storage.objects row
    // by hand: on 2026-12-09 the shared local stack's storage-api (v1.37.7)
    // failed EVERY upload with 42P10 (its `on conflict (name, bucket_id)` has
    // no matching unique index in the migrated storage schema).
    await putObject(viewer, reelPath, join(media, `reel-${idx}.mp4`), "video/mp4");
    await putObject(viewer, posterPath, join(media, `poster-${idx}.jpg`), "image/jpeg");
    sql(`set session_replication_role = replica;
      insert into public.match_videos (id, match_id, uploaded_by, platform, status, storage_path, thumbnail_url, recording_type, match_detected, created_at, updated_at)
        values (${lit(mvId)}, ${lit(matchId)}, ${lit(viewerId)}, 'supabase', 'analyzed', ${lit(sourcePath)}, ${lit(posterPath)}, 'self', true, ${lit(completed)}, ${lit(completed)});
      insert into public.video_highlights (id, match_video_id, athlete_id, match_id, segments, status, storage_path, poster_path, duration_s,
          render_total, live_storage_path, live_poster_path, live_duration_s, live_segments, live_render_total, live_ready_at,
          first_live_at, live_rendered_at, live_context_at, scope, origin, created_at, updated_at)
        values (${lit(hId)}, ${lit(mvId)}, ${lit(viewerId)}, ${lit(matchId)}, '[{"start_s":0,"end_s":24}]'::jsonb, 'ready', ${lit(reelPath)}, ${lit(posterPath)}, 24,
          1, ${lit(reelPath)}, ${lit(posterPath)}, 24, '[{"start_s":0,"end_s":24}]'::jsonb, 1, ${lit(completed)},
          ${lit(completed)}, ${lit(completed)}, ${lit(completed)}, 'video', 'auto', ${lit(completed)}, ${lit(completed)});`);
    process.stdout.write(`seeded reel ${idx}\n`);
  }
  // Prove the app's reads work as the viewer.
  const { data: mine, error } = await viewer.rpc("get_my_highlights", { p_limit: 50 });
  if (error) throw new Error(`get_my_highlights: ${error.message}`);
  const items = mine.items ?? [];
  const first = items[0];
  const { data: prog, error: pErr } = await viewer.rpc("get_highlight_progress", { p_match_video_id: first.match_video_id });
  if (pErr) throw new Error(`get_highlight_progress: ${pErr.message}`);
  const { data: signed, error: sErr } = await viewer.storage.from(BUCKET).createSignedUrl(prog.playback.storage_path, 60);
  if (sErr) throw new Error(`sign: ${sErr.message}`);
  const head = await fetch(signed.signedUrl, { method: "HEAD" });
  console.log(JSON.stringify({ viewer: VIEWER.email, items: items.length, clipsEnabled: mine.clips_enabled, firstPlayback: !!prog.playback, signedHead: head.status }));
}

main().catch((e) => {
  console.error(String(e?.message ?? e));
  process.exit(1);
});
