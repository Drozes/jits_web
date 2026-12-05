/**
 * Every Admin > Repeat flaggers string (B-42, plan 5.4 "Unanswered-flag card
 * and soft limit", acceptance R4-03).
 *
 * NOSRC: the admin screens are not on any board and the copy deck has no ids
 * for this screen. The words follow the shipped Admin > Repeat disputers
 * screen (`app/(app)/settings/admin/disputers.tsx`,
 * `lib/admin/use-repeat-disputers.ts`, `components/admin/repeat-disputer-row.tsx`),
 * which keeps its strings as literals; here they sit in one module so the
 * deck owner can give them ids without touching the screen. Requested from
 * the deck owner. No em dash, no exclamation mark, no emoji, no weight and
 * no rating.
 */
export const REPEAT_FLAGGERS_COPY = {
  /** The admin hub row (caps, like REPEAT DISPUTERS). */
  hubLabel: "REPEAT FLAGGERS",
  /** The screen title. */
  title: "Repeat flaggers",
  /** The line under the title: what the list is, and that the limit is the server's. */
  intro:
    "Athletes who cancelled a match after a weight flag 2 or more times in the last 7 days. Their flag cancels are limited for 7 days after the second; nothing else changes.",
  /** The empty state. */
  empty: "No repeat flaggers in the last 7 days.",
  /** Any failed read but the two below (never the server's own text). */
  loadFailed: "Couldn't load repeat flaggers. Try again.",
  /** RPC_MISSING: a backend without `admin_list_repeat_flaggers`. */
  outdated: "This needs the latest backend. The repeat-flagger list isn't available on this server yet.",
  /** A row with no display name. */
  unknownAthlete: "Unknown athlete",
  /** The row's link to the athlete's profile. */
  openProfile: (name: string) => `Open ${name}'s profile`,
  /** The row's count line. */
  cancels: (n: number) => `${n} FLAG CANCELS · 7D`,
  /** When the last of those cancels happened (`formatRelativeDate`). */
  lastCancel: (when: string) => `Last cancel ${when}`,
  /** The server's soft limit is on (`limited_until` in the future); `{date}` is a short local date. */
  limitedUntil: (date: string) => `LIMITED UNTIL ${date}`,
  /** Shipped admin list buttons (`app/(app)/settings/admin/disputers.tsx`). */
  retry: "Retry",
  refresh: "Refresh",
} as const;
