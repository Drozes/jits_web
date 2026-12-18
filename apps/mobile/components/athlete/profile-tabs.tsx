import * as React from "react";
import { Text, View } from "react-native";
import { Chip } from "@/components/ui/elo-system/chip";

export type AthleteProfileTab = "highlights" | "h2h";

interface ProfileTabsProps {
  tab: AthleteProfileTab;
  onChange: (tab: AthleteProfileTab) => void;
  /** The wall's reel count, shown in the Highlights chip (null hides it). */
  count: number | null;
}

/**
 * `Highlights | Head to head` on another athlete's profile (PFA M-1, board
 * SHIP-PH-1): the kit Chip pair, selected = plate-bright, never red.
 */
export function ProfileTabs({ tab, onChange, count }: ProfileTabsProps) {
  return (
    <View accessibilityRole="tablist" className="flex-row gap-2" testID="athlete-tabs">
      <Chip
        accessibilityRole="tab"
        accessibilityState={{ selected: tab === "highlights" }}
        active={tab === "highlights"}
        onPress={() => onChange("highlights")}
        testID="athlete-tab-highlights"
      >
        Highlights
        {count !== null ? <Text className="font-mono tabular-nums">{` ${count}`}</Text> : null}
      </Chip>
      <Chip
        accessibilityRole="tab"
        accessibilityState={{ selected: tab === "h2h" }}
        active={tab === "h2h"}
        onPress={() => onChange("h2h")}
        testID="athlete-tab-h2h"
      >
        Head to head
      </Chip>
    </View>
  );
}
