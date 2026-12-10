#!/usr/bin/env node
/**
 * Regenerates packages/shared/src/gyms/__fixtures__/parity-cases.json by running the
 * jr_be gym SQL itself (jits-6mk1.1). `gyms.test.ts` then asserts that the
 * TypeScript port gives the same outputs for the same inputs.
 *
 * It needs a scratch PostgreSQL 15 with pg_trgm available (the Supabase
 * image is the reference: same version and en_US.UTF-8 collation as the
 * local stacks). NEVER point it at a shared or real database: it creates
 * stub `athletes` and `gyms` tables and replaces functions.
 *
 *   docker run -d --name gym-parity-pg -e POSTGRES_PASSWORD=postgres \
 *     -p 127.0.0.1:54999:5432 public.ecr.aws/supabase/postgres:15.8.1.085
 *   GYM_PARITY_DB_URL=postgres://postgres:postgres@127.0.0.1:54999/postgres \
 *   JR_BE_DIR=../jr_be [JR_BE_B4_DIR=../jr_be-wt-8csw5] \
 *   node packages/shared/scripts/gen-gym-parity.mjs
 *   docker rm -f gym-parity-pg
 *
 * The SQL is loaded verbatim from the jr_be migrations (the normalizer
 * section of 20261211100000, the whole of 20261211100200, and B4's
 * redefinitions in 20261211100300: _gym_clean_name, _gym_new_entry_problem
 * and preview_new_gym, read from JR_BE_B4_DIR or JR_BE_DIR) on top of
 * minimal stubs, so a normalizer change in jr_be shows up as a test failure
 * here after regenerating. Requires `psql` on PATH.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const DB = process.env.GYM_PARITY_DB_URL;
const JR_BE = process.env.JR_BE_DIR;
if (!DB || !JR_BE) {
  console.error("Set GYM_PARITY_DB_URL (a scratch database) and JR_BE_DIR (a jr_be checkout).");
  process.exit(1);
}
const MIG = join(JR_BE, "supabase/migrations");
const MIG_B4 = join(process.env.JR_BE_B4_DIR || JR_BE, "supabase/migrations");

function psql(sql) {
  return execFileSync("psql", [DB, "-v", "ON_ERROR_STOP=1", "-q", "-At", "-f", "-"], {
    // Shortest exact float output (float4 scores round-trip through Math.fround).
    input: `SET extra_float_digits = 3;\n${sql}`,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
}

/** Lines [from, to] (1-based, inclusive) of the schema migration between two markers. */
function section(file, startRe, endRe, dir = MIG) {
  const lines = readFileSync(join(dir, file), "utf8").split("\n");
  const s = lines.findIndex((l) => startRe.test(l));
  const e = lines.findIndex((l, i) => i > s && endRe.test(l));
  if (s < 0 || e < 0) throw new Error(`section not found in ${file}: ${startRe}`);
  return lines.slice(s, e).join("\n");
}

const SCHEMA = "20261211100000_unlisted_gyms_schema.sql";
const SEARCH = "20261211100200_search_gyms_preview.sql";
const B4 = "20261211100300_set_my_home_gym.sql";

const setup = [
  `DROP TABLE IF EXISTS public.athletes, public.gyms, public.gym_name_blocklist CASCADE;`,
  `CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;`,
  `CREATE TABLE public.athletes (id uuid PRIMARY KEY, primary_gym_id uuid, city text, status text DEFAULT 'active');`,
  `CREATE TABLE public.gyms (id uuid PRIMARY KEY, name text NOT NULL, city varchar(100), region varchar(100),
     country varchar(100), status text NOT NULL DEFAULT 'active', instagram_handle text, created_by uuid,
     created_at timestamptz NOT NULL DEFAULT '2026-12-01', merged_into_id uuid, normalized_name text,
     core_key text, city_key text, normalizer_version smallint);`,
  `CREATE OR REPLACE FUNCTION public.auth_athlete_id() RETURNS uuid LANGUAGE sql STABLE
     AS $$ SELECT nullif(current_setting('test.caller', true), '')::uuid $$;`,
  // Section 3 (normalizer functions and grants) and section 4 (the keys trigger).
  section(SCHEMA, /^-- 3\. Normalizer functions/, /^UPDATE public\.gyms/),
  section(SCHEMA, /^CREATE OR REPLACE FUNCTION public\._gym_name_sane/, /^COMMENT ON FUNCTION public\._gym_name_sane/),
  section(SCHEMA, /^CREATE TABLE IF NOT EXISTS public\.gym_name_blocklist/, /^COMMENT ON TABLE public\.gym_name_blocklist/),
  readFileSync(join(MIG, SEARCH), "utf8"),
  // B4 (jr_be-8csw.5): whitespace cleaning before validation and preview.
  section(B4, /^CREATE OR REPLACE FUNCTION public\._gym_clean_name/, /^CREATE OR REPLACE FUNCTION public\._gym_brief/, MIG_B4),
].join("\n");
psql(setup);

// ---------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------
const fixture = JSON.parse(readFileSync(join(here, "../src/gyms/normalize-cases.json"), "utf8")).cases;
// Unicode spaces built from code points (no invisible characters in source).
const ch = (cp) => String.fromCodePoint(cp);
const NBSP = ch(0xa0);
const UNICODE_SPACES = [0x85, 0xa0, 0x1680, 0x2000, 0x2007, 0x2009, 0x200b, 0x2028, 0x202f, 0x205f, 0x3000, 0xfeff];
const pad = (n) => " ".repeat(n);
const extraNames = [
  ["Brazilian Jiujitsu & MMA", null],
  ["O’Neil's Jiujitsu", null],
  ["Toronto", "Toronto, ON, Canada"],
  ["Ronin Martial Arts Club", null],
  ["Ronin Toronto BJJ", "Toronto, ON, Canada"],
  ["  Ronin   BJJ  ", null],
  ["RONIN BJJ!!!", null],
  ["Ronin\tBJJ\nToronto", "Toronto, ON, Canada"],
  ["Ronin-BJJ_Toronto", "Toronto"],
  ["Ronin Jiu Jitsu Toronto", "Toronto, ON, Canada"],
  ["Jiu Jitsu", null],
  ["Jiu-Jitsu Academy", null],
  ["BJJ", null],
  ["Brazilian Jiu-Jitsu", null],
  ["brazilian jiujitsu toronto", "toronto"],
  ["Jiujitsu Jiu Jitsu", null],
  ["jiu jitsuu", null],
  ["Martial Arts", null],
  ["martialarts gym", null],
  ["Team Ronin", null],
  ["Gym", null],
  ["The Gym Club Team", null],
  ["São Paulo BJJ", "São Paulo, SP, Brazil"],
  ["Montréal BJJ", null],
  ["İstanbul BJJ", null],
  ["Kelvin BJJ", null],
  ["ẞig BJJ", null],
  ["ＡＢＣ BJJ", null],
  ["Ronin 🥋 BJJ", null],
  ["A&B", null],
  ["&", null],
  ["...", null],
  ["", null],
  ["Ronin BJJ New York", "New York, NY, USA"],
  ["New York", "New York, NY, USA"],
  ["Ronin BJJ York", "New York, NY, USA"],
  ["Austin Austin", "Austin, TX, USA"],
  ["Ronin BJJ Austin", "Austin"],
  ["Ronin BJJ Austin TX", "Austin, TX, USA"],
  ["Ronin BJJ", ", ON, Canada"],
  ["Ronin BJJ", ""],
  ["Ronin BJJ", "   "],
  ["St. John's BJJ", "St. John's, NL, Canada"],
  ["Club Ronin Academy BJJ Team", "Ottawa, ON, Canada"],
  ["Ottawa Academy of Martial Arts", "Ottawa, ON, Canada"],
  ["10th Planet Jiu Jitsu", null],
  ["Ñandú Grappling", null],
  ["Ronin bjj academy academy", null],
  ["CrossFit Gymnasium", null],
  ["mma-gym", null],
  ...UNICODE_SPACES.map((cp) => [`Ronin${ch(cp)}BJJ`, null]),
];
const normInputs = [...fixture.map((c) => [c.name, c.city]), ...extraNames];

const cityKeyInputs = [
  ["Montréal", "QC", "Canada"],
  [null, null, null],
  [" Toronto ", " ON ", " Canada "],
  ["St. John's", "NL", "Canada"],
  ["Austin", "tx", "USA"],
];

const labelInputs = [
  "Toronto, ON, Canada",
  "Austin, TX, USA",
  "Toronto",
  "Paris, France",
  "Toronto, ON, Mexico",
  "Toronto,North York, ON, Canada",
  "Toronto, ON,QC, Canada",
  ", ON, Canada",
  "Toronto, ON, Canada ",
  " Toronto, ON, Canada",
  "Toronto, , Canada",
  "Toronto, ON, canada",
  "Toronto,  ON, Canada",
  "Toronto, ON, Canada, Earth",
  "",
];

const saneInputs = [
  "Ronin BJJ",
  "R",
  " R ",
  "12",
  "1a",
  "x".repeat(80),
  "x".repeat(81),
  "Ronin\u0007BJJ",
  `Ronin${ch(0x2028)}BJJ`,
  "ronin.com",
  "ronin.comm",
  "Ronin BJJ www.ronin",
  "http://ronin",
  "RONIN.CA",
  "ronin.io/x",
  "Ronin . ca",
  "Écol",
  "東京柔術",
  "  ab  ",
  "ronin.caé",
  "ronin.cañ",
  "ronin.ca_",
  "ronin.ca1",
  "ronin.ca-x",
  "ronin.COMé",
  `ronin.ca${ch(0x301)}`,
  `Ronin${NBSP}`,
  `${NBSP}A${NBSP}`,
];

const entryInputs = [
  ["Ronin BJJ", "Toronto, ON, Canada"],
  ["R", "Toronto, ON, Canada"],
  ["Ronin BJJ", "Toronto"],
  ["Ronin BJJ", null],
  ["東京柔術", "Toronto, ON, Canada"],
  ["...ab", "Toronto, ON, Canada"],
  ["  Ronin    BJJ  ", "Austin, TX, USA"],
  ["ronin.com", "Austin, TX, USA"],
  ["x".repeat(81), "Austin, TX, USA"],
  ["Ronin BJJ", `${"a".repeat(101)}, ON, Canada`],
  // B4 _gym_clean_name: clean the whole input first, then validate.
  [`A${pad(218)}Gym`, "Toronto, ON, Canada"],
  [`Ronin BJJ${pad(2000)}`, "Toronto, ON, Canada"],
  [`Ronin BJJ${pad(1991)}`, "Toronto, ON, Canada"],
  [`${NBSP}A${NBSP}`, "Toronto, ON, Canada"],
  [`${pad(150)}Ronin${pad(150)}BJJ`, "Toronto, ON, Canada"],
  [`${"x".repeat(79)}${pad(300)}y`, "Toronto, ON, Canada"],
  [`Ronin${ch(0x3000)}${ch(0x2028)}BJJ`, "Toronto, ON, Canada"],
  [`Ronin${ch(0x202f)}BJJ`, "Toronto, ON, Canada"],
  [`${ch(0x2000)}${ch(0x2000)}`, "Toronto, ON, Canada"],
  ["ronin.caé", "Toronto, ON, Canada"],
  [null, "Toronto, ON, Canada"],
];

const simPairs = [
  ["ronin", "ronin"],
  ["ronin", "ronin grappling"],
  ["ronin", "elite"],
  ["ronan", "ronin"],
  ["gracie", "gracie barra"],
  ["grace bara", "gracie barra"],
  ["tenth planet", "10th planet"],
  ["planet", "10th planet"],
  ["bjj", "elite bjj"],
  ["bjj", "bjj"],
  ["ro", "ronin"],
  ["a", "apex"],
  ["toronto", "toronto"],
  ["ottawa of martial arts", "ottawa of"],
  ["ronin bjj academy", "ronin"],
  ["word", "two words wordy word"],
  ["abcabc", "abc abc abcabcabc"],
  ["", "ronin"],
  ["ronin", ""],
  ["xyz", "ronin"],
  ["gracie humaita", "gracie barra"],
  ["hum", "gracie humaita"],
  ["aaa", "aaaa aaa aaaaa"],
  ["kelvin", "kelvin kelvin"],
];

// Seeded gyms for the search scenarios (ids fix the final tiebreak).
const C = "00000000-0000-4000-8000-0000000000c1"; // caller athlete
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const gyms = [
  [1, "Ronin BJJ", "Toronto", "ON", "Canada", "active", null],
  [2, "Elite BJJ Toronto", "Toronto", "ON", "Canada", "active", null],
  [3, "Toronto BJJ", "Toronto", "ON", "Canada", "active", null],
  [4, "Gracie Barra Toronto", "Toronto", "ON", "Canada", "active", null],
  [5, "Rónin Grappling Academy", "Toronto", "ON", "Canada", "active", null],
  [6, "Team Toronto MMA", "Toronto", "ON", "Canada", "active", null],
  [7, "10th Planet Toronto", "Toronto", "ON", "Canada", "active", null],
  [8, "Atos Jiu-Jitsu", "Toronto", "ON", "Canada", "active", null],
  [9, "Ronin Etobicoke", "Etobicoke", "ON", "Canada", "active", null],
  [10, "Ronan BJJ", "Etobicoke", "ON", "Canada", "active", null],
  [11, "Ronin Ottawa", "Ottawa", "ON", "Canada", "active", null],
  [12, "Ottawa Academy of Martial Arts", "Ottawa", "ON", "Canada", "active", null],
  [13, "Gracie Barra Montréal", "Montréal", "QC", "Canada", "active", null],
  [14, "Tristar Gym", "Montréal", "QC", "Canada", "active", null],
  [15, "10th Planet Austin", "Austin", "TX", "USA", "active", null],
  [16, "Gracie Humaita Austin", "Austin", "TX", "USA", "active", null],
  [17, "Austin BJJ", "Austin", "TX", "USA", "active", null],
  [18, "Legacy BJJ", "Toronto", null, null, "active", null],
  [19, "Ronin Grappling", "Toronto", "ON", "Canada", "unlisted", C],
  [20, "Secret BJJ", "Toronto", "ON", "Canada", "unlisted", id(999)],
  [21, "Old Ronin", "Toronto", "ON", "Canada", "merged", null],
  [22, "Closed Gym", "Toronto", "ON", "Canada", "inactive", null],
  [23, "alpha bjj", "Toronto", "ON", "Canada", "active", null],
  [24, "Alpha BJJ", "Toronto", "ON", "Canada", "active", null],
  [25, "Ápex BJJ", "Toronto", "ON", "Canada", "active", null],
  [26, "apex mma", "Toronto", "ON", "Canada", "active", null],
  [27, "Apex-MMA", "Toronto", "ON", "Canada", "active", null],
  [28, "Ronin BJJ", "Austin", "TX", "USA", "active", null],
  [29, "Mississauga Martial Arts Academy", "Mississauga", "ON", "Canada", "active", null],
  [30, "Kingston BJJ Club", "Kingston", "ON", "Canada", "active", null],
  [31, "Ronin Kingston", "Kingston", "ON", "Canada", "unlisted", id(998)],
  [32, "Grappling Lab", null, null, null, "active", null],
];

const q = (s) => (s == null ? "NULL" : `'${String(s).replace(/'/g, "''")}'`);
psql(
  [
    "TRUNCATE public.gyms, public.athletes;",
    ...gyms.map(
      ([n, name, city, region, country, status, by]) =>
        `INSERT INTO public.gyms (id, name, city, region, country, status, created_by, merged_into_id)
         VALUES (${q(id(n))}, ${q(name)}, ${q(city)}, ${q(region)}, ${q(country)}, ${q(status)}, ${q(by)},
                 ${status === "merged" ? q(id(1)) : "NULL"});`,
    ),
    `INSERT INTO public.athletes (id, primary_gym_id, city) VALUES (${q(C)}, ${q(id(20))}, 'Etobicoke, ON, Canada');`,
  ].join("\n"),
);

const queries = [
  "", "ronin", "Ronin BJJ", "ronin bjj toronto", "ro", "r", "bjj", "jiu jitsu", "gracie", "grace bara",
  "tenth planet", "10th planet austin", "elite", "ronin bjj austin", "mma", "academy", "xyz", "toronto",
  "apex", "a", "alpha", "ottawa academy", "martial arts", "kingston", "grappling", "secret",
];
const cities = ["Toronto, ON, Canada", "Etobicoke, ON, Canada", null, "Austin, TX, USA", "montreal", "Kingston, ON"];
const scenarios = [];
for (const caller of [null, C]) {
  for (const query of queries) {
    for (const city of caller ? ["Toronto, ON, Canada", null] : cities) {
      for (const listedOnly of caller ? [false, true] : [false]) scenarios.push({ caller, query, city, listedOnly });
    }
  }
}

const previews = [
  ["Ronin BJJ", "Toronto, ON, Canada"],
  ["Ronin Jiu-Jitsu", "Toronto, ON, Canada"],
  ["Ronan", "Etobicoke, ON, Canada"],
  ["Gracie", "Austin, TX, USA"],
  ["Rónin", "Ottawa, ON, Canada"],
  ["bjj", "Toronto, ON, Canada"],
  ["R", "Toronto, ON, Canada"],
  ["Elite Toronto", "Toronto, ON, Canada"],
  ["Apex", "Toronto, ON, Canada"],
  ["Ronin BJJ", "Toronto"],
  ["Ronin BJJ", null],
  [`${pad(120)}Ronin${pad(120)}BJJ${pad(30)}`, "Toronto, ON, Canada"],
  [`Gracie${pad(250)}Barra`, "Austin, TX, USA"],
  [`Ronin${NBSP}BJJ`, "Toronto, ON, Canada"],
];

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------
const one = (sql) => JSON.parse(psql(`SELECT (${sql})::text;`).trim());

const normalize = one(`SELECT json_agg(json_build_object('name', n, 'city', c,
    'normalized', normalize_gym_name(n, c), 'core', gym_core_key(n, c),
    'core_strip', _gym_core_strip(normalize_gym_name(n, c)), 'fold', _gym_fold_text(n)) ORDER BY o)
  FROM (VALUES ${normInputs.map(([n, c], i) => `(${i}, ${q(n)}, ${q(c)}::text)`).join(",")}) v(o, n, c)`);

const cityKey = one(`SELECT json_agg(json_build_object('city', c, 'region', r, 'country', k,
    'key', gym_city_key(c, r, k), 'label', _gym_label(c, r, k)) ORDER BY o)
  FROM (VALUES ${cityKeyInputs.map(([c, r, k], i) => `(${i}, ${q(c)}::text, ${q(r)}::text, ${q(k)}::text)`).join(",")}) v(o, c, r, k)`);

const labels = one(`SELECT json_agg(json_build_object('label', l,
    'parsed', (SELECT json_build_object('city', p.city, 'region', p.region, 'country', p.country)
                 FROM parse_city_label(l) p LIMIT 1),
    'ref', (SELECT json_build_object('cityFold', r.city_fold, 'region', r.region) FROM _gym_ref_city(l) r)) ORDER BY o)
  FROM (VALUES ${labelInputs.map((l, i) => `(${i}, ${q(l)})`).join(",")}) v(o, l)`);

const sane = one(`SELECT json_agg(json_build_object('name', n, 'sane', coalesce(_gym_name_sane(n), false)) ORDER BY o)
  FROM (VALUES ${saneInputs.map((n, i) => `(${i}, ${q(n)})`).join(",")}) v(o, n)`);

const entry = one(`SELECT json_agg(json_build_object('name', n, 'cityLabel', c, 'problem', _gym_new_entry_problem(n, c)) ORDER BY o)
  FROM (VALUES ${entryInputs.map(([n, c], i) => `(${i}, ${q(n)}, ${q(c)}::text)`).join(",")}) v(o, n, c)`);

const similarity = one(`SELECT json_agg(json_build_object('a', a, 'b', b,
    'sim', extensions.similarity(a, b), 'word', extensions.word_similarity(a, b)) ORDER BY o)
  FROM (VALUES ${simPairs.map(([a, b], i) => `(${i}, ${q(a)}, ${q(b)})`).join(",")}) v(o, a, b)`);

const search = scenarios.map((s) => {
  const rows = JSON.parse(
    psql(`SELECT set_config('test.caller', ${q(s.caller ?? "")}, false);
      SELECT coalesce(json_agg(json_build_object('id', r.id, 'tier', r.tier, 'score', r.score,
               'is_mine', r.is_mine)), '[]')::text
        FROM search_gyms(${q(s.query)}, ${q(s.city)}, 50, ${s.listedOnly}) r;`)
      .trim()
      .split("\n")
      .pop(),
  );
  return { ...s, results: rows };
});

const preview = previews.map(([name, label]) => {
  const out = JSON.parse(psql(`SELECT preview_new_gym(${q(name)}, ${q(label)})::text;`).trim());
  return {
    name,
    cityLabel: label,
    normalized_name: out.normalized_name,
    core_key: out.core_key,
    listed_exact_id: out.listed_exact?.id ?? null,
    did_you_mean_ids: out.did_you_mean.map((d) => d.id),
    blocked: out.blocked,
  };
});

const out = {
  generatedBy: "packages/shared/scripts/gen-gym-parity.mjs",
  source: "jr_be migrations 20261211100000 (normalizer), 20261211100200 (search_gyms) and 20261211100300 at B4 84b3aa3 (_gym_clean_name, _gym_new_entry_problem, preview_new_gym), run on PostgreSQL 15 (supabase/postgres image, en_US.UTF-8)",
  callerAthlete: { id: C, city: "Etobicoke, ON, Canada", primary_gym_id: id(20) },
  gyms: gyms.map(([n, name, city, region, country, status, by]) => ({
    id: id(n), name, city, region, country, status, created_by: by, merged_into_id: status === "merged" ? id(1) : null,
  })),
  normalize,
  cityKey,
  labels,
  sane,
  entry,
  similarity,
  search,
  preview,
};
writeFileSync(join(here, "../src/gyms/__fixtures__/parity-cases.json"), `${JSON.stringify(out, null, 2)}\n`);
console.log(`parity-cases.json: ${normalize.length} names, ${search.length} searches, ${preview.length} previews`);
