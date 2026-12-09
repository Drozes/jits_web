import * as React from "react";
import { Text, TextInput, View } from "react-native";
import { StatePressable } from "@/components/ui/state-pressable";
import { usePalette, TABULAR } from "@/lib/theme/palette";
import { TRACKING, typeSize, typeStep } from "@/lib/typography";
import { TIMEKEEPER_COPY, formatCountdown } from "@/lib/match-flow/timekeeper-copy";
import { OWN_WEIGHT_SHIPPED } from "@/lib/match-flow/own-weight-copy";
import { isValidReweigh } from "@/lib/match-flow/use-weight-check-actions";
import type { OwnWeightFaceoff } from "@/lib/match-flow/use-own-weight-faceoff";
import { Button } from "@/components/ui/elo-system/button";
import { FIGHT_RADIUS } from "../fight/fight-tokens";
import { Mono } from "../fight/fight-ui";
import { CountdownChip } from "./countdown-chip";
import { formatLbs } from "./vs-plate";
import { AmberRuleBox, AmberText, Card, CapsTitle, Prose, AmberKicker, CardHeading } from "./own-weight-parts";

/**
 * The weight flag's panels on an athlete's face-off (P-TKS-04 frames 3, 4,
 * 5 and 8; PM-TKS-2 TA-S30, TA-S39; PM-TKS-10). Which one shows is
 * `flagPanel` (`own-weight-rules.ts`); each press goes through the face-off's
 * own-weight presses (busy at once, bounded).
 *
 * The cancel on a decision card is negative caps text as drawn (never a
 * fill, never a second button), with a 44 px hit area, behind a hairline at
 * least `CANCEL_CLEARANCE` (24 px) under the one primary (C6), so a slipped
 * thumb cannot reach it; under the soft limit (B-42) it is replaced by the
 * reason line (continue only). Both decision cards are amber-ruled plates
 * with an amber dot before the title (P-TKS-04 frames 5 and 8).
 */
export const CANCEL_CLEARANCE = 26;
/** The hairline zone's own padding above the cancel; the rest of the clearance is its top margin. */
export const CANCEL_ZONE_PADDING = 12;

/** The decision cards' plate: the amber rule with a heavier left edge (P-TKS-04 frames 5 and 8). */
function AmberCard({ children, testID }: { children: React.ReactNode; testID: string }) {
  const p = usePalette();
  return (
    <View
      testID={testID}
      style={{ padding: 12, gap: 10, backgroundColor: p.plate, borderWidth: 1, borderLeftWidth: 3, borderColor: p.amber, borderRadius: FIGHT_RADIUS.plate }}
    >
      {children}
    </View>
  );
}

/** The amber dot and the ink title, then the 2:00 chip. */
function CardTitle({ title, at }: { title: string; at: string | null | undefined }) {
  const p = usePalette();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
      <View testID="weight-flag-card-dot" style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: p.amber }} />
      <Text className="font-heading" style={[typeSize("callout"), { flex: 1, color: p.text }]}>
        {title}
      </Text>
      <DecideChip at={at} />
    </View>
  );
}

/** The flagger's 2:00 chip (amber, bold with the full rule at 0:30 and under). */
const DECIDE_EMPHASIS_S = 30;

function WeightField({ value, onChange, testID }: { value: string; onChange: (v: string) => void; testID: string }) {
  const p = usePalette();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <TextInput
        testID={testID}
        accessibilityLabel={TIMEKEEPER_COPY["TKS-A048"]}
        value={value}
        onChangeText={onChange}
        keyboardType="decimal-pad"
        maxLength={6}
        className="font-mono-bold"
        style={{
          width: 110,
          height: 52,
          paddingHorizontal: 10,
          ...typeSize("title"),
          ...TABULAR,
          color: p.text,
          backgroundColor: p.plate,
          borderWidth: 1,
          borderColor: p.strong,
          borderRadius: FIGHT_RADIUS.button,
        }}
      />
      <Mono>{OWN_WEIGHT_SHIPPED.lbs}</Mono>
    </View>
  );
}

/**
 * Frame 3: the flagged athlete re-weighs once or keeps their weight, in one
 * amber panel; the hold sits in the status line between the panel and the
 * two answers (`status`). Both answers re-confirm (LC-2).
 */
export function SubjectAnswer({ ow, flaggerName, status }: { ow: OwnWeightFaceoff; flaggerName: string; status: React.ReactNode }) {
  const [text, setText] = React.useState(ow.myWeight != null ? formatLbs(ow.myWeight) : "");
  const lbs = Number(text);
  // A re-weigh is a new value: the stated weight unchanged is "My weight is right" (n-8).
  const unchanged = ow.myWeight != null && Math.round(lbs * 10) === Math.round(ow.myWeight * 10);
  const valid = text.trim() !== "" && isValidReweigh(lbs) && !unchanged;
  const busy = ow.busy === "answer";
  const stated = ow.myWeight != null ? formatLbs(ow.myWeight) : "--";
  return (
    <View testID="weight-flag-subject" style={{ gap: 12 }}>
      <AmberRuleBox>
        <AmberKicker testID="weight-flag-questioned-kicker" text={TIMEKEEPER_COPY["TKS-185"]({ athleteA: flaggerName })} />
        <Prose tone="text">{TIMEKEEPER_COPY["TKS-186"]({ athleteA: flaggerName })}</Prose>
        <Mono testID="weight-flag-answer-label">{TIMEKEEPER_COPY["TKS-187"].toUpperCase()}</Mono>
        <WeightField testID="weight-flag-answer-input" value={text} onChange={setText} />
      </AmberRuleBox>
      {status}
      <Button testID="weight-flag-submit" label={TIMEKEEPER_COPY["TKS-189"]} busy={busy} disabled={!valid} onPress={() => void ow.answer(lbs)} />
      <Button
        testID="weight-flag-keep"
        variant="secondary"
        label={TIMEKEEPER_COPY["TKS-190"]({ w: stated })}
        disabled={busy}
        onPress={() => void ow.answer(null)}
      />
    </View>
  );
}

/** Frame 4: answered; the flagger decides (nothing to tap). */
export function SubjectWaitsPanel({ ow, flaggerName }: { ow: OwnWeightFaceoff; flaggerName: string }) {
  const p = usePalette();
  const reweighed = ow.state?.flag.answer === "reweighed";
  const after = ow.state?.flag.after ?? ow.myWeight;
  return (
    // P-TKS-04 frame 4: the amber-ruled panel; YOU RE-WEIGHED and the weight on one row; the wait as a heading (m-4).
    <AmberCard testID="weight-flag-subject-waits">
      {reweighed ? (
        <View testID="weight-flag-subject-waits-row" style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
          <Mono bold color={p.text}>{TIMEKEEPER_COPY["TKS-193"]}</Mono>
          <Mono bold color={p.text} spacing="caps-l">{`${after != null ? formatLbs(after) : "--"} ${OWN_WEIGHT_SHIPPED.lbs}`}</Mono>
        </View>
      ) : null}
      <CardHeading testID="weight-flag-subject-waits-heading">{TIMEKEEPER_COPY["TKS-194"]({ athleteA: flaggerName })}</CardHeading>
      <Prose>{TIMEKEEPER_COPY["TKS-195"]}</Prose>
    </AmberCard>
  );
}

/** TA-S30 (PROPOSED, PM-TKS-10): no answer in 2:00; the input and buttons go, the flagger decides. */
export function SubjectLapsedPanel({ flaggerName }: { flaggerName: string }) {
  return (
    <AmberRuleBox testID="weight-flag-subject-lapsed">
      <AmberText>{TIMEKEEPER_COPY["TKS-N02"]({ flagger: flaggerName })}</AmberText>
    </AmberRuleBox>
  );
}

/** The decision card's cancel, behind a hairline, or the soft limit's line (B-42). */
function CancelOrLimit({ ow, label, testID }: { ow: OwnWeightFaceoff; label: string; testID: string }) {
  const p = usePalette();
  const allowed = ow.state?.flag.cancelAllowed !== false;
  const disabled = ow.busy != null;
  return (
    <View
      testID={`${testID}-zone`}
      style={{ marginTop: CANCEL_CLEARANCE - CANCEL_ZONE_PADDING, paddingTop: CANCEL_ZONE_PADDING, borderTopWidth: 1, borderTopColor: p.hairline }}
    >
      {allowed ? (
        <StatePressable
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={() => void ow.decide("cancel")}
          style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}
        >
          <Text className="font-heading uppercase text-negative" style={[typeStep("body"), { letterSpacing: TRACKING.caps }]}>
            {label}
          </Text>
        </StatePressable>
      ) : (
        <Prose testID="weight-flag-cancel-limited" tone="text3">
          {TIMEKEEPER_COPY["TKS-N07"]}
        </Prose>
      )}
    </View>
  );
}

function DecideChip({ at }: { at: string | null | undefined }) {
  return (
    <CountdownChip
      testID="weight-flag-decide-chip"
      at={at}
      emphasisFromS={DECIDE_EMPHASIS_S}
      text={(s) => formatCountdown(s)}
      a11y={(s) => formatCountdown(s)}
    />
  );
}

/** Frame 5: the flagger continues or cancels within 2:00 (no choice continues). */
export function DecisionCard({ ow, opponentName }: { ow: OwnWeightFaceoff; opponentName: string }) {
  const p = usePalette();
  const flag = ow.state?.flag;
  const before = flag?.before != null ? formatLbs(flag.before) : "--";
  const after = flag?.after != null ? formatLbs(flag.after) : before;
  const title =
    flag?.answer === "kept"
      ? TIMEKEEPER_COPY["TKS-V10"]({ athleteB: opponentName, w: before })
      : TIMEKEEPER_COPY["TKS-198"]({ athleteB: opponentName, w: after });
  return (
    <AmberCard testID="weight-flag-decide">
      <CardTitle title={title} at={flag?.decideBy} />
      <View style={{ flexDirection: "row", gap: 16 }}>
        <Mono>{TIMEKEEPER_COPY["TKS-199"]({ w: before })}</Mono>
        <Mono bold color={p.text}>{TIMEKEEPER_COPY["TKS-200"]({ w: after })}</Mono>
      </View>
      <Prose>{TIMEKEEPER_COPY["TKS-201"]}</Prose>
      <Button testID="weight-flag-continue" label={TIMEKEEPER_COPY["TKS-202"]} busy={ow.busy === "decide"} onPress={() => void ow.decide("continue")} />
      <CancelOrLimit ow={ow} label={TIMEKEEPER_COPY["TKS-203"]} testID="weight-flag-cancel" />
    </AmberCard>
  );
}

/** Frame 8 (two-athlete, B-41): no answer in 2:00; continue at the stated weight or cancel (neutral if nobody acts). */
export function NoAnswerCard({ ow, opponentName }: { ow: OwnWeightFaceoff; opponentName: string }) {
  const p = usePalette();
  const flag = ow.state?.flag;
  const stated = flag?.before ?? ow.opponentWeight;
  const w = stated != null ? formatLbs(stated) : "--";
  return (
    <AmberCard testID="weight-flag-no-answer">
      <CardTitle title={TIMEKEEPER_COPY["TKS-223"]({ athleteB: opponentName })} at={flag?.decideBy} />
      <View style={{ flexDirection: "row", gap: 16 }}>
        <Mono bold color={p.text}>{TIMEKEEPER_COPY["TKS-224"]({ w })}</Mono>
        <Mono>{TIMEKEEPER_COPY["TKS-225"]}</Mono>
      </View>
      <Prose>{TIMEKEEPER_COPY["TKS-226"]}</Prose>
      <Button testID="weight-flag-continue" label={TIMEKEEPER_COPY["TKS-227"]({ w })} busy={ow.busy === "decide"} onPress={() => void ow.decide("continue")} />
      <CancelOrLimit ow={ow} label={TIMEKEEPER_COPY["TKS-096"]} testID="weight-flag-cancel" />
    </AmberCard>
  );
}
