/**
 * What the "Timekeeper mode, simplified" scenarios (TS-00 to TS-32) need
 * before they can run, read from the build and the local stack, never
 * declared by hand (the rule of `scenarios/timekeeper/integration.ts`):
 *
 *  - an app slice of this build (Foundation and slices A to E, plan 5.2) is
 *    in once the app RENDERS a copy id only that slice draws: the quoted id
 *    in a non-test source under `apps/mobile/` other than the generated deck
 *    module and `timekeeper-copy.ts`, which only define the ids (Foundation:
 *    its dev-control protocol module, which every TS scenario's hooks use);
 *  - a backend migration of this build (CONTRACT part 1 section 1.1) is in
 *    once its version is in the local stack's `supabase_migrations`.
 *
 * A marker id is the first id the slice must render on its own board
 * (UNVERIFIED until each slice lands: a slice that draws the frame without
 * the id would read as missing, which keeps its scenarios pending and loud,
 * never silently green).
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { queryJson } from "../../lib/psql";

export type TksSlice = "TKS-F" | "TKS-A" | "TKS-B" | "TKS-C" | "TKS-D" | "TKS-E";

export type BeMigration =
  | "BE-M1"
  | "BE-M2"
  | "BE-M3"
  | "BE-M3b"
  | "BE-M4"
  | "BE-M5"
  | "BE-M6"
  | "BE-M7"
  | "BE-M8"
  | "BE-M9"
  | "BE-M10"
  | "BE-M10b"
  | "BE-M11";

export const TKS_SLICE_WHAT: Record<TksSlice, string> = {
  "TKS-F": "Foundation (copy deck, routing, dev hooks)",
  "TKS-A": "slice A: find and ask (P-TKS-01, 02)",
  "TKS-B": "slice B: athlete face-off and flag (P-TKS-03, 04)",
  "TKS-C": "slice C: timekeeper face-off and live (P-TKS-05, 06)",
  "TKS-D": "slice D: result and verdicts (P-TKS-07)",
  "TKS-E": "slice E: reel and share (P-TKS-08)",
};

/** The copy id each slice is the first to render (`TKS-F` by a file instead, see `FOUNDATION_MARKER`). */
export const TKS_SLICE_MARKER_IDS: Record<Exclude<TksSlice, "TKS-F">, string> = {
  /** "{m:ss} TO FIND A TIMEKEEPER", the finder chip, successor of TK-W1. */
  "TKS-A": "TKS-029",
  /** "Ready at {w} lbs", the athlete's ready, successor of TK-F4. */
  "TKS-B": "TKS-142",
  /** "Stay in the app. Away for more than 30 s, we ask someone else.", the timekeeper face-off line. */
  "TKS-C": "TKS-228",
  /** "WHO WON?", the timekeeper's result form. */
  "TKS-D": "TKS-255",
  /** "Your reel is ready", the reel's first look. */
  "TKS-E": "TKS-341",
};

export const FOUNDATION_MARKER = "apps/mobile/lib/dev/dev-control-protocol.ts";

/** Files that only define the deck ids, so a quoted id there proves nothing. */
export const DECK_DEFINITION_FILES = ["apps/mobile/lib/match-flow/timekeeper-copy-tks.ts", "apps/mobile/lib/match-flow/timekeeper-copy.ts"];

/** CONTRACT part 1 section 1.1: the version of each migration file. */
export const BE_MIGRATION_VERSIONS: Record<BeMigration, string> = {
  "BE-M1": "20261203100000",
  "BE-M2": "20261203100100",
  "BE-M3": "20261203100200",
  "BE-M3b": "20261203100250",
  "BE-M4": "20261203100300",
  "BE-M5": "20261203100400",
  "BE-M6": "20261203100500",
  "BE-M7": "20261203100600",
  "BE-M8": "20261203100700",
  "BE-M9": "20261203100800",
  "BE-M10": "20261203100900",
  "BE-M10b": "20261203100950",
  "BE-M11": "20261203101000",
};

const ROOT = resolve(__dirname, "../../../..");

const isTest = (rel: string) => /(^|\/)__tests__\//.test(rel) || /\.test\.tsx?$/.test(rel);

/** Whether a source quotes `id` outside comments (pure, for tests). */
export function quotesId(source: string, id: string): boolean {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
  return new RegExp(`(["'\`])${id.replace(/[-]/g, "\\-")}\\1`).test(code);
}

/** The app slices present, from the given sources (pure, for tests). */
export function tksSlicesIn(files: ReadonlyMap<string, string>): Set<TksSlice> {
  const out = new Set<TksSlice>();
  if (files.has(FOUNDATION_MARKER)) out.add("TKS-F");
  const renderers = [...files.entries()].filter(([rel]) => !DECK_DEFINITION_FILES.includes(rel) && !isTest(rel));
  for (const [slice, id] of Object.entries(TKS_SLICE_MARKER_IDS) as [Exclude<TksSlice, "TKS-F">, string][]) {
    if (renderers.some(([, src]) => quotesId(src, id))) out.add(slice);
  }
  return out;
}

/** The non-test app sources under apps/mobile (components, app, lib), repo-relative, with their text. */
export function readAppSources(root = ROOT): Map<string, string> {
  const out = new Map<string, string>();
  for (const dir of ["apps/mobile/components", "apps/mobile/app", "apps/mobile/lib"]) {
    let rels: string[] = [];
    try {
      rels = readdirSync(resolve(root, dir), { recursive: true, encoding: "utf8" }).map((f) => join(dir, f));
    } catch {
      continue;
    }
    for (const rel of rels) {
      if (!/\.tsx?$/.test(rel) || isTest(rel)) continue;
      try {
        out.set(rel, readFileSync(resolve(root, rel), "utf8"));
      } catch {
        /* a folder named like a file */
      }
    }
  }
  return out;
}

/**
 * The build's migrations present on the local stack. A failed read counts
 * as none present (every scenario that needs one stays pending, loudly),
 * so a legacy run never fails on it.
 */
export async function beMigrationsOnStack(): Promise<Set<BeMigration>> {
  const versions = Object.values(BE_MIGRATION_VERSIONS).map((v) => `'${v}'`).join(",");
  const rows = await queryJson<{ version: string }>(`select version from supabase_migrations.schema_migrations where version in (${versions})`).catch(() => []);
  const have = new Set(rows.map((r) => r.version));
  return new Set((Object.entries(BE_MIGRATION_VERSIONS) as [BeMigration, string][]).filter(([, v]) => have.has(v)).map(([k]) => k));
}

export function needWhat(n: TksSlice | BeMigration): string {
  return n.startsWith("BE-") ? `${n} (migration ${BE_MIGRATION_VERSIONS[n as BeMigration]})` : `${n} (${TKS_SLICE_WHAT[n as TksSlice]})`;
}
