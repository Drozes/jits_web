import { Text, View } from "react-native";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { useTimedMatches } from "@/lib/profile/use-timed-matches";

export const TIMED_MATCHES_ROW_TEST_ID = "profile-timed-matches";

/**
 * The "TIMED / {n} MATCHES" row (TKS-N09; B-46, PM-TKS-11 item 2, acceptance
 * F07.x-b): the matches the signed-in athlete has timed, drawn like the
 * TIMED row of the timekeeper's done screen (P-TKS-07 frame 8b): the label
 * left in mono caps, the count right in mono tabular numerals.
 *
 * The athlete's OWN Profile only: the count comes from
 * `get_my_timekeeping_stats`, which reads the caller, and this row is
 * mounted only by `ProfileQuickStats` on the Profile tab. Nothing renders at
 * 0, while unread, or when the read fails (a backend without the RPC).
 *
 * The deck has no id for the accessibility sentence ("Timed {n} matches",
 * NOSRC, requested); until it does, the row is read as one element made of
 * the two deck strings.
 */
export function TimedMatchesRow() {
  const n = useTimedMatches();
  if (n === null) return null;
  const copy = TIMEKEEPER_COPY["TKS-N09"];
  const value = copy.body({ n: String(n) });
  return (
    <View
      testID={TIMED_MATCHES_ROW_TEST_ID}
      accessible
      accessibilityLabel={TIMEKEEPER_COPY["TKS-N29"]({ n: String(n) })}
      className="flex-row items-center justify-between bg-surface-3 border border-hairline rounded-md px-4 py-3"
    >
      <Text className="font-mono-bold tabular-nums text-micro text-ink-3 uppercase tracking-caps-xl">{copy.title}</Text>
      <Text testID={`${TIMED_MATCHES_ROW_TEST_ID}-value`} className="font-mono-bold tabular-nums text-title text-ink">
        {value}
      </Text>
    </View>
  );
}
