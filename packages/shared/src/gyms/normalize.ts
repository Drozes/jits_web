/**
 * Gym name normalizer, a line-for-line port of the jr_be SQL (jits-6mk1.1).
 *
 * Source of truth: jr_be `supabase/migrations/20261211100000_unlisted_gyms_schema.sql`
 * (`_gym_fold_text`, `_gym_strip_trailing`, `normalize_gym_name`,
 * `gym_core_key`, `gym_city_key`, `parse_city_label`, `_gym_name_sane`) and
 * `20261211100200_search_gyms_preview.sql` (`_gym_core_strip`, `_gym_label`,
 * `_gym_ref_city`, `_gym_new_entry_problem`). Spec: jits_web
 * `specs/gym-signup-private-gyms/spec.md` section 6.3.
 *
 * The client must produce the SAME keys as the server, or the join card,
 * "Did you mean?" and the client ranking disagree with what the server
 * stores and returns. Two fixtures pin that:
 * - `normalize-cases.json`: the shared spec 6.3 rows, identical to pgTAP 189.
 * - `parity-cases.json`: outputs captured by running the SQL itself
 *   (`scripts/gen-gym-parity.mjs`), asserted equal by `gyms.test.ts`.
 *
 * A change here needs the same change in the SQL, a bump of
 * `GYM_NORMALIZER_VERSION` / `gym_normalizer_version()`, both fixtures, and
 * `admin_renormalize_gyms()` on the server.
 */

/** `gym_normalizer_version()`: the version of the three keys. */
export const GYM_NORMALIZER_VERSION = 1;

/**
 * The SQL `translate()` map, lower and upper case forms (the server folds
 * the same way whatever its `lc_ctype`).
 */
const ACCENT_FROM = "áàâäãåāéèêëēíìîïīóòôöõøōúùûüūçñÁÀÂÄÃÅĀÉÈÊËĒÍÌÎÏĪÓÒÔÖÕØŌÚÙÛÜŪÇÑ";
const ACCENT_TO = "aaaaaaaeeeeeiiiiiooooooouuuuucnaaaaaaaeeeeeiiiiiooooooouuuuucn";
const ACCENT_MAP: ReadonlyMap<string, string> = new Map(
  Array.from(ACCENT_FROM).map((ch, i) => [ch, ACCENT_TO[i]] as const),
);

/** The generic words `gym_core_key` and `_gym_core_strip` remove. */
export const GYM_GENERIC_WORDS = ["martial arts", "bjj", "academy", "mma", "club", "team", "gym"] as const;

/** `\m(martial arts|bjj|academy|mma|club|team|gym)\M`; input is already `[a-z0-9 ]`. */
const GENERIC_RE = /\b(?:martial arts|bjj|academy|mma|club|team|gym)\b/g;

/** Step 5 synonyms, whole words, longest first (applied in this order). */
const BJJ_SYNONYMS: readonly RegExp[] = [
  /\bbrazilian jiu jitsu\b/g,
  /\bbrazilian jiujitsu\b/g,
  /\bjiu jitsu\b/g,
  /\bjiujitsu\b/g,
];

/** SQL `btrim(x)`: strips spaces only (not tabs or newlines). */
export function btrimSpaces(s: string): string {
  return s.replace(/^ +| +$/g, "");
}

/**
 * SQL `lower()` under the server's UTF-8 locale (glibc `towlower`), one code
 * point at a time. JS `toLowerCase()` maps a few letters to two code points
 * (`İ` to `i̇`); `towlower` gives one, which is the first.
 */
function sqlLower(s: string): string {
  let out = "";
  for (const ch of s) {
    const lc = ch.toLowerCase();
    out += lc.length === ch.length ? lc : (Array.from(lc)[0] ?? "");
  }
  return out;
}

/** SQL `left(s, n)`: the first n code points. */
export function leftChars(s: string, n: number): string {
  const cps = Array.from(s);
  return cps.length <= n ? s : cps.slice(0, n).join("");
}

/** SQL `char_length(s)`: code points. */
export function charLength(s: string): number {
  return Array.from(s).length;
}

/** SQL `split_part(s, delim, n)` (1-based; '' when the field is missing). */
function splitPart(s: string, delim: string, n: number): string {
  return s.split(delim)[n - 1] ?? "";
}

/**
 * `_gym_fold_text`: lower and trim, fold accents, `&` to ` and `, delete
 * `.` `'` `’`, every other character outside `[a-z0-9]` to one space, trim.
 * NULL in, NULL out. Also folds cities.
 */
export function foldGymText(text: string | null | undefined): string | null {
  if (text == null) return null;
  let v = sqlLower(btrimSpaces(text));
  let mapped = "";
  for (const ch of v) mapped += ACCENT_MAP.get(ch) ?? ch;
  v = mapped.replace(/&/g, " and ");
  v = v.replace(/[.'’]/g, "");
  v = v.replace(/[^a-z0-9]+/g, " ");
  return btrimSpaces(v);
}

/** `_gym_strip_trailing`: removes a trailing whole-word suffix when something remains. */
function stripTrailing(text: string, suffix: string | null): string {
  if (suffix == null || suffix === "") return text;
  const tl = charLength(text);
  const sl = charLength(suffix);
  if (tl > sl + 1 && text.endsWith(` ${suffix}`)) {
    return btrimSpaces(text.slice(0, text.length - suffix.length - 1));
  }
  return text;
}

/** The folded own-city token of a city value: the part before its first comma. */
function cityToken(city: string): string | null {
  return foldGymText(splitPart(city, ",", 1));
}

/**
 * `normalize_gym_name(p_name, p_city)`: the search key. Steps 1 to 4 fold,
 * step 5 folds the BJJ synonyms to `bjj`, step 6 strips a trailing own-city
 * token (the city before its first comma) when something remains.
 */
export function normalizeGymName(name: string | null | undefined, city?: string | null): string | null {
  if (name == null) return null;
  let v = foldGymText(name) ?? "";
  for (const re of BJJ_SYNONYMS) v = v.replace(re, "bjj");
  if (city != null) v = stripTrailing(v, cityToken(city));
  return v;
}

/**
 * `_gym_core_strip(p_normalized)`: an already normalized name without the
 * generic words, spaces collapsed; '' when only generic words remain. No
 * city strip and no fallback (the query side of search_gyms).
 */
export function gymCoreStrip(normalized: string | null | undefined): string {
  return btrimSpaces((normalized ?? "").replace(GENERIC_RE, " ").replace(/ +/g, " "));
}

/**
 * `gym_core_key(p_name, p_city)`: the grouping and join-match key.
 * normalize, remove the generic words, strip the trailing own city again,
 * collapse; falls back to the normalized name when that leaves nothing.
 */
export function gymCoreKey(name: string | null | undefined, city?: string | null): string | null {
  const norm = normalizeGymName(name, city);
  if (norm == null) return null;
  let v = btrimSpaces(norm.replace(GENERIC_RE, " ").replace(/ +/g, " "));
  if (city != null) v = stripTrailing(v, cityToken(city));
  return v === "" ? norm : v;
}

/** `gym_city_key(city, region, country)`: `fold(city)|lower(region)|lower(country)`. */
export function gymCityKey(
  city: string | null | undefined,
  region: string | null | undefined,
  country: string | null | undefined,
): string {
  return `${foldGymText(city) ?? ""}|${sqlLower(btrimSpaces(region ?? ""))}|${sqlLower(btrimSpaces(country ?? ""))}`;
}

export interface ParsedCityLabel {
  city: string;
  region: string;
  country: "USA" | "Canada";
}

/**
 * `parse_city_label(p_label)`: a `@jits/shared/geo` label "City, Region,
 * Country" split on ", " into exactly 3 parts, city and region non-empty
 * and comma-free, country USA or Canada. Anything else is null (the server
 * returns no row and refuses the entry with HINT city_required).
 */
export function parseCityLabel(label: string | null | undefined): ParsedCityLabel | null {
  if (label == null) return null;
  const p = label.split(", ");
  if (p.length !== 3) return null;
  const [c, r, k] = p.map(btrimSpaces);
  if (c === "" || r === "" || p[0].includes(",") || p[1].includes(",")) return null;
  if (k !== "USA" && k !== "Canada") return null;
  return { city: c, region: r, country: k };
}

/**
 * `_gym_label(city, region, country)`: the server's `city_label`, "City,
 * Region, Country" from the non-empty parts; null when none.
 */
export function buildGymCityLabel(
  city: string | null | undefined,
  region: string | null | undefined,
  country: string | null | undefined,
): string | null {
  const parts = [city, region, country]
    .map((x) => (x == null ? "" : btrimSpaces(x)))
    .filter((x) => x !== "");
  return parts.length ? parts.join(", ") : null;
}

/**
 * The short "City, Region" the copy deck shows (GS-4, GS-17, GS-18, GS-21,
 * AQ-4). Takes the parts, or a "City, Region, Country" label (a label
 * without commas is returned trimmed, as typed). Null when nothing is left.
 */
export function formatGymCityLabel(
  input: { city?: string | null; region?: string | null } | string | null | undefined,
): string | null {
  if (input == null) return null;
  if (typeof input === "string") {
    const parts = input.split(",").map((x) => x.trim()).filter(Boolean);
    return parts.length ? parts.slice(0, 2).join(", ") : null;
  }
  const parts = [input.city, input.region].map((x) => (x ?? "").trim()).filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

/** `_gym_ref_city(p_text)`: the reference city of a search (folded) and its region. */
export function gymRefCity(text: string | null | undefined): { cityFold: string | null; region: string | null } {
  const t = leftChars(text ?? "", 200);
  const cityFold = foldGymText(splitPart(t, ",", 1)) || null;
  const region = sqlLower(btrimSpaces(splitPart(t, ",", 2))) || null;
  return { cityFold, region };
}

/** `[[:cntrl:]]` under glibc (`iswcntrl`): C0, DEL and C1 (U+2028 is not, checked against the SQL). */
const CNTRL_RE = /[\u0000-\u001f\u007f-\u009f]/u;
/** `[[:alpha:]]` under glibc (`iswalpha`), approximated by Unicode letters. */
const ALPHA_RE = /\p{L}/u;
/**
 * `(https?://|www\.|\.(com|net|org|ca|io)\y)`, case-insensitive. PostgreSQL's
 * `\y` counts any letter, digit or `_` of its locale as a word character
 * ("ronin.caé" is not a URL), so the end of the TLD is a Unicode lookahead
 * here, not the ASCII-only JS `\b`. Its digits are decimal and letter
 * numbers only (`\p{Nd}`, `\p{Nl}`): "other" numbers such as ², ① and ¼
 * are not word characters to `\y`, so "ronin.ca²" is a URL. Checked against
 * the SQL by the fixture.
 */
const URL_RE = /(https?:\/\/|www\.|\.(com|net|org|ca|io)(?![\p{L}\p{Nd}\p{Nl}_]))/iu;

/**
 * `_gym_name_sane(p_name)`: 2 to 80 characters after trim, at least one
 * letter, no control characters, no URL-like text. The rule behind the
 * table CHECK and `gym_name_invalid`.
 */
export function isGymNameSane(name: string): boolean {
  const len = charLength(btrimSpaces(name));
  return len >= 2 && len <= 80 && ALPHA_RE.test(name) && !CNTRL_RE.test(name) && !URL_RE.test(name);
}

/** The validation HINTs a new entry can fail on before it reaches the server. */
export type GymEntryProblem = "gym_name_invalid" | "gym_name_blocked" | "city_required";

/**
 * PostgreSQL's `\s` under en_US.UTF-8 (glibc `iswspace`): ASCII whitespace,
 * U+1680, U+2000 to U+2006, U+2008 to U+200A, U+2028, U+2029, U+205F and
 * U+3000. NOT the no-break spaces (U+00A0, U+2007, U+202F), U+0085, U+200B
 * or U+FEFF, which JS `\s` partly matches. Probed on the server image and
 * pinned by the fixture.
 */
const PG_SPACE_RUN = /[\t\n\v\f\r \u1680\u2000-\u2006\u2008-\u200a\u2028\u2029\u205f\u3000]+/g;

/** Raw input over this many characters is refused outright (`_gym_clean_name`). */
export const GYM_NAME_RAW_MAX = 2000;

/**
 * `_gym_clean_name(p_name)` (jr_be B4 20261211100300): a typed gym name with
 * every whitespace run collapsed to one space and trimmed, as the server
 * stores and validates it; null for null or raw input over 2000 characters.
 * Cleaning happens on the WHOLE input, before any length cut.
 */
export function cleanGymName(name: string | null | undefined): string | null {
  if (name == null || charLength(name) > GYM_NAME_RAW_MAX) return null;
  return btrimSpaces(name.replace(PG_SPACE_RUN, " "));
}

/**
 * `_gym_new_entry_problem(p_name, p_city_label)` as redefined by B4, without
 * the blocklist (server-only, so `gym_name_blocked` only ever comes from the
 * server's `preview_new_gym.blocked` or `set_my_home_gym`). Lets the New gym
 * sheet disable "Use {name}" before a round trip; the server re-checks.
 */
export function newGymEntryProblem(name: string | null | undefined, cityLabel: string | null | undefined): GymEntryProblem | null {
  const v = cleanGymName(name);
  if (v == null || charLength(v) > 80 || !isGymNameSane(v)) return "gym_name_invalid";
  if ((normalizeGymName(v) ?? "") === "") return "gym_name_invalid";
  if (cityLabel == null || charLength(cityLabel) > 200) return "city_required";
  const parsed = parseCityLabel(cityLabel);
  if (!parsed || charLength(parsed.city) > 100 || charLength(parsed.region) > 100) return "city_required";
  return null;
}
