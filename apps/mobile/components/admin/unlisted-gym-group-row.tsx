import * as React from "react";
import { Text, View } from "react-native";
import type { UnlistedGymGroup } from "@jits/shared/api/gyms";
import { formatGymCityLabel } from "@jits/shared/gyms";
import { MetaTag } from "@/components/ui/elo-system/meta-tag";
import { StatePressable } from "@/components/ui/state-pressable";
import { UNLISTED_GYMS_COPY as C } from "@/lib/admin/unlisted-gyms-copy";
import { LikelyMatchLine } from "./likely-match-line";

/** AQ-4 for a group row. */
export function groupMetaLine(g: UnlistedGymGroup): string {
  return C.groupMeta({
    city: formatGymCityLabel(g.city_label),
    athletes: g.athlete_count,
    entries: g.entry_count,
    days: g.waiting_days,
  });
}

/**
 * One queue row (spec 5.5 item 2, board P-GS-E3 frame 1): the athlete count
 * in a mono box, the top entry's name, AQ-4, the OWNER OR COACH tag when an
 * entry is claimed, and the amber likely match. Taps open the group.
 */
export function UnlistedGymGroupRow({ group, onPress }: { group: UnlistedGymGroup; onPress: () => void }) {
  const top = group.entries[0]?.name ?? C.unknownGym;
  return (
    <StatePressable
      dim
      testID={`unlisted-group-${group.group_id}`}
      accessibilityRole="button"
      accessibilityLabel={`${top}, ${groupMetaLine(group)}`}
      onPress={onPress}
      className="gap-2.5 rounded-md border border-hairline bg-surface-3 p-3.5"
    >
      <View className="flex-row items-center gap-3">
        <View className="h-10 w-10 items-center justify-center rounded-xs border border-hairline-strong bg-surface-2">
          <Text className="font-mono-bold tabular-nums text-callout text-ink">{group.athlete_count}</Text>
        </View>
        <View className="flex-1 gap-1">
          <Text numberOfLines={1} className="font-heading text-callout text-ink">
            {top}
          </Text>
          <Text className="font-mono tabular-nums text-caption text-ink-2">{groupMetaLine(group)}</Text>
        </View>
        <Text className="font-mono tabular-nums text-callout text-ink-3" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {"›"}
        </Text>
      </View>
      {group.has_staff_claim ? <MetaTag testID={`unlisted-group-staff-${group.group_id}`}>{C.staffTag}</MetaTag> : null}
      {group.likely_match ? <LikelyMatchLine name={group.likely_match.name} /> : null}
    </StatePressable>
  );
}
