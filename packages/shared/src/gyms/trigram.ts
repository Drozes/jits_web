/**
 * A port of pg_trgm's `similarity()` and `word_similarity()` (PostgreSQL 15,
 * `contrib/pg_trgm/trgm_op.c`), so the client scores gyms exactly as
 * `search_gyms` does (jits-6mk1.1). Inputs here are always normalized gym
 * keys (`[a-z0-9 ]`), so the multibyte and locale branches of pg_trgm do not
 * apply: a word is a run of `[a-z0-9]`, padded with two spaces before and
 * one after, and cut into 3-character trigrams.
 *
 * Results are float4 in PostgreSQL; `Math.fround` reproduces that, so the
 * 0.3 threshold compares the same way. Pinned against the SQL by
 * `parity-cases.json`.
 */

/** Positional trigrams in word order, duplicates kept (`generate_trgm_only`). */
function trigramList(s: string): string[] {
  const out: string[] = [];
  const words = s.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  for (const w of words) {
    const padded = `  ${w} `;
    for (let i = 0; i + 3 <= padded.length; i++) out.push(padded.slice(i, i + 3));
  }
  return out;
}

/** `similarity(a, b)`: shared unique trigrams over the union. */
export function trigramSimilarity(a: string, b: string): number {
  const ta = new Set(trigramList(a));
  const tb = new Set(trigramList(b));
  if (ta.size === 0 || tb.size === 0) return 0;
  let common = 0;
  for (const t of ta) if (tb.has(t)) common++;
  return Math.fround(common / (ta.size + tb.size - common));
}

const calcSml = (count: number, len1: number, len2: number): number =>
  Math.fround(Math.fround(count) / Math.fround(len1 + len2 - count));

/**
 * `word_similarity(a, b)`: the greatest similarity between the trigram set
 * of `a` and any continuous extent of the ordered trigrams of `b`
 * (`calc_word_similarity` + `iterate_word_similarity`, plain mode).
 */
export function trigramWordSimilarity(a: string, b: string): number {
  const trg1 = trigramList(a);
  const trg2 = trigramList(b);
  const len2 = trg2.length;

  // Unique trigram ids over both strings (the sorted merge in the C code).
  const ids = new Map<string, number>();
  const idOf = (t: string): number => {
    let id = ids.get(t);
    if (id === undefined) {
      id = ids.size;
      ids.set(t, id);
    }
    return id;
  };
  const found: boolean[] = [];
  for (const t of trg1) found[idOf(t)] = true;
  const trg2indexes = trg2.map(idOf);
  let ulen1 = 0;
  for (let j = 0; j < ids.size; j++) if (found[j]) ulen1++;

  const lastpos = new Array<number>(ids.size).fill(-1);
  let ulen2 = 0;
  let count = 0;
  let lower = -1;
  let smlrMax = 0;

  for (let i = 0; i < len2; i++) {
    const trgindex = trg2indexes[i];
    if (lower >= 0 || found[trgindex]) {
      if (lastpos[trgindex] < 0) {
        ulen2++;
        if (found[trgindex]) count++;
      }
      lastpos[trgindex] = i;
    }

    if (found[trgindex]) {
      const upper = i;
      if (lower === -1) {
        lower = i;
        ulen2 = 1;
      }
      let smlrCur = calcSml(count, ulen1, ulen2);

      let tmpCount = count;
      let tmpUlen2 = ulen2;
      const prevLower = lower;
      for (let tmpLower = lower; tmpLower <= upper; tmpLower++) {
        const smlrTmp = calcSml(tmpCount, ulen1, tmpUlen2);
        if (smlrTmp > smlrCur) {
          smlrCur = smlrTmp;
          ulen2 = tmpUlen2;
          lower = tmpLower;
          count = tmpCount;
        }
        const tmpTrgindex = trg2indexes[tmpLower];
        if (lastpos[tmpTrgindex] === tmpLower) {
          tmpUlen2--;
          if (found[tmpTrgindex]) tmpCount--;
        }
      }

      smlrMax = Math.max(smlrMax, smlrCur);

      for (let tmpLower = prevLower; tmpLower < lower; tmpLower++) {
        const tmpTrgindex = trg2indexes[tmpLower];
        if (lastpos[tmpTrgindex] === tmpLower) lastpos[tmpTrgindex] = -1;
      }
    }
  }
  return smlrMax;
}
