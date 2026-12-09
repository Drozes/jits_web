import * as React from "react";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { CountdownChip } from "../faceoff/countdown-chip";

/** At this many seconds and under, the chip takes its still emphasis (COPY-DECK Round 5, TK-W1). */
export const DEADLINE_EMPHASIS_S = 120;

/**
 * TK-W1 `CANCELS IN {m:ss}`: the pick deadline (`timekeeper_deadline_at`),
 * after which the server cancels the match (`no_timekeeper`). Always the
 * attention (amber) token, never Signal Red (review product minor 2). From
 * 2:00 down it is emphasised and still: bold text and the full amber rule,
 * no animation. Nothing renders without a deadline (a seated timekeeper
 * clears it).
 */
export function DeadlineChip({ deadlineAt }: { deadlineAt: string | null | undefined }) {
  const copy = TIMEKEEPER_COPY["TK-W1"];
  return (
    <CountdownChip
      at={deadlineAt}
      text={copy.text}
      a11y={copy.a11y}
      emphasisFromS={DEADLINE_EMPHASIS_S}
      icon="timer"
      testID="crew-deadline"
    />
  );
}
