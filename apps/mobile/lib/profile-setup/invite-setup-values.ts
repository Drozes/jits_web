import { FREE_AGENT_OPTION, type WizardValues } from "@/components/profile-setup/types";
import type { SetupAthleteRow } from "./use-setup-data";

function metaName(meta: Record<string, unknown> | undefined): { first: string; last: string } {
  const given = typeof meta?.given_name === "string" ? meta.given_name : "";
  const family = typeof meta?.family_name === "string" ? meta.family_name : "";
  if (given || family) return { first: given, last: family };
  const full = typeof meta?.full_name === "string" ? meta.full_name : typeof meta?.name === "string" ? meta.name : "";
  const [first = "", ...rest] = full.trim().split(/\s+/);
  return { first, last: rest.join(" ") };
}

/**
 * Invite setup's starting values: the athlete row first, then the account's
 * name (Apple/Google metadata). The gym starts as free agent; the inviter's
 * gym choice is applied at save (jits-6mk1.4).
 */
export function inviteSetupInitialValues(
  row: SetupAthleteRow | null,
  userMetadata: Record<string, unknown> | undefined,
): WizardValues {
  const meta = metaName(userMetadata);
  return {
    firstName: row?.first_name ?? meta.first,
    lastName: row?.last_name ?? meta.last,
    weight: row?.current_weight ? String(row.current_weight) : "",
    gymId: FREE_AGENT_OPTION,
    gender: row?.gender ?? "",
    dateOfBirth: row?.date_of_birth ?? "",
    city: row?.city ?? "",
    instagram: "",
    gymInstagram: "",
  };
}
