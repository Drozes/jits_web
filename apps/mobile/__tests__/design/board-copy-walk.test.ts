/**
 * Conformance check 2 of plan 7.6 (CONTRACT.md part 2 section 9.3): walk the
 * timekeeper mode, simplified boards with the copied extractor and require
 * every on-phone string to be accounted for by the copy deck. A string passes
 * when it matches, on its own frame, an entry template (placeholders as lazy
 * wildcards), a listed deviation's board string, a variant, or an approved
 * ignore row; or anywhere, a no-source template (those have no frame yet).
 * Matching is case-insensitive: check 1 (`copy-deck-conformance.test.ts`)
 * compares the exact displayed forms. Accessibility labels are not part of
 * this check (PM-TKS-17).
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const DIR = join(__dirname, "..", "..", "..", "..", "design", "native-screens", "proposals", "2026-11-30-timekeeper-simplified");
const EXTRACTOR = join(DIR, "tools", "extract-board-copy.mjs");
const BOARDS = join(DIR, "project");

interface Extract {
  frames: Record<string, { strings: { text: string; displayed: string }[] }>;
  problems: unknown[];
}
interface Deck {
  _meta: { source: string };
  entries: Record<string, { template: string; frames: string[] }>;
  deviations: { board: string; frames: string[] }[];
  variants: { items: { template: string; frame: string }[] };
  proposedNoSource: { items: { template: string; parts?: string[] }[] };
  ignore: { rules: { id: string }[]; strings: { frame: string; text: string; rule: string }[] };
}

const deck = JSON.parse(readFileSync(join(DIR, "COPY-DECK.json"), "utf8")) as Deck;
/** P-TKS-05/7 is an annotation panel, not a phone (the deck's `_meta.source`). */
const EXCLUDED_FRAMES = ["P-TKS-05/7"];

const pattern = (template: string) =>
  new RegExp(`^${template.split(/\{[^}]+\}/).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".+?")}$`, "is");

describe("board copy walk (plan 7.6 check 2)", () => {
  let extract: Extract;
  beforeAll(() => {
    const out = execFileSync(process.execPath, [EXTRACTOR, "--boards", BOARDS, "--check", "--quiet"], {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
    extract = JSON.parse(out) as Extract;
  });

  it("the extractor walks the boards with no structural problem (exit 0 under --check)", () => {
    expect(extract.problems).toEqual([]);
    expect(Object.keys(extract.frames).length).toBeGreaterThan(60);
  });

  it("the excluded frame is the one the deck excludes", () => {
    for (const f of EXCLUDED_FRAMES) expect(deck._meta.source).toContain(`${f} is an annotation panel and is excluded`);
  });

  it("every on-phone string is a deck entry, deviation, variant, no-source item or approved ignore", () => {
    const entries = Object.values(deck.entries).map((e) => ({ re: pattern(e.template), frames: new Set(e.frames) }));
    const variants = deck.variants.items.map((v) => ({ re: pattern(v.template), frame: v.frame }));
    const noSource = deck.proposedNoSource.items.flatMap((n) => [n.template, ...(n.parts ?? [])]).map(pattern);
    const deviation = new Set(deck.deviations.flatMap((d) => d.frames.map((f) => `${f}\n${d.board}`)));
    const rules = new Set(deck.ignore.rules.map((r) => r.id));
    const ignored = new Set(deck.ignore.strings.map((i) => `${i.frame}\n${i.text}`));
    expect(deck.ignore.strings.every((i) => rules.has(i.rule))).toBe(true);

    const unmatched: string[] = [];
    for (const [frame, f] of Object.entries(extract.frames)) {
      if (EXCLUDED_FRAMES.includes(frame)) continue;
      for (const { text, displayed } of f.strings) {
        const ok =
          ignored.has(`${frame}\n${text}`) ||
          ignored.has(`${frame}\n${displayed}`) ||
          deviation.has(`${frame}\n${text}`) ||
          entries.some((e) => e.frames.has(frame) && e.re.test(text)) ||
          variants.some((v) => v.frame === frame && v.re.test(text)) ||
          noSource.some((re) => re.test(text));
        if (!ok) unmatched.push(`${frame}: ${text}`);
      }
    }
    expect(unmatched).toEqual([]);
  });
});
