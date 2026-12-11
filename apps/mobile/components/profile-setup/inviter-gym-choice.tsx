import * as React from "react";
import { Text, View } from "react-native";
import { StatePressable } from "@/components/ui/state-pressable";
import { MetaTag } from "@/components/ui/elo-system/meta-tag";
import { SelectCheck, selectionSurface } from "@/components/ui/elo-system/selection";
import { formatGymCityLabel } from "@jits/shared/gyms";
import type { InviterGym } from "@jits/shared/api/gyms";
import { GYM_COPY, joinInviterAt } from "@/lib/profile-setup/gym-copy";
import { cn } from "@/lib/cn";
import { EloField } from "./elo-form-field";

/** The invite setup's gym choice: the inviter's gym (default) or free agent. */
export type InviterGymChoiceValue = "inviter" | "free_agent";

interface InviterGymChoiceProps {
  inviter: InviterGym;
  value: InviterGymChoiceValue;
  onChange: (value: InviterGymChoiceValue) => void;
  disabled?: boolean;
}

/**
 * Invite setup's Home Gym choice group (spec 5.2, GS-24, jits-6mk1.4): two
 * radio rows above Save. `Join {first name} at {gym}` with the gym's
 * `{City, Region}` line and `NOT LISTED YET` when it is unlisted, then
 * `Free agent (no gym)`. The selected row uses the one selected treatment
 * (plate-bright surface plus an ink check, never red).
 */
export function InviterGymChoice({ inviter, value, onChange, disabled }: InviterGymChoiceProps) {
  const unlisted = inviter.gym.status !== "active";
  const place = formatGymCityLabel(inviter.gym.city_label);
  const joinLabel = joinInviterAt(inviter.inviter_first_name, inviter.gym.name);
  return (
    <EloField label={GYM_COPY.pickerTitle}>
      <View accessibilityRole="radiogroup" accessibilityLabel={GYM_COPY.pickerTitle} className="gap-2">
        <ChoiceRow
          testID="invite-setup-gym-inviter"
          selected={value === "inviter"}
          disabled={disabled}
          onPress={() => onChange("inviter")}
          label={joinLabel}
          subtitle={place}
          tag={unlisted ? GYM_COPY.notListedTag : null}
        />
        <ChoiceRow
          testID="invite-setup-gym-free-agent"
          selected={value === "free_agent"}
          disabled={disabled}
          onPress={() => onChange("free_agent")}
          label={GYM_COPY.freeAgent}
        />
      </View>
    </EloField>
  );
}

function ChoiceRow({
  testID,
  selected,
  disabled,
  onPress,
  label,
  subtitle,
  tag,
}: {
  testID: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
  label: string;
  subtitle?: string | null;
  tag?: string | null;
}) {
  return (
    <StatePressable
      dim
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled: !!disabled }}
      accessibilityLabel={[label, tag, subtitle].filter(Boolean).join(", ")}
      disabled={disabled}
      onPress={onPress}
      className={cn(
        "flex-row items-center gap-3 rounded-xs border px-4 min-h-14",
        selectionSurface(selected),
      )}
    >
      <View className="flex-1 py-3 gap-0.5">
        <View className="flex-row items-center gap-2">
          <Text className={cn("font-body text-callout flex-shrink", selected ? "text-ink" : "text-ink-2")}>
            {label}
          </Text>
          {tag ? <MetaTag testID={`${testID}-tag`}>{tag}</MetaTag> : null}
        </View>
        {subtitle ? <Text className="font-body text-small text-ink-3">{subtitle}</Text> : null}
      </View>
      {selected ? <SelectCheck size={16} /> : null}
    </StatePressable>
  );
}
