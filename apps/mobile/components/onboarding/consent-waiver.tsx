import * as React from "react";
import { Text, View } from "react-native";
import { CONSENT_COPY } from "@/components/onboarding/consent-copy";

/** An underlined ink link inside a sentence (Inter 500). */
export function InlineLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Text accessibilityRole="link" onPress={onPress} className="font-body-medium text-ink underline">
      {label}
    </Text>
  );
}

/** "Injury waiver" label and the `plate` holding the waiver line, ending in a "Section 5" link. */
export function WaiverPlate({ onOpenSection }: { onOpenSection: () => void }) {
  return (
    <View>
      <Text className="mb-2 mt-7 font-mono-bold tabular-nums text-micro uppercase tracking-caps-l text-ink-3">
        {CONSENT_COPY.waiverLabel}
      </Text>
      <View className="rounded-md border border-hairline bg-surface-3 p-4">
        <Text testID="consent-waiver-line" className="font-body text-subhead text-ink">
          {CONSENT_COPY.waiver}
          <InlineLink label="Section 5" onPress={onOpenSection} />.
        </Text>
      </View>
    </View>
  );
}

/** The line the pinned bar shows above "Agree and continue". */
export function ConsentVersionLine() {
  return <Text className="text-center font-body text-small text-ink-3">{CONSENT_COPY.version}</Text>;
}
