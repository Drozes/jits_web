/**
 * Root theme provider. Wraps the app in a View whose `style` sets every CSS
 * variable used by Tailwind's semantic tokens. Light values are the defaults
 * declared in `tailwind.config.js` (`addBase` plugin); when the system color
 * scheme reports `dark`, this component applies a `vars()` override that
 * propagates the dark token values to all descendants.
 *
 * Components do NOT need to add `dark:` modifiers to every className — they
 * simply use `bg-surface`, `text-ink`, `bg-surface-3`, `text-ink-3`,
 * etc. and the values flip automatically when the system theme changes.
 */
import * as React from "react";
import { View } from "react-native";
import { vars } from "nativewind";
import { useResolvedColorScheme } from "./use-theme";
import { restoreThemePreference } from "./theme-preference";
import { ThemeDip } from "./theme-dip";
import { darkTokens, lightTokens } from "../tokens";

export function buildVars(t: typeof lightTokens) {
  return vars({
    // ELO design system tokens
    "--bg-primary": t.bgPrimary,
    "--bg-secondary": t.bgSecondary,
    "--bg-elevated": t.bgElevated,
    "--bg-elevated-hover": t.bgElevatedHover,
    "--text-primary": t.textPrimary,
    "--text-secondary": t.textSecondary,
    "--text-tertiary": t.textTertiary,
    "--text-on-accent": t.textOnAccent,
    "--accent-cta": t.accentCta,
    "--accent-cta-text": t.accentCtaText,
    "--accent-cta-hover": t.accentCtaHover,
    "--state-positive": t.statePositive,
    "--state-negative": t.stateNegative,
    "--state-neutral": t.stateNeutral,
    "--border-hairline": t.borderHairline,
    "--border-hairline-faint": t.borderHairlineFaint,
    "--border-hairline-strong": t.borderHairlineStrong,
    "--attention": t.attention,
    "--attention-rule": t.attentionRule,
    "--heat-orange": t.heatOrange,
    "--heat-red": t.heatRed,
    "--unseen-ring": t.unseenRing,
  });
}

const lightVarsStyle = buildVars(lightTokens);
/**
 * The dark token set as a vars() style. Exported for `ForceDarkTheme`
 * (lib/theme/force-dark-theme.tsx), which pins full-screen video dark
 * (Film Room, the highlight viewer).
 */
export const darkVarsStyle = buildVars(darkTokens);

export interface ThemeProviderProps {
  children: React.ReactNode;
}

export function ThemeProvider({ children }: ThemeProviderProps) {
  const scheme = useResolvedColorScheme();

  React.useEffect(() => {
    // Re-sync only: the root layout restores the stored preference before
    // the first themed paint (`restoreThemePreference()` at module scope in
    // app/_layout.tsx), and the restore is idempotent, so this resolves to
    // the same promise. It still restores a tree mounted without that gate.
    // Deferred a frame so no scheme update lands while the navigation tree
    // is mounting.
    const id = requestAnimationFrame(() => {
      void restoreThemePreference();
    });
    return () => cancelAnimationFrame(id);
  }, []);

  // Always apply a vars() style so React updates the existing View in-place
  // rather than remounting children (which would tear down the navigation
  // container and crash Expo Router).
  const themeVars = scheme === "dark" ? darkVarsStyle : lightVarsStyle;
  return (
    <View style={[{ flex: 1 }, themeVars]}>
      <ThemeDip>{children}</ThemeDip>
    </View>
  );
}
