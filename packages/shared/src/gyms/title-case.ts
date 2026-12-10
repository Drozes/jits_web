/**
 * `titleCaseGymName` (spec 8.4, jits-6mk1.1): tidies the capitals of a gym
 * name the athlete typed, for the New gym sheet (GS-12). The athlete can
 * still edit the result.
 *
 * - Each word gets an uppercase first letter and a lowercase rest; each
 *   part of a hyphenated word too ("jiu-jitsu" to "Jiu-Jitsu").
 * - `BJJ`, `MMA`, `JJ`, `UFC`, `USA` stay upper case, as does any 2 to 4
 *   letter word with no vowel ("GB", "DC"). `y` counts as a vowel here, or
 *   "gym" would become "GYM" (the cost: "nyc" becomes "Nyc"; editable).
 * - Ordinals like `10th` stay lower case.
 * - `of`, `and`, `the`, `de`, `da`, `do` are lower case unless first.
 * - Whitespace is collapsed and trimmed.
 */

const ALWAYS_UPPER = new Set(["bjj", "mma", "jj", "ufc", "usa"]);
const SMALL_WORDS = new Set(["of", "and", "the", "de", "da", "do"]);
const ORDINAL_RE = /^\d+(st|nd|rd|th)$/i;
const VOWEL_RE = /[aeiouyàáâäãåāèéêëēìíîïīòóôöõøōùúûüūÿ]/i;
const LETTERS_2_TO_4_RE = /^\p{L}{2,4}$/u;

function casePart(part: string): string {
  const lower = part.toLowerCase();
  if (ALWAYS_UPPER.has(lower)) return part.toUpperCase();
  if (ORDINAL_RE.test(part)) return lower;
  if (LETTERS_2_TO_4_RE.test(part) && !VOWEL_RE.test(part)) return part.toUpperCase();
  const chars = Array.from(lower);
  return chars.length ? chars[0].toUpperCase() + chars.slice(1).join("") : "";
}

export function titleCaseGymName(name: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  return words
    .map((word, i) => {
      if (i > 0 && SMALL_WORDS.has(word.toLowerCase())) return word.toLowerCase();
      return word.split("-").map(casePart).join("-");
    })
    .join(" ");
}
