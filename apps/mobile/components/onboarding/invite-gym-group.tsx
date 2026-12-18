import * as React from "react";
import { View } from "react-native";
import { ChevronRight, Search } from "lucide-react-native";
import type { InviterGym } from "@jits/shared/api/gyms";
import { formatGymCityLabel } from "@jits/shared/gyms";
import { FREE_AGENT_OPTION } from "@/components/profile-setup/types";
import { InsetFormGroup } from "@/components/ui/elo-system/inset-form-group";
import { GYM_COPY, joinInviterAt } from "@/lib/profile-setup/gym-copy";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { GymChoiceRow } from "./gym-choice-row";

export const PICK_DIFFERENT_GYM = "Pick a different gym";

interface InviteGymGroupProps {
  inviter: InviterGym;
  gymId: string;
  onJoin: () => void;
  onFreeAgent: () => void;
  /** Leaves the invite rows for the full City and gym search. */
  onPickDifferent: () => void;
}

/**
 * GK-L-09 state 2: the invite's Home gym radiogroup on Where you train.
 * "Join {inviter} at {gym}" (preselected by the screen) with its city line,
 * "Free agent (no gym)", then the "Pick a different gym" action. Row
 * heights per the board: Join 62, Free agent 56, Pick a different gym 52.
 */
export function InviteGymGroup({ inviter, gymId, onJoin, onFreeAgent, onPickDifferent }: InviteGymGroupProps) {
  const tokens = useThemedTokens();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Home gym">
      <InsetFormGroup testID="train-invite-gym-group">
        <GymChoiceRow
          testID="train-invite-join"
          label={joinInviterAt(inviter.inviter_first_name, inviter.gym.name)}
          sub={formatGymCityLabel(inviter.gym.city_label)}
          selected={gymId === inviter.gym.id}
          onPress={onJoin}
        />
        <GymChoiceRow
          testID="train-free-agent"
          label={GYM_COPY.freeAgent}
          selected={gymId === FREE_AGENT_OPTION}
          minHeight={56}
          onPress={onFreeAgent}
        />
        <GymChoiceRow
          testID="train-invite-pick-different"
          label={PICK_DIFFERENT_GYM}
          icon={<Search size={18} strokeWidth={2} color={tokens.textPrimary} />}
          trailing={<ChevronRight size={16} strokeWidth={2} color={tokens.textTertiary} />}
          onPress={onPickDifferent}
        />
      </InsetFormGroup>
    </View>
  );
}
