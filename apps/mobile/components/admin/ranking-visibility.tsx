import * as React from "react";
import { ActivityIndicator, Alert, Text, View } from "react-native";
import { Button } from "@/components/ui/elo-system/button";
import { Avatar32, Plate } from "@/components/ui/elo-system";
import { toast } from "@/components/ui/toast";
import { useThemedTokens } from "@/lib/theme/use-theme";
import type { UseRankingHidden } from "@/lib/admin/use-ranking-hidden";
import type { RankingHiddenAthlete } from "@jits/shared/api/rankings";

const LABEL = "font-mono tabular-nums text-micro text-ink-3 uppercase tracking-caps-l";

/**
 * Confirm, then hide or unhide one athlete from the Rankings ladder and rank
 * numbers (jits-022u). Same Alert confirm as the role and gym-owner sections.
 */
export function confirmRankingChange(
  athlete: { id: string; display_name: string },
  hidden: boolean,
  setHidden: UseRankingHidden["setHidden"],
) {
  const name = athlete.display_name || "This athlete";
  Alert.alert(
    hidden ? "Hide from rankings?" : "Show in rankings?",
    hidden
      ? `${name} will drop off the Rankings ladder and rank numbers for everyone else. Their rating and matches are unchanged.`
      : `${name} goes back on the Rankings ladder.`,
    [
      { text: "Cancel", style: "cancel" },
      {
        text: hidden ? "Hide" : "Show",
        style: hidden ? "destructive" : "default",
        onPress: async () => {
          const error = await setHidden(athlete.id, hidden);
          if (error) toast.error(error);
          else toast.success(hidden ? `${name} is hidden from rankings` : `${name} is back in rankings`);
        },
      },
    ],
  );
}

/** Per-member toggle on Admin > Members. */
export function MemberRankingSection({
  member,
  ranking,
}: {
  member: { id: string; display_name: string };
  ranking: UseRankingHidden;
}) {
  const hidden = ranking.hiddenIds.has(member.id);
  return (
    <Plate testID="member-ranking-section" className="gap-3">
      <Text className={LABEL}>RANKINGS</Text>
      <Text testID="member-ranking-state" className="font-body text-body text-ink-2 leading-relaxed">
        {hidden
          ? "Hidden from the Rankings ladder and rank numbers."
          : "Shown on the Rankings ladder."}
      </Text>
      <Button
        testID="member-ranking-toggle"
        variant="secondary"
        label={hidden ? "Show in rankings" : "Hide from rankings"}
        height={44}
        disabled={ranking.isLoading || ranking.error != null}
        onPress={() => confirmRankingChange(member, !hidden, ranking.setHidden)}
      />
    </Plate>
  );
}

/** Every athlete hidden from the ladder, each with Unhide. */
export function RankingHiddenList({ ranking }: { ranking: UseRankingHidden }) {
  const tokens = useThemedTokens();
  return (
    <View className="gap-2">
      <Text className={LABEL}>
        {ranking.isLoading ? "HIDDEN FROM RANKINGS" : `HIDDEN FROM RANKINGS (${ranking.rows.length})`}
      </Text>
      {ranking.isLoading ? (
        <View className="items-center py-4">
          <ActivityIndicator color={tokens.textTertiary} />
        </View>
      ) : ranking.error ? (
        <Plate className="gap-3">
          <Text testID="ranking-hidden-error" className="font-body text-body text-ink-2 leading-relaxed">
            {ranking.error}
          </Text>
          <Button variant="secondary" label="Retry" height={36} className="self-start" onPress={ranking.reload} />
        </Plate>
      ) : ranking.rows.length === 0 ? (
        <Plate>
          <Text testID="ranking-hidden-empty" className="font-body text-body text-ink-2">
            Nobody is hidden. Pick a member above to hide them.
          </Text>
        </Plate>
      ) : (
        <Plate className="p-0 overflow-hidden">
          {ranking.rows.map((row, idx) => (
            <View key={row.id}>
              {idx > 0 ? <View className="h-px bg-hairline-faint" /> : null}
              <HiddenRow row={row} onUnhide={() => confirmRankingChange(row, false, ranking.setHidden)} />
            </View>
          ))}
        </Plate>
      )}
    </View>
  );
}

function HiddenRow({ row, onUnhide }: { row: RankingHiddenAthlete; onUnhide: () => void }) {
  const name = row.display_name || "Unknown athlete";
  return (
    <View testID={`ranking-hidden-row-${row.id}`} className="flex-row items-center gap-3 px-4 py-3 min-h-11">
      <Avatar32 name={name} photoUrl={row.profile_photo_url} />
      <Text numberOfLines={1} className="font-heading text-callout text-ink flex-1">
        {name}
      </Text>
      {row.current_elo != null ? (
        <Text className="font-mono tabular-nums text-callout text-ink">{Math.round(row.current_elo)}</Text>
      ) : null}
      <Button
        testID={`ranking-unhide-${row.id}`}
        variant="secondary"
        label="Unhide"
        height={36}
        accessibilityLabel={`Unhide ${name} from rankings`}
        onPress={onUnhide}
      />
    </View>
  );
}
