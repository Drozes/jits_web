#!/usr/bin/env node
// extract-board-copy.mjs
//
// Walks the nine Timekeeper-simplified board files (P-TKS-00 .. P-TKS-08) and emits, per board and per phone
// frame, (a) the on-phone strings (text nodes inside the phone box) and (b) the strings of the frame's
// `copy:` annotation line (parsed in both separator forms). Node built-ins only. Rerunnable and read-only
// with respect to the boards. Intended to become the BUILD-PLAN section 7.6 conformance check 2.
//
// Usage:
//   node tools/extract-board-copy.mjs [--boards DIR] [--out FILE] [--quiet]
//   --boards DIR  folder holding P-TKS-*.dc.html (default: the jits_web-tks-build proposal folder, project/)
//   --out FILE    write the JSON there (default: stdout)
//   --quiet       no summary on stderr
//
// Output shape (JSON):
//   { _meta, deviations: [], frames: { "P-TKS-01/1": { board, step, title, kind, surface, strings: [ { text,
//     displayed, upper, template?, placeholders?, clockCandidates?, inCopyLine, ignoreCandidate? } ],
//     accessibilityLabels, copyLine: { raw, form, sections }, copyLineOnly: [] } }, findings, counts, problems }
//
// Exit code: 0 always for extraction; 2 when --check is given and a structural invariant fails
// (a frame without a copy line, an empty phone, unbalanced markup).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// The boards beside this tools folder (copied into the repo by Foundation, CONTRACT.md part 2 section 9.3).
const DEFAULT_DIR = path.join(HERE, '..', 'project');

const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : dflt;
};
const BOARD_DIR = opt('--boards', DEFAULT_DIR);
const OUT = opt('--out', null);
const QUIET = args.includes('--quiet');
const CHECK = args.includes('--check');

// ---------------------------------------------------------------- HTML parsing (no dependencies)
const VOID = new Set(['img', 'br', 'input', 'link', 'meta', 'hr', 'source', 'area', 'base', 'col', 'embed', 'wbr']);
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', hellip: '…' };
const decode = (t) =>
  t.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (all, e) => {
    if (e[0] === '#') {
      const cp = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return String.fromCodePoint(cp);
    }
    return ENT[e] ?? all;
  });
const collapse = (t) => t.replace(/[\s ]+/g, ' ').trim();

function parseAttrs(raw) {
  const a = {};
  const re = /([^\s=/"'>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let m;
  while ((m = re.exec(raw || ''))) a[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? '');
  return a;
}

function parseHtml(src) {
  const root = { n: '#root', attrs: {}, children: [], parent: null };
  let cur = root;
  let unbalanced = 0;
  const re =
    /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w:-]*)((?:\s+(?:"[^"]*"|'[^']*'|[^>"'])*)?)\s*(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(src))) {
    if (m[5] !== undefined) {
      cur.children.push({ text: decode(m[5]), parent: cur });
      continue;
    }
    if (!m[2]) continue; // comment
    const n = m[2].toLowerCase();
    if (m[1]) {
      let p = cur;
      while (p && p.n !== n) p = p.parent;
      if (!p) { unbalanced++; continue; }
      cur = p.parent;
      continue;
    }
    const node = { n, attrs: parseAttrs(m[3]), children: [], parent: cur };
    cur.children.push(node);
    if (!(VOID.has(n) || m[4])) cur = node;
  }
  if (cur !== root) unbalanced++;
  return { root, unbalanced };
}

const isEl = (x) => x.n !== undefined;
const styleOf = (el) => el.attrs.style || '';
const isPhoneBox = (el) =>
  el.n === 'div' &&
  (el.attrs['data-frame'] === 'phone' ||
    el.attrs['data-frame'] === 'panel' ||
    /width:\s*390px;\s*height:\s*844px/.test(styleOf(el)));

function* walk(el) {
  yield el;
  for (const c of el.children) if (isEl(c)) yield* walk(c);
}

// Visible-text runs of a subtree. One string per text node (whitespace collapsed). svg subtrees are skipped.
// `decorative` is true when an ancestor inside the subtree has aria-hidden="true" (non-svg).
const TEXT_ATTRS = ['placeholder', 'aria-label', 'alt', 'title', 'value'];
function textRuns(el, stop = null) {
  const out = [];
  const rec = (node, upper, hidden) => {
    for (const c of node.children) {
      if (!isEl(c)) {
        const t = collapse(c.text);
        if (t) {
          const col = styleOf(node).match(/(?:^|;\s*)color:\s*([^;]+)/)?.[1]?.trim() ?? null;
          out.push({ text: t, upper, decorative: hidden, color: col });
        }
        continue;
      }
      if (c.n === 'svg' || c.n === 'script' || c.n === 'style') continue;
      const st = styleOf(c);
      const up = /text-transform:\s*uppercase/.test(st) ? true : /text-transform:\s*(none|lowercase|capitalize)/.test(st) ? false : upper;
      const hid = hidden || c.attrs['aria-hidden'] === 'true';
      for (const a of TEXT_ATTRS) {
        if (c.attrs[a] && collapse(c.attrs[a])) out.push({ text: collapse(c.attrs[a]), upper: up, decorative: hid, attr: a });
      }
      rec(c, up, hid);
    }
  };
  const upRoot = /text-transform:\s*uppercase/.test(styleOf(el));
  rec(el, upRoot, el.attrs['aria-hidden'] === 'true');
  return out;
}

// ---------------------------------------------------------------- copy line parsing
// The `copy:` line is ONE flat text node of the frame's caption. Two authoring forms exist.
// Form "dot" (boards 01 to 03, generated by gen_1.py): `copy: A · B · C`. The on-phone strings in reading order,
//   joined by " · " (space, U+00B7, space). No provenance words, no ";" sections. Some of the strings
//   themselves contain " · " (for example "CHALLENGE SENT" is on the phone as one node but
//   "QUEUED: J. CRUZ · ASKED WHEN D. OKAFOR ACCEPTS" is one node that holds the separator), so the line
//   cannot be split into strings without the phone text. `splitHint` is only a hint.
// Form "semi" (boards 04 to 08, gen_2.py): `copy: BRIEF a, b; NEW c, d; shipped e, f`. Sections are separated
//   by "; " and each starts with a provenance word (BRIEF = string comes from BRIEF.md, NEW = invented by the
//   designer, shipped = existing app string, or a board id such as P-TKS-03 = copied from another board);
//   items inside a section are separated by ", ". Strings contain ", " and "; " themselves, so a section
//   boundary is only recognised when "; " is followed by a provenance word, and items are not split at all
//   (the matcher uses substring alignment against the phone text instead).
// Form "none": the panel frame (P-TKS-05 frame 7) says `copy: none (annotation)`.
const PROV = /^(BRIEF|NEW|shipped|SHIPPED|UNCHANGED|P-TKS-\d\d)\b\s*/;
function parseCopyLine(raw) {
  if (raw == null) return { raw: null, form: null, sections: [], splitHint: [] };
  const body = raw.replace(/^copy:\s*/, '');
  if (/^none\b/i.test(body)) return { raw: body, form: 'none', sections: [], splitHint: [] };
  const semi = /(^|;\s)(BRIEF|NEW|shipped|P-TKS-\d\d)\b/.test(body);
  if (semi) {
    const parts = body.split(/;\s+(?=(?:BRIEF|NEW|shipped|SHIPPED|UNCHANGED|P-TKS-\d\d)\b)/);
    const sections = parts.map((p) => {
      const m = p.match(PROV);
      return { provenance: m ? m[1] : null, text: m ? p.slice(m[0].length) : p };
    });
    // a trailing bare note after the last provenance section ("catalogue display names") stays inside that text
    return { raw: body, form: 'semi', sections, splitHint: sections.flatMap((s) => s.text.split(/,\s+/)) };
  }
  return { raw: body, form: 'dot', sections: [], splitHint: body.split(/\s·\s/).map((x) => x.trim()).filter(Boolean) };
}

// ---------------------------------------------------------------- sample values and placeholders
// Sample values the boards draw (BRIEF.md "sample:" kicker). Longest first. Case-insensitive; the case of the
// source is recorded so a template can say {athlete_a:upper}.
const SAMPLES = [
  { name: 'athlete_a', value: 'M. Reyes', kind: 'name' },
  { name: 'athlete_b', value: 'D. Okafor', kind: 'name' },
  { name: 'timekeeper', value: 'J. Cruz', kind: 'name' },
  { name: 'bench', value: 'S. Patel', kind: 'name' },
  { name: 'queue_c', value: 'K. Mori', kind: 'name' },
  { name: 'here_now', value: 'R. Lima', kind: 'name' },
  { name: 'timekeeper_handle', value: '@jcruz', kind: 'handle' },
  { name: 'deadline', value: '7:42 PM', kind: 'time-of-day' },
  { name: 'deadline_dispute', value: '7:12 PM', kind: 'time-of-day' },
  { name: 'weight_a', value: '172.5', kind: 'weight' },
  { name: 'weight_b', value: '171.4', kind: 'weight' },
];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const SAMPLE_RX = new RegExp(
  '(?<![\\w.@])(' + SAMPLES.map((s) => esc(s.value)).join('|') + ')(?![\\w])',
  'gi',
);
const GENERIC_LBS = /(?<![\d.:])\d{1,3}\.\d(?![\d:])/g; // other decimal weights (173.0, 127.5, 45.0, 8.0, 5.0 ...)
const CLOCK = /(?<![\d.])\d{1,2}:\d{2}(?![\d])(?!\s?[AP]M)/g; // m:ss clocks; ambiguous (sample countdown or rule constant)

function templatise(text) {
  const placeholders = [];
  let tpl = text.replace(SAMPLE_RX, (v) => {
    const smp = SAMPLES.find((s) => s.value.toLowerCase() === v.toLowerCase());
    const upper = v === v.toUpperCase() && v !== smp.value;
    placeholders.push({ name: smp.name, sample: smp.value, kind: smp.kind, sourceCase: upper ? 'upper' : 'as-sample', confidence: 'high' });
    return `{${smp.name}${upper ? ':upper' : ''}}`;
  });
  tpl = tpl.replace(GENERIC_LBS, (v) => {
    placeholders.push({ name: 'lbs', sample: v, kind: 'weight', confidence: 'medium', note: 'other decimal weight, may be a literal rule value (for example 5.0)' });
    return '{lbs}';
  });
  const clocks = [];
  for (const m of text.matchAll(CLOCK)) clocks.push(m[0]);
  return { template: tpl, placeholders, clockCandidates: clocks };
}

// ---------------------------------------------------------------- alignment of phone text with the copy line
const fold = (t) => collapse(t).toLowerCase();
const CHUNK_SEP = /\s·\s|,\s|;\s/;

// For one frame: which on-phone strings are present in the copy line (literally, or through a {placeholder}
// pattern), and what text in the copy line is not on the phone (provenance words, annotations, strings the
// designer listed but did not draw, placeholder forms).
function align(visible, copyLine) {
  // working body: lower-cased, provenance words removed at the start of each section
  const body = fold(copyLine.raw ?? '').replace(/(^|;\s)(brief|new|shipped|unchanged|p-tks-\d\d)\s/g, '$1');
  const matched = new Array(visible.length).fill(null);
  let residue = body;
  const MARK = '\u0001';
  // 1. literal presence (anywhere in the copy line, on word edges); longest strings first for consumption
  const order = visible.map((v, i) => i).sort((a, b) => visible[b].text.length - visible[a].text.length);
  for (const i of order) {
    const t = fold(visible[i].text);
    if (!t) continue;
    const src = '(?<![\\w.])' + esc(t) + '(?![\\w])';
    if (new RegExp(src).test(body)) matched[i] = { via: 'literal' };
    residue = residue.replace(new RegExp(src, 'g'), MARK);
  }
  // 2. placeholder forms ({w}, {OPP}, {m:ss} ...): try every span of the copy line that starts and ends at a
  //    separator edge and contains a placeholder, as a wildcard pattern against the still-unmatched phone strings
  const edges = new Set([0, body.length]);
  for (const m of body.matchAll(/(?:\s·\s|,\s|;\s)/g)) { edges.add(m.index); edges.add(m.index + m[0].length); }
  const E = [...edges].sort((x, y) => x - y);
  for (const ph of [...body.matchAll(/\{[^}]+\}/g)]) {
    const L = E.filter((e) => e <= ph.index), R = E.filter((e) => e >= ph.index + ph[0].length);
    let hit = null; // the longest span that equals an unmatched phone string wins
    for (const l of L) {
      for (const r of R) {
        const span = body.slice(l, r).trim();
        if (!span.includes('{') || (hit && span.length <= hit.span.length)) continue;
        const pat = new RegExp('^' + esc(span).replace(/\\\{[^}]*?\\\}/g, '.+') + '$');
        const idx = visible.findIndex((v, i) => !matched[i] && pat.test(fold(v.text)));
        if (idx >= 0) hit = { idx, span };
      }
    }
    if (hit) { matched[hit.idx] = { via: 'placeholder', copyForm: hit.span }; residue = residue.replace(hit.span, MARK); }
  }
  // 3. what is left of the copy line, split at separators: annotations, provenance notes, strings not drawn
  const left = residue
    .split(/\u0001/)
    .flatMap((seg) => seg.split(CHUNK_SEP))
    .map((x) => x.replace(/^[\s;,·]+|[\s;,·]+$/g, ''))
    .filter((x) => x && !/^(brief|new|shipped|unchanged|p-tks-\d\d)$/i.test(x));
  return { matched, copyOnly: left };
}

// ---------------------------------------------------------------- ignore-list candidates (media stand-ins)
const BURN_IN = /^(ELO RATED|M\. REYES|D\. OKAFOR|WON BY RNC|MATCH VS M\. REYES)$/;
const OS_CHROME = /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), [A-Z][a-z]+ \d+$|^\d{1,2}:\d{2}$|^now$/;
function ignoreReason(run, ctx = {}) {
  if (ctx.isPush && OS_CHROME.test(run.text)) return 'OS chrome (lock screen date, time, "now" around a push preview)';
  if (run.decorative && ctx.board === 'P-TKS-08' && BURN_IN.test(run.text)) return 'reel burn-in overlay (drawn inside the video stand-in; made by the render worker, not app copy)';
  if (run.decorative && /^[A-Z]{1,2}$/.test(run.text) && run.text !== 'VS') return 'decorative (avatar initials, aria-hidden)';
  if (/^(cam|camera)$/i.test(run.text)) return 'media stand-in (camera preview label)';
  if (run.color && /^rgba\(232,\s*237,\s*242,\s*0\.[2-5]\d*\)$/.test(run.color) && run.text.length <= 12)
    return 'media stand-in (faint stand-in ink on the video area)';
  return null;
}

// ---------------------------------------------------------------- per-board extraction
function extractBoard(file) {
  const src = fs.readFileSync(path.join(BOARD_DIR, file), 'utf8');
  const { root, unbalanced } = parseHtml(src);
  const id = file.replace(/\.dc\.html$/, '');
  const phones = [];
  for (const el of walk(root)) if (isPhoneBox(el)) phones.push(el);
  const outer = phones.filter((p) => !phones.some((q) => q !== p && isAncestor(q, p)));
  const frames = outer.map((phone, i) => {
    const cell = phone.parent;
    const annotation = [];
    for (const c of cell.children) if (c !== phone && isEl(c)) annotation.push(...textRuns(c));
    const ci = annotation.findIndex((r) => /^copy:/.test(r.text));
    const copyRaw = ci >= 0 ? annotation[ci].text : null;
    const nonCopy = annotation.filter((_, k) => k !== ci).map((r) => r.text);
    const step = nonCopy[0] ?? null;
    const hEl = [...walk(cell)].find(
      (e) => e !== phone && !isInside(e, phone) && /font-family:\s*'DM Sans'/.test(styleOf(e)) && /font-size:\s*15px/.test(styleOf(e)),
    );
    const title = hEl ? textRuns(hEl).map((r) => r.text).join(' ') : null;
    const notes = nonCopy.slice(1).filter((t) => t !== title);
    const runs = textRuns(phone);
    const visible = runs.filter((r) => !r.attr);
    const attrs = runs.filter((r) => r.attr);
    const copyLine = parseCopyLine(copyRaw);
    const { matched, copyOnly } = align(visible, copyLine);
    const frameKey = (step || '').match(/^([0-9]+[a-z]?)\b/i)?.[1] ?? String(i + 1);
    const isPush = visible.some((r) => r.decorative && r.text === 'ER');
    const strings = visible.map((r, k) => {
      const t = templatise(r.text);
      const ig = ignoreReason(r, { board: id.slice(0, 8), isPush });
      return {
        text: r.text,
        displayed: r.upper ? r.text.toUpperCase() : r.text,
        upper: r.upper,
        template: t.template !== r.text ? t.template : undefined,
        placeholders: t.placeholders.length ? t.placeholders : undefined,
        clockCandidates: t.clockCandidates.length ? t.clockCandidates : undefined,
        copyLinePlaceholder: matched[k]?.via === 'placeholder' ? matched[k].copyForm : undefined,
        inCopyLine: !!matched[k],
        ariaHidden: r.decorative || undefined,
        ignoreCandidate: ig || undefined,
      };
    });
    return {
      id: `${id.slice(0, 8)}/${frameKey}`,
      boardId: id,
      index: i + 1,
      kind: phone.attrs['data-frame'] || 'phone',
      step,
      title,
      notes,
      surface: surfaceOf(step),
      strings,
      accessibilityLabels: attrs.map((r) => ({ attr: r.attr, text: r.text })),
      copyLine: { raw: copyLine.raw, form: copyLine.form, sections: copyLine.sections },
      copyLineOnly: copyOnly,
    };
  });
  return { id, file, unbalanced, frames };
}

// Which actor's phone a frame draws, from the step label ("3 · TIMEKEEPER (J. Cruz)").
function surfaceOf(step) {
  const s = (step || '').toUpperCase();
  if (/COMPARE/.test(s)) return 'annotation-panel';
  if (/TIMEKEEPER \(|ASKED PERSON|NEXT IN THE QUEUE|TIMEKEEPER/.test(s) && !/TIMEKEEPER, SIMPLIFIED/.test(s)) return 'timekeeper';
  if (/ATHLETE|CHALLENGER|BOTH|EITHER|OTHER ATHLETE/.test(s)) return 'athlete';
  return 'other';
}

function isAncestor(a, b) {
  for (let p = b.parent; p; p = p.parent) if (p === a) return true;
  return false;
}
function isInside(e, a) {
  return isAncestor(a, e);
}

// ---------------------------------------------------------------- findings (plan X-01, X-02, B-19, cross-board)
const EM = /[\u2014\u2015]/;
const EMOJI = /\p{Extended_Pictographic}/u;
const AI_VENDOR = /\b(claude|anthropic|openai|chatgpt|gpt|gemini|copilot|llama|mistral)\b/i;
const SYMBOL = /[\u2190-\u2BFF\u2600-\u27BF]/u; // arrows, triangles, dingbats that are not Extended_Pictographic by property
const WEIGHT_VALUE = /\b\d{2,3}(?:\.\d)?\s?(?:lbs?|kg)\b|\b\d{2,3}\.\d\b/i;
const WEIGHT_WORD = /\bweigh(?:t|ed|-?in|s)?\b|\bre-?weigh|\blbs?\b|\bkg\b/i;
// brand name "ELO RATED" is removed before testing; what is left is a rating word, a 4-digit rating value or a delta glyph
const RATING_RX = /\brating\b|\belo\b|\bpoints?\b|\bpts\b|(?<![\d:.])[12]\d{3}(?![\d:.])|[\u25b2\u25bc]\s?[+-]?\d+/i;
const RATING_WORD = { test: (t) => RATING_RX.test(t.replace(/ELO RATED/gi, '')) };

function findings(boards) {
  const x01 = [], x02 = [], b19 = [], ignoredInfo = [];
  const sentences = new Map(); // folded text -> [{frame, text}]
  for (const b of boards) for (const f of b.frames) {
    const all = [
      ...f.strings.map((s) => ({ src: 'phone', text: s.text })),
      ...f.copyLine.raw ? [{ src: 'copy-line', text: f.copyLine.raw }] : [],
    ];
    for (const a of all) {
      const why = [];
      if (EM.test(a.text)) why.push('em dash');
      if (/–/.test(a.text)) why.push('en dash');
      if (/!/.test(a.text)) why.push('"!"');
      if (SYMBOL.test(a.text) && !EMOJI.test(a.text)) why.push('symbol glyph (arrow or triangle, not an emoji by Unicode property; review)');
      if (EMOJI.test(a.text)) why.push('emoji');
      if (/\s--\s/.test(a.text)) why.push('"--" as dash');
      if (AI_VENDOR.test(a.text) && !/^copy:/.test(a.text)) why.push('AI vendor name');
      if (why.length && a.src === 'phone') x01.push({ frame: f.id, source: a.src, text: a.text, why });
      else if (why.length) x01.push({ frame: f.id, source: a.src, text: a.text.length > 160 ? a.text.slice(0, 160) + '...' : a.text, why, note: 'inside the copy line; see the phone entries for the exact string' });
      if (WEIGHT_VALUE.test(a.text) || WEIGHT_WORD.test(a.text)) {
        if (f.surface === 'timekeeper') b19.push({ frame: f.id, source: a.src, text: a.text.length > 160 ? a.text.slice(0, 160) + '...' : a.text, kind: WEIGHT_VALUE.test(a.text) ? 'weight value' : 'weight word' });
      }
      if (RATING_WORD.test(a.text) && a.src === 'phone') {
        x02.push({ frame: f.id, surface: f.surface, board: b.id.slice(0, 8), text: a.text });
      }
    }
    // cross-board disagreement input: strings that differ only by case, punctuation or whitespace, or share a key phrase
    for (const s of f.strings) {
      if (s.ignoreCandidate) continue;
      const key = (s.template ?? s.text).toLowerCase().replace(/[^a-z0-9{}:_ ]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (!key) continue;
      if (!sentences.has(key)) sentences.set(key, []);
      sentences.get(key).push({ frame: f.id, text: s.text });
    }
  }
  // disagreement: same normalised key with different literal text (case/punctuation/apostrophe drift)
  const drift = [];
  for (const [key, arr] of sentences) {
    const lits = [...new Set(arr.map((a) => a.text))];
    if (lits.length > 1) drift.push({ key, variants: lits.map((t) => ({ text: t, frames: arr.filter((a) => a.text === t).map((a) => a.frame) })) });
  }
  return { x01, x02, b19, drift };
}

// ---------------------------------------------------------------- main
const files = fs
  .readdirSync(BOARD_DIR)
  .filter((f) => /^P-TKS-0[0-8]-.*\.dc\.html$/.test(f))
  .sort();
const boards = files.map(extractBoard);

const problems = [];
for (const b of boards) {
  if (b.unbalanced) problems.push(`${b.id}: unbalanced markup (${b.unbalanced})`);
  for (const f of b.frames) {
    if (!f.copyLine.raw) problems.push(`${f.id}: no copy line`);
    if (!f.strings.length) problems.push(`${f.id}: empty phone`);
  }
}
const idSeen = new Set();
for (const b of boards) for (const f of b.frames) {
  if (idSeen.has(f.id)) problems.push(`duplicate frame id ${f.id}`);
  idSeen.add(f.id);
}
const boardsWithNoFrames = boards.filter((b) => !b.frames.length).map((b) => b.id);

const frameMap = {};
for (const b of boards) for (const f of b.frames) frameMap[f.id] = f;

const result = {
  _meta: {
    note: 'DRAFT copy deck generated by tools/extract-board-copy.mjs. Not curated. Strings are the on-phone text nodes of each phone frame (source case; "upper" means CSS text-transform uppercase displays it as capitals).',
    generatedFrom: BOARD_DIR,
    sampleValues: SAMPLES.map((s) => ({ placeholder: `{${s.name}}`, sample: s.value, kind: s.kind })).concat([
      { placeholder: '{lbs}', sample: 'other decimal weights seen on the boards (for example 173.0, 127.5, 45.0, 8.0)', kind: 'weight' },
      { placeholder: 'clockCandidates', sample: 'm:ss values (9:12, 0:52, 2:00 ...): either a sample countdown or a rule constant; the board does not say which, so they are listed, not templated', kind: 'clock' },
    ]),
    form: { 'P-TKS-01..03': 'dot: " · " between strings, no provenance words', 'P-TKS-04..08': 'semi: "; " between sections that start BRIEF | NEW | shipped | P-TKS-nn, ", " between items' },
  },
  deviations: [],
  boardsWithNoPhoneFrames: boardsWithNoFrames,
  frames: frameMap,
  findings: findings(boards),
  counts: boards.map((b) => ({
    board: b.id,
    frames: b.frames.length,
    strings: b.frames.reduce((n, f) => n + f.strings.length, 0),
    stringsNotDecorativeOrStandIn: b.frames.reduce((n, f) => n + f.strings.filter((s) => !s.ignoreCandidate).length, 0),
    ignoreCandidates: b.frames.reduce((n, f) => n + f.strings.filter((s) => s.ignoreCandidate).length, 0),
    accessibilityLabels: b.frames.reduce((n, f) => n + f.accessibilityLabels.length, 0),
    phoneStringsNotInCopyLine: b.frames.reduce((n, f) => n + f.strings.filter((s) => !s.inCopyLine && !s.ignoreCandidate).length, 0),
    copyLineTextNotOnPhone: b.frames.reduce((n, f) => n + f.copyLineOnly.length, 0),
    copyForm: [...new Set(b.frames.map((f) => f.copyLine.form))].join(','),
  })),
  problems,
};

const json = JSON.stringify(result, null, 2);
if (OUT) fs.writeFileSync(OUT, json + '\n');
else process.stdout.write(json + '\n');

if (!QUIET) {
  for (const c of result.counts) {
    console.error(`${c.board}: ${c.frames} frames, ${c.strings} strings (${c.ignoreCandidates} ignore candidates), form ${c.copyForm || '-'}`);
  }
  if (problems.length) console.error('problems:\n  ' + problems.join('\n  '));
}
if (CHECK && problems.length) process.exit(2);
