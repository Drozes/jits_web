// Title/description similarity used to suggest which bead a Trello card matches.
//
// Score = weighted Jaccard on normalized tokens of the card text vs the bead title (75%)
// plus how much of the card's text the bead's title + description cover (25%).
// Normalization: lowercase, strip punctuation, drop stopwords, light plural/verb stemming,
// then fold synonyms onto one canonical token (so "messaging" and "chat" meet).
// Generic words ("version", "page", "update") keep a reduced weight so a card like
// "Android version" is ranked on "android", not on "version".

const STOPWORDS = new Set(
  (
    "a an and are as at be been but by can do does for from has have how i if in into is it its " +
    "of on or our so than that the their them then there these they this to too up us was we " +
    "were what when where which while who will with without you your via vs e.g eg etc also " +
    "should could would must need needs not no yes all any each every some more most other " +
    "about after before over under between out off own same just only now get gets make makes " +
    "able allow allows doesn't dont don't let lets s t " +
    // Brand words appear in half the backlog and say nothing about the work.
    "elo rated elorated"
  ).split(/\s+/),
);

// Words that carry little meaning on their own in this domain: weight 0.3 instead of 1.
const WEAK = new Set(
  (
    "version update new add feature page tab list lists screen fix support work item task " +
    "mobile web app user users v1 v2 type line create full future based match athlete"
  ).split(/\s+/),
);

// Synonym groups: every word maps to the first entry of its group.
const SYNONYM_GROUPS = [
  ["message", "messages", "messaging", "chat", "dm", "dms", "inbox", "conversation", "conversations"],
  ["video", "videos", "footage", "clip", "clips", "recording", "recordings", "film"],
  ["highlight", "highlights", "reel", "reels"],
  ["profile", "profiles"],
  ["stats", "stat", "statistics", "statistic"],
  ["signup", "registration", "register", "onboarding", "sign-up"],
  ["gym", "gyms", "academy", "academies"],
  ["city", "cities", "location", "locations"],
  ["timekeeper", "timekeepers", "timekeeping", "tk"],
  ["submission", "submissions"],
  ["offline", "bluetooth", "reception", "connectivity"],
  ["premium", "paid", "subscription", "paywall", "tier"],
  ["season", "seasons", "seasonal"],
  ["seed", "dummy", "fake", "placeholder"],
  ["delete", "erase", "remove", "purge", "cleanup", "wipe"],
  ["challenge", "challenges", "invite", "invites", "invitation"],
  ["automation", "automate", "automated", "automatic", "auto", "pipeline"],
  ["post", "posts", "posting", "publish"],
  ["instagram", "ig", "social"],
  ["download", "downloads", "export"],
  ["leaderboard", "rankings", "ranking", "rank"],
  ["website", "site", "landing"],
  ["ios", "iphone", "testflight"],
  ["gi", "kimono"],
  ["schedule", "schedules", "scheduling", "calendar"],
  ["merit", "reputation", "trust"],
  ["feed", "feeds", "carousel"],
];
const SYNONYMS = new Map();
for (const group of SYNONYM_GROUPS) for (const w of group) SYNONYMS.set(w, group[0]);

function stem(w) {
  if (SYNONYMS.has(w)) return w;
  if (w.length > 5 && w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (w.length > 5 && w.endsWith("ing")) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith("es") && /(ss|sh|ch|x|z)es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

/** Normalize text to a de-duplicated array of canonical tokens. */
export function tokenize(text) {
  if (!text) return [];
  const words = String(text)
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[`*_#>[\](){}"“”‘’'.,:;!?|/\\=+~^<]/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^-+|-+$/g, ""))
    .filter(Boolean);
  const out = new Set();
  for (const raw of words) {
    if (STOPWORDS.has(raw) || /^\d+$/.test(raw) || raw.length < 2) continue;
    const s = stem(raw);
    if (STOPWORDS.has(s)) continue;
    out.add(SYNONYMS.get(s) ?? SYNONYMS.get(raw) ?? s);
  }
  return [...out];
}

const weight = (t) => (WEAK.has(t) ? 0.3 : 1);

/** Weighted Jaccard of two token arrays. */
export function jaccard(a, b) {
  if (!a.length || !b.length) return 0;
  const A = new Set(a);
  const B = new Set(b);
  let inter = 0;
  let union = 0;
  for (const t of new Set([...A, ...B])) {
    const w = weight(t);
    union += w;
    if (A.has(t) && B.has(t)) inter += w;
  }
  return union ? inter / union : 0;
}

/** Weighted share of `a`'s tokens found in `b`. */
export function coverage(a, b) {
  if (!a.length) return 0;
  const B = new Set(b);
  let hit = 0;
  let total = 0;
  for (const t of a) {
    const w = weight(t);
    total += w;
    if (B.has(t)) hit += w;
  }
  return total ? hit / total : 0;
}

/** Similarity in [0, 1] between a card ({name, desc}) and a bead ({title, description}). */
export function score(card, bead) {
  const cardTok = tokenize(`${card.name ?? ""} ${card.desc ?? ""}`);
  const titleTok = tokenize(bead.title);
  const fullTok = [...titleTok, ...tokenize((bead.description ?? "").slice(0, 1500))];
  const s = 0.75 * jaccard(cardTok, titleTok) + 0.25 * coverage(cardTok, fullTok);
  return Math.round(s * 1000) / 1000;
}

/**
 * Rank beads by similarity to a card. Ties break toward active beads, then by id for
 * stable output. Returns [{bead, score}] with score >= minScore, at most `limit`.
 */
export function rankBeads(card, beads, { limit = 3, minScore = 0.1 } = {}) {
  const active = (b) => (b.status === "open" || b.status === "in_progress" || b.status === "blocked" ? 1 : 0);
  return beads
    .map((bead) => ({ bead, score: score(card, bead) }))
    .filter((r) => r.score >= minScore)
    .sort((x, y) => y.score - x.score || active(y.bead) - active(x.bead) || x.bead.id.localeCompare(y.bead.id))
    .slice(0, limit);
}
