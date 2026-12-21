/**
 * Copy deck for the setup step's gym field, picker and New gym sheet
 * (spec `specs/gym-signup-private-gyms/spec.md` 9.1, ids GS-*). Literal
 * strings: change them only with the spec.
 */
import { formatGymCityLabel } from "@jits/shared/gyms";

export const GYM_COPY = {
  /** GS-1 */
  pickCityFirst: "Pick your city first.",
  /** GS-2 */
  gymHelper: "Required to activate your profile and appear to other athletes.",
  /** GS-3 */
  pickerTitle: "Home Gym",
  searchPlaceholder: "Search Home Gym",
  /** GS-4 */
  nearby: "Nearby",
  otherCities: "Other cities",
  /** GS-5 */
  notListedTag: "NOT LISTED YET",
  /** GS-7 */
  newGymSub: "Teammates can join it when they search.",
  /** GS-8 */
  freeAgent: "Free agent (no gym)",
  /** GS-9 */
  searchError: "Couldn't load gyms. Check your connection and try again.",
  /** GS-10, GS-11 */
  sheetTitle: "New gym",
  sheetSub: "It's not listed yet. Teammates can join it when they search. Our team adds it to the public list.",
  /** GS-12 */
  nameLabel: "Gym name",
  /** GS-13 */
  cityLabel: "City",
  requiredTag: "Required",
  cityHelper: "Picked from the suggestions, so teammates land on the same city.",
  /** GS-14 */
  cityNoMatch: "Only US and Canada cities for now. Pick Free agent (no gym) and you can add your gym later.",
  /** GS-15 */
  instagramLabel: "Gym Instagram",
  optionalTag: "Optional",
  /** GS-16 */
  staffClaim: "I own or coach here",
  /** GS-17, GS-19 */
  useThis: "Use this",
  didYouMean: "Did you mean?",
  /** GS-18 */
  joinThem: "Join them",
  editName: "Edit name",
  /** GS-20 */
  cancel: "Cancel",
  /** GS-22 */
  unlistedInfo: "Teammates can join it when they search. Our team adds it to the public list.",
  /** GS-26: the empty "In your city" section (J2 review). */
  emptyCity: "No listed gyms in your city yet. Start typing to search, or add yours.",
  /** GS-27: an unexpected `set_my_home_gym` failure (network, unknown server error). */
  gymSaveFailed: "Couldn't save your gym. Check your connection and try again.",
  /** A screen with no gym field (invite setup): gym wording would confuse. */
  saveFailedNeutral: "Couldn't save. Try again.",
  /**
   * A typed gym Instagram the server did not store (jits-643p.21, jr_be
   * 20261220100000: only a brand-new gym's creator, its managers and platform
   * admins set it). Same voice as the read-only field's "Only a gym manager
   * can change it."
   */
  instagramNotSaved: "Gym Instagram not saved",
  instagramManagerOnly: "Only a gym manager can set it.",
  /** Under GS-23 when the New gym sheet's handle was dropped on a join. */
  joinedInstagramNotSaved: "Gym Instagram not saved. Only a gym manager can set it.",
} as const;

/** GS-4: `In your city · {City, Region}` (just `In your city` without a city). */
export function inYourCitySection(city: string | null | undefined): string {
  const place = formatGymCityLabel(city ?? null);
  return place ? `In your city · ${place}` : "In your city";
}

/** GS-6: `Use "{typed}" as a new gym`. */
export const useAsNewGym = (typed: string) => `Use "${typed}" as a new gym`;

/** GS-12 helper: `We tidy capitals for you (you typed "{typed}").` */
export const tidyCapitals = (typed: string) => `We tidy capitals for you (you typed "${typed}").`;

/** GS-17: `{name} is already listed in {City, Region}.` */
export function alreadyListed(name: string, cityLabel: string | null | undefined): string {
  const place = formatGymCityLabel(cityLabel ?? null);
  return place ? `${name} is already listed in ${place}.` : `${name} is already listed.`;
}

/**
 * GS-18: `{name} · {n} athletes · not listed yet. Join them?` (singular
 * `1 athlete`). With no active athlete yet (the server counts only active
 * members) the count is dropped: `{name} · not listed yet. Join them?`
 * (owner decision 2026-12-10).
 */
export function joinThemCard(name: string, athleteCount: number): string {
  if (!(athleteCount > 0)) return `${name} · not listed yet. Join them?`;
  const n = athleteCount === 1 ? "1 athlete" : `${athleteCount} athletes`;
  return `${name} · ${n} · not listed yet. Join them?`;
}

/** GS-20 primary: `Use {name}`. */
export const useGymName = (name: string) => `Use ${name}`;

/** GS-21: `{name} ({City, Region})`. */
export function gymValueLabel(name: string, cityLabel: string | null | undefined): string {
  const place = formatGymCityLabel(cityLabel ?? null);
  return place ? `${name} (${place})` : name;
}

/** GS-23: `You joined {name}.` */
export const youJoined = (name: string) => `You joined ${name}.`;

/** GS-24: `Join {first name} at {gym}` (without a first name: `Join {gym}`). */
export function joinInviterAt(firstName: string | null | undefined, gym: string): string {
  const first = firstName?.trim();
  return first ? `Join ${first} at ${gym}` : `Join ${gym}`;
}
