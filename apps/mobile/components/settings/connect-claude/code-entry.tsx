/**
 * The code field of Connect Claude. The code is typed by hand: no paste
 * button, the paste menu is hidden, no autofill or suggestions, and nothing
 * fills it from a link or a notification. With a blocker, the field and the
 * button give way to the blocker's sentence.
 */
import * as React from "react";
import { Text, TextInput, View, useWindowDimensions } from "react-native";
import type { StaffLinkBlocker } from "@jits/shared/api";
import { Plate, GroupErrorLine } from "@/components/ui/elo-system";
import { Button } from "@/components/ui/elo-system/button";
import { Reveal } from "@/components/settings/connect-claude/reveal";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { useKeyboardAppearance } from "@/lib/theme/resolved-scheme";
import { typeSize } from "@/lib/typography";
import { cn } from "@/lib/cn";
import { CONNECT_CLAUDE_COPY as COPY, blockerMessage } from "@/lib/staff/connect-claude-copy";

export interface CodeEntryProps {
  code: string;
  onChangeCode: (typed: string) => void;
  canSubmit: boolean;
  onSubmit: () => void;
  busy: boolean;
  blocker: StaffLinkBlocker | null;
  error: string | null;
}

/** "XXXX-XXXX" in JetBrains Mono (0.6em a glyph) with `tracking-code` (4px). */
const CODE_GLYPHS = 9;
const CODE_ADVANCE = 0.6;
const CODE_TRACKING = 4;
/** The field's `px-4` and border, and a few points to spare. */
const FIELD_CHROME = 34;
/** The page's and the plate's padding, until the field has been measured. */
const AROUND_FIELD = 60;

/** The code's size: the athlete's text size, up to what keeps all of it in the field. */
export function codeFontSize(fieldWidth: number, fontScale: number): number {
  const wanted = typeSize("headline-xl").fontSize * fontScale;
  const fits = (fieldWidth - FIELD_CHROME - CODE_GLYPHS * CODE_TRACKING) / (CODE_GLYPHS * CODE_ADVANCE);
  return Math.floor(Math.min(wanted, fits));
}

export function CodeEntry({ code, onChangeCode, canSubmit, onSubmit, busy, blocker, error }: CodeEntryProps) {
  const tokens = useThemedTokens();
  const keyboardAppearance = useKeyboardAppearance();
  const [focused, setFocused] = React.useState(false);
  const { width, fontScale } = useWindowDimensions();
  const [fieldWidth, setFieldWidth] = React.useState<number | null>(null);

  if (blocker) {
    // A refused lookup usually turns into the blocker itself; say it once.
    const also = error === blockerMessage(blocker) ? null : error;
    return (
      <Reveal message={blockerMessage(blocker)} passive>
        <Plate testID="connect-claude-blocker">
          <Text className="font-body text-body leading-relaxed text-ink">{blockerMessage(blocker)}</Text>
          <Reveal message={also}>
            <GroupErrorLine message={also} />
          </Reveal>
        </Plate>
      </Reveal>
    );
  }

  return (
    <View className="gap-4">
      <Plate className="gap-3">
        <Text className="font-mono tabular-nums text-micro text-ink-3 uppercase tracking-caps-l">
          {COPY.codeLabel}
        </Text>
        <TextInput
          testID="connect-claude-code"
          accessibilityLabel={COPY.codeLabel}
          value={code}
          onChangeText={onChangeCode}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={onSubmit}
          placeholder="XXXX-XXXX"
          placeholderTextColor={tokens.textTertiary}
          autoCapitalize="characters"
          autoCorrect={false}
          spellCheck={false}
          autoComplete="off"
          textContentType="none"
          importantForAutofill="no"
          contextMenuHidden
          editable={!busy}
          returnKeyType="go"
          keyboardAppearance={keyboardAppearance}
          className={cn(
            "rounded-sm border bg-surface-3 px-4 py-4 text-center font-mono tabular-nums tracking-code text-ink",
            focused ? "border-ink-2" : "border-hairline-strong",
          )}
          // Sized here: left to the system, large text shows only the last characters.
          allowFontScaling={false}
          onLayout={(e) => setFieldWidth(e.nativeEvent.layout.width)}
          style={{ fontSize: codeFontSize(fieldWidth ?? width - AROUND_FIELD, fontScale) }}
        />
        <Reveal message={error}>
          <GroupErrorLine testID="connect-claude-error" message={error} />
        </Reveal>
        <Text className="font-body text-body leading-relaxed text-ink-2">{COPY.codeWarning}</Text>
      </Plate>
      <Button
        testID="connect-claude-continue"
        label={COPY.continue}
        onPress={onSubmit}
        disabled={!canSubmit && !busy}
        busy={busy}
        className="w-full"
      />
    </View>
  );
}
