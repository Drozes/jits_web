import * as React from "react";
import { Text, TextInput, View, type TextInputProps } from "react-native";
import { StatePressable } from "@/components/ui/state-pressable";
import { Label } from "@/components/ui/elo-system/label";
import { cn } from "@/lib/cn";
import { useKeyboardAppearance } from "@/lib/theme/resolved-scheme";
import { useThemedTokens } from "@/lib/theme/use-theme";

export interface EmailFieldProps extends Omit<TextInputProps, "secureTextEntry" | "style" | "className"> {
  label: string;
  /** A password field: masked, with a "Show" / "Hide" text toggle. */
  password?: boolean;
  /** Small `ink-3` line under the field; turns `negative` while `invalid`. */
  hint?: string;
  /** Error line under the field (replaces the hint) and a `negative` edge. */
  error?: string | null;
  /** A `negative` edge with no error line of its own (the hint carries it). */
  invalid?: boolean;
  testID: string;
}

/**
 * One labelled field on the Email screen (PM14, Row C `P-SU-C-02` copy, the
 * kit field of board GK-L-10): a mono micro caps label, a 44pt plate with a
 * `hairline-strong` edge (`ink-2` focused, `negative` on error), and for the
 * password the "Show" ghost toggle kept from G instead of the eye icon.
 */
export const EmailField = React.forwardRef<TextInput, EmailFieldProps>(function EmailField(
  { label, password, hint, error, invalid, testID, ...input },
  ref,
) {
  const tokens = useThemedTokens();
  const keyboardAppearance = useKeyboardAppearance();
  const [focused, setFocused] = React.useState(false);
  const [shown, setShown] = React.useState(false);
  const bad = Boolean(error) || Boolean(invalid);
  const below = error || hint;
  return (
    <View>
      <Label weight="bold" className="mb-[7px] mt-[24px]">
        {label}
      </Label>
      <View
        className={cn(
          "h-[44px] flex-row items-center rounded-xs border bg-surface-3 pl-[14px]",
          bad ? "border-negative" : focused ? "border-ink-2" : "border-hairline-strong",
        )}
      >
        <TextInput
          ref={ref}
          testID={testID}
          accessibilityLabel={label}
          accessibilityHint={below ?? undefined}
          placeholderTextColor={tokens.textTertiary}
          keyboardAppearance={keyboardAppearance}
          secureTextEntry={password ? !shown : undefined}
          {...input}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            input.onBlur?.(e);
          }}
          className="h-full flex-1 font-body text-callout text-ink"
        />
        {password ? (
          <StatePressable
            dim
            testID={`${testID}-show`}
            accessibilityRole="button"
            accessibilityLabel={shown ? "Hide password" : "Show password"}
            onPress={() => setShown((s) => !s)}
            className="h-[44px] items-center justify-center px-[14px]"
          >
            <Text className="font-heading text-body uppercase tracking-caps text-ink">{shown ? "Hide" : "Show"}</Text>
          </StatePressable>
        ) : null}
      </View>
      {below ? (
        <Text
          testID={`${testID}-note`}
          className={cn("mt-[7px] font-body text-small", bad ? "text-negative" : "text-ink-3")}
        >
          {below}
        </Text>
      ) : null}
    </View>
  );
});
