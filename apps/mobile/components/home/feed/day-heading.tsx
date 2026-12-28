import * as React from "react";
import { Text, View } from "react-native";
import type { HomeSession } from "@jits/shared/api/home-feed";
import { usePalette } from "@/lib/theme/palette";
import { typeStep } from "@/lib/typography";
import { dayHeading, sessionLine, sessionLineParts } from "@/lib/home-feed/copy";
import { DAY_HEADING, FEED_MAX_FONT_SCALE } from "@/lib/home-feed/layout";
import { measureWidth } from "@/lib/home-feed/measure-width";
import { useLocalDay } from "@/lib/home-feed/use-local-day";

/** Wider than any date, so the measured copy takes its natural width. */
const MEASURE_ROOM = 1000;

/**
 * The long date where it fits on one line, else the short one. The long form is
 * laid out unseen to learn its width; both are one line, so the swap moves
 * nothing. Both widths are read before the first paint, so a heading never
 * shows a long date it is about to shorten.
 */
function DateLine({ long, short }: { long: string; short: string }) {
  const [room, setRoom] = React.useState(0);
  const [natural, setNatural] = React.useState({ text: "", width: 0 });
  const tooLong = room > 0 && natural.text === long && natural.width > room;
  const style = typeStep("title-l");
  const roomRef = React.useRef<View>(null);
  const measureRef = React.useRef<Text>(null);
  // Later changes (rotation, text size) arrive through onLayout.
  React.useLayoutEffect(() => {
    measureWidth(roomRef.current, setRoom);
    measureWidth(measureRef.current, (width) => setNatural({ text: long, width }));
  }, [long]);
  return (
    <View ref={roomRef} onLayout={(e) => setRoom(e.nativeEvent.layout.width)} testID="home-session-date">
      <Text
        className="font-heading text-ink"
        style={style}
        numberOfLines={1}
        maxFontSizeMultiplier={FEED_MAX_FONT_SCALE}
      >
        {tooLong ? short : long}
      </Text>
      {long === short ? null : (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ position: "absolute", left: 0, top: 0, width: MEASURE_ROOM, flexDirection: "row", opacity: 0 }}
        >
          <Text
            key={long}
            ref={measureRef}
            testID="home-session-date-measure"
            className="font-heading"
            style={style}
            numberOfLines={1}
            maxFontSizeMultiplier={FEED_MAX_FONT_SCALE}
            onLayout={(e) => setNatural({ text: long, width: e.nativeEvent.layout.width })}
          >
            {long}
          </Text>
        </View>
      )}
    </View>
  );
}

/** Sticks while its session is on screen, so it carries the page ground. */
export function DayHeading({ session }: { session: HomeSession }) {
  const p = usePalette();
  // "Today" turns into "Yesterday" at midnight, with or without news.
  const now = new Date(useLocalDay());
  const day = dayHeading(session.day, now);
  const { gym, count } = sessionLineParts(session);
  const lineStyle = typeStep("body");
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={`${day}. ${sessionLine(session)}`}
      className="bg-surface"
      style={{ paddingHorizontal: 16, paddingTop: DAY_HEADING.paddingTop }}
      testID={`home-session-${session.key}`}
    >
      {/* Styled, not classed: `border-hairline` would draw all four sides. */}
      <View
        testID="home-session-rule"
        style={{
          borderBottomWidth: DAY_HEADING.rule,
          borderBottomColor: p.hairline,
          paddingBottom: DAY_HEADING.paddingBottom,
          marginBottom: DAY_HEADING.spaceBelow,
          gap: DAY_HEADING.gap,
        }}
      >
        {/* One line each: the heading may sit above the reader, so "Today"
            becoming a date must not change its height. */}
        <DateLine long={day} short={dayHeading(session.day, now, "short")} />
        {/* The gym name gives way; the count is never the part that is cut.
            A dot of its own, with the same gap on both sides: a cut name ends
            short of its box, and a comma would float after it. */}
        <View style={{ flexDirection: "row", columnGap: 6 }}>
          {gym ? (
            <Text
              testID="home-session-gym"
              className="font-body text-ink-2"
              style={[lineStyle, { flexShrink: 1 }]}
              numberOfLines={1}
              maxFontSizeMultiplier={FEED_MAX_FONT_SCALE}
            >
              {gym}
            </Text>
          ) : null}
          {gym ? (
            <Text
              testID="home-session-dot"
              className="font-body text-ink-2"
              style={[lineStyle, { flexShrink: 0 }]}
              numberOfLines={1}
              maxFontSizeMultiplier={FEED_MAX_FONT_SCALE}
            >
              ·
            </Text>
          ) : null}
          <Text
            testID="home-session-count"
            className="font-body text-ink-2"
            style={[lineStyle, { flexShrink: 0 }]}
            numberOfLines={1}
            maxFontSizeMultiplier={FEED_MAX_FONT_SCALE}
          >
            {count}
          </Text>
        </View>
      </View>
    </View>
  );
}
