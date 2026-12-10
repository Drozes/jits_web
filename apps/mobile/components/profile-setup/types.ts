/**
 * Shared types for the mobile profile-setup wizard.
 * Mirrors `WizardValues` in `apps/web/app/profile/setup/setup-wizard.tsx`.
 *
 * Free-agent status is derived from `gymId === FREE_AGENT_OPTION` rather than a
 * separate boolean: the gym field is a single native picker whose first option
 * is "Free agent (no gym)". An empty `gymId` means unselected (placeholder), so
 * the sentinel must never be the empty string.
 */
export const FREE_AGENT_OPTION = "free_agent";

/**
 * `gymId` sentinel for a New gym sheet draft (`newGym` holds it). Nothing is
 * written until submit, which sends it as `set_my_home_gym` mode `new`.
 */
export const NEW_GYM_OPTION = "new_gym";

/** Display data of the picked gym (a search row, the inviter's gym, or the current gym). */
export interface SelectedGym {
  id: string;
  name: string;
  /** Server `city_label` ("City, Region, Country"), or a legacy free-text city. */
  cityLabel: string | null;
  /** False for an unlisted gym ("NOT LISTED YET"). */
  listed: boolean;
  /** Stored normalized handle (no @), or null. */
  instagramHandle: string | null;
  /**
   * True when the source carried no handle at all (the inviter's `_gym_brief`),
   * so a null `instagramHandle` means "not read yet", not "none"; the wizard
   * reads it by id (`usePickedGymHandle`, jits-jtqh). Search rows and the
   * current gym read carry the handle and leave this unset.
   */
  handleUnknown?: boolean;
}

/** What the New gym sheet stores; sent as `set_my_home_gym('new', ...)` on submit. */
export interface NewGymDraft {
  /** The name as the athlete left it (title-cased suggestion, editable). */
  name: string;
  /** A `@jits/shared/geo` list label. */
  cityLabel: string;
  /** Raw Instagram input; blank = none. */
  instagram: string;
  /** "I own or coach here". */
  staffClaim: boolean;
  /** The "Join them?" entry's name when the athlete chose to join it (display only). */
  joinName?: string | null;
  /** What the athlete typed in the picker (reopens the sheet with it). */
  typed: string;
}

export interface WizardValues {
  firstName: string;
  lastName: string;
  weight: string;
  gymId: string;
  gender: string;
  dateOfBirth: string;
  city: string;
  /** Raw athlete Instagram input ("@handle" or "handle"); blank = not set. */
  instagram: string;
  /** Raw gym Instagram input for the selected gym; ignored for free agents and new gyms. */
  gymInstagram: string;
  /** The picked gym's display data; null for free agent, a new gym or nothing yet. */
  gym?: SelectedGym | null;
  /** Set (with `gymId === NEW_GYM_OPTION`) when the New gym sheet was used. */
  newGym?: NewGymDraft | null;
}

export type WizardStep = "tos" | "identity" | "training";
