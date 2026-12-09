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
import { defaultHelperBase, type Helper } from "./spike-files";
import { Mono, Section } from "./spike-ui";

function Field({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const t = useThemedTokens();
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      autoCapitalize="none"
      autoCorrect={false}
      style={{ marginTop: 6, marginBottom: 10, borderWidth: 1, borderColor: t.borderHairlineStrong, borderRadius: 3, padding: 8, color: t.textPrimary }}
    />
  );
}

export function NativeSpikesScreen() {
  const t = useThemedTokens();
  const [base, setBase] = React.useState(defaultHelperBase);
  const [token, setToken] = React.useState("");
  const helper: Helper = { base, token };
  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.bgPrimary }} contentContainerStyle={{ padding: 16, paddingBottom: 80 }}>
      <Section title="Native spikes (dev build only)">
        <Mono>Mac helper (tools/native-spikes/spike-server.mjs)</Mono>
        <Field value={base} onChange={setBase} />
        <Mono>Token the helper printed when it started</Mono>
        <Field value={token} onChange={setToken} />
      </Section>
      <AudioCueSpike helper={helper} />
      <BgUploadSpike helper={helper} />
    </ScrollView>
  );
}
