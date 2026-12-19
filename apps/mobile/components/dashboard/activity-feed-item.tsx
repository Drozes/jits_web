import { Text, View } from "react-native";
import { formatRelativeDate } from "@jits/shared/utils";
import { Avatar } from "@/components/ui/avatar";

export interface ActivityItem {
  id: string;
  winnerName: string;
  loserName: string;
  result: string;
  date: string;
  /** PFA M-2: optional, absent on an older backend (initials then). */
  winnerId?: string | null;
  loserId?: string | null;
  /** Raw `profile_photo_url` values. */
  winnerPhotoUrl?: string | null;
  loserPhotoUrl?: string | null;
}

/**
 * A single row in the dashboard's "Recent Activity, All" feed.
 * Styled with ELO tokens: surface-3 background (set by parent), mono caps
 * for the timestamp, body font for the sentence, mono ink for the result
 * (Gain Green is reserved for rating increases). Two 24px faces (winner,
 * then loser; PFA M-2) lead the row; they are decorative because the
 * sentence names both athletes.
 */
export function ActivityFeedItem({ item }: { item: ActivityItem }) {
  const isDraw = item.result === "draw";
  return (
    <View className="px-4 py-3 flex-row items-start" style={{ gap: 10 }}>
      <View testID="activity-faces" className="flex-row" style={{ gap: 2, paddingTop: 1 }}>
        <Avatar size={24} name={item.winnerName} photoUrl={item.winnerPhotoUrl} decorative testID="activity-winner-face" />
        <Avatar size={24} name={item.loserName} photoUrl={item.loserPhotoUrl} decorative testID="activity-loser-face" />
      </View>
      <View className="flex-1 gap-1">
        <Text className="font-body text-body text-ink">
          <Text className="font-heading-medium text-ink">{item.winnerName}</Text>
          {isDraw ? " drew with " : " defeated "}
          <Text className="font-heading-medium text-ink">{item.loserName}</Text>
          {!isDraw && item.result ? (
            <Text>
              {" by "}
              <Text testID="activity-result" className="font-mono-medium tabular-nums text-ink">
                {item.result}
              </Text>
            </Text>
          ) : null}
        </Text>
        <Text className="font-mono tabular-nums text-micro text-ink-3 uppercase tracking-caps-l">
          {formatRelativeDate(item.date)}
        </Text>
      </View>
    </View>
  );
}
