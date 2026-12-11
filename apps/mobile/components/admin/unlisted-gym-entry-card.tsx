import * as React from "react";
import { Text, View } from "react-native";
import type { UnlistedGymAthlete, UnlistedGymEntry } from "@jits/shared/api/gyms";
import { formatGymCityLabel } from "@jits/shared/gyms";
import { Button } from "@/components/ui/elo-system/button";
import { selectionSurface, SelectCheck } from "@/components/ui/elo-system/selection";
import { StatePressable } from "@/components/ui/state-pressable";
import { cn } from "@/lib/cn";
import { UNLISTED_GYMS_COPY as C } from "@/lib/admin/unlisted-gyms-copy";

export interface UnlistedGymEntryCardProps {
  entry: UnlistedGymEntry;
  ticked: boolean;
  /** This entry is the publish survivor (`Keep this entry`). */
  kept: boolean;
  /** The athlete a Detach is in flight for, if on this entry. */
  detachingId: string | null;
  /** Another write is in flight: every action is inert. */
  locked: boolean;
  onToggle: () => void;
  onKeep: () => void;
  onDetach: (athlete: UnlistedGymAthlete) => void;
}

/** A square check box in the one selected-state look (never red). */
function Box({ on }: { on: boolean }) {
  return (
    <View className={cn("h-5 w-5 items-center justify-center rounded-xs border", selectionSurface(on))}>
      {on ? <SelectCheck size={13} /> : null}
    </View>
  );
}

/** A round radio mark (a dot is the one round shape) in the selected-state look. */
function Radio({ on }: { on: boolean }) {
  return (
    <View testID={on ? "unlisted-keep-radio-on" : undefined} className={cn("h-5 w-5 items-center justify-center rounded-full border", selectionSurface(on))}>
      {on ? <View className="h-2.5 w-2.5 rounded-full bg-ink" /> : null}
    </View>
  );
}

/**
 * One entry in group detail (spec 5.5 item 3, AQ-4/5/7/13): its tick, the
 * name as typed, `{City, Region} · {n} athletes · waiting {d} days`, the
 * claimant, the `Keep this entry` radio while ticked, and every athlete on
 * it with a Detach action (the screen confirms first).
 */
export function UnlistedGymEntryCard({ entry, ticked, kept, detachingId, locked, onToggle, onKeep, onDetach }: UnlistedGymEntryCardProps) {
  const athletes = entry.athletes ?? [];
  return (
    <View testID={`unlisted-entry-${entry.gym_id}`} className="gap-3 rounded-md border border-hairline bg-surface-3 p-3.5">
      <StatePressable
        dim
        testID={`unlisted-entry-tick-${entry.gym_id}`}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: ticked, disabled: locked }}
        accessibilityLabel={entry.name}
        disabled={locked}
        onPress={onToggle}
        className="min-h-[44px] flex-row items-center gap-3"
      >
        <Box on={ticked} />
        <View className="flex-1 gap-1">
          <Text className="font-body text-callout text-ink">{`"${entry.name}"`}</Text>
          <Text className="font-mono tabular-nums text-caption text-ink-2">
            {C.entryMeta({ city: formatGymCityLabel(entry.city_label), athletes: entry.athlete_count, days: entry.waiting_days })}
          </Text>
          {entry.staff_claim ? (
            <Text className="font-body text-small text-ink-2">{C.ownerOrCoach(entry.staff_claim.display_name ?? C.unnamedAthlete)}</Text>
          ) : null}
        </View>
      </StatePressable>

      {athletes.length > 0 ? (
        <View className="gap-1 border-t border-hairline-faint pt-2">
          {athletes.map((a) => (
            <View key={a.id} testID={`unlisted-athlete-${a.id}`} className="min-h-[40px] flex-row items-center justify-between gap-3">
              <Text numberOfLines={1} className="flex-1 font-body text-callout text-ink">
                {a.display_name ?? C.unnamedAthlete}
                {a.status && a.status !== "active" ? <Text className="font-mono tabular-nums text-caption text-ink-3">{`  ${a.status.toUpperCase()}`}</Text> : null}
              </Text>
              <Button
                testID={`unlisted-detach-${a.id}`}
                variant="ghost"
                label={C.detach}
                accessibilityLabel={C.detachTitle(a.display_name ?? C.unnamedAthlete).replace(/\?$/, "")}
                height={36}
                busy={detachingId === a.id}
                disabled={locked && detachingId !== a.id}
                onPress={() => onDetach(a)}
              />
            </View>
          ))}
        </View>
      ) : null}

      {ticked ? (
        <StatePressable
          dim
          testID={`unlisted-entry-keep-${entry.gym_id}`}
          accessibilityRole="radio"
          accessibilityState={{ checked: kept, disabled: locked }}
          accessibilityLabel={`${C.keepEntry}, ${entry.name}`}
          disabled={locked}
          onPress={onKeep}
          className="min-h-[40px] flex-row items-center gap-3 border-t border-hairline-faint pt-2"
        >
          <Radio on={kept} />
          <Text className="font-heading text-micro uppercase tracking-caps-xl text-ink-2">{C.keepEntry}</Text>
        </StatePressable>
      ) : null}
    </View>
  );
}
