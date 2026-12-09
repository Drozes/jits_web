import * as React from "react";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { CountdownChip } from "./countdown-chip";

/**
 * Whole seconds until `at` (never below 0), re-read every second; null
 * without a valid instant. Now the one server-clock helper
 * (`crew/use-seconds-left.ts`, CONTRACT.md part 2 section 6.2), re-exported
 * under its shipped name; it read the raw device clock before.
 */
export { useSecondsLeft } from "../crew/use-seconds-left";

/**
 * TK-D9, `NO CONTEST IN {m:ss}`: the countdown to the instant a
 * timekeeper-mode match becomes a no contest (A26). On every face-off screen
 * from the seat (the face-off timeout, all three roles; slice M3) and, read
 * only, while paused (the pause timeout) and offline (slice M4). Counts down
 * to `timeoutAt` from the timekeeper-mode state (`timeout_at`), the server's
 * own instant; the server's sweep, not this chip, ends the match. Renders
 * nothing without one (a two-athlete match never has one).
 *
 * The attention (amber) token, a still label (Motion Rule: the digits change
 * once a second, nothing animates), one accessibility element that speaks the
 * time left (TK-D9's spoken form). `tone` says where it sits: "themed" (the
 * default), the face-off's page in the app theme; "on-media", the live
 * screen over the camera (`liveTimeoutChip`), where the amber sits on the
 * on-media badge ground in both app themes (the theme's light-mode amber
 * would fail over the dark plate and the video).
 */
export function TimeoutChip({
  timeoutAt,
  testID = "timeout-chip",
  tone = "themed",
}: {
  timeoutAt: string | null;
  testID?: string;
  tone?: "themed" | "on-media";
}) {
  const copy = TIMEKEEPER_COPY["TK-D9"];
  return <CountdownChip at={timeoutAt} text={copy.text} a11y={copy.a11y} tone={tone} testID={testID} />;
}

/**
 * TK-D9 on the live screen (jits-o47s.29; spec 4.3, 14.8 M4): the chip above,
 * read-only, over the camera. `LiveStep`'s default `renderTimeoutChip`, so
 * every phone of a paused timekeeper-mode match, and an athlete whose
 * timekeeper is offline, counts down to the no contest.
 */
export function liveTimeoutChip(timeoutAt: string): React.ReactNode {
  return <TimeoutChip timeoutAt={timeoutAt} tone="on-media" />;
}
