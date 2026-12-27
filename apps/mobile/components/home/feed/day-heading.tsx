import { Text, View } from "react-native";
import type { HomeSession } from "@jits/shared/api/home-feed";
import { typeStep } from "@/lib/typography";
import { dayHeading, sessionLine } from "@/lib/home-feed/copy";

/** Sticks while its session is on screen, so it carries the page ground. */
export function DayHeading({ session }: { session: HomeSession }) {
  const day = dayHeading(session.day);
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
        <Text className="font-heading text-ink" style={typeStep("title-l")}>
          {day}
        </Text>
        <Text className="font-body text-ink-2" style={typeStep("body")} numberOfLines={1}>
          {line}
        </Text>
      </View>
    </View>
  );
}
