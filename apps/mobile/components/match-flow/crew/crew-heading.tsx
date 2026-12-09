import * as React from "react";
import { Text, View } from "react-native";
import { usePalette } from "@/lib/theme/palette";
import { typeStep } from "@/lib/typography";
import { formatCountdown, spokenCountdown, TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { CountdownChip } from "../faceoff/countdown-chip";
import { DEADLINE_EMPHASIS_S } from "./crew-view";

/** "{m:ss} TO FIND A TIMEKEEPER" (TKS-029), the finder's deadline. */
export const findDeadlineText = (s: number) => C["TKS-029"]({ m: formatCountdown(s) });
/** The chip's spoken label (TKS-N46, PM-TKS-88 m-10): TK-W1's "Match cancels in" is false on the first window, which extends. */
export const findDeadlineSpoken = (s: number) => C["TKS-N46"]({ spoken: spokenCountdown(s) });

/**
 * The finder's heading (P-TKS-01 frame 2): "Who's timing?", the lines under
 * it (the step picks them by role, `leadLines`), then the deadline chip on
 * the server's clock: amber always, never Signal Red, bold with the full
 * amber rule at 2:00 or less (MI-1). Its spoken form is TKS-N46 ("{m}
 * minutes {s} seconds to find a timekeeper", PM-TKS-88 m-10).
 */
export function CrewHeading({ lines, deadlineAt }: { lines: readonly string[]; deadlineAt: string | null | undefined }) {
  const p = usePalette();
  return (
    <View style={{ gap: 6 }}>
      <Text testID="crew-title" accessibilityRole="header" className="font-heading" style={[typeStep("title-l"), { color: p.text }]}>
        {C["TKS-026"]}
      </Text>
      {lines.map((line, i) => (
        <Text key={i} testID={`crew-lead-${i}`} className="font-body" style={[typeStep("body"), { color: p.text2 }]}>
          {line}
        </Text>
      ))}
      <View style={{ flexDirection: "row", marginTop: 4 }}>
        <CountdownChip
          testID="crew-deadline"
          at={deadlineAt}
          icon="timer"
          emphasisFromS={DEADLINE_EMPHASIS_S}
          text={findDeadlineText}
          a11y={findDeadlineSpoken}
        />
      </View>
    </View>
  );
}
