import * as React from "react";
import { Text, View } from "react-native";
import { UNLISTED_GYMS_COPY as C } from "@/lib/admin/unlisted-gyms-copy";

/**
 * AQ-5 `Likely match: {name}` in amber (spec 5.5: "in amber when present"):
 * the attention token, an outlined strip with a square dot, as board P-GS-E3.
 */
export function LikelyMatchLine({ name, testID }: { name: string; testID?: string }) {
  return (
    <View testID={testID} className="flex-row items-center gap-2 rounded-xs border border-attention px-2.5 py-1.5">
      <View className="h-1.5 w-1.5 bg-attention" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
      <Text className="flex-1 font-mono tabular-nums text-micro uppercase tracking-caps-l text-attention">{C.likelyMatch(name)}</Text>
    </View>
  );
}
