import { Text, View } from "react-native";
import type { HomeSession } from "@jits/shared/api/home-feed";
import { typeStep } from "@/lib/typography";
import { dayHeading, sessionLine } from "@/lib/home-feed/copy";
import { useLocalDay } from "@/lib/home-feed/use-local-day";

/** Sticks while its session is on screen, so it carries the page ground. */
export function DayHeading({ session }: { session: HomeSession }) {
  // "Today" turns into "Yesterday" at midnight, with or without news.
  const day = dayHeading(session.day, new Date(useLocalDay()));
  const line = sessionLine(session);
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={`${day}. ${line}`}
      className="bg-surface"
      style={{ paddingHorizontal: 16, paddingTop: 12 }}
      testID={`home-session-${session.key}`}
    >
      <View className="border-b border-hairline" style={{ paddingBottom: 8, marginBottom: 12, gap: 2 }}>
        {/* One line each: the heading may sit above the reader, so "Today"
            becoming a date must not change its height. */}
        <Text className="font-heading text-ink" style={typeStep("title-l")} numberOfLines={1}>
          {day}
        </Text>
        <Text className="font-body text-ink-2" style={typeStep("body")} numberOfLines={1}>
          {line}
        </Text>
      </View>
    </View>
  );
}
