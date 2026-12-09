import * as React from "react";
import { View } from "react-native";
import { usePalette } from "@/lib/theme/palette";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { gapStrip, traceTag, type FlagLink } from "@/lib/match-flow/own-weight-rules";
import type { OwnWeightFaceoff } from "@/lib/match-flow/use-own-weight-faceoff";
import { Mono } from "../fight/fight-ui";
import { formatLbs } from "./vs-plate";
import { Card, Prose, Tag, TextLink } from "./own-weight-parts";
import { WeightFlagSheet } from "./weight-flag-sheet";

/**
 * The opponent's stated weight, as information only (W2; P-TKS-03 frames 1
 * to 5, P-TKS-04 frames 1 and 5): "THEIR STATED WEIGHT", "{OPP} · {w} LBS",
 * the neutral trace tag (more than 5.0 lbs under profile), the amber UPDATED
 * tag and line after the opponent's edit (D-12), the amber RE-WEIGHED tag on
 * the flagger's card after the answer, the flag link, and the gap strip with
 * TK-WG1 only when the division gap is above 0.
 *
 * The flag link sits here, at the top by the opponent's weight, in a card
 * that holds no button, so it is never within 24 px of one (F03.1-e); it
 * stays until Start. The first sheet opens from it (P-TKS-04 frame 2).
 */
export const FLAG_LINK_TEST_ID = "own-weight-flag-link";

export function OwnWeightOpponentCard({ ow, opponentName }: { ow: OwnWeightFaceoff; opponentName: string }) {
  const p = usePalette();
  const [asking, setAsking] = React.useState(false);
  const gap = gapStrip(ow.myWeight, ow.opponentWeight);
  const trace = traceTag(ow.state?.underProfileLbs);
  const weight = ow.opponentWeight != null ? formatLbs(ow.opponentWeight) : "--";
  const reweighed = ow.panel === "decide" && ow.state?.flag.answer === "reweighed";
  return (
    <Card testID="own-weight-opponent-card" gap={8}>
      {/* Not one grouped element: a group's label would replace the name and weight for VoiceOver (REVIEW-B-r1 m-10). */}
      <View testID="own-weight-opponent-row" style={{ flexDirection: "row", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        <Mono color={p.text3}>{TIMEKEEPER_COPY["TKS-134"]}</Mono>
        <Mono testID="own-weight-opponent-weight" bold color={p.text} spacing="caps-l">
          {TIMEKEEPER_COPY["TKS-135"]({ athleteB: opponentName, weightB: weight })}
        </Mono>
      </View>
      {trace ? <Tag testID="own-weight-trace" text={trace} /> : null}
      {ow.updated ? (
        // One accessible element labelled with the line (idb lists no Text's testID, and the harness reads this block).
        <View
          testID="own-weight-updated"
          accessible
          accessibilityLabel={TIMEKEEPER_COPY["TKS-160"]({ athleteB: opponentName, lbs: weight })}
          style={{ gap: 6 }}
        >
          <Prose tone="text">{TIMEKEEPER_COPY["TKS-160"]({ athleteB: opponentName, lbs: weight })}</Prose>
          <Tag amber text={TIMEKEEPER_COPY["TKS-161"]} />
        </View>
      ) : null}
      {reweighed ? (
        // P-TKS-04 frame 5: RE-WEIGHED left and "YOUR FLAG IS USED" right on one row (VISUAL-CONFORMANCE m-6).
        <View testID="own-weight-reweighed-row" style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <Tag testID="own-weight-reweighed" amber text={TIMEKEEPER_COPY["TKS-196"]} />
          <FlagLinkRow link={ow.link} onAsk={() => setAsking(true)} />
        </View>
      ) : (
        <FlagLinkRow link={ow.link} onAsk={() => setAsking(true)} />
      )}
      {gap ? (
        <View testID="own-weight-gap" style={{ gap: 6 }}>
          <Mono testID="own-weight-gap-strip">{gap.text}</Mono>
          {gap.note ? <Prose testID="own-weight-gap-note">{TIMEKEEPER_COPY["TK-WG1"]}</Prose> : null}
        </View>
      ) : null}
      <WeightFlagSheet
        visible={asking}
        opponentName={opponentName}
        opponentWeight={weight}
        busy={ow.busy === "flag"}
        onAsk={async () => {
          const ok = await ow.flag();
          if (ok) setAsking(false);
        }}
        onNeverMind={() => setAsking(false)}
      />
    </Card>
  );
}

/** The flag link in its four states (F03.1-e, P-TKS-04 frame 5, PM-TKS-10 item 2). */
function FlagLinkRow({ link, onAsk }: { link: FlagLink; onAsk: () => void }) {
  const p = usePalette();
  if (link === "hidden") return null;
  if (link === "used") {
    return (
      <View testID={FLAG_LINK_TEST_ID} style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-end" }}>
        <Mono testID="own-weight-flag-used" bold color={p.text3}>
          {TIMEKEEPER_COPY["TKS-197"]}
        </Mono>
      </View>
    );
  }
  const busy = link === "busy";
  return (
    <View style={{ alignItems: "flex-end" }}>
      <TextLink
        testID={FLAG_LINK_TEST_ID}
        label={TIMEKEEPER_COPY["TKS-136"]}
        accessibilityLabel={TIMEKEEPER_COPY["TKS-A036"]}
        disabled={busy}
        onPress={onAsk}
        align="flex-end"
      />
      {busy ? <Prose testID="own-weight-flag-busy" tone="text3">{TIMEKEEPER_COPY["TKS-N06"]}</Prose> : null}
    </View>
  );
}
