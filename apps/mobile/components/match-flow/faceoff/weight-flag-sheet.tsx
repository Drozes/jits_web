import * as React from "react";
import { Modal, Text, View } from "react-native";
import { useModalAnimation } from "@/lib/motion";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { Button } from "@/components/ui/elo-system/button";
import { Prose } from "./own-weight-parts";

/**
 * The first flag sheet (P-TKS-04 frame 2; D-6 refined): it can only ask for
 * the one re-weigh. "Ask them to re-weigh" is the one primary and "Never
 * mind" the large secondary; there is no cancel here, so nobody ends a match
 * on a glance. A centered, blocking RN Modal like the consent sheet.
 */
export function WeightFlagSheet({
  visible,
  opponentName,
  opponentWeight,
  busy,
  onAsk,
  onNeverMind,
}: {
  visible: boolean;
  opponentName: string;
  /** The opponent's stated weight, one decimal. */
  opponentWeight: string;
  busy: boolean;
  onAsk: () => void;
  onNeverMind: () => void;
}) {
  const animationType = useModalAnimation("fade");
  return (
    <Modal visible={visible} transparent animationType={animationType} onRequestClose={busy ? () => undefined : onNeverMind}>
      <View className="flex-1 items-center justify-center bg-on-media-scrim px-6">
        <View testID="weight-flag-sheet" accessibilityViewIsModal className="w-full max-w-md gap-4 rounded-lg border border-hairline bg-surface-2 p-5">
          <Text accessibilityRole="header" className="font-heading text-title text-ink">
            {TIMEKEEPER_COPY["TKS-179"]({ athleteB: opponentName })}
          </Text>
          <Prose tone="text">{TIMEKEEPER_COPY["TKS-180"]({ athleteB: opponentName, weightB: opponentWeight })}</Prose>
          <Button testID="weight-flag-ask" label={TIMEKEEPER_COPY["TKS-181"]} busy={busy} onPress={onAsk} />
          <Button testID="weight-flag-never-mind" variant="secondary" label={TIMEKEEPER_COPY["TKS-182"]} disabled={busy} onPress={onNeverMind} />
          <Prose tone="text3">{TIMEKEEPER_COPY["TKS-183"]}</Prose>
        </View>
      </View>
    </Modal>
  );
}
