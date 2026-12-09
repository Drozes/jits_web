/**
 * Conformance check 1 of plan 7.6 (CONTRACT.md part 2 section 9.3, as updated
 * for PM-TKS-42): the timekeeper mode, simplified copy deck
 * (`design/native-screens/proposals/2026-11-30-timekeeper-simplified/COPY-DECK.json`)
 * against `TIMEKEEPER_COPY`.
 *
 *  (a) every NEW and CHANGED entry renders through its `TKS-*` id with the
 *      entry's own `samples` and shows the board's sample (or a listed
 *      deviation's replacement);
 *  (b) every UNCHANGED entry renders through its shipped id or `SHIPPED_COPY`
 *      key (one adapter per id, the shipped signatures differ);
 *  (c) every UNCHANGED_SHIPPED entry's `source` names files that exist and
 *      hold the template's literal text;
 *  (d) every variant, no-source item and accessibility template renders
 *      through its id and reproduces its template;
 *  (e) every `TKS-*` id comes from exactly one deck item, and the generated
 *      module is current with the deck;
 *  (f) every `two_athlete` item names only frames and files that exist.
 *
 * The `push` and `worker` sections are not app copy and are skipped. The deck
 * stores the source case; an `upper` string is compared upper-cased on both
 * sides (PM-TKS-14), and a slice's own test asserts the uppercase style.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { formatCountdown, SHIPPED_COPY, TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { CHECK_CONNECTION, TKS_COPY } from "@/lib/match-flow/timekeeper-copy-tks";

const REPO = join(__dirname, "..", "..", "..", "..", "..");
const AM = join(REPO, "apps", "mobile");
const DECK_DIR = join(REPO, "design", "native-screens", "proposals", "2026-11-30-timekeeper-simplified");

type Upper = boolean | string;
interface Entry {
  id: string;
  template: string;
  sample: string;
  status: "NEW" | "CHANGED" | "UNCHANGED" | "UNCHANGED_SHIPPED" | "DATA";
  frames: string[];
  upper: Upper;
  samples?: Record<string, string>;
  shippedId?: string;
  changedFrom?: string;
  source?: string;
}
interface Item {
  template: string;
  status: string;
  ref?: string;
  frame?: string;
  parts?: string[];
  /** PM-TKS-88: sample values for a placeholder `_meta.placeholders` does not name. */
  samples?: Record<string, string>;
}
interface Deck {
  _meta: { placeholders: Record<string, string> };
  deviations: { board: string; replacement: string }[];
  entries: Record<string, Entry>;
  frames: Record<string, { strings: { text: string; upper: boolean; entry?: string }[] }>;
  variants: { items: Item[] };
  proposedNoSource: { items: Item[] };
  accessibility: {
    frames: Record<string, { attr: string; text: string; template: string; placeholderTemplate?: string; notALabel?: boolean }[]>;
  };
  two_athlete: { items: { id: string; strings: string; source: string }[] };
}

const deck = JSON.parse(readFileSync(join(DECK_DIR, "COPY-DECK.json"), "utf8")) as Deck;
const META = deck._meta.placeholders;
const PH = /\{([^}:]+)(?::([^}]+))?\}/g;
const keyOf = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+([a-z0-9])/g, (_, c: string) => c.toUpperCase());

/** The deck's own rendering of a template: the entry's samples first, then `_meta.placeholders`. */
function fill(template: string, samples?: Record<string, string>): string {
  return template.replace(PH, (_, name: string, mod?: string) => {
    const v = samples?.[name] ?? META[name] ?? META[`${name}:${mod}`];
    if (v === undefined) throw new Error(`no sample for {${name}} in "${template}"`);
    return mod === "upper" ? v.toUpperCase() : v;
  });
}

/** The object argument a TKS-* function takes: one key per placeholder, raw values. */
function args(template: string, samples?: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [, name, mod] of template.matchAll(PH)) {
    out[keyOf(name)] = samples?.[name] ?? META[name] ?? META[`${name}:${mod}`];
  }
  return out;
}

const call = (v: unknown, a: Record<string, string>): string =>
  typeof v === "function" ? (v as (p: Record<string, string>) => string)(a) : (v as string);
const DEVIATION = new Map(deck.deviations.map((d) => [d.board, d.replacement]));
const shown = (s: string, upper: boolean) => (upper ? s.toUpperCase() : s);
const entries = Object.values(deck.entries);
/** The accessibility items, one per distinct board template, in deck order (CONTRACT 9.1 numbering). */
function distinctA11y() {
  const seen = new Set<string>();
  return Object.values(deck.accessibility.frames)
    .flat()
    .filter((l) => (seen.has(l.template) ? false : (seen.add(l.template), true)));
}
const TKS = TKS_COPY as Record<string, unknown>;

/** Each occurrence of an entry on a phone frame, with that occurrence's own upper flag. */
function occurrences(e: Entry): boolean[] {
  if (typeof e.upper === "boolean") return [e.upper];
  const flags = Object.values(deck.frames).flatMap((f) => f.strings.filter((s) => s.entry === e.id).map((s) => s.upper));
  expect([e.id, flags.length > 0]).toEqual([e.id, true]);
  return flags;
}

describe("copy deck conformance (plan 7.6 check 1)", () => {
  it("the deck has the counts the contract was written against (PM-TKS-42)", () => {
    const by = (s: string) => entries.filter((e) => e.status === s).length;
    expect([by("NEW"), by("CHANGED"), by("UNCHANGED"), by("UNCHANGED_SHIPPED"), by("DATA")]).toEqual([214, 17, 30, 72, 39]);
    // 24 variants since PM-TKS-47; 44 no-source items since the Foundation merge window (slice A request 3, slice B R-B4,
    // slice D request 9), 48 since PM-TKS-88 (TKS-N45 to TKS-N48), 49 since PM-TKS-97 (TKS-N49).
    expect([deck.variants.items.length, deck.proposedNoSource.items.length, deck.two_athlete.items.length]).toEqual([24, 49, 42]);
  });

  describe("(a) NEW and CHANGED entries render through their TKS-* id", () => {
    it.each(entries.filter((e) => e.status === "NEW" || e.status === "CHANGED").map((e) => [e.id, e] as const))(
      "%s",
      (_, e) => {
        const id = `TKS-${e.id.slice(1)}`;
        expect(TKS[id]).toBeDefined();
        const rendered = call(TKS[id], args(e.template, e.samples));
        const board = DEVIATION.get(e.sample) ?? e.sample;
        for (const upper of occurrences(e)) expect(shown(rendered, upper)).toBe(shown(board, upper));
      },
    );
  });

  describe("(b) UNCHANGED entries render through their shipped id", () => {
    const seconds = (mss: string) => {
      const [m, s] = mss.split(":").map(Number);
      return m * 60 + s;
    };
    /** One adapter per shipped id: the shipped signatures differ (CONTRACT.md part 2 section 9.1). */
    const ADAPTERS: Record<string, (s: Record<string, string>) => string> = {
      "SHIPPED_COPY.vs": () => SHIPPED_COPY.vs,
      "SHIPPED_COPY.leave": () => SHIPPED_COPY.leave.text,
      "SHIPPED_COPY.draw": () => SHIPPED_COPY.draw,
      "SHIPPED_COPY.winner": () => SHIPPED_COPY.winner,
      "SHIPPED_COPY.won": (s) => SHIPPED_COPY.won(s.athlete_a),
      "TK-P5": () => C["TK-P5"],
      "TK-P5b": (s) => C["TK-P5b"](s.athlete_a),
      "TK-F1": () => C["TK-F1"],
      "TK-K4": () => C["TK-K4"],
      "TK-K3": () => C["TK-K3"],
      "TK-T5": (s) => C["TK-T5"](seconds(s.m)),
      "TK-T1": () => C["TK-T1"],
      "TK-T3": () => C["TK-T3"],
      "TK-T4": () => C["TK-T4"],
      "TK-T8": () => C["TK-T8"],
      "TK-K17": () => C["TK-K17"],
      "TK-F5": (s) => C["TK-F5"](s.timekeeper),
      "TK-L2": (s) => C["TK-L2"](s.timekeeper),
      "TK-K0": () => C["TK-K0"],
      "TK-K6": () => C["TK-K6"],
      "TK-K12": () => C["TK-K12"],
      "TK-NC1.title (all TK-NC*)": (s) => C["TK-NC1"](s.athlete_a ?? "x").title,
      "TK-W2.title, TK-E1.title": () => C["TK-W2"].title,
      "TK-D9": (s) => C["TK-D9"].text(seconds(s.m)),
      "TK-R7": () => C["TK-R7"],
      "TK-R5": (s) => C["TK-R5"](s.timekeeper),
      "TK-H2": (s) => C["TK-H2"]({ a: s.athlete_a, b: s.athlete_b }),
      "TK-ED1": () => C["TK-ED1"],
      "TK-R4": () => C["TK-R4"],
      "TK-ED3.text": () => C["TK-ED3"].text,
    };

    it("every UNCHANGED entry has an adapter, and every adapter an entry", () => {
      const named = entries.filter((e) => e.status === "UNCHANGED").map((e) => e.shippedId!);
      expect([...named].sort()).toEqual(Object.keys(ADAPTERS).sort());
    });

    it.each(entries.filter((e) => e.status === "UNCHANGED").map((e) => [e.id, e] as const))("%s", (_, e) => {
      const samples = { ...META, ...(e.samples ?? {}) };
      const rendered = ADAPTERS[e.shippedId!](samples);
      for (const upper of occurrences(e)) expect(shown(rendered, upper)).toBe(shown(e.sample, upper));
    });

    it("the countdown samples are what formatCountdown prints", () => {
      expect(formatCountdown(52)).toBe("0:52");
    });

    it("TK-E1 shares TK-W2's title (the deck names both)", () => {
      expect(C["TK-E1"]("M. Reyes").title).toBe(C["TK-W2"].title);
    });
  });

  describe("(c2) UNCHANGED_SHIPPED entries with a SHIPPED_COPY key render through it", () => {
    const KEYED: Record<string, (s: Record<string, string>) => string> = {
      "SHIPPED_COPY.cancel": () => SHIPPED_COPY.cancel,
      "SHIPPED_COPY.byFinish": (s) => SHIPPED_COPY.byFinish(s.finish, s["mm:ss"] ?? s.mm),
    };
    const keyed = entries.filter((e) => (e as Entry & { shippedCopyKey?: string }).shippedCopyKey);

    it("every key named in the deck has an adapter", () => {
      expect(keyed.map((e) => (e as Entry & { shippedCopyKey: string }).shippedCopyKey).sort()).toEqual(Object.keys(KEYED).sort());
    });

    it.each(keyed.map((e) => [e.id, e] as const))("%s", (_, e) => {
      const key = (e as Entry & { shippedCopyKey: string }).shippedCopyKey;
      const rendered = KEYED[key]({ ...META, ...(e.samples ?? {}) });
      for (const upper of occurrences(e)) expect(shown(rendered, upper)).toBe(shown(e.sample, upper));
    });
  });

  describe("(c) UNCHANGED_SHIPPED entries name a source that holds their words", () => {
    /** `c:` and `l:` are the match-flow component and lib folders; other paths are app-relative, or repo-relative under packages/. */
    const resolve = (p: string) => {
      const path = p.replace(/^\(/, "");
      if (path.startsWith("c:")) return join(AM, "components", "match-flow", path.slice(2));
      if (path.startsWith("l:")) return join(AM, "lib", "match-flow", path.slice(2));
      if (path.startsWith("packages/")) return join(REPO, path);
      return join(AM, path);
    };
    /**
     * Strings the source composes, so a fragment is not one literal; their
     * words are checked instead: S137 joins the gap and the division with
     * " · " (`faceoff-body.tsx:61-62`), S308 interpolates `${TERM}`
     * ("highlight", `video-status-copy.ts:66`), S355 interpolates
     * `against ${name}` (`highlight-caption.ts:99`).
     */
    const COMPOSED = new Set(["S137", "S308", "S355"]);

    it.each(entries.filter((e) => e.status === "UNCHANGED_SHIPPED").map((e) => [e.id, e] as const))("%s", (_, e) => {
      const paths = e.source!.match(/[^\s`]+?\.tsx?(?=[:\s)]|$)/g) ?? [];
      expect([e.id, paths.length > 0]).toEqual([e.id, true]);
      const files = paths.map(resolve);
      for (const f of files) expect([e.id, f, existsSync(f)]).toEqual([e.id, f, true]);
      const src = files.map((f) => readFileSync(f, "utf8")).join("\n").toLowerCase();
      const fragments = e.template.split(/\{[^}]+\}/).filter((s) => s.trim());
      const needles = COMPOSED.has(e.id) ? fragments.flatMap((f) => f.match(/[A-Za-z']{2,}/g) ?? []) : fragments;
      for (const n of needles) expect([e.id, n, src.includes(n.toLowerCase())]).toEqual([e.id, n, true]);
    });
  });

  describe("(d) variants, no-source items and accessibility templates", () => {
    const entryId = new Map(
      entries.filter((e) => e.status === "NEW" || e.status === "CHANGED").map((e) => [e.template, `TKS-${e.id.slice(1)}`]),
    );
    const variantId = new Map<string, string>();
    deck.variants.items.forEach((v, i) => {
      if ((v.status === "NEW" || v.status === "CHANGED") && !entryId.has(v.template)) {
        variantId.set(v.template, `TKS-V${String(i + 1).padStart(2, "0")}`);
      }
    });

    it.each(deck.variants.items.map((v, i) => [i + 1, v] as const))("variant %i", (_, v) => {
      if (v.status !== "NEW" && v.status !== "CHANGED") return; // UNCHANGED and UNCHANGED_SHIPPED variants keep their shipped home
      const id = entryId.get(v.template) ?? variantId.get(v.template)!;
      expect(call(TKS[id], args(v.template))).toBe(fill(v.template));
    });

    it.each(deck.proposedNoSource.items.map((n, i) => [i + 1, n] as const))("no-source item %i", (num, n) => {
      if (/\(TK-W2\)/.test(n.ref ?? "")) {
        // Item 4 (PM-TKS-9) changes TK-W2's description in place.
        expect(C["TK-W2"].description).toBe(n.template);
        return;
      }
      if (n.status === "RETIRED") {
        // PM-TKS-90: retired in the deck (items 15 and 45); the number stays taken and no id exists.
        expect(`TKS-N${String(num).padStart(2, "0")}` in TKS).toBe(false);
        return;
      }
      const shared = variantId.get(n.template) ?? entryId.get(n.template);
      if (shared) {
        expect(call(TKS[shared], args(n.template))).toBe(fill(n.template));
        return;
      }
      const v = TKS[`TKS-N${String(num).padStart(2, "0")}`] as unknown;
      if (/SHIPPED_COPY\.checkConnection/.test(n.template)) {
        const [end, leave] = n.parts!;
        expect(v).toEqual({
          endFailed: { title: end, description: SHIPPED_COPY.checkConnection },
          leaveFailed: { title: leave.replace(/\s*\(\+ SHIPPED_COPY\.checkConnection\)\s*/, ""), description: SHIPPED_COPY.checkConnection },
        });
        return;
      }
      if (n.parts) {
        const { title, body } = v as { title: unknown; body: unknown };
        expect([call(title, args(n.parts[0], n.samples)), call(body, args(n.parts[1], n.samples))]).toEqual([
          fill(n.parts[0], n.samples),
          fill(n.parts[1], n.samples),
        ]);
        return;
      }
      expect(call(v, args(n.template, n.samples))).toBe(fill(n.template, n.samples));
    });

    it("the generated failure description is the shipped one", () => {
      expect(CHECK_CONNECTION).toBe(SHIPPED_COPY.checkConnection);
    });

    it("every distinct accessibility template renders through its TKS-A id, in deck order (PM-TKS-88: placeholder templates, no id for notALabel)", () => {
      const items = distinctA11y();
      items.forEach((l, i) => {
        const id = `TKS-A${String(i + 1).padStart(3, "0")}`;
        if (l.notALabel) {
          expect([id, id in TKS]).toEqual([id, false]);
          return;
        }
        if (!l.placeholderTemplate) {
          expect([id, call(TKS[id], args(l.template))]).toEqual([id, fill(l.template)]);
          return;
        }
        // The frozen board text is the placeholder template's sample (PM-TKS-88).
        const t = l.placeholderTemplate;
        const pattern = new RegExp(`^${t.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(PH, "(.+)")}$`);
        const m = l.text.match(pattern);
        expect([id, m != null]).toEqual([id, true]);
        const samples: Record<string, string> = {};
        [...t.matchAll(PH)].forEach(([, name], k) => {
          samples[name] = m![k + 1];
        });
        expect([id, call(TKS[id], args(t, samples))]).toEqual([id, l.text]);
      });
      expect(Object.keys(TKS).filter((id) => id.startsWith("TKS-A"))).toHaveLength(items.filter((l) => !l.notALabel).length);
    });
  });

  describe("(e) ids and the generated module", () => {
    it("every TKS-* id comes from exactly one deck item, and every item of (a) and (d) has one", () => {
      const ids: string[] = [];
      const byTemplate = new Map<string, string>();
      for (const e of entries) {
        if (e.status !== "NEW" && e.status !== "CHANGED") continue;
        ids.push(`TKS-${e.id.slice(1)}`);
        byTemplate.set(e.template, ids[ids.length - 1]);
      }
      deck.variants.items.forEach((v, i) => {
        if ((v.status !== "NEW" && v.status !== "CHANGED") || byTemplate.has(v.template)) return;
        ids.push(`TKS-V${String(i + 1).padStart(2, "0")}`);
        byTemplate.set(v.template, ids[ids.length - 1]);
      });
      deck.proposedNoSource.items.forEach((n, i) => {
        if (/\(TK-W2\)/.test(n.ref ?? "") || n.status === "RETIRED" || byTemplate.has(n.template)) return;
        ids.push(`TKS-N${String(i + 1).padStart(2, "0")}`);
      });
      distinctA11y().forEach((l, i) => {
        if (!l.notALabel) ids.push(`TKS-A${String(i + 1).padStart(3, "0")}`);
      });
      expect(new Set(ids).size).toBe(ids.length);
      expect([...ids].sort()).toEqual(Object.keys(TKS).sort());
      expect(Object.keys(C).filter((id) => id.startsWith("TKS-")).sort()).toEqual([...ids].sort());
    });

    it("timekeeper-copy-tks.ts is what gen-copy-ids.mjs writes from the committed deck", () => {
      const run = () =>
        execFileSync(process.execPath, [join(DECK_DIR, "tools", "gen-copy-ids.mjs"), "--check"], { stdio: "pipe" });
      expect(run).not.toThrow();
    });
  });

  describe("(f) two_athlete items are checked by reference (PM-TKS-42)", () => {
    const frameIds = new Set(Object.keys(deck.frames));
    it.each(deck.two_athlete.items.map((t) => [t.id, t] as const))("%s", (_, t) => {
      for (const ref of t.source.match(/\b\d{2}\/\d+[a-z]?\b/g) ?? []) {
        expect([t.id, ref, frameIds.has(`P-TKS-${ref}`)]).toEqual([t.id, ref, true]);
      }
      for (const path of t.source.match(/(?:c:|l:)?[\w/.-]+\.tsx?/g) ?? []) {
        const file = path.startsWith("c:")
          ? join(AM, "components", "match-flow", path.slice(2))
          : path.startsWith("l:")
            ? join(AM, "lib", "match-flow", path.slice(2))
            : join(AM, path);
        expect([t.id, path, existsSync(file)]).toEqual([t.id, path, true]);
      }
      for (const id of t.source.match(/\bTK-[A-Z]+\d+\b/g) ?? []) expect(Object.keys(C)).toContain(id);
    });
  });
});
