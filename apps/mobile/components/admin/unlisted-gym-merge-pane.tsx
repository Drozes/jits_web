import * as React from "react";
import { ActivityIndicator, Text, View } from "react-native";
import type { GymSearchRow } from "@jits/shared/api/gyms";
import { formatGymOptionLabel } from "@jits/shared/gyms";
import { Plate } from "@/components/ui/elo-system";
import { Button } from "@/components/ui/elo-system/button";
import { MetaTag } from "@/components/ui/elo-system/meta-tag";
import { selectionSurface, SelectCheck } from "@/components/ui/elo-system/selection";
import { StatePressable } from "@/components/ui/state-pressable";
import { EloField, EloTextInput } from "@/components/profile-setup/elo-form-field";
import { cn } from "@/lib/cn";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { useListedGymSearch } from "@/lib/admin/use-listed-gym-search";
import { UNLISTED_GYMS_COPY as C } from "@/lib/admin/unlisted-gyms-copy";

export interface MergeTarget {
  id: string;
  name: string;
}

export interface MergePaneProps {
  /** The search's starting text (the likely match, else the public name). */
  initialQuery: string;
  /** The group's city label, for ranking. */
  city: string | null;
  /** Preselected target (publish refused with `gym_exists`). */
  initialTarget?: MergeTarget | null;
  /** Ticked entries and their active athletes (AQ-10 `{k}` and `{n}`). */
  entries: number;
  athletes: number;
  busy: boolean;
  onMerge: (target: MergeTarget) => void;
  onCancel: () => void;
}

/**
 * The merge picker and confirm (spec 5.5 item 5, AQ-10, board P-GS-E3
 * frame 3), in place of the group form (no Modal): search listed gyms
 * (`search_gyms`, `p_listed_only`), rows `{name} ({City, Region})` tagged
 * LISTED, then the confirm with the push preview and Merge / Cancel.
 */
export function UnlistedGymMergePane(p: MergePaneProps) {
  const tokens = useThemedTokens();
  const [query, setQuery] = React.useState(p.initialQuery);
  const [target, setTarget] = React.useState<MergeTarget | null>(p.initialTarget ?? null);
  const search = useListedGymSearch(query, p.city);
  const pick = (row: GymSearchRow) => setTarget({ id: row.id, name: row.name });

  return (
    <View testID="unlisted-merge-pane" className="gap-4">
      {p.initialTarget ? (
        <Text className="font-body text-body text-ink-2">{C.gymExists(p.initialTarget.name)}</Text>
      ) : null}
      <EloField label={C.searchListed}>
        <EloTextInput testID="unlisted-merge-search" value={query} onChangeText={setQuery} autoCorrect={false} autoCapitalize="none" placeholder={C.searchListed} />
      </EloField>
      {search.loading ? (
        <ActivityIndicator color={tokens.textTertiary} />
      ) : search.failed ? (
        <Text className="font-body text-small text-negative">{C.failed}</Text>
      ) : (
        <View accessibilityRole="radiogroup" className="gap-2">
          {search.results.map((row) => {
            const on = target?.id === row.id;
            return (
              <StatePressable
                key={row.id}
                dim
                testID={`unlisted-merge-option-${row.id}`}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => pick(row)}
                className={cn("min-h-[48px] flex-row items-center gap-3 rounded-md border px-3.5 py-3", selectionSurface(on))}
              >
                <Text className="flex-1 font-body text-callout text-ink">{formatGymOptionLabel(row)}</Text>
                <MetaTag>{C.listedTag}</MetaTag>
                {on ? <SelectCheck /> : null}
              </StatePressable>
            );
          })}
        </View>
      )}
      {target ? (
        <Plate variant="accent" testID="unlisted-merge-confirm-pane" className="gap-3">
          <Text accessibilityRole="header" className="font-heading text-title text-ink">
            {C.mergeTitle(target.name)}
          </Text>
          <Text className="font-body text-body text-ink">{C.mergeBody(p.athletes, p.entries, target.name)}</Text>
          <View className="gap-1 rounded-xs border border-hairline bg-surface-2 px-3 py-2.5">
            <Text className="font-mono tabular-nums text-micro uppercase tracking-caps-l text-ink-3">{C.pushPreview}</Text>
            <Text testID="unlisted-merge-push-preview" className="font-body text-callout text-ink">
              {C.pushMerged(target.name)}
            </Text>
          </View>
          <View className="flex-row gap-3">
            <Button testID="unlisted-merge-cancel" variant="secondary" label={C.cancel} className="flex-1" height={48} disabled={p.busy} onPress={p.onCancel} />
            <Button testID="unlisted-merge-confirm" label={C.mergeConfirm} className="flex-1" height={48} busy={p.busy} onPress={() => p.onMerge(target)} />
          </View>
        </Plate>
      ) : (
        <Button testID="unlisted-merge-back" variant="ghost" label={C.cancel} height={44} onPress={p.onCancel} />
      )}
    </View>
  );
}
