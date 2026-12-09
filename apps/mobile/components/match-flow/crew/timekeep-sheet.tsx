import * as React from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { Video } from "lucide-react-native";
import { Button } from "@/components/ui/elo-system/button";
import { usePalette } from "@/lib/theme/palette";
import { TRACKING, typeStep } from "@/lib/typography";
import { shortName } from "@/lib/match-flow/short-name";
import { spokenCountdown, TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { AI_CONSENT_COPY } from "@/lib/moderation/moderation-copy";
import { useTimekeepSheetScreen } from "@/lib/match-flow/timekeep-sheet-store";
import { FIGHT_RADIUS } from "../fight/fight-tokens";
import { Mono } from "../fight/fight-ui";
import { VsPlate } from "../faceoff/vs-plate";
import { matchMinutesLabel, useTimekeepSheet } from "./use-timekeep-sheet";

export interface TimekeepSheetProps {
  matchId: string;
  requestId: string | null;
  athleteId: string | null;
}

/**
 * "Timekeep this match?" (P-TKS-02 frames 1 and 2): the asked person's
 * answer, from the push or the in-app realtime row. Who asked and the answer
 * countdown, the title, the matchup on the compact VS plate (no weight, no
 * rating: X-02), the match length, what the job is in one honest duration,
 * then Decline (outline) and Accept (the one Signal Red primary). When the
 * timekeeper consent version is not current the consent sits in the sheet
 * (frame 1): "Before you film" with the shipped timekeeper text and privacy
 * link, the primary reads "Accept and film", and the must-allow line sits
 * under the buttons. While it is open the Arena holds any incoming challenge
 * prompt (spec 9.1).
 */
export function TimekeepSheet({ matchId, requestId, athleteId }: TimekeepSheetProps) {
  const p = usePalette();
  const s = useTimekeepSheet({ matchId, requestId, athleteId });
  useTimekeepSheetScreen(matchId, s.request?.requestId ?? requestId);
  const req = s.request;
  if (!req) {
    return (
      <View testID="timekeep-sheet" className="flex-1 bg-surface">
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator testID="timekeep-loading" color={p.text3} />
        </View>
      </View>
    );
  }
  const challenger = req.athletes[0];
  const opponent = req.athletes[1];
  const minutes = matchMinutesLabel(req.durationSeconds);
  const requester = shortName(req.requestedBy.displayName);
  return (
    <View testID="timekeep-sheet" className="flex-1 bg-surface">
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 16 }} bounces={false}>
        <View accessibilityViewIsModal className="gap-5 rounded-lg border border-hairline-strong bg-surface-3 px-4 py-5">
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <View style={{ flexShrink: 1, minWidth: 0 }}>
              {requester ? (
                <Mono testID="timekeep-asked-by" color={p.text3} numberOfLines={1} maxFontSizeMultiplier={1.3}>
                  {C["TKS-097"]({ athleteA: requester })}
                </Mono>
              ) : null}
            </View>
            {s.secondsLeft != null ? (
              <Mono
                testID="timekeep-answer-in"
                bold
                size="small"
                spacing="caps"
                color={p.text}
                numberOfLines={1}
                maxFontSizeMultiplier={1.3}
                // PM-TKS-88 m-11: spoken "{m} minutes {s} seconds to answer" (TKS-A023), not "ANSWER IN 0:52".
                accessibilityLabel={C["TKS-A023"]({ spoken: spokenCountdown(s.secondsLeft) })}
              >
                {C["TK-T5"](s.secondsLeft)}
              </Mono>
            ) : null}
          </View>
          <Text
            accessibilityRole="header"
            accessibilityLabel={C["TKS-A022"]}
            className="font-heading"
            style={[typeStep("title-l"), { color: p.text }]}
          >
            {C["TK-T1"]}
          </Text>
          {challenger && opponent ? (
            <View
              testID="timekeep-matchup"
              accessible
              accessibilityLabel={C["TKS-A002"]({ athleteA: shortName(challenger.displayName), athleteB: shortName(opponent.displayName) })}
            >
              <VsPlate
                size="compact"
                left={{ athleteId: challenger.id, displayName: challenger.displayName }}
                right={{ athleteId: opponent.id, displayName: opponent.displayName }}
              />
            </View>
          ) : null}
          {minutes ? (
            <View
              testID="timekeep-minutes"
              style={{
                alignSelf: "flex-start",
                paddingHorizontal: 6,
                paddingVertical: 3,
                borderWidth: 1,
                borderColor: p.strong,
                borderRadius: FIGHT_RADIUS.tag,
              }}
            >
              <Mono bold color={p.text2} maxFontSizeMultiplier={1.3}>
                {minutes}
              </Mono>
            </View>
          ) : null}
          <Text testID="timekeep-what" className="font-body" style={[typeStep("callout"), { color: p.text }]}>
            {C["TKS-101"]}
          </Text>
          {s.needsConsent ? <ConsentBlock onPrivacy={s.openPrivacy} disabled={s.answering !== null} /> : null}
          {s.consentError ? (
            <Text testID="timekeep-consent-error" accessibilityRole="alert" className="font-body" style={[typeStep("small"), { color: p.text }]}>
              {s.consentError}
            </Text>
          ) : null}
          <View style={{ flexDirection: "row", gap: 12 }}>
            {/* Decline 1 part, Accept 2 parts (the prompt's thumb zone). */}
            <Button
              testID="timekeep-decline"
              variant="secondary"
              style={{ flex: 1 }}
              label={C["TK-T4"]}
              accessibilityLabel={C["TKS-A024"]}
              busy={s.answering === "decline"}
              disabled={s.answering === "accept"}
              onPress={s.decline}
            />
            <Button
              testID="timekeep-accept"
              style={{ flex: 2 }}
              label={s.needsConsent ? C["TKS-106"] : C["TK-T3"]}
              busy={s.answering === "accept"}
              disabled={s.answering === "decline"}
              onPress={s.accept}
            />
          </View>
          {s.needsConsent ? (
            <Text testID="timekeep-must-allow" className="font-body" style={[typeStep("small"), { color: p.text2 }]}>
              {C["TKS-107"]}
            </Text>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

/**
 * "Before you film" inside the sheet (frame 1): the shipped consent title,
 * the timekeeper's own text and the privacy link, exactly as the shipped
 * consent sheet words them (`AI_CONSENT_COPY`, App Review 5.1.2(i)). A
 * neutral plate: nothing is pending or wrong.
 */
function ConsentBlock({ onPrivacy, disabled }: { onPrivacy: () => void; disabled: boolean }) {
  const p = usePalette();
  return (
    <View
      testID="timekeep-consent"
      style={{ gap: 10, padding: 12, backgroundColor: p.plate, borderWidth: 1, borderColor: p.strong, borderRadius: FIGHT_RADIUS.button }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Video size={14} color={p.text3} />
        <Text
          accessibilityRole="header"
          className="font-mono-medium uppercase tabular-nums"
          style={[typeStep("caption"), { letterSpacing: TRACKING["caps-l"], color: p.text3 }]}
        >
          {AI_CONSENT_COPY.title}
        </Text>
      </View>
      <Text testID="timekeep-consent-body" className="font-body" style={[typeStep("body"), { color: p.text2 }]}>
        {AI_CONSENT_COPY.timekeeperBody}
      </Text>
      <Pressable testID="timekeep-consent-privacy" accessibilityRole="link" disabled={disabled} onPress={onPrivacy} hitSlop={8} style={{ alignSelf: "flex-start" }}>
        <Text className="font-body underline" style={[typeStep("body"), { color: p.text }]}>
          {AI_CONSENT_COPY.privacyLink}
        </Text>
      </Pressable>
    </View>
  );
}
