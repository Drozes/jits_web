import * as React from "react";
import { Pressable, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { exitMatchTo } from "@/lib/match-flow/exit-to";
import { useMatchFlow } from "@/lib/match-flow/match-flow-context";
import { disputeLineParts, isDisputeWindowClosed, readMatchExtras } from "@/lib/match-flow/match-extras";
import type { MatchRoles } from "@/lib/match-flow/match-roles";
import { useMatchSyncContext } from "@/lib/match-flow/match-sync-context";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { useDisputeLocksAt } from "@/lib/match-flow/use-dispute-locks-at";
import { usePalette } from "@/lib/theme/palette";
import { TABULAR, TRACKING, typeSize, typeStep } from "@/lib/typography";
import { ThemedStatusBar } from "@/lib/theme/themed-status-bar";
import { VsPlate } from "../faceoff/vs-plate";
import { FightButton, Mono } from "../fight/fight-ui";
import { DISPUTE_RESULT_LABEL } from "../steps/confirm-step";
import { DisputeForm } from "../steps/dispute-form";
import { SlamIn } from "./celebration";
import type { VerdictAthlete } from "./verdict-step";

/** The 44 px hit area of the quiet "Dispute result" link (P-TKS-07 frames 4 to 6). */
export const DISPUTE_LINK_HIT = 44;

export interface VerdictTimekeeperModeProps {
  matchId: string;
  exitHref: string;
  exitLabel: string;
  me: VerdictAthlete;
  opponent: VerdictAthlete;
  /** YOU WON, YOU LOST, DRAW, DISPUTED or MATCH RECORDED (the shipped verdict words). */
  verdict: string;
  verdictColor: string;
  /** "by {finish} · {mm:ss}" (the shipped line), or empty. */
  how: string;
  win: boolean;
  loss: boolean;
  disputed: boolean;
  /** The payoff plays on this mount (decided once by the verdict, `payoffRule` "first_view"). */
  play: boolean;
  /** `matches.completed_at`, the lock fallback. */
  completedAt: string | null;
  /** The shipped disputed note, on a disputed result. */
  disputedNote: React.ReactNode;
  /** The rating card (`RatingMoment`), or null before the stamped rating is in. */
  rating: React.ReactNode;
  /** The Film block exactly as the shipped verdict draws it: the Film status plate (verdict variant), or its fallback rows. */
  film: React.ReactNode;
  /** Slice E's share block slot (`VerdictShareBlock`), mounted once. */
  shareSlot: React.ReactNode;
  /** This athlete disputed from here: the verdict turns DISPUTED and re-reads. */
  onDisputed: () => void;
}

/**
 * The kicker over the verdict (P-TKS-07 frames 4 to 6): a challenged athlete
 * who won reads "CHALLENGED BY {challenger} · DEFENDED" (REVIEW-3 #15);
 * otherwise who recorded the result, the seated timekeeper (TK-R5) or an
 * admin (TK-R5b). Null when nobody is known.
 */
export function verdictKicker(
  roles: Pick<MatchRoles, "me" | "opponent" | "timekeeper">,
  win: boolean,
  recordedByAdmin: boolean,
): string | null {
  if (win && roles.me && roles.opponent && !roles.me.isChallenger && roles.opponent.isChallenger) {
    return TIMEKEEPER_COPY["TKS-318"]({ athleteA: roles.opponent.shortName });
  }
  if (recordedByAdmin) return TIMEKEEPER_COPY["TK-R5b"];
  return roles.timekeeper ? TIMEKEEPER_COPY["TK-R5"](roles.timekeeper.shortName) : null;
}

/**
 * The athlete's verdict in timekeeper mode (P-TKS-07 frames 4, 5 and 6; D-8:
 * no confirm step, the timekeeper's result counts now). Top to bottom: the
 * kicker, the verdict, how it ended, the VS plate, the rating, the shipped
 * Film status plate in its verdict variant (placed here, never edited; slice
 * E owns it); then low on the screen the quiet ink-3 line "COUNTS NOW · OPEN
 * TO DISPUTE UNTIL {time} {day}" (PM-TKS-1), the loser's one ink-3 sentence,
 * an underlined ink-2 "Dispute result" text link with a 44 px hit area
 * (never a full-width button), and Back to Arena, the one primary. The column
 * is at least one window tall so the dispute group sits low; at 390 by 844
 * the plate, the dispute group and Back to Arena fit without scrolling.
 *
 * The line and the link hide once the window has closed (or is unknown) and
 * on a disputed result. The link opens the shipped dispute form in place, in
 * its timekeeper-mode press (bounded, no DomainError message, PM29).
 */
export function VerdictTimekeeperMode(props: VerdictTimekeeperModeProps) {
  const { matchId, exitHref, exitLabel, me, opponent, verdict, verdictColor, how, win, loss, disputed, play, completedAt } = props;
  const p = usePalette();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { match, roles } = useMatchFlow();
  const { reconcileNow } = useMatchSyncContext();
  const extras = readMatchExtras(match);
  const locksAt = useDisputeLocksAt(extras.disputeLocksAt, completedAt);
  const [showDispute, setShowDispute] = React.useState(false);
  const [closedHere, setClosedHere] = React.useState(false);
  const [, setTick] = React.useState(0);

  // Re-render the moment the window closes on screen, so the line and the link go.
  React.useEffect(() => {
    if (!locksAt || isDisputeWindowClosed(locksAt)) return;
    const ms = Date.parse(locksAt) - Date.now();
    if (!Number.isFinite(ms)) return;
    const t = setTimeout(() => setTick((n) => n + 1), Math.min(ms + 50, 2_147_000_000));
    return () => clearTimeout(t);
  }, [locksAt]);

  const parts = disputed || closedHere ? null : disputeLineParts(locksAt);
  const kicker = verdictKicker(roles, win, match.result_recorded_by_admin === true);
  const frame = { paddingHorizontal: 16, paddingTop: insets.top + 16, paddingBottom: Math.max(insets.bottom, 16) + 16 };

  if (showDispute && !disputed) {
    return (
      <View testID="verdict-dispute-form" style={frame}>
        <DisputeForm
          matchId={matchId}
          timekeeperMode={{ editCount: match.result_edit_count ?? 0, reread: reconcileNow }}
          onCancel={() => setShowDispute(false)}
          onSubmitted={() => {
            setShowDispute(false);
            props.onDisputed();
          }}
          onWindowClosed={() => {
            setClosedHere(true);
            setShowDispute(false);
          }}
        />
      </View>
    );
  }

  return (
    <View testID="verdict-timekeeper-mode" style={[frame, { minHeight: height }]}>
      <ThemedStatusBar overMedia={false} />
      <View testID="verdict-top" style={{ gap: 12 }}>
        <View style={{ gap: 6 }}>
          {kicker ? <Mono testID="verdict-kicker">{kicker}</Mono> : null}
          <SlamIn animate={win && play}>
            <Text
              testID="summary-verdict"
              className="font-display"
              style={[typeSize("display-60"), { lineHeight: 58, letterSpacing: TRACKING.caps, color: verdictColor }]}
            >
              {verdict}
            </Text>
          </SlamIn>
          {how ? (
            <Text testID="verdict-how" className="font-body-medium" style={[typeStep("subhead"), { color: win ? p.text : p.text2 }]}>
              {how}
            </Text>
          ) : null}
          {disputed ? props.disputedNote : null}
        </View>
        <VsPlate
          size="compact"
          viewerIsAthlete
          testID="verdict-vs"
          left={{ athleteId: me.athleteId, displayName: me.displayName }}
          right={{ athleteId: opponent.athleteId, displayName: opponent.displayName }}
        />
        {props.rating}
        {props.film}
        {props.shareSlot}
      </View>

      <View testID="verdict-spacer" style={{ flexGrow: 1, minHeight: 16 }} />

      <View testID="verdict-bottom" style={{ gap: 12 }}>
        {parts ? (
          <View testID="verdict-dispute-group" style={{ alignItems: "center", gap: 4 }}>
            <Text
              testID="verdict-dispute-line"
              className="font-mono"
              style={[typeStep("caption"), { textAlign: "center", letterSpacing: TRACKING["caps-l"], color: p.text3 }, TABULAR]}
            >
              {TIMEKEEPER_COPY["TKS-313"](parts)}
            </Text>
            {loss ? (
              <Text testID="verdict-loser-line" className="font-body" style={[typeStep("small"), { textAlign: "center", color: p.text3 }]}>
                {TIMEKEEPER_COPY["TKS-317"]}
              </Text>
            ) : null}
            <Pressable
              testID="verdict-dispute-link"
              accessibilityRole="link"
              accessibilityLabel={DISPUTE_RESULT_LABEL}
              onPress={() => setShowDispute(true)}
              style={{ minHeight: DISPUTE_LINK_HIT, minWidth: DISPUTE_LINK_HIT, paddingHorizontal: 12, justifyContent: "center", alignItems: "center" }}
            >
              <Text className="font-body" style={[typeStep("callout"), { color: p.text2, textDecorationLine: "underline" }]}>
                {DISPUTE_RESULT_LABEL}
              </Text>
            </Pressable>
          </View>
        ) : null}
        <FightButton testID="summary-exit" variant="primary" label={exitLabel} onPress={() => exitMatchTo(router, exitHref)} />
      </View>
    </View>
  );
}

