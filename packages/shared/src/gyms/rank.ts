/**
 * Client-side gym ranking that mirrors `search_gyms` (jr_be
 * `20261211100200_search_gyms_preview.sql`, spec 8.1) and the "Did you mean?"
 * list of `preview_new_gym` (spec 8.2). jits-6mk1.1.
 *
 * Same key choice (the query core against `core_key` unless the query is
 * generic words alone, then against `normalized_name`), same score
 * (greatest of similarity, word similarity, and similarity with the gym's
 * own trailing city stripped), same match rule, same tiers (city, nearby =
 * same region, other) and same order (tier, prefix match, score DESC,
 * name, id). `parity-cases.json` pins the order against the SQL.
 *
 * Use it for LOCAL lists only (gyms the server did not order). Rows from
 * `searchGyms` / `preview_new_gym` are already in server order: render them
 * as returned and never re-sort them with this.
 *
 * Name order: the server sorts by its database collation (en_US.UTF-8);
 * `compareGymNames` approximates it with `Intl.Collator("en-US")`. They
 * agree on ordinary names; ties on tier, prefix and score are rare outside
 * browse mode.
 */
import {
  btrimSpaces,
  charLength,
  foldGymText,
  gymCoreKey,
  gymCoreStrip,
  gymRefCity,
  leftChars,
  normalizeGymName,
  cleanGymName,
} from "./normalize";
import { trigramSimilarity, trigramWordSimilarity } from "./trigram";

export type GymSearchTier = "city" | "nearby" | "other";

/** The fields of a gym the ranking reads (a `search_gyms` row has them all). */
export interface RankableGym {
  id: string;
  name: string;
  city: string | null;
  region: string | null;
  /** Unlisted rows are shown only when they are the caller's own (`is_mine`). */
  is_listed?: boolean;
  is_mine?: boolean;
  /** Stored keys when known; otherwise computed from name and city (the trigger's rule). */
  normalized_name?: string | null;
  core_key?: string | null;
}

export interface GymRankContext {
  /** `p_city`; when blank the caller's own city (`athletes.city`) is the reference. */
  city?: string | null;
  athleteCity?: string | null;
}

/** A prepared query: everything `search_gyms` derives before scanning gyms. */
export interface GymQueryPlan {
  query: string;
  qn: string;
  q: string;
  coreMode: boolean;
  short: boolean;
  suffixes: string[];
  refCityFold: string | null;
  refRegion: string | null;
}

export interface GymScore {
  tier: GymSearchTier;
  score: number;
  /** `gkey LIKE q || '%'` (the second sort key). */
  prefix: boolean;
  /** The row passes the search's WHERE clause. */
  matches: boolean;
}

/** The score floor of a match and of "Did you mean?" (spec 8.1, 8.2). */
export const GYM_SCORE_FLOOR = 0.3;
const FLOOR_F4 = Math.fround(GYM_SCORE_FLOOR);

export function prepareGymQuery(query: string | null | undefined, ctx: GymRankContext = {}): GymQueryPlan {
  const q0 = leftChars(query ?? "", 100);
  const pCity = ctx.city == null ? "" : btrimSpaces(ctx.city);
  const ref = leftChars(pCity !== "" ? pCity : (ctx.athleteCity ?? ""), 200);
  const refNull = pCity === "" && ctx.athleteCity == null;
  const { cityFold, region } = gymRefCity(ref);
  const qn = normalizeGymName(q0, refNull ? null : ref) ?? "";
  const core = gymCoreStrip(qn);
  const coreMode = core !== "";
  const q = coreMode ? core : qn;
  const suffixes: string[] = [];
  if (qn !== "") {
    const words = qn.split(" ");
    for (let i = 1; i <= Math.min(words.length - 1, 3); i++) suffixes.push(words.slice(words.length - i).join(" "));
  }
  const ql = charLength(q);
  return {
    query: q0,
    qn,
    q,
    coreMode,
    short: ql >= 1 && ql <= 2,
    suffixes,
    refCityFold: cityFold,
    refRegion: region,
  };
}

function keyOf(gym: RankableGym, coreMode: boolean): string {
  if (coreMode) return gym.core_key ?? gymCoreKey(gym.name, gym.city) ?? "";
  return gym.normalized_name ?? normalizeGymName(gym.name, gym.city) ?? "";
}

/** One gym against a prepared query: tier, score, prefix and whether it matches. */
export function scoreGym(plan: GymQueryPlan, gym: RankableGym): GymScore {
  const gkey = keyOf(gym, plan.coreMode);
  const cfold = foldGymText(gym.city);
  const cregion = gym.region == null ? null : btrimSpaces(gym.region).toLowerCase() || null;

  let score = 0;
  if (plan.qn !== "") {
    let qgSim = 0;
    if (cfold != null && plan.suffixes.includes(cfold)) {
      const n = normalizeGymName(plan.query, gym.city) ?? "";
      const qg = plan.coreMode ? gymCoreStrip(n) : n;
      if (qg !== "") qgSim = trigramSimilarity(qg, gkey);
    }
    score = Math.max(trigramSimilarity(plan.q, gkey), trigramWordSimilarity(plan.q, gkey), qgSim);
  }

  let tier: GymSearchTier = "other";
  if (
    plan.refCityFold != null &&
    cfold === plan.refCityFold &&
    (plan.refRegion == null || cregion == null || cregion === plan.refRegion)
  ) {
    tier = "city";
  } else if (plan.refRegion != null && cregion === plan.refRegion) {
    tier = "nearby";
  }

  const listed = gym.is_listed ?? true;
  const mine = gym.is_mine ?? false;
  let matches: boolean;
  if (plan.qn === "") matches = tier === "city" || (mine && !listed);
  else if (plan.short) matches = gkey.startsWith(plan.q) || gkey.includes(` ${plan.q}`);
  else matches = gkey.includes(plan.q) || score >= FLOOR_F4;

  return { tier, score, prefix: plan.qn !== "" && gkey.startsWith(plan.q), matches };
}

const TIER_RANK: Record<GymSearchTier, number> = { city: 0, nearby: 1, other: 2 };
const collator = new Intl.Collator("en-US");

/** The server's `ORDER BY name` under en_US.UTF-8, approximately. */
export function compareGymNames(a: string, b: string): number {
  return collator.compare(a, b);
}

export interface RankedGym<T extends RankableGym> {
  gym: T;
  tier: GymSearchTier;
  score: number;
}

/**
 * `search_gyms` over a local list: the matching gyms in server order, limit
 * clamped to 1..50 (default 20). Unlisted gyms that are not the caller's own
 * are dropped, as the server never returns them.
 */
export function rankGyms<T extends RankableGym>(
  gyms: readonly T[],
  query: string | null | undefined,
  ctx: GymRankContext & { limit?: number | null } = {},
): RankedGym<T>[] {
  const plan = prepareGymQuery(query, ctx);
  const limit = Math.min(Math.max(ctx.limit ?? 20, 1), 50);
  const scored = gyms
    .filter((g) => (g.is_listed ?? true) || (g.is_mine ?? false))
    .map((gym) => ({ gym, s: scoreGym(plan, gym) }))
    .filter((x) => x.s.matches);
  scored.sort(
    (a, b) =>
      TIER_RANK[a.s.tier] - TIER_RANK[b.s.tier] ||
      Number(b.s.prefix) - Number(a.s.prefix) ||
      b.s.score - a.s.score ||
      compareGymNames(a.gym.name, b.gym.name) ||
      (a.gym.id < b.gym.id ? -1 : a.gym.id > b.gym.id ? 1 : 0),
  );
  return scored.slice(0, limit).map(({ gym, s }) => ({ gym, tier: s.tier, score: s.score }));
}

/**
 * The "Did you mean?" list of `preview_new_gym`: listed gyms ranked for what
 * the athlete typed, in the new entry's city, score at least 0.3, never the
 * listed exact match, at most 3.
 */
export function rankDidYouMean<T extends RankableGym>(
  results: readonly T[],
  typed: string | null | undefined,
  opts: {
    cityLabel?: string | null;
    /** The signed-in athlete's own city: the server's reference when the label is blank. */
    athleteCity?: string | null;
    excludeId?: string | null;
    limit?: number;
  } = {},
): T[] {
  // preview_new_gym (B4) searches with the whole cleaned name; search_gyms caps it at 100.
  const name = cleanGymName(typed) ?? "";
  const listed = results.filter((g) => g.is_listed ?? true).map((g) => ({ ...g, is_mine: false }));
  return rankGyms(listed, name, {
    city: leftChars(opts.cityLabel ?? "", 200),
    athleteCity: opts.athleteCity ?? null,
    limit: 50,
  })
    .filter((r) => r.score >= FLOOR_F4 && r.gym.id !== opts.excludeId)
    .slice(0, opts.limit ?? 3)
    .map((r) => results.find((g) => g.id === r.gym.id) as T);
}
