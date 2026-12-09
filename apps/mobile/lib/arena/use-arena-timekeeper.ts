/**
 * The Arena screen's timekeeper-mode reads (slice M6, slice A), kept out of
 * the screen so it does not grow (ARCHITECTURE M-R6).
 *
 * - `onDuty`: this athlete is the seated timekeeper of a `pending` or
 *   `in_progress` timekeeper-mode match (A20, spec 9.1). Going live is then
 *   locked with the in-match treatment; going offline stays open. The
 *   server's busy rule (R2) is the backstop. A completed match in its edit
 *   window does not lock anything (PM20).
 * - `sentChallengeId`: my pending challenge while the timekeeper flag is
 *   known ON, or null (the shipped strip, unchanged). For such a challenge
 *   the Arena pushes the sent-challenge screen (P-TKS-01 frame 1,
 *   PM-TKS-64) once, while the Arena is focused, and the strip offers a link
 *   back to it.
 */
import * as React from "react";
import { useRouter } from "expo-router";
import { useIsFocused } from "@react-navigation/native";
import { useArenaState } from "@/lib/arena/arena-store";
import { isTimekeepingActive, useMyTimekeepingMatch } from "@/lib/match-flow/timekeeping-match-store";
import { useTimekeeperEnabled } from "@/lib/match-flow/use-timekeeper-enabled";

/** The sent-challenge screen of one challenge. */
export function challengeSentHref(challengeId: string): string {
  return `/challenge/${encodeURIComponent(challengeId)}`;
}

/** Challenges whose screen the Arena already opened by itself (once each). */
const opened = new Set<string>();

/** Test-only: forget the opened challenges. */
export function __resetArenaTimekeeperForTests(): void {
  opened.clear();
}

export function useArenaTimekeeper(athleteId: string | null | undefined): {
  onDuty: boolean;
  sentChallengeId: string | null;
} {
  const onDuty = isTimekeepingActive(useMyTimekeepingMatch(athleteId));
  const flagOn = useTimekeeperEnabled().enabled;
  const outgoing = useArenaState().outgoing;
  const sentChallengeId = flagOn && outgoing ? outgoing.challengeId : null;
  const focused = useIsFocused();
  const router = useRouter();
  React.useEffect(() => {
    if (!sentChallengeId || !focused || opened.has(sentChallengeId)) return;
    opened.add(sentChallengeId);
    router.push(challengeSentHref(sentChallengeId) as never);
  }, [sentChallengeId, focused, router]);
  return { onDuty, sentChallengeId };
}
