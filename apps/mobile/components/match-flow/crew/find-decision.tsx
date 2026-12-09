import * as React from "react";
import { Modal, Text, View } from "react-native";
import { Timer } from "lucide-react-native";
import { Button } from "@/components/ui/elo-system/button";
import { useModalAnimation } from "@/lib/motion";
import { ON_MEDIA, usePalette } from "@/lib/theme/palette";
import { typeStep } from "@/lib/typography";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { FIGHT_RADIUS } from "../fight/fight-tokens";
import { Mono } from "../fight/fight-ui";

export interface FindDecisionProps {
  visible: boolean;
  /** "Keep looking (+5:00)" is once per match (B-12); after it, only Cancel. */
  canExtend: boolean;
  pressing: "extend" | "cancel" | null;
  onExtend: () => void;
  onCancel: () => void;
}

/**
 * The finder's deadline ran out (P-TKS-01 frame 7, D-4): "0:00 TO FIND A
 * TIMEKEEPER", "No timekeeper yet", "Keep looking for 5 more minutes, or
 * cancel. A cancelled match won't count for either of you.", then the one
 * primary "Keep looking (+5:00)" and "Cancel match". Either athlete may
 * choose. Nobody choosing within the server's decision window cancels the
 * match as `no_timekeeper` (PM-TKS-4); the wizard exits with TK-W2. A
 * centred card over the scrim that a backdrop tap does not close.
 */
export function FindDecision({ visible, canExtend, pressing, onExtend, onCancel }: FindDecisionProps) {
  const p = usePalette();
  const animationType = useModalAnimation("fade");
  return (
    <Modal visible={visible} transparent animationType={animationType} onRequestClose={() => undefined} supportedOrientations={["portrait", "landscape"]}>
      <View style={{ flex: 1, justifyContent: "center", paddingHorizontal: 16, backgroundColor: ON_MEDIA.scrim }}>
        <View
          testID="crew-find-decision"
          accessibilityViewIsModal
          style={{ gap: 12, padding: 16, backgroundColor: p.plate, borderWidth: 1, borderColor: p.strong, borderRadius: FIGHT_RADIUS.plate }}
        >
          <View
            style={{
              alignSelf: "flex-start",
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              paddingHorizontal: 8,
              paddingVertical: 4,
              borderWidth: 1,
              borderColor: p.amber,
              borderRadius: FIGHT_RADIUS.tag,
            }}
          >
            <Timer size={12} color={p.amber} />
            <Mono testID="crew-find-decision-chip" bold size="micro" spacing="normal" color={p.amber}>
              {C["TKS-092"]}
            </Mono>
          </View>
          <Text testID="crew-find-decision-title" accessibilityRole="header" accessibilityLabel={C["TKS-A021"]} className="font-heading" style={[typeStep("title-l"), { color: p.text }]}>
            {C["TKS-093"]}
          </Text>
          <Text className="font-body" style={[typeStep("body"), { color: p.text2 }]}>
            {C["TKS-094"]}
          </Text>
          {canExtend ? (
            <Button
              testID="crew-keep-looking"
              label={C["TKS-095"]}
              busy={pressing === "extend"}
              disabled={pressing === "cancel"}
              onPress={onExtend}
            />
          ) : null}
          <Button
            testID="crew-cancel-search"
            variant="secondary"
            label={C["TKS-096"]}
            busy={pressing === "cancel"}
            disabled={pressing === "extend"}
            onPress={onCancel}
          />
        </View>
      </View>
    </Modal>
  );
}
