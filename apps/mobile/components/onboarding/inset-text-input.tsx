import * as React from "react";
import { TextInput, type TextInputProps } from "react-native";
import { typeSize } from "@/lib/typography";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { useKeyboardAppearance } from "@/lib/theme/resolved-scheme";

/**
 * A borderless text input for the value side of an `InsetFormRow` (the row
 * and the group draw the plate and edges). Inter callout in `ink`, `ink-3`
 * placeholder, keyboard appearance from the app theme, a 44pt tall target.
 * It names itself (`accessibilityLabel` is required, usually the row's label),
 * so it reads correctly whatever the row's `a11y` mode does.
 */
export type InsetTextInputProps = TextInputProps & { accessibilityLabel: string };

export const InsetTextInput = React.forwardRef<TextInput, InsetTextInputProps>(({ style, accessibilityLabel, ...rest }, ref) => {
  const tokens = useThemedTokens();
  const keyboardAppearance = useKeyboardAppearance();
  return (
    <TextInput
      ref={ref}
      accessibilityLabel={accessibilityLabel}
      placeholderTextColor={tokens.textTertiary}
      keyboardAppearance={keyboardAppearance}
      className="min-h-[44px] font-body text-ink"
      style={[typeSize("callout"), style]}
      {...rest}
    />
  );
});
InsetTextInput.displayName = "InsetTextInput";
