/**
 * Pure validation helpers for the profile-setup wizard.
 * Mirrors the rules used in `apps/web/app/profile/setup/steps/*`:
 *   - Display name: non-empty after trim
 *   - DOB: must parse to a real date and resolve to age >= MIN_AGE (18)
 *   - Weight: numeric, 50–400 lbs
 *   - Instagram handles (athlete and gym): optional; the server's
 *     normalize-then-CHECK rule (`isValidInstagramInput`), blank is valid
 */
import { checkDateOfBirth, isValidInstagramInput } from "@jits/shared/utils";
import { FREE_AGENT_OPTION, NEW_GYM_OPTION, type NewGymDraft } from "../../components/profile-setup/types";

export const INSTAGRAM_HANDLE_ERROR =
  "Use up to 30 letters, numbers, periods or underscores.";

const DOB_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDateOfBirth(value: string): boolean {
  if (!DOB_REGEX.test(value)) return false;
  const dob = new Date(value);
  if (Number.isNaN(dob.getTime())) return false;
  // Reject future dates and dates >120 years old to catch typos.
  const now = new Date();
  if (dob > now) return false;
  const minAllowed = new Date();
  minAllowed.setFullYear(now.getFullYear() - 120);
  if (dob < minAllowed) return false;
  return true;
}

/**
 * `MIN_AGE` (18, `@jits/shared`) or older on today's UTC calendar date: the
 * server checks age against the UTC date, and so do the shared
 * `checkDateOfBirth` and the DOB picker, so all three agree on the birthday
 * whatever the device's time zone. Gates the setup wizard's identity step,
 * which is also Edit Profile, so a birthdate edited to under 18 is refused
 * the same way as one entered at signup (an unchanged stored one is
 * grandfathered by `isDateOfBirthAccepted`).
 */
export function isAtLeastMinAge(dateOfBirth: string, today: Date = new Date()): boolean {
  if (!isValidDateOfBirth(dateOfBirth)) return false;
  return checkDateOfBirth(dateOfBirth, today) === "ok";
}

/**
 * The identity step's age rule. A new or changed date of birth must be
 * `MIN_AGE` (18) or older. `storedDob` is the athlete's saved date of birth,
 * passed only by Edit Profile (an existing, non-pending athlete): left
 * unchanged, it passes whatever age it gives. Athletes who joined while the
 * minimum was 16 are grandfathered (no forced migration), so they can still
 * edit the rest of their profile; picking a different date puts them through
 * the 18 check like everyone else. New users (setup, pending accounts, invite
 * setup, the claim DOB step) pass no `storedDob` and keep the strict gate.
 */
export function isDateOfBirthAccepted(
  dateOfBirth: string,
  storedDob?: string | null,
  today: Date = new Date(),
): boolean {
  if (storedDob && dateOfBirth === storedDob && isValidDateOfBirth(dateOfBirth)) return true;
  return isAtLeastMinAge(dateOfBirth, today);
}

export function isValidWeight(value: string): boolean {
  const parsed = parseFloat(value);
  return !Number.isNaN(parsed) && parsed >= 50 && parsed <= 400;
}

/**
 * "Who Are You" step: name, gender, DOB (18+), weight (moved here from the
 * training step, jits-02vo.5) and an optional, well-formed Instagram handle.
 * `storedDob` is Edit Profile's saved date of birth: unchanged, it passes the
 * age rule (see `isDateOfBirthAccepted`).
 */
export function isIdentityComplete(
  values: {
    firstName: string;
    lastName: string;
    gender: string;
    dateOfBirth: string;
    weight: string;
    instagram: string;
  },
  storedDob?: string | null,
): boolean {
  return (
    !!values.firstName.trim() &&
    !!values.lastName.trim() &&
    !!values.gender &&
    isDateOfBirthAccepted(values.dateOfBirth, storedDob) &&
    isValidWeight(values.weight) &&
    isValidInstagramInput(values.instagram)
  );
}

/**
 * Training step is complete (spec 5.1 "Validation") when a city is set, a gym
 * choice is present (a real gym id, the free-agent sentinel, or a New gym
 * draft), and the optional gym Instagram is well-formed. An empty `gymId`
 * means nothing is picked yet. The gym handle is ignored for free agents and
 * new gyms (the field is hidden; a new gym's handle is checked in its sheet).
 */
export function isTrainingComplete(values: {
  gymId: string;
  city: string;
  gymInstagram: string;
  newGym?: NewGymDraft | null;
}): boolean {
  if (!values.gymId) return false;
  if (values.gymId === NEW_GYM_OPTION) {
    if (!values.newGym) return false;
  } else if (values.gymId !== FREE_AGENT_OPTION && !isValidInstagramInput(values.gymInstagram)) {
    return false;
  }
  return !!values.city.trim();
}
