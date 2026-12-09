/**
 * Conformance check 2 of plan 7.6 (CONTRACT.md part 2 section 9.3): walk the
 * timekeeper mode, simplified boards with the copied extractor and require
 * every on-phone string to be accounted for by the copy deck. A string passes
 * when it matches, on its own frame, an entry template, a listed deviation's
 * board string, a variant, or an approved ignore row; or anywhere, a
 * no-source template (those have no frame yet).
 *
 * Every placeholder matches only what its kind of value can look like (a
 * short name, a number, a clock, a catalogue name), never any text: a
 * template that is only a placeholder (`{timekeeper}`, `{n}`) would otherwise
 * accept every string on the frames it lists (REVIEW-FOUNDATION-r1 M2). The
 * negative controls at the end prove the walk goes red on a changed board
 * sentence. Matching is case-insensitive: check 1
 * (`copy-deck-conformance.test.ts`) compares the exact displayed forms.
 * Accessibility labels are not part of this check (PM-TKS-17).
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const DIR = join(__dirname, "..", "..", "..", "..", "design", "native-screens", "proposals", "2026-11-30-timekeeper-simplified");
const EXTRACTOR = join(DIR, "tools", "extract-board-copy.mjs");
const BOARDS = join(DIR, "project");

type Frames = Record<string, { strings: { text: string; displayed: string }[] }>;
interface Extract {
  frames: Frames;
  problems: unknown[];
}
interface Deck {
  _meta: { source: string };
  entries: Record<string, { id: string; template: string; frames: string[] }>;
  deviations: { board: string; frames: string[] }[];
  variants: { items: { template: string; frame: string }[] };
  proposedNoSource: { items: { template: string; parts?: string[] }[] };
  ignore: { rules: { id: string }[]; strings: { frame: string; text: string; rule: string }[] };
}

const deck = JSON.parse(readFileSync(join(DIR, "COPY-DECK.json"), "utf8")) as Deck;
/** P-TKS-05/7 is an annotation panel, not a phone (the deck's `_meta.source`). */
const EXCLUDED_FRAMES = ["P-TKS-05/7"];

/** A short name as the boards draw it ("M. Reyes", upper-cased where the deck says `:upper`). */
const NAME = String.raw`[A-Z]\. [A-Za-z'’-]+(?: [A-Za-z'’-]+)?`;
/** A count, a weight, a rating or a delta ("4", "172.5", "1526", "−12"). */
const NUM = String.raw`[+\-−]?\d+(?:[.,]\d+)?`;
const CLOCK = String.raw`\d{1,2}:\d{2}`;
const HANDLE = String.raw`@?[\w.]+`;

/** What each placeholder may stand for. A placeholder missing here fails the walk at once (no silent wildcard). */
const PLACEHOLDER: Record<string, string> = {
  athlete_a: NAME,
  athlete_b: NAME,
  timekeeper: NAME,
  here_now: NAME,
  bench: NAME,
  queue_c: NAME,
  name: NAME,
  flagger: NAME,
  a: NAME,
  b: NAME,
  n: NUM,
  m: NUM,
  d: NUM,
  k: NUM,
  delta: NUM,
  pct: NUM,
  position: NUM,
  before: NUM,
  after: NUM,
  elo: NUM,
  w: NUM,
  weight_a: NUM,
  weight_b: NUM,
  from: NUM,
  to: NUM,
  lbs: NUM,
  finish: String.raw`[A-Za-z][A-Za-z'’ -]*`,
  time: String.raw`${CLOCK}(?: ?[AP]M)?`,
  deadline: String.raw`${CLOCK}(?: ?[AP]M)?`,
  day: String.raw`(?:[AP]M )?(?:TODAY|TOMORROW)`,
  "MON DD": String.raw`[A-Z]{3} \d{1,2}`,
  handle: HANDLE,
  timekeeper_handle: HANDLE,
  // PM-TKS-88: a spoken duration ("9 minutes 58 seconds", the shipped formatter TK-W1.a11y uses).
  spoken: String.raw`\d+ minutes? \d+ seconds?`,
  // Admin strings (no board draws them): a relative date and a short local date.
  when: String.raw`[\w ,.:/-]+`,
  date: String.raw`[\w ,./-]+`,
};

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A template as a regex: literal text exact (case aside), each placeholder its kind (`{m:ss}` and `{mm:ss}` a clock). */
function pattern(template: string): RegExp {
  let out = "";
  let last = 0;
  for (const m of template.matchAll(/\{([^}:]+)(?::([^}]+))?\}/g)) {
    out += escape(template.slice(last, m.index));
    const [, name, mod] = m;
    const kind = mod === "ss" ? CLOCK : PLACEHOLDER[name];
    if (!kind) throw new Error(`board walk: no pattern for the placeholder {${name}} in "${template}"`);
    out += `(?:${kind})`;
    last = m.index! + m[0].length;
  }
  out += escape(template.slice(last));
  return new RegExp(`^${out}$`, "is");
}

const entries = Object.values(deck.entries).map((e) => ({ re: pattern(e.template), frames: new Set(e.frames) }));
const variants = deck.variants.items.map((v) => ({ re: pattern(v.template), frame: v.frame }));
const noSource = deck.proposedNoSource.items
  .flatMap((n) => [n.template, ...(n.parts ?? [])])
  // Item 11's leave toast carries the shipped description by reference (section 9.1).
  .map((t) => t.replace(/\s*\(\+ SHIPPED_COPY\.checkConnection\)\s*/, ""))
  .map(pattern);
const deviation = new Set(deck.deviations.flatMap((d) => d.frames.map((f) => `${f}\n${d.board}`)));
const ignored = new Set(deck.ignore.strings.map((i) => `${i.frame}\n${i.text}`));

/** Every on-phone string of `frames` the deck does not account for, as "frame: text". */
function unmatched(frames: Frames): string[] {
  const out: string[] = [];
  for (const [frame, f] of Object.entries(frames)) {
    if (EXCLUDED_FRAMES.includes(frame)) continue;
    for (const { text, displayed } of f.strings) {
      const ok =
        ignored.has(`${frame}\n${text}`) ||
        ignored.has(`${frame}\n${displayed}`) ||
        deviation.has(`${frame}\n${text}`) ||
        entries.some((e) => e.frames.has(frame) && e.re.test(text)) ||
        variants.some((v) => v.frame === frame && v.re.test(text)) ||
        noSource.some((re) => re.test(text));
      if (!ok) out.push(`${frame}: ${text}`);
    }
  }
  return out;
}

/** `frames` with every on-phone occurrence of `from` replaced by `to` (the reviewer's scratch edit, in memory). */
function edited(frames: Frames, from: string, to: string): { frames: Frames; hits: string[] } {
  const hits: string[] = [];
  const out: Frames = {};
  for (const [frame, f] of Object.entries(frames)) {
    out[frame] = {
      strings: f.strings.map((s) => {
        if (s.text !== from) return s;
        hits.push(frame);
        return { text: to, displayed: to };
      }),
    };
  }
  return { frames: out, hits };
}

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

  it("every ignore row names an approved rule", () => {
    const rules = new Set(deck.ignore.rules.map((r) => r.id));
    expect(deck.ignore.strings.filter((i) => !rules.has(i.rule))).toEqual([]);
  });

  it("every on-phone string is a deck entry, deviation, variant, no-source item or approved ignore", () => {
    expect(unmatched(extract.frames)).toEqual([]);
  });

  describe("it can fail (REVIEW-FOUNDATION-r1 M2)", () => {
    it("a changed board sentence goes red on every frame that draws it", () => {
      const { frames, hits } = edited(extract.frames, "Pick up to 3. We ask them one at a time.", "Pick up to 5. We ask them all at once.");
      expect(hits.length).toBeGreaterThan(0);
      expect(unmatched(frames)).toEqual(hits.map((f) => `${f}: Pick up to 5. We ask them all at once.`));
    });

    it("a placeholder-only entry accepts only its kind of value, never a sentence", () => {
      // S012 `{timekeeper}` and S175 `{n}` are listed on these frames.
      expect(pattern("{timekeeper}").test("J. Cruz")).toBe(true);
      expect(pattern("{timekeeper:upper}").test("J. CRUZ")).toBe(true);
      expect(pattern("{timekeeper}").test("Pick up to 5. We ask them all at once.")).toBe(false);
      expect(pattern("{n}").test("4")).toBe(true);
      expect(pattern("{n}").test("Four")).toBe(false);
      expect(pattern("{m:ss}").test("0:52")).toBe(true);
      expect(pattern("{m:ss}").test("SOON")).toBe(false);
    });

    it("a changed name or number inside a sentence still matches, a changed word does not", () => {
      const { frames } = edited(extract.frames, "TIMED 4 OF YOUR MATCHES", "TIMED 12 OF YOUR MATCHES");
      expect(unmatched(frames)).toEqual([]);
      const changed = edited(extract.frames, "TIMED 4 OF YOUR MATCHES", "TIMED 4 OF ALL MATCHES");
      expect(changed.hits.length).toBeGreaterThan(0);
      expect(unmatched(changed.frames)).toHaveLength(changed.hits.length);
    });

    it("an unknown placeholder fails at once instead of matching anything", () => {
      expect(() => pattern("{mystery}")).toThrow(/no pattern for the placeholder/);
    });
  });
});
