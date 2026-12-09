import * as React from "react";
import { Text, View } from "react-native";
import { Button } from "@/components/ui/elo-system/button";
import { usePalette } from "@/lib/theme/palette";
import { typeStep } from "@/lib/typography";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { Mono } from "../fight/fight-ui";

/**
 * Nobody here (P-TKS-01 frame 6): "Nobody here? When the clock runs out you
 * can keep looking for 5 more minutes." and "Leave match", the step's own
 * Leave (cancel for both, the shipped alert).
 */
export function NobodyFooter({ cancelling, onLeave }: { cancelling: boolean; onLeave: () => void }) {
  const p = usePalette();
  return (
    <View testID="crew-nobody" style={{ gap: 12 }}>
      <Text className="font-body" style={[typeStep("body"), { color: p.text2 }]}>
        {C["TKS-090"]}
      </Text>
      <Button testID="crew-leave-match" variant="secondary" label={C["TKS-091"]} busy={cancelling} onPress={onLeave} />
    </View>
  );
}

/**
 * The picks line and the finder's one primary (P-TKS-01 frames 2 and 3b):
 * "{n} OF YOUR 2 PICKS · {OPP} CAN ADD {k}" over "Ask {Name} + {n}" or
 * "Add {Name}". Both appear with the first pick, at the bottom, so nothing
 * shifts above the button.
 */
export function PicksFooter({ line, label, busy, disabled, onPress }: { line: string; label: string; busy: boolean; disabled: boolean; onPress: () => void }) {
  const p = usePalette();
  return (
    <View style={{ gap: 10 }}>
      <View style={{ alignItems: "center" }}>
        <Mono testID="crew-picks-line" size="micro" color={p.text3}>
          {line}
        </Mono>
      </View>
      <Button testID="crew-ask" label={label} busy={busy} disabled={disabled} onPress={onPress} />
    </View>
  );
}
