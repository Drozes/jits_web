/**
 * The minimum age to use ELO RATED, and the one date of birth check every
 * client runs before it saves a date of birth or lets an athlete through
 * signup, profile setup, Edit Profile or an invite claim.
 *
 * 18, matching the Terms (section 3.1) and the Privacy Policy (section 19):
 * owner decision 2026-12-11. Every age gate and every line of age copy in
 * the web and mobile apps reads this constant, so the age is changed here
 * and nowhere else.
 */
export const MIN_AGE = 18;

export type DateOfBirthCheck = "ok" | "invalid" | "underage";

function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

/**
 * Client check of a `YYYY-MM-DD` date of birth before it is saved: a real
 * calendar date, not in the future, not before 1900, and `MIN_AGE` or older
 * on `today`. "Today" is the UTC calendar date, because the claim RPC
 * re-checks age against the UTC date, and the two must agree on the
 * birthday or the client could pass a date the server calls underage.
 *
 * A 29 February birthday counts as 1 March in a year that has no 29
 * February. That is one day stricter than Postgres `date + interval`, which
 * lands on 28 February, so the client never passes a date the server
 * refuses.
 */
export function checkDateOfBirth(value: string, today: Date = new Date()): DateOfBirthCheck {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return "invalid";
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return "invalid";
  if (y < 1900) return "invalid";
  const ty = today.getUTCFullYear();
  const tm = today.getUTCMonth() + 1;
  const td = today.getUTCDate();
  if (y > ty || (y === ty && (mo > tm || (mo === tm && d > td)))) return "invalid";
  const age = ty - y - (tm < mo || (tm === mo && td < d) ? 1 : 0);
  return age >= MIN_AGE ? "ok" : "underage";
}

/** Today's UTC calendar date as `YYYY-MM-DD` (the server's `current_date`). */
export function utcTodayYmd(today: Date = new Date()): string {
  const y = today.getUTCFullYear();
  const m = String(today.getUTCMonth() + 1).padStart(2, "0");
  const d = String(today.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * The latest date of birth `checkDateOfBirth` accepts on `today` (UTC), as
 * `YYYY-MM-DD`: the cutoff for a date picker's maximum date. On 29 February
 * the cutoff year may have no 29 February, so it falls back to the 28th
 * (never rolling over to 1 March, which would be a day too young).
 */
export function minAgeCutoffYmd(today: Date = new Date()): string {
  const y = today.getUTCFullYear() - MIN_AGE;
  const m = today.getUTCMonth() + 1;
  let d = today.getUTCDate();
  if (m === 2 && d === 29 && !isLeapYear(y)) d = 28;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
