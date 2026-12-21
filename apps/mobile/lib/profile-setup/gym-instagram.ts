import type { Result } from "@jits/shared/api/errors";
import type { SetMyHomeGymInput, SetMyHomeGymOutcome } from "@jits/shared/api/gyms";
import type { GymInstagramHandleResult } from "@jits/shared/api/mutations";
import { formatInstagramHandle, normalizeInstagramHandle } from "@jits/shared/utils";
import { GYM_COPY, youJoined } from "./gym-copy";
import { FREE_AGENT_OPTION, NEW_GYM_OPTION, type SelectedGym, type WizardValues } from "../../components/profile-setup/types";

/** Who may change a gym's handle: its managers, and platform admins. */
export interface GymAccess {
  managedGymIds: string[];
  isAdmin: boolean;
}

export interface GymInstagramField {
  /** False for free agents, new gyms, before a gym is picked, and for a
   * non-manager whose gym has no handle. */
  visible: boolean;
  /** A non-manager sees the gym's stored handle but cannot change it. */
  readOnly: boolean;
  /** The selected gym's stored (normalized) handle, or null. */
  storedHandle: string | null;
  canManage: boolean;
}

/**
 * Gym Instagram field state for the selected gym. Mirrors the
 * `set_gym_instagram_handle` rule (owner decision 2026-12-21, jits-643p.9):
 * only the gym's managers and platform admins set, change or clear an
 * existing gym's handle. A member never writes it: a stored handle is shown
 * read-only (seeing your gym's handle is useful), and a gym with no handle
 * (or one whose handle is still being read) hides the field. The creator of a
 * brand-new gym still sets its handle in the New gym sheet, which travels in
 * `set_my_home_gym`, not here. The stored handle is the selected gym's own
 * (`values.gym`, from its search row, the current gym read or the single-gym
 * lookup in `usePickedGymHandle`); there is no gym list to read it from
 * (jits-jtqh).
 */
export function gymInstagramField(
  gymId: string,
  gym: Pick<SelectedGym, "id" | "instagramHandle"> | null,
  access: GymAccess,
): GymInstagramField {
  // A new gym's handle travels in set_my_home_gym (its sheet has the field).
  if (!gymId || gymId === FREE_AGENT_OPTION || gymId === NEW_GYM_OPTION) {
    return { visible: false, readOnly: false, storedHandle: null, canManage: false };
  }
  const storedHandle = gym && gym.id === gymId ? gym.instagramHandle : null;
  const canManage = access.isAdmin || access.managedGymIds.includes(gymId);
  if (!canManage && storedHandle === null) {
    return { visible: false, readOnly: false, storedHandle: null, canManage: false };
  }
  return { visible: true, readOnly: !canManage, storedHandle, canManage };
}

/**
 * The `set_gym_instagram_handle` call the submit should make, or null when
 * there is nothing to write (free agent, new gym, a non-manager, or
 * unchanged). Only a manager or admin ever gets a write; "" clears.
 */
export function planGymInstagramWrite(
  values: Pick<WizardValues, "gymId" | "gymInstagram">,
  field: GymInstagramField,
): { gymId: string; handle: string } | null {
  if (!field.visible || field.readOnly || !field.canManage) return null;
  const next = normalizeInstagramHandle(values.gymInstagram);
  if (next === field.storedHandle) return null;
  return { gymId: values.gymId, handle: next ?? "" };
}

/** The final toast's gym Instagram part (one toast shows at a time). */
export interface GymInstagramNotice {
  type: "error" | "info";
  text1: string;
  description: string;
}

/**
 * The notice for a planned `set_gym_instagram_handle` write, or null when it
 * was saved. `applied: false` means the server did not treat the caller as a
 * manager (jr_be 20261220100000: a member's call is a silent no-op), so the
 * handle the athlete typed was not stored: say so (jits-643p.21), and name the
 * gym's stored handle when it has one.
 */
export function gymInstagramWriteNotice(res: Result<GymInstagramHandleResult>): GymInstagramNotice | null {
  if (!res.ok) return { type: "error", text1: "Profile saved, gym Instagram not saved", description: res.error.message };
  if (res.data.applied) return null;
  const stored = res.data.instagramHandle;
  const tagged = stored ? ` Your gym is tagged as ${formatInstagramHandle(stored)}.` : "";
  return { type: "info", text1: GYM_COPY.instagramNotSaved, description: `${GYM_COPY.instagramManagerOnly}${tagged}` };
}

/**
 * GS-23 for a `set_my_home_gym` join. A New gym draft can land on someone
 * else's unlisted gym (outcome `joined`); a joiner never sets its handle
 * (only the entry's creator, whose retry reports `created`), so a handle typed
 * in the New gym sheet was dropped and the toast says so (jits-643p.21). No
 * handle typed: the plain GS-23 string, as before.
 */
export function joinedToast(
  name: string,
  input: SetMyHomeGymInput,
  outcome: SetMyHomeGymOutcome,
): string | { text1: string; description: string } {
  const dropped = outcome === "joined" && input.mode === "new" && !!input.instagram;
  return dropped ? { text1: youJoined(name), description: GYM_COPY.joinedInstagramNotSaved } : youJoined(name);
}
