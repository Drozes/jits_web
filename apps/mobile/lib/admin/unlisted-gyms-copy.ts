/**
 * Every Admin > Unlisted gyms string (jits-6mk1.7; spec
 * `specs/gym-signup-private-gyms/spec.md` 5.5 and 9.2, AQ-1 to AQ-13). The
 * screen's own copy module, so a test can pin the deck. No string has an em
 * dash, an exclamation mark or an emoji.
 *
 * AQ-14 (remove a kept manager after an undo) is this module's addition to
 * the deck.
 *
 * Pluralization (AQ-4): `1 athlete`, `1 entry`, `waiting 1 day`, and
 * `waiting today` for 0 days.
 */
import { ADMIN_GYM_ERROR_MESSAGE } from "@jits/shared/api/gyms";

export const athletesLabel = (n: number) => (n === 1 ? "1 athlete" : `${n} athletes`);
export const entriesLabel = (n: number) => (n === 1 ? "1 entry" : `${n} entries`);
export const groupsLabel = (n: number) => (n === 1 ? "1 group" : `${n} groups`);
export const waitingLabel = (d: number) => (d <= 0 ? "waiting today" : d === 1 ? "waiting 1 day" : `waiting ${d} days`);

export const UNLISTED_GYMS_COPY = {
  /** AQ-1: the hub row. */
  hubLabel: "UNLISTED GYMS",
  /** AQ-2: title and summary. */
  title: "Unlisted gyms",
  summary: (groups: number, athletes: number) => `${groupsLabel(groups)} · ${athletesLabel(athletes)}`,
  /** AQ-3. */
  intro:
    "Gyms athletes typed at signup. Not in the public list until you publish them. Similar names in the same province or state are grouped.",
  /** AQ-4: `{City, Region} · {n} athletes · {k} entries · waiting {d} days` (no city part when there is none). */
  groupMeta: (v: { city: string | null; athletes: number; entries: number; days: number }) =>
    [v.city, athletesLabel(v.athletes), entriesLabel(v.entries), waitingLabel(v.days)].filter(Boolean).join(" · "),
  /** The entry line in group detail: `{City, Region} · {n} athletes · waiting {d} days`. */
  entryMeta: (v: { city: string | null; athletes: number; days: number }) =>
    [v.city, athletesLabel(v.athletes), waitingLabel(v.days)].filter(Boolean).join(" · "),
  /** AQ-5. */
  likelyMatch: (name: string) => `Likely match: ${name}`,
  staffTag: "OWNER OR COACH",
  ownerOrCoach: (name: string) => `Owner or coach: ${name}`,
  /** AQ-6. */
  empty: "No unlisted gyms waiting.",
  /** AQ-7. */
  publicName: "Public name",
  city: "City",
  instagram: "Instagram",
  optional: "Optional",
  keepEntry: "Keep this entry",
  /** AQ-8. */
  publish: "Publish as new gym",
  merge: "Merge into existing gym",
  rename: "Rename only",
  /** AQ-9: the publish confirm (the middle sentence only when k > 0, the push sentence only when n > 0). */
  publishTitle: (name: string) => `Publish ${name}?`,
  publishBody: (k: number, n: number) =>
    [
      "Everyone can pick it.",
      k > 0 ? `${k === 1 ? "1 other entry merges" : `${k} other entries merge`} into it.` : null,
      n > 0 ? `${athletesLabel(n)} ${n === 1 ? "gets" : "get"} a push.` : null,
    ]
      .filter(Boolean)
      .join(" "),
  makeManager: (claimant: string) => `Make ${claimant} a manager`,
  publishConfirm: "Publish",
  cancel: "Cancel",
  /** AQ-10: the merge picker and confirm. */
  searchListed: "Search listed gyms",
  listedTag: "LISTED",
  mergeTitle: (target: string) => `Merge into ${target}?`,
  mergeBody: (n: number, k: number, target: string) =>
    `Move ${athletesLabel(n)} to ${target}. ${k === 1 ? "The entry becomes a redirect" : `The ${k} entries become redirects`}. Athletes get a push. You can undo this.`,
  pushPreview: "Push preview",
  pushMerged: (target: string) => `We linked you to ${target}.`,
  mergeConfirm: "Merge",
  /** `gym_exists` on publish: the listed gym the admin can merge into instead. */
  gymExists: (name: string) => `${name} is already listed in this city.`,
  mergeIntoIt: "Merge into it",
  /** The listed-gym search failed (the merge picker). */
  searchFailed: "Couldn't search gyms.",
  /** Publish asked for the manager grant but the claimant was no longer on the gym. */
  managerNotGranted: (claimant: string) => `${claimant} was not made a manager. They are no longer on this gym.`,
  /** The group was published, merged or emptied elsewhere while open. */
  groupGone: "This group was already handled.",
  /** AQ-11. */
  recentMerges: "Recent merges",
  undo: "Undo",
  undoTitle: "Undo this merge?",
  undone: "UNDONE",
  mergeRow: (from: string, to: string) => `${from} into ${to}`,
  /** AQ-13. */
  detach: "Detach",
  detachTitle: (athlete: string) => `Detach ${athlete}?`,
  detachBody: (athlete: string) =>
    `${athlete} becomes a free agent and gets a push asking them to pick their gym again.`,
  /** AQ-12: toasts. */
  published: (name: string) => `Published ${name}`,
  merged: (target: string) => `Merged into ${target}`,
  renamed: "Renamed",
  mergeUndone: "Merge undone",
  detached: (athlete: string) => `Detached ${athlete}`,
  failed: ADMIN_GYM_ERROR_MESSAGE,
  /**
   * AQ-14 (B6 reviewer's condition): after an undo the claimant may still
   * manage the target. Not yet in the spec deck.
   */
  removeManagerTitle: (name: string) => `Remove ${name} as manager?`,
  removeManagerBody: (name: string, target: string) =>
    `${name} is back on the unlisted entry but is still a manager of ${target}.`,
  removeManagerConfirm: "Remove",
  keep: "Keep",
  managerRemoved: (name: string) => `Removed ${name} as manager`,
  /** Fallbacks and shipped list-screen words (`settings/admin/no-match.tsx`). */
  unnamedAthlete: "This athlete",
  unknownGym: "Unknown gym",
  retry: "Retry",
  refresh: "Refresh",
  back: "Back",
} as const;
