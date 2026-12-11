import * as React from "react";
import { Text, View } from "react-native";
import type { GymMergeLogRow } from "@jits/shared/api/gyms";
import { formatRelativeDate } from "@jits/shared/utils";
import { Button } from "@/components/ui/elo-system/button";
import { MetaTag } from "@/components/ui/elo-system/meta-tag";
import { athletesLabel, UNLISTED_GYMS_COPY as C } from "@/lib/admin/unlisted-gyms-copy";

/** `{athletes} · {when} · {actor}`: the merge row's meta. */
export function mergeMetaLine(row: GymMergeLogRow): string {
  return [athletesLabel(row.athlete_count), row.created_at ? formatRelativeDate(row.created_at) : null, row.actor_display_name]
    .filter(Boolean)
    .join(" · ");
}

export interface GymMergeRowProps {
  row: GymMergeLogRow;
  busy: boolean;
  /** Another write is in flight. */
  locked: boolean;
  onUndo: () => void;
}

/**
 * One Recent merges row (AQ-11): `{entry} into {target}`, the meta line,
 * and Undo while `can_undo`, else UNDONE when it was undone.
 */
export function GymMergeRow({ row, busy, locked, onUndo }: GymMergeRowProps) {
  return (
    <View testID={`gym-merge-${row.merge_log_id}`} className="flex-row items-center gap-3 px-3.5 py-3">
      <View className="flex-1 gap-1">
        <Text className="font-body text-callout text-ink">
          {C.mergeRow(row.merged_gym_name ?? C.unknownGym, row.target_gym_name ?? C.unknownGym)}
        </Text>
        <Text className="font-mono tabular-nums text-caption text-ink-3">{mergeMetaLine(row)}</Text>
      </View>
      {row.can_undo ? (
        <Button
          testID={`gym-merge-undo-${row.merge_log_id}`}
          variant="secondary"
          label={C.undo}
          height={36}
          busy={busy}
          disabled={locked}
          onPress={onUndo}
        />
      ) : row.undone_at ? (
        <MetaTag>{C.undone}</MetaTag>
      ) : null}
    </View>
  );
}
