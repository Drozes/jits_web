import * as React from "react";
import { MetaTag } from "@/components/ui/elo-system/meta-tag";
import { GYM_COPY, gymValueLabel } from "@/lib/profile-setup/gym-copy";
import { FREE_AGENT_OPTION, NEW_GYM_OPTION, type WizardValues } from "./types";

type GymValues = Pick<WizardValues, "gymId" | "gym" | "newGym">;

/** The picked gym is not listed: a New gym draft, or an unlisted gym. */
export function isUnlistedChoice(values: GymValues): boolean {
  if (values.gymId === NEW_GYM_OPTION) return !!values.newGym;
  return !!values.gym && values.gymId === values.gym.id && !values.gym.listed;
}

/** GS-21 trigger text: `{name} ({City, Region})`, or the free agent label. */
export function homeGymLabel(values: GymValues): string {
  if (values.gymId === FREE_AGENT_OPTION) return GYM_COPY.freeAgent;
  if (values.gymId === NEW_GYM_OPTION && values.newGym) {
    return gymValueLabel(values.newGym.joinName || values.newGym.name, values.newGym.cityLabel);
  }
  if (values.gym && values.gym.id === values.gymId) return gymValueLabel(values.gym.name, values.gym.cityLabel);
  return "";
}

/** GS-1 until City has a value, GS-22 for a not-listed choice, else GS-2. */
export function homeGymHelper(values: GymValues, hasCity: boolean): string {
  if (!hasCity) return GYM_COPY.pickCityFirst;
  return isUnlistedChoice(values) ? GYM_COPY.unlistedInfo : GYM_COPY.gymHelper;
}

/** The `NOT LISTED YET` tag under the field (P-GS-E1 frame 3), only for a not-listed choice. */
export function HomeGymStatus({ values }: { values: GymValues }) {
  if (!isUnlistedChoice(values)) return null;
  return <MetaTag testID="setup-gym-not-listed">{GYM_COPY.notListedTag}</MetaTag>;
}
