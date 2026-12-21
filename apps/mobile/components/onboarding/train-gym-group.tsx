import * as React from "react";
import { View } from "react-native";
import { Plus } from "lucide-react-native";
import { formatGymCityLabel } from "@jits/shared/gyms";
import { formatInstagramHandle } from "@jits/shared/utils";
import { FREE_AGENT_OPTION, NEW_GYM_OPTION, type SelectedGym } from "@/components/profile-setup/types";
import { InsetFormGroup } from "@/components/ui/elo-system/inset-form-group";
import { GYM_COPY } from "@/lib/profile-setup/gym-copy";
import type { TrainValues } from "@/lib/onboarding/use-finish-signup";
import type { useGymOverlay } from "@/lib/onboarding/use-gym-overlay";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { GymChoiceRow } from "./gym-choice-row";
import { GymSearchField } from "./gym-search-field";
import { newGymPane } from "./new-gym-pane";

export const ADD_UNLISTED_GYM = "Add a gym that isn’t listed";

interface TrainGymGroupProps {
  values: TrainValues;
  onChange: (patch: Partial<TrainValues>) => void;
  overlay: ReturnType<typeof useGymOverlay>;
}

/**
 * GK-07's Home gym: the "Search gyms" trigger, then a radiogroup plate with
 * the picked gym (or New gym draft), Free agent (no gym) and Add a gym that
 * isn't listed. The pick stays listed after Free agent so it can be picked
 * back. The New gym sheet is drawn inside the search overlay (`pane`).
 * A gym chosen while City is still empty (Add a gym that isn't listed works
 * without one) fills City from the gym's city, so Finish is not left off;
 * a City already set is never overwritten (QA fix, jits-643p.9).
 */
export function TrainGymGroup({ values, onChange, overlay }: TrainGymGroupProps) {
  const tokens = useThemedTokens();
  const { sheet } = overlay;
  const cityFrom = (label: string | null | undefined) => (!values.city.trim() && label?.trim() ? { city: label.trim() } : {});
  const pickGym = (gym: SelectedGym) =>
    onChange({
      gymId: gym.id,
      gym,
      newGym: null,
      gymInstagram: formatInstagramHandle(gym.instagramHandle),
      ...cityFrom(gym.cityLabel),
    });
  const pane = newGymPane({
    sheet,
    city: values.city,
    closeSheet: overlay.closeSheet,
    onUseDraft: (draft) =>
      onChange({ gymId: NEW_GYM_OPTION, gym: null, newGym: draft, gymInstagram: "", ...cityFrom(draft.cityLabel) }),
    onUseExisting: pickGym,
  });
  const { gym, newGym } = values;
  return (
    <View className="gap-3">
      <GymSearchField
        gymId={values.gymId}
        city={values.city}
        open={overlay.open}
        onOpenChange={overlay.onOpenChange}
        autoFocusSearch={!overlay.autoOpened}
        initialQuery={sheet?.typed ?? ""}
        pane={pane}
        onPickGym={pickGym}
        onPickFreeAgent={() => onChange({ gymId: FREE_AGENT_OPTION, gymInstagram: "" })}
        onNewGym={(typed) => overlay.openSheet(typed, null, "search")}
      />
      <View accessibilityRole="radiogroup" accessibilityLabel="Home gym">
        <InsetFormGroup testID="train-gym-group">
          {gym ? (
            <GymChoiceRow
              testID="train-gym-picked"
              label={gym.name}
              sub={formatGymCityLabel(gym.cityLabel)}
              tag={gym.listed ? undefined : GYM_COPY.notListedTag}
              selected={values.gymId === gym.id}
              onPress={() => pickGym(gym)}
            />
          ) : null}
          {newGym ? (
            <GymChoiceRow
              testID="train-gym-draft"
              label={newGym.joinName || newGym.name}
              sub={formatGymCityLabel(newGym.cityLabel)}
              tag={GYM_COPY.notListedTag}
              selected={values.gymId === NEW_GYM_OPTION}
              onPress={() =>
                values.gymId === NEW_GYM_OPTION
                  ? overlay.openSheet(newGym.typed, newGym, "draft")
                  : onChange({ gymId: NEW_GYM_OPTION, gymInstagram: "" })
              }
            />
          ) : null}
          <GymChoiceRow
            testID="train-free-agent"
            label={GYM_COPY.freeAgent}
            selected={values.gymId === FREE_AGENT_OPTION}
            onPress={() => onChange({ gymId: FREE_AGENT_OPTION, gymInstagram: "" })}
          />
          <GymChoiceRow
            testID="train-add-gym"
            label={ADD_UNLISTED_GYM}
            icon={<Plus size={16} strokeWidth={2} color={tokens.textPrimary} />}
            onPress={() => overlay.openSheet("", newGym ?? null, newGym ? "draft" : "row")}
          />
        </InsetFormGroup>
      </View>
    </View>
  );
}
