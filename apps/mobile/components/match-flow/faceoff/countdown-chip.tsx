import * as React from "react";
import { Text, View } from "react-native";
import { Timer } from "lucide-react-native";
import { ON_MEDIA, usePalette } from "@/lib/theme/palette";
import { TABULAR, typeStep } from "@/lib/typography";
import { FIGHT_RADIUS } from "../fight/fight-tokens";
import { Mono } from "../fight/fight-ui";
import { useSecondsLeft } from "../crew/use-seconds-left";

/** The tag's text keeps one line up to this Dynamic Type multiple. */
const MAX_FONT_SCALE = 1.3;

/**
 * The countdown chip family on the server's clock (CONTRACT.md part 2
 * section 6.2): every timekeeper-mode countdown (TK-W1, TK-D9, the finder,
 * the flag's answer-by) counts down to a server instant through the one
 * helper (`useSecondsLeft`, the Arena's clock estimate, which every state
 * and request read feeds through `noteStateServerNow`).
 *
 * Always the attention (amber) token, never Signal Red, and still (Motion
 * Rule: the digits change once a second, nothing animates). One
 * accessibility element that speaks `a11y`. Two looks, chosen by `icon`:
 *  - with `icon="timer"`, the tag the crew step's deadline draws (a timer
 *    icon, mono body text, bold with the full amber rule at or under
 *    `emphasisFromS`, else the faint rule);
 *  - without it, the badge the face-off and the live screen centre (bold
 *    mono caps, the full amber rule; `tone="on-media"` sits on the on-media
 *    badge ground over the camera).
 * Renders nothing without a valid instant, and before `showFromS`.
 */
export interface CountdownChipProps {
  /** The server instant counted down to (an ISO string from a state or request read). */
  at: string | null | undefined;
  /** A copy-deck function of the whole seconds left. */
  text: (secondsLeft: number) => string;
  a11y: (secondsLeft: number) => string;
  /** At or under this many seconds: bold with the full amber rule, still (no animation). */
  emphasisFromS?: number;
  /** Shown only at or under this many seconds (TK-D9 from 180). */
  showFromS?: number;
  tone?: "themed" | "on-media";
  icon?: "timer";
  testID: string;
}

export function CountdownChip({
  at,
  text,
  a11y,
  emphasisFromS,
  showFromS,
  tone = "themed",
  icon,
  testID,
}: CountdownChipProps): React.ReactElement | null {
  const p = usePalette();
  const seconds = useSecondsLeft(at);
  if (seconds == null) return null;
  if (showFromS != null && seconds > showFromS) return null;
  const onMedia = tone === "on-media";
  const amber = onMedia ? ON_MEDIA.amber : p.amber;
  const fullRule = onMedia ? ON_MEDIA.amberRule : p.amber;

  if (icon === "timer") {
    const urgent = emphasisFromS == null || seconds <= emphasisFromS;
    return (
      <View
        testID={testID}
        accessible
        accessibilityRole="timer"
        accessibilityLabel={a11y(seconds)}
        style={{
          height: 28,
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          paddingHorizontal: 9,
          borderWidth: 1,
          borderColor: urgent ? fullRule : p.amberRule,
          borderRadius: FIGHT_RADIUS.tag,
          flexShrink: 0,
          ...(onMedia ? { backgroundColor: ON_MEDIA.badge } : null),
        }}
      >
        <Timer size={13} color={amber} />
        <Text
          testID={`${testID}-text`}
          numberOfLines={1}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          className={urgent ? "font-mono-bold" : "font-mono"}
          style={[typeStep("body"), { color: amber }, TABULAR]}
        >
          {text(seconds)}
        </Text>
      </View>
    );
  }

  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={a11y(seconds)}
      style={{
        alignSelf: "center",
        minHeight: 28,
        paddingHorizontal: 10,
        justifyContent: "center",
        borderWidth: 1,
        borderColor: emphasisFromS != null && seconds > emphasisFromS ? (onMedia ? ON_MEDIA.amberRule : p.amberRule) : fullRule,
        borderRadius: FIGHT_RADIUS.tag,
        ...(onMedia ? { backgroundColor: ON_MEDIA.badge } : null),
      }}
    >
      <Mono testID={`${testID}-text`} bold color={amber} spacing="caps-l">
        {text(seconds)}
      </Mono>
    </View>
  );
}
