/**
 * Screen names for product analytics (spec section 5.1 and 6.5): the route
 * TEMPLATE, never a value, so a screen name never carries an id.
 */

const GROUP_SEGMENT = /^\(.*\)$/;
const TEMPLATE_SEGMENT = /^\[.*\]$/;
const UUID_SEGMENT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DIGIT_RUN = /\d{4,}/;

/** Routes that are redirects or framework hooks, never a screen the athlete sees. */
const UNTRACKED = new Set(["/", "/film-room"]);

function looksLikeId(segment: string): boolean {
  return UUID_SEGMENT.test(segment) || (segment.length >= 6 && DIGIT_RUN.test(segment));
}

/**
 * Turn expo-router segments (route templates, e.g.
 * ["(app)", "match", "[matchId]"]) into a stable screen name.
 * Rules, in order:
 *  1. Drop group segments: anything matching /^\(.*\)$/. A literal "index"
 *     segment is dropped too (an index route is its folder's screen), as a
 *     guard in case the router ever reports it.
 *  2. Keep dynamic segments verbatim as templates: "[matchId]", "[...rest]".
 *     Any segment that is NOT a template and looks like an id (UUID, or 6+
 *     chars containing a digit run of 4+) is replaced with "[id]" as a guard.
 *  3. Join with "/" and prefix "/".
 *  4. An empty result maps by the last group: "(home)" -> "/home",
 *     otherwise "/" (the root index redirect).
 * Returns null for routes that must not be tracked: "/" (app/index.tsx is a
 * redirect), "/film-room" (redirect), anything starting with "/+".
 */
export function normalizeScreenName(segments: readonly string[]): string | null {
  let lastGroup: string | null = null;
  const kept: string[] = [];
  for (const segment of segments) {
    if (GROUP_SEGMENT.test(segment)) {
      lastGroup = segment;
      continue;
    }
    if (segment === "index" || segment.length === 0) continue;
    if (TEMPLATE_SEGMENT.test(segment)) kept.push(segment);
    else kept.push(looksLikeId(segment) ? "[id]" : segment);
  }

  let name = `/${kept.join("/")}`;
  if (kept.length === 0) name = lastGroup === "(home)" ? "/home" : "/";

  if (UNTRACKED.has(name) || name.startsWith("/+")) return null;
  return name;
}
