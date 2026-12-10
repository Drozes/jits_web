/**
 * `titleCaseGymName` (spec 8.4, jits-6mk1.1; owner amendments 2026-12-10,
 * jits-6mk1.4): tidies the capitals of a gym name the athlete typed, for the
 * New gym sheet (GS-12). The athlete can still edit the result.
 *
 * - A word (or hyphen part) with a capital AFTER its first letter that is
 *   not all capitals is kept exactly as typed: "McDonald", "CrossFit",
 *   "iSport", "D'Arce", "McDONALD". Everything else is re-cased by the
 *   rules below, including what the keyboard's auto-capitalisation
 *   produces (one capital, then lower case): "Bjj" to "BJJ", "Of" to "of",
 *   "O'neil's" to "O'Neil's". Letters decide; digits and punctuation do
 *   not count ("10TH" is all upper).
 * - Re-cased words get an uppercase first letter and a lowercase rest; each
 *   part of a hyphenated word too ("jiu-jitsu" to "Jiu-Jitsu").
 * - After an apostrophe that follows a single leading letter, the next
 *   letter is capitalised too ("o'neil's" to "O'Neil's", "d'arce" to
 *   "D'Arce"); a possessive or contraction stays lower ("joe's" to "Joe's").
 * - `BJJ`, `MMA`, `JJ`, `UFC`, `USA` stay upper case, as does any 2 to 4
 *   letter word with no vowel ("GB", "DC"). `y` counts as a vowel here, or
 *   "gym" would become "GYM" (the cost: "nyc" becomes "Nyc"; editable).
 *   Except the abbreviations `St`, `Mt` and `Ft`, which read as words.
 * - Ordinals like `10th` stay lower case.
 * - `of`, `and`, `the`, `de`, `da`, `do` are lower case unless first.
 * - Whitespace is collapsed and trimmed.
 */

const ALWAYS_UPPER = new Set(["bjj", "mma", "jj", "ufc", "usa"]);
/** Vowel-less abbreviations that read as words, not acronyms ("St Clair", "Mt Royal", "Ft York"). */
const ABBREVIATIONS = new Set(["st", "mt", "ft"]);
const SMALL_WORDS = new Set(["of", "and", "the", "de", "da", "do"]);
const ORDINAL_RE = /^\d+(st|nd|rd|th)$/i;
const VOWEL_RE = /[aeiouyàáâäãåāèéêëēìíîïīòóôöõøōùúûüūÿ]/i;
const LETTERS_2_TO_4_RE = /^\p{L}{2,4}$/u;
const UPPER_RE = /\p{Lu}/u;
const LOWER_RE = /\p{Ll}/u;
const LETTER_RE = /\p{L}/u;
/** A single leading letter and an apostrophe (straight or curly): O', D', L'. */
const ELISION_RE = /^(\p{L}['’])(\p{L})/u;

/**
 * Deliberate capitals, kept as typed: some lower case letter, and a capital
 * after the first letter ("McDonald", "iSport", "D'Arce"). A lone leading
 * capital ("Bjj", "Of", "O'neil's") is the keyboard's, so it is re-cased.
 */
function isDeliberateCase(text: string): boolean {
  if (!LOWER_RE.test(text)) return false;
  const letters = Array.from(text).filter((c) => LETTER_RE.test(c));
  return letters.slice(1).some((c) => UPPER_RE.test(c));
}

function casePart(part: string): string {
  if (isDeliberateCase(part)) return part;
  const lower = part.toLowerCase();
  if (ALWAYS_UPPER.has(lower)) return part.toUpperCase();
  if (ORDINAL_RE.test(part)) return lower;
  if (LETTERS_2_TO_4_RE.test(part) && !VOWEL_RE.test(part) && !ABBREVIATIONS.has(lower)) return part.toUpperCase();
  const chars = Array.from(lower);
  if (!chars.length) return "";
  const capped = chars[0].toUpperCase() + chars.slice(1).join("");
  return capped.replace(ELISION_RE, (_, head: string, next: string) => head + next.toUpperCase());
}

export function titleCaseGymName(name: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  return words
    .map((word, i) => {
      if (i > 0 && !isDeliberateCase(word) && SMALL_WORDS.has(word.toLowerCase())) return word.toLowerCase();
      return word.split("-").map(casePart).join("-");
    })
    .join(" ");
}
