import * as React from "react";
import { Text, TextInput, View } from "react-native";
import { isValidInstagramHandle, normalizeInstagramHandle } from "@jits/shared/utils";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { Button } from "@/components/ui/elo-system/button";

/** True for input the server will accept as a handle (non-blank, 30 characters of a-z 0-9 . _, no stray dots). */
export function isSavableHandle(raw: string): boolean {
  const normalized = normalizeInstagramHandle(raw);
  return normalized !== null && isValidInstagramHandle(normalized);
}

/**
 * The one-time Instagram sheet (P-TKS-08 frame 3): shown before the share
 * sheet, once per athlete per device, only while the handle is empty.
 * "Save and share" is the one primary (disabled until the field holds a valid
 * handle, busy while the save is in flight); "Share without it" skips. The
 * wording promises no tag (C7): the handle is shown under the athlete's reels
 * and put in the caption, nothing more.
 */
export function IgHandleSheetBody({ busy, onSave, onSkip }: { busy: boolean; onSave: (raw: string) => void; onSkip: () => void }) {
  const [text, setText] = React.useState("");
  const t = useThemedTokens();
  const valid = isSavableHandle(text);
  return (
    <View testID="ig-handle-sheet" className="gap-4">
      <Text accessibilityRole="header" className="font-heading text-subhead text-ink">
        {TIMEKEEPER_COPY["TKS-347"]}
      </Text>
      <Text className="font-body text-body text-ink-2">{TIMEKEEPER_COPY["TKS-348"]}</Text>
      <View className="gap-2">
        <Text className="font-mono-bold text-micro text-ink-3 uppercase tracking-caps-xl tabular-nums">
          {TIMEKEEPER_COPY["TKS-349"]}
        </Text>
        <TextInput
          testID="ig-handle-input"
          accessibilityLabel={TIMEKEEPER_COPY["TKS-A080"]}
          value={text}
          onChangeText={setText}
          editable={!busy}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          keyboardType="default"
          maxLength={40}
          placeholder="@"
          placeholderTextColor={t.textTertiary}
          returnKeyType="done"
          onSubmitEditing={() => {
            if (valid && !busy) onSave(text);
          }}
          className="font-body text-body text-ink bg-surface-3 border border-hairline-strong rounded-md px-3"
          style={{ height: 48 }}
        />
      </View>
      <View className="gap-2">
        <Button
          testID="ig-handle-save"
          label={TIMEKEEPER_COPY["TKS-350"]}
          variant="primary"
          height={48}
          disabled={!valid}
          busy={busy}
          onPress={() => onSave(text)}
        />
        <Button testID="ig-handle-skip" label={TIMEKEEPER_COPY["TKS-351"]} variant="secondary" height={48} disabled={busy} onPress={onSkip} />
      </View>
    </View>
  );
}
