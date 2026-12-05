/**
 * The Arena screen's two timekeeper-mode reads (slice M6), kept out of the
 * screen so it does not grow (ARCHITECTURE M-R6).
 *
 * - `onDuty`: this athlete is the seated timekeeper of a `pending` or
 *   `in_progress` timekeeper-mode match (A20, spec 9.1). Going live is then
 *   locked with the in-match treatment; going offline stays open. The
 *   server's busy rule (R2) is the backstop. A completed match in its edit
 *   window does not lock anything (PM20).
 * - `waitingHelper`: what sits under the waiting strip, only while the
 *   timekeeper flag is known ON and a challenge of mine is pending: the
 *   pre-pick list (P-TKS-01 frame 1, D-15; it replaces TK-AR2). Null keeps
 *   the shipped strip.
 */
import * as React from "react";
import { PrePickList } from "@/components/arena/pre-pick-list";
import { useArenaState } from "@/lib/arena/arena-store";
import { isTimekeepingActive, useMyTimekeepingMatch } from "@/lib/match-flow/timekeeping-match-store";
import { useTimekeeperEnabled } from "@/lib/match-flow/use-timekeeper-enabled";

export function useArenaTimekeeper(athleteId: string | null | undefined): {
  onDuty: boolean;
  waitingHelper: React.ReactNode;
} {
  const onDuty = isTimekeepingActive(useMyTimekeepingMatch(athleteId));
  const flagOn = useTimekeeperEnabled().enabled;
  const outgoing = useArenaState().outgoing;
  const challengeId = outgoing?.challengeId ?? null;
  const opponentName = outgoing?.opponentName ?? "";
  const waitingHelper = React.useMemo(
    () =>
      flagOn && challengeId
        ? React.createElement(PrePickList, { key: challengeId, challengeId, opponentName })
        : null,
    [flagOn, challengeId, opponentName],
  );
  return { onDuty, waitingHelper };
}
