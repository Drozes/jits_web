import * as React from "react";
import { View } from "react-native";
import { Lock } from "lucide-react-native";
import { usePalette } from "@/lib/theme/palette";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { Mono } from "../fight/fight-ui";

/**
 * The timekeeper's locked record line (TKS-208, TKS-150): the timekeeper always records; recording starts with the
 * match. Drawn in the column beside the ready preview, where P-TKS-05 frames 1 to 3 and 6 put it (VISUAL-CONFORMANCE
 * m-2), by the camera slot's notes (`match-recorder-surface.tsx`, `recordLock`).
 */
export function LockedRecordLine() {
  const p = usePalette();
  return (
    <View
      testID="faceoff-record-locked"
      accessible
      accessibilityLabel={`${TIMEKEEPER_COPY["TKS-208"]}. ${TIMEKEEPER_COPY["TKS-150"]}`}
      style={{ gap: 4 }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Lock size={12} color={p.text2} />
        <Mono bold color={p.text2}>
          {TIMEKEEPER_COPY["TKS-208"].toUpperCase()}
        </Mono>
      </View>
      <Mono spacing="caps" color={p.text3}>
        {TIMEKEEPER_COPY["TKS-150"]}
      </Mono>
    </View>
  );
}
