#!/usr/bin/env node
// gen-copy-ids.mjs
//
// Generates apps/mobile/lib/match-flow/timekeeper-copy-tks.ts, the `TKS-*` copy ids of the
// timekeeper mode, simplified build, from COPY-DECK.json (CONTRACT.md part 2 section 9.1, as
// updated for PM-TKS-42). Node built-ins only. The deck is the PM's; to change a string, change
// the deck and rerun:
//
//   node design/native-screens/proposals/2026-11-30-timekeeper-simplified/tools/gen-copy-ids.mjs
//
// Rules (9.1): NEW and CHANGED entries get `TKS-nnn` (the entry number); NEW and CHANGED variants
// `TKS-Vnn` (an item that is also an entry uses the entry's id); no-source items `TKS-Nnn`, except
// item 4 (TK-W2's description, changed in place in timekeeper-copy.ts) and an item equal to a
// variant (it shares the variant's id); accessibility templates `TKS-Ann` over the distinct
// templates in deck order (PM-TKS-88: an item with `placeholderTemplate` renders from it, so
// several ids may share one function; a `notALabel` item keeps its number and gets no id). A
// placeholder becomes a key of one object argument: the name before
// any `:` modifier, in camel case; values are strings the caller formats; `:upper` is applied here.
// `--check` exits 1 when the committed file differs from what this script would write.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DECK = path.join(HERE, '..', 'COPY-DECK.json');
const REPO = path.join(HERE, '..', '..', '..', '..', '..');
const OUT = path.join(REPO, 'apps', 'mobile', 'lib', 'match-flow', 'timekeeper-copy-tks.ts');

const deck = JSON.parse(fs.readFileSync(DECK, 'utf8'));

const PH = /\{([^}:]+)(?::([^}]+))?\}/g;
export const keyOf = (name) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+([a-z0-9])/g, (_, c) => c.toUpperCase());

function placeholders(template) {
  const keys = [];
  for (const m of template.matchAll(PH)) {
    const k = keyOf(m[1]);
    if (!keys.includes(k)) keys.push(k);
  }
  return keys;
}

const lit = (s) => JSON.stringify(s);
const tplEscape = (s) => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');

function valueOf(template) {
  const keys = placeholders(template);
  if (keys.length === 0) return lit(template);
  let body = '';
  let last = 0;
  for (const m of template.matchAll(PH)) {
    body += tplEscape(template.slice(last, m.index));
    const ref = `p.${keyOf(m[1])}`;
    body += m[2] === 'upper' ? `\${up(${ref})}` : `\${${ref}}`;
    last = m.index + m[0].length;
  }
  body += tplEscape(template.slice(last));
  const type = keys.map((k) => `${k}: string`).join('; ');
  return `(p: { ${type} }) => \`${body}\``;
}

const out = [];
const used = new Map();
function add(id, value, comment) {
  if (used.has(id)) throw new Error(`duplicate id ${id}`);
  used.set(id, true);
  out.push(`  /** ${comment} */`);
  out.push(`  ${lit(id)}: ${value},`);
}

// Entries.
const entryIdByTemplate = new Map();
for (const e of Object.values(deck.entries)) {
  if (e.status !== 'NEW' && e.status !== 'CHANGED') continue;
  const id = `TKS-${e.id.slice(1)}`;
  entryIdByTemplate.set(e.template, id);
  const from = e.changedFrom ? `; replaces ${e.changedFrom}` : '';
  add(id, valueOf(e.template), `${e.id} ${e.status}${from}; ${e.frames.join(', ')}`);
}

// Variants.
const variantIdByTemplate = new Map();
deck.variants.items.forEach((v, i) => {
  if (v.status !== 'NEW' && v.status !== 'CHANGED') return;
  if (entryIdByTemplate.has(v.template)) return;
  const id = `TKS-V${String(i + 1).padStart(2, '0')}`;
  variantIdByTemplate.set(v.template, id);
  const from = v.changedFrom ? `; replaces ${v.changedFrom}` : '';
  add(id, valueOf(v.template), `variant ${i + 1} ${v.status}${from}; ${v.frame}${v.when ? `; ${v.when}` : ''}`);
});

// No-source items.
deck.proposedNoSource.items.forEach((n, i) => {
  const num = i + 1;
  if (/\(TK-W2\)/.test(n.ref)) return; // changed in place: TK-W2.description
  if (n.status === 'RETIRED') return; // PM-TKS-90: retired in the deck; its number stays taken, no id
  if (variantIdByTemplate.has(n.template) || entryIdByTemplate.has(n.template)) return;
  const id = `TKS-N${String(num).padStart(2, '0')}`;
  const comment = `no-source ${num} (${n.ref}; ${n.flag || n.status}); ${n.when}`;
  if (/SHIPPED_COPY\.checkConnection/.test(n.template)) {
    const [a, b] = n.parts;
    const leave = b.replace(/\s*\(\+ SHIPPED_COPY\.checkConnection\)\s*/, '');
    add(
      id,
      `{ endFailed: { title: ${lit(a)}, description: CHECK_CONNECTION }, leaveFailed: { title: ${lit(leave)}, description: CHECK_CONNECTION } }`,
      comment,
    );
    return;
  }
  if (Array.isArray(n.parts) && n.parts.length === 2) {
    add(id, `{ title: ${valueOf(n.parts[0])}, body: ${valueOf(n.parts[1])} }`, comment);
    return;
  }
  add(id, valueOf(n.template), comment);
});

// Accessibility templates.
let a = 0;
const seen = new Set();
for (const [frame, labels] of Object.entries(deck.accessibility.frames)) {
  for (const l of labels) {
    if (seen.has(l.template)) continue;
    seen.add(l.template);
    a += 1;
    if (l.notALabel) continue; // PM-TKS-88: an input value drawn on the board, not a label: no id (the number stays taken)
    const tpl = l.placeholderTemplate ?? l.template;
    const note = l.placeholderTemplate ? `; placeholderTemplate (PM-TKS-88), board sample ${lit(l.text)}` : '';
    add(`TKS-A${String(a).padStart(3, '0')}`, valueOf(tpl), `${l.attr} first on ${frame}${note}`);
  }
}

const text = `/**
 * GENERATED from COPY-DECK.json by
 * design/native-screens/proposals/2026-11-30-timekeeper-simplified/tools/gen-copy-ids.mjs
 * (CONTRACT.md part 2 section 9.1). Do not edit by hand: the deck is the PM's;
 * change it and rerun the script. \`timekeeper-copy.ts\` spreads these ids into
 * \`TIMEKEEPER_COPY\`; \`copy-deck-conformance.test.ts\` renders each one against
 * the deck.
 *
 * A placeholder is a key of one object argument (the deck's name before any
 * modifier, in camel case). Values are strings the caller has already
 * formatted (\`formatLbs\` for weights, one decimal; \`formatCountdown\` for
 * \`{m:ss}\`); \`:upper\` placeholders are upper-cased here. Strings keep the
 * deck's source case: draw an \`upper\` entry with the uppercase style.
 */

const up = (s: string) => s.toUpperCase();
/** The shipped description of a failed timekeeper-mode press (\`SHIPPED_COPY.checkConnection\`). */
export const CHECK_CONNECTION = "Check your connection and try again.";

export const TKS_COPY = {
${out.join('\n')}
} as const;
`;

if (process.argv.includes('--check')) {
  const current = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (current !== text) {
    console.error('timekeeper-copy-tks.ts is stale: rerun gen-copy-ids.mjs');
    process.exit(1);
  }
  process.exit(0);
}
fs.writeFileSync(OUT, text);
console.error(`wrote ${used.size} ids to ${path.relative(REPO, OUT)}`);
