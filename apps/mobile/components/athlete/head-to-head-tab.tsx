import * as React from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { BarChart3 } from "lucide-react-native";
import { HeadToHeadCard } from "@/components/athlete/head-to-head-card";
import { MetaTag, ParticipantRow } from "@/components/ui/elo-system";
import { Button } from "@/components/ui/elo-system/button";
import { HistoryRowAction } from "@/components/profile/history-row-action";
import { formatRelativeDate } from "@jits/shared/utils";
import { matchDetailHref } from "@/lib/match-detail/href";
import type { MatchHistoryRow } from "@jits/shared/types/composites";
import type { HeadToHeadMatch } from "@/components/compare-stats-parts";

interface HeadToHeadTabProps {
  competitorName: string;
  headToHead: HeadToHeadMatch[];
  /** The viewer's own recent matches against this athlete. */
  recent: MatchHistoryRow[];
  onCompare: () => void;
}

/**
 * The profile's head to head content, unchanged from before the tabs (PFA
 * M-1): Compare Stats, the head to head card and the recent matches list.
 * No Challenge button here (jits-qwn5): challenges happen in the Arena.
 */
export function HeadToHeadTab({ competitorName, headToHead, recent, onCompare }: HeadToHeadTabProps) {
  const router = useRouter();
  return (
    <>
      <View className="gap-2">
        <Button
          variant="secondary"
          label="Compare Stats"
          onPress={onCompare}
          icon={(color) => (
            <View pointerEvents="none">
              <BarChart3 size={16} color={color} />
            </View>
          )}
        />
      </View>

      <HeadToHeadCard matches={headToHead} />

      <View className="gap-3">
        <MetaTag>{recent.length > 0 ? `Recent vs ${competitorName}` : "No Matches Yet"}</MetaTag>
        {recent.length > 0 ? (
          <View className="gap-[1px]">
            {recent.map((m) => {
              const name = m.opponent_display_name ?? competitorName;
              // These are the VIEWER's own matches (their history filtered to
              // this opponent), so the detail screen will let them in.
              return (
                <ParticipantRow
                  key={m.match_id}
                  name={`vs ${name}`}
                  subtitle={formatRelativeDate(m.completed_at)}
                  onPress={() => router.push(matchDetailHref(m.match_id))}
                  accessibilityLabel={`Open match vs ${name}`}
                  action={<HistoryRowAction eloDelta={m.elo_delta} eloAfter={m.elo_after} outcome={m.athlete_outcome} />}
                />
              );
            })}
          </View>
        ) : null}
      </View>
    </>
  );
}
