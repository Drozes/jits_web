import * as React from "react";
import type { WeightFlagView } from "@jits/shared/api/timekeeper";
import type { MatchAthleteView } from "@/lib/match-flow/match-roles";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { WizardError } from "../wizard-status";

/**
 * STUB by Foundation (CONTRACT.md part 2 section 6.4), owned by slice B from
 * the commit that added it: the athletes' NO CONTEST screen after a
 * weight-dispute cancel (P-TKS-04 frame 7), mounted by the step renderer on
 * `summary` for an athlete of a cancelled match. Stub: "Match cancelled" and
 * the exit.
 */
export interface WeightDisputeNoContestProps {
  matchId: string;
  me: MatchAthleteView;
  opponent: MatchAthleteView;
  /** The closing flag; picks the flagged, flagger, neutral no_answer (TA-S31) or cancelled_no_answer (PM-TKS-40) line. */
  flag: WeightFlagView | null;
  exitHref: string;
  exitLabel: string;
}

export function WeightDisputeNoContest({ exitHref, exitLabel }: WeightDisputeNoContestProps): React.ReactElement {
  return <WizardError exitHref={exitHref} exitLabel={exitLabel} title={TIMEKEEPER_COPY["TK-W2"].title} />;
}
