/**
 * DEV-ONLY (native spikes, slice N; `tks-handoff/NATIVE-SPIKES.md`). The
 * screen behind `elorated://settings/native-spikes` in a Debug build. Never in
 * a release bundle: the route requires this module under `__DEV__` only.
 */
import * as React from "react";
import { ScrollView, TextInput } from "react-native";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { AudioCueSpike } from "./audio-cue-spike";
import { BgUploadSpike } from "./bg-upload-spike";
import { defaultHelperBase } from "./spike-files";
import { Mono, Section } from "./spike-ui";

export function NativeSpikesScreen() {
  const t = useThemedTokens();
  const [helperBase, setHelperBase] = React.useState(defaultHelperBase);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.bgPrimary }} contentContainerStyle={{ padding: 16, paddingBottom: 80 }}>
      <Section title="Native spikes (dev build only)">
        <Mono>Mac helper (tools/native-spikes/spike-server.mjs)</Mono>
        <TextInput
          value={helperBase}
          onChangeText={setHelperBase}
          autoCapitalize="none"
          autoCorrect={false}
          style={{ marginTop: 6, borderWidth: 1, borderColor: t.borderHairlineStrong, borderRadius: 3, padding: 8, color: t.textPrimary }}
        />
      </Section>
      <AudioCueSpike helperBase={helperBase} />
      <BgUploadSpike helperBase={helperBase} />
    </ScrollView>
  );
}
