import * as React from "react";
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { formatRelativeDate } from "@jits/shared/utils";
import type { RepeatFlagger } from "@jits/shared/api/timekeeper";
import { Plate } from "@/components/ui/elo-system";
import { REPEAT_FLAGGERS_COPY as C } from "@/lib/admin/repeat-flaggers-copy";

/** `DEC 12`: the device's short local date, in caps for the mono meta line. */
export function formatLimitDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" }).toUpperCase();
}

/** The soft limit's end, only while it is still ahead of `now`. */
export function activeLimitUntil(row: Pick<RepeatFlagger, "limitedUntil">, now: number): string | null {
  if (!row.limitedUntil) return null;
  const until = Date.parse(row.limitedUntil);
  return Number.isFinite(until) && until > now ? row.limitedUntil : null;
}

/**
 * One repeat flagger (B-42): name (opens their profile), how many
 * flagger-chosen cancels in the window, when the last one was, and, while
 * the server's soft limit is on, until when. Read only, in the pattern of
 * `RepeatDisputerRowCard`: the list sanctions nothing; the limit is the
 * server's own. No match links (match detail is participant-only).
 */
export function RepeatFlaggerRowCard({ row }: { row: RepeatFlagger }) {
  const router = useRouter();
  const name = row.displayName || C.unknownAthlete;
  const limited = activeLimitUntil(row, Date.now());
  return (
    <Plate testID={`flagger-row-${row.athleteId}`} className="gap-2">
      <Pressable
        testID={`flagger-athlete-${row.athleteId}`}
        accessibilityRole="link"
        accessibilityLabel={C.openProfile(name)}
        onPress={() => router.push(`/(app)/athlete/${row.athleteId}`)}
        className="flex-row items-center justify-between min-h-11 active:opacity-70"
      >
        <Text numberOfLines={1} className="font-heading text-callout text-ink flex-1 pr-3">
          {name}
        </Text>
        <Text
          className="font-mono tabular-nums text-callout text-ink-3"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {"›"}
        </Text>
      </Pressable>
      <View className="flex-row items-center justify-between">
        <Text testID="flagger-counts" className="font-mono tabular-nums text-micro text-ink-2 uppercase tracking-caps-l">
          {C.cancels(row.cancels)}
        </Text>
        {row.lastCancelAt ? (
          <Text testID="flagger-last-cancel" className="font-mono tabular-nums text-micro text-ink-3 uppercase tracking-caps-l">
            {C.lastCancel(formatRelativeDate(row.lastCancelAt))}
          </Text>
        ) : null}
      </View>
      {limited ? (
        <Text testID="flagger-limited" className="font-mono tabular-nums text-micro text-ink-2 uppercase tracking-caps-l">
          {C.limitedUntil(formatLimitDate(limited))}
        </Text>
      ) : null}
    </Plate>
  );
}
