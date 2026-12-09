import * as React from "react";
import { Text, View } from "react-native";
import { usePalette } from "@/lib/theme/palette";
import { TABULAR, TRACKING, typeStep } from "@/lib/typography";

/** The tag and what VoiceOver says for it (owner request 2026-12-09). No em dash, no exclamation mark. */
export const ADMIN_TAG = "ADMIN";
export const ADMIN_TAG_A11Y = "Admins only. Athletes don't see this.";

/**
 * "ADMIN" beside AI insight that shows only because the viewer is an admin or founder (`useShowAnalysisLabels`):
 * the AI BREAKDOWN heading, tier and summary, and the key moments' AI labels and technique tags, so an admin knows a
 * normal athlete does not see it. The tag style of the tier badge and FINISH: a 1 pt strong outline, mono caps,
 * secondary ink; never red, never an amber fill. Athletes never see it (the surfaces draw it only with the gate on).
 */
export function AdminTag({ testID }: { testID: string }) {
  const p = usePalette();
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={ADMIN_TAG_A11Y}
      style={{ height: 18, paddingHorizontal: 6, borderRadius: 2, borderWidth: 1, borderColor: p.strong, justifyContent: "center" }}
    >
      <Text className="font-mono-bold" style={[typeStep("micro"), { letterSpacing: TRACKING["caps-l"], color: p.text2 }, TABULAR]}>
        {ADMIN_TAG}
      </Text>
    </View>
  );
}
