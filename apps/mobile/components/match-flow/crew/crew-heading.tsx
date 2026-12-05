import * as React from "react";
import { Text, View } from "react-native";
import { usePalette } from "@/lib/theme/palette";
import { typeStep } from "@/lib/typography";
import { formatCountdown, TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { CountdownChip } from "../faceoff/countdown-chip";
import { DEADLINE_EMPHASIS_S } from "./crew-view";

/** "{m:ss} TO FIND A TIMEKEEPER" (TKS-029), the finder's deadline. */
export const findDeadlineText = (s: number) => C["TKS-029"]({ m: formatCountdown(s) });

/**
 * The finder's heading (P-TKS-01 frame 2): "Who's timing?", the lines under
 * it (the step picks them by role, `leadLines`), then the deadline chip on
 * the server's clock: amber always, never Signal Red, bold with the full
 * amber rule at 2:00 or less (MI-1). Its spoken form is the shipped TK-W1
 * label's clock ("Match cancels in {m} minutes {s} seconds").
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
          a11y={C["TK-W1"].a11y}
        />
      </View>
    </View>
  );
}
