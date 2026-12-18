import * as React from "react";
import { Text, TextInput, View, type TextInputProps } from "react-native";
import { StatePressable } from "@/components/ui/state-pressable";
import { GroupErrorLine } from "@/components/ui/elo-system/group-error-line";
import { Label } from "@/components/ui/elo-system/label";
import { cn } from "@/lib/cn";
import { typeSize } from "@/lib/typography";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { useKeyboardAppearance } from "@/lib/theme/resolved-scheme";

export interface PasswordFieldProps
  extends Pick<TextInputProps, "value" | "onChangeText" | "onSubmitEditing" | "autoFocus" | "autoComplete" | "textContentType"> {
  /** The mono caps label above the field ("New password"). */
  label: string;
  /** The quiet rule under the field ("At least 8 characters"). */
  hint: string;
  /** Replaces the hint with a `negative` error line and edge while set. */
  error?: string | null;
  testID?: string;
}

/**
 * Password field of board G-10 / GK-10 (reset password): mono caps label,
 * a 44pt `plate` field with a `hairline-strong` 2pt-radius edge (focus
 * `ink-2`, error `negative`), a "Show" / "Hide" text toggle inside it, and
 * the rule under it. The toggle is a 44pt button with its own label, so the
 * field and the toggle are separate stops for VoiceOver and TalkBack.
 */
export function PasswordField({ label, hint, error, testID = "password-field", ...input }: PasswordFieldProps) {
  const tokens = useThemedTokens();
  const keyboardAppearance = useKeyboardAppearance();
  const [hidden, setHidden] = React.useState(true);
  const [focused, setFocused] = React.useState(false);
  const edge = error ? "border-negative" : focused ? "border-ink-2" : "border-hairline-strong";
  return (
    <View testID={testID}>
      <Label weight="bold" importantForAccessibility="no" accessibilityElementsHidden className="mb-2">
        {label}
      </Label>
      <View className={cn("h-[44px] flex-row items-center rounded-xs border bg-surface-3 pl-4", edge)}>
        <TextInput
          testID={`${testID}-input`}
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          secureTextEntry={hidden}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardAppearance={keyboardAppearance}
          placeholderTextColor={tokens.textTertiary}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className="h-full flex-1 font-body text-ink"
          style={typeSize("callout")}
          {...input}
        />
        <StatePressable
          dim
          testID={`${testID}-toggle`}
          onPress={() => setHidden((h) => !h)}
          accessibilityRole="button"
          accessibilityLabel={hidden ? "Show password" : "Hide password"}
          className="h-[44px] justify-center px-4"
        >
          <Text className="font-heading text-body uppercase tracking-caps text-ink">{hidden ? "Show" : "Hide"}</Text>
        </StatePressable>
      </View>
      {/* Always mounted, only its message swaps: Android's live region then announces it. */}
      <GroupErrorLine testID={`${testID}-error`} message={error} className="mt-2" />
      {error ? null : (
        <Text testID={`${testID}-hint`} className="mt-2 font-body text-small text-ink-3">
          {hint}
        </Text>
      )}
    </View>
  );
}
