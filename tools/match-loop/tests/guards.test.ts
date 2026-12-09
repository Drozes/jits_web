/**
 * Safety-guard tests (node:test, run via `npm run match-loop:test`).
 * Pure: temp dirs only, no database, no simulator.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { activeEnvValue, assertSafe, type Config } from "../config";
import { connInfo, psqlEnv, useLocalDbPort } from "../lib/psql";
import { dbPortFor, defaultDbUrl, embeddedStackProblem, LOCAL_STACKS, SHARED_STACK, stackForApi } from "../lib/stacks";
import { LOCAL_ATHLETE_IO, LOCAL_FLAG_IO, LOCAL_SQL_IO, RESTORE_FILE, restoreFile } from "../fixtures/timekeeper";
import { EnvError } from "../lib/util";
import { redact, registerSecret } from "../lib/redact";

function cfg(over: Partial<Config> = {}): Config {
  return {
    supabaseUrl: "http://127.0.0.1:54321",
    dbUrl: "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
    stack: "shared",
    publishableKey: "sb_publishable_test",
    udid: "X",
    sims: { blue: "X" },
    bundleId: "com.elorated.mobile",
    metroUrl: "http://127.0.0.1:8081",
    metroLog: null,
    requireMetroLog: false,
    jrBeRoot: "/nonexistent",
    idbPython: "python3",
    realtimeContainer: "supabase_realtime_jr_be",
    emails: { blue: "b", red: "r", green: "g", gold: "o" },
    names: { blue: "B", red: "R", green: "G", gold: "O" },
    ...over,
  };
}

function mobileDir(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "match-loop-guard-"));
  for (const [name, body] of Object.entries(files)) writeFileSync(join(dir, name), body);
  return dir;
}

const LOCAL_ENV = { ".env": "EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321\n" };

test("assertSafe accepts the plain local stack", () => {
  assert.doesNotThrow(() => assertSafe(cfg(), mobileDir(LOCAL_ENV)));
});

test("assertSafe refuses a non-local or disguised API URL", () => {
  const dir = mobileDir(LOCAL_ENV);
  for (const url of [
    "https://abc.supabase.co",
    "http://127.0.0.1:54322",
    "http://127.0.0.1:54321/?host=evil",
    "http://user:pw@127.0.0.1:54321",
    "http://127.0.0.1.evil.com:54321",
  ]) {
    assert.throws(() => assertSafe(cfg({ supabaseUrl: url }), dir), EnvError, url);
  }
});

test("assertSafe refuses secret and service_role keys", () => {
  const dir = mobileDir(LOCAL_ENV);
  assert.throws(() => assertSafe(cfg({ publishableKey: "sb_secret_abc" }), dir), EnvError);
  const payload = Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url");
  assert.throws(() => assertSafe(cfg({ publishableKey: `x.${payload}.y` }), dir), EnvError);
});

test("assertSafe refuses a container that is not supabase_realtime_*", () => {
  const dir = mobileDir(LOCAL_ENV);
  for (const name of ["supabase_db_jr_be", "postgres", "supabase_realtime_x;touch pwned"]) {
    assert.throws(() => assertSafe(cfg({ realtimeContainer: name }), dir), EnvError, name);
  }
});

test("assertSafe checks EVERY Expo dotenv file", () => {
  for (const file of [".env", ".env.local", ".env.development", ".env.development.local"]) {
    const dir = mobileDir({ ...LOCAL_ENV, [file]: "EXPO_PUBLIC_SUPABASE_URL=https://prod.supabase.co\n" });
    assert.throws(() => assertSafe(cfg(), dir), EnvError, file);
  }
  assert.throws(() => assertSafe(cfg(), mobileDir({})), EnvError, "no URL at all");
});

test("activeEnvValue: last uncommented value wins; comments and look-alikes ignored", () => {
  assert.equal(activeEnvValue("# EXPO_PUBLIC_SUPABASE_URL=http://remote\n", "EXPO_PUBLIC_SUPABASE_URL"), null);
  assert.equal(activeEnvValue("X_EXPO_PUBLIC_SUPABASE_URL=http://remote\n", "EXPO_PUBLIC_SUPABASE_URL"), null);
  assert.equal(activeEnvValue("A=1\nA=2", "A"), "2");
  assert.equal(activeEnvValue('export A="http://x"', "A"), "http://x");
  assert.equal(activeEnvValue("A=1\n# A=2\n", "A"), "1");
});

test("psqlEnv strips every PG* variable and pins the local password", () => {
  const saved = { ...process.env };
  try {
    process.env.PGHOST = "10.0.0.1";
    process.env.PGPORT = "1";
    process.env.PGSERVICE = "evil";
    process.env.PGSERVICEFILE = "/tmp/evil";
    process.env.pgpassfile = "/tmp/evil";
    const env = psqlEnv();
    const pg = Object.keys(env).filter((k) => /^pg/i.test(k));
    assert.deepEqual(pg, ["PGPASSWORD"]);
    assert.equal(env.PGPASSWORD, "postgres");
  } finally {
    process.env = saved;
  }
});

test("redact removes registered secrets", () => {
  registerSecret("s3cret-value");
  assert.equal(redact("pw=s3cret-value!"), "pw=<redacted>!");
});

// --- the stacks the harness may drive (PM-TKS-73: the shared stack and the integration stack) ----

test("the integration stack is accepted when API, database, container and the app env all name it", () => {
  const integ = cfg({
    supabaseUrl: "http://127.0.0.1:55821",
    dbUrl: "postgresql://postgres:postgres@127.0.0.1:55822/postgres",
    stack: "integ",
    realtimeContainer: "supabase_realtime_jr_be_tks_integ",
  });
  assert.doesNotThrow(() => assertSafe(integ, mobileDir({ ".env": "EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:55821\n" })));
  // The app env still on the shared stack: refused (restart Metro with the integration env first).
  assert.throws(() => assertSafe(integ, mobileDir(LOCAL_ENV)), /not the integ stack/);
});

test("one stack's API is never paired with another stack's database, container or app env", () => {
  const dir55 = mobileDir({ ".env": "EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:55821\n" });
  const mixes: Partial<Config>[] = [
    { supabaseUrl: "http://127.0.0.1:55821", dbUrl: "postgresql://postgres:postgres@127.0.0.1:54322/postgres", stack: "integ", realtimeContainer: "supabase_realtime_jr_be_tks_integ" },
    { supabaseUrl: "http://127.0.0.1:55821", dbUrl: "postgresql://postgres:postgres@127.0.0.1:55822/postgres", stack: "integ", realtimeContainer: "supabase_realtime_jr_be" },
    { supabaseUrl: "http://127.0.0.1:55821", dbUrl: "postgresql://postgres:postgres@127.0.0.1:55822/postgres", stack: "shared", realtimeContainer: "supabase_realtime_jr_be_tks_integ" },
  ];
  for (const m of mixes) assert.throws(() => assertSafe(cfg(m), dir55), EnvError, JSON.stringify(m));
  assert.throws(() => assertSafe(cfg({ dbUrl: "postgresql://postgres:postgres@127.0.0.1:55822/postgres" }), mobileDir(LOCAL_ENV)), EnvError, "shared API with the integ database");
});

test("only the allowed local stacks: another local port (a reviewer's throwaway stack) and every non-local or disguised URL are refused", () => {
  for (const url of [
    "http://127.0.0.1:55621",
    "http://127.0.0.1:54421",
    "https://127.0.0.1:55821",
    "http://127.0.0.1:55821/rest",
    "http://evil.example:55821",
    "http://127.0.0.1:55821/?x=1",
    // REVIEW-H-r1 m5 (a): the forms the reviewer tried.
    "http://[::1]:54321",
    "http://[::ffff:127.0.0.1]:54321",
    "http://0.0.0.0:54321",
    "http://127.0.0.1:54321@evil.com",
    "http://localhost.:54321",
    "http://user:pw@127.0.0.1:54321",
    "http://127.0.0.1:54321#x",
  ]) {
    assert.throws(() => stackForApi(url), EnvError, url);
  }
  for (const db of [
    "postgresql://postgres:postgres@10.0.0.5:55822/postgres",
    "postgresql://postgres:postgres@127.0.0.1:55822/postgres?host=evil",
    "postgresql://admin:postgres@127.0.0.1:55822/postgres",
    "postgresql://postgres:postgres@127.0.0.1:55822/other",
    "mysql://postgres:postgres@127.0.0.1:55822/postgres",
  ]) {
    assert.throws(() => dbPortFor(db, LOCAL_STACKS[1]), EnvError, db);
  }
  assert.equal(stackForApi("http://localhost:55821").name, "integ");
  // WHATWG normalises these to 127.0.0.1 (genuinely local), as fetch does.
  for (const url of ["http://127.1:54321", "http://2130706433:54321", "http://0x7f000001:54321"]) assert.equal(stackForApi(url).name, "shared", url);
  assert.equal(stackForApi("http://127.0.0.1:54321").name, "shared");
  assert.equal(dbPortFor(defaultDbUrl(LOCAL_STACKS[1]), LOCAL_STACKS[1]), 55822);
});

test("psql's connection string follows the configured stack's port, built from fixed parts, and refuses any other port", () => {
  assert.match(connInfo(), /^host=127\.0\.0\.1 hostaddr=127\.0\.0\.1 port=54322 dbname=postgres user=postgres /, "the shared stack by default");
  useLocalDbPort(55822);
  try {
    assert.match(connInfo(), / port=55822 /);
  } finally {
    useLocalDbPort(54322);
  }
  assert.throws(() => useLocalDbPort(5432), EnvError);
  assert.throws(() => useLocalDbPort(55622), EnvError);
  assert.match(connInfo(), / port=54322 /);
});

test("the shared stack stays the default: no URL configured means 54321, 54322 and supabase_realtime_jr_be", () => {
  assert.equal(SHARED_STACK.apiPort, 54321);
  assert.equal(SHARED_STACK.dbPort, 54322);
  assert.equal(SHARED_STACK.realtimeContainer, "supabase_realtime_jr_be");
  const src = readFileSync(join(__dirname, "../config.ts"), "utf8");
  assert.match(src, /pick\("MATCH_LOOP_SUPABASE_URL", f\.supabaseUrl, `http:\/\/127\.0\.0\.1:\$\{SHARED_STACK\.apiPort\}`\)/);
  assert.match(src, /pick\("MATCH_LOOP_DB_URL", f\.dbUrl, defaultDbUrl\(stack\)\)/);
});

test("each stack has its own fixture restore record: a run on one stack never puts another stack's fixtures back", () => {
  assert.equal(restoreFile(54322), RESTORE_FILE, "the shared stack keeps the shipped path");
  assert.notEqual(restoreFile(55822), RESTORE_FILE);
  assert.match(restoreFile(55822), /fixture-restore-55822\.json$/);
  assert.equal(restoreFile(), RESTORE_FILE, "psql drives the shared stack by default");
  // Every local IO follows the port psql drives NOW (a spread of a getter would pin it at load).
  useLocalDbPort(55822);
  try {
    for (const io of [LOCAL_SQL_IO, LOCAL_FLAG_IO, LOCAL_ATHLETE_IO]) assert.match(io.restorePath, /fixture-restore-55822\.json$/);
  } finally {
    useLocalDbPort(54322);
  }
  for (const io of [LOCAL_SQL_IO, LOCAL_FLAG_IO, LOCAL_ATHLETE_IO]) assert.equal(io.restorePath, RESTORE_FILE);
  assert.doesNotMatch(readFileSync(join(__dirname, "../fixtures/timekeeper.ts"), "utf8"), /\{ \.\.\.LOCAL_(?:SQL|FLAG)_IO/);
});

test("the installed build's embedded stack must be the configured one (Metro's env never moves a native build)", () => {
  const cfgText = (url: string) => JSON.stringify({ name: "ELO RATED", extra: { SUPABASE_URL: url } });
  const integ = LOCAL_STACKS[1];
  assert.match(embeddedStackProblem(cfgText("http://127.0.0.1:54321"), integ, "sim") ?? "", /talks to the shared stack/, "the 2026-12-05 case: a shared build on an integ run");
  assert.equal(embeddedStackProblem(cfgText("http://127.0.0.1:55821"), integ, "sim"), null);
  assert.equal(embeddedStackProblem(cfgText("http://127.0.0.1:54321"), SHARED_STACK, "sim"), null);
  assert.match(embeddedStackProblem(cfgText("https://abc.supabase.co"), SHARED_STACK, "sim") ?? "", /not a local stack/);
  assert.equal(embeddedStackProblem(null, integ, "sim"), null, "no embedded config: the runtime proof decides");
  assert.equal(embeddedStackProblem(JSON.stringify({ extra: {} }), integ, "sim"), null, "no embedded URL: the app falls back to Metro's env");
  assert.match(readFileSync(join(__dirname, "../run.ts"), "utf8"), /embeddedStackProblem\(text, stackForApi\(cfg\.supabaseUrl\), `simulator \$\{u\}`\)/);
});
