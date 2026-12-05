import * as React from "react";
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import type { WeightFlagView } from "@jits/shared/api/timekeeper";
import type { MatchAthleteView } from "@/lib/match-flow/match-roles";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { OWN_WEIGHT_SHIPPED, deckText } from "@/lib/match-flow/own-weight-copy";
import { noContestLine } from "@/lib/match-flow/own-weight-rules";
import { exitMatchTo } from "@/lib/match-flow/exit-to";
import { usePalette } from "@/lib/theme/palette";
import { TRACKING, typeStep } from "@/lib/typography";
import { Button } from "@/components/ui/elo-system/button";
import { Mono } from "../fight/fight-ui";
import { Prose } from "./own-weight-parts";

/**
 * The athletes' NO CONTEST screen after a weight-dispute cancel (P-TKS-04
 * frame 7; PM-TKS-47 for a kept weight; PM-TKS-40 after the no-answer card;
 * TA-S31 for the neutral lapse), mounted by the step renderer on `summary`
 * for an athlete of a match cancelled `weight_dispute`. "MATCH OVER", "NO
 * CONTEST", "Match cancelled", the one line that says who did what (never
 * against the flagged athlete), the three rows and "Back to Arena". No
 * haptic, no motion: nobody won.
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

const ROWS = [
  ["TKS-216", "TKS-217"],
  [null, "TKS-219"],
  ["TKS-220", "TKS-221"],
] as const;

export function WeightDisputeNoContest({ me, opponent, flag, exitHref, exitLabel }: WeightDisputeNoContestProps): React.ReactElement {
  const router = useRouter();
  const p = usePalette();
  const { line, fallback } = noContestLine(flag, me.athleteId, { me: me.shortName, opponent: opponent.shortName });
  return (
    <View testID="weight-dispute-no-contest" style={{ flex: 1, gap: 20, padding: 16, paddingTop: 48 }}>
      <Mono>{OWN_WEIGHT_SHIPPED.matchOver}</Mono>
      <View style={{ gap: 8 }}>
        <Text accessibilityRole="header" className="font-display uppercase" style={[typeStep("display-48"), { color: p.text }]}>
          {TIMEKEEPER_COPY["TK-NC1"]("").title}
        </Text>
        <Text className="font-heading uppercase" style={[typeStep("subhead"), { letterSpacing: TRACKING.caps, color: p.text }]}>
          {TIMEKEEPER_COPY["TK-W2"].title}
        </Text>
        <Prose tone="text" testID="weight-dispute-line">
          {deckText(line, fallback)}
        </Prose>
      </View>
      <View style={{ borderTopWidth: 1, borderTopColor: p.hairline }}>
        {ROWS.map(([label, value], i) => (
          <View key={i} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: p.hairline }}>
            <Mono color={p.text3}>{label ? TIMEKEEPER_COPY[label] : OWN_WEIGHT_SHIPPED.rating}</Mono>
            <Mono bold color={p.text}>{TIMEKEEPER_COPY[value]}</Mono>
          </View>
        ))}
      </View>
      <Button testID="weight-dispute-exit" label={exitLabel} onPress={() => exitMatchTo(router, exitHref)} />
    </View>
  );
}
