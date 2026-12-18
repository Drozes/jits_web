/**
 * Hooks for reading the current color scheme and the matching token map.
 *
 * Most components don't need this — they just use semantic Tailwind classes
 * (`bg-surface`, `text-ink`, etc.) which are wired through CSS
 * variables in `tailwind.config.js` and overridden in dark mode by the root
 * `ThemeProvider` (`lib/theme/theme-provider.tsx`).
 *
 * Use `useThemedTokens()` only when you need to pass a color into an RN API
 * that doesn't support className (e.g. `Switch.trackColor`,
 * `BottomSheet.backgroundStyle`, `TextInput.placeholderTextColor`,
 * `ActivityIndicator.color`).
 */
import * as React from "react";
import { useColorScheme } from "nativewind";
import { useResolvedColorScheme } from "./resolved-scheme";
import { ThemeChangeContext } from "./theme-change-context";
import {
  applyColorScheme,
  getThemePreference,
  storeThemePreference,
  useStoredThemePreference,
  type ColorScheme,
  type ThemePreference,
} from "./theme-preference";
import { darkTokens, lightTokens, type ColorTokens } from "../tokens";

export type { ColorScheme, ThemePreference } from "./theme-preference";
export { useResolvedColorScheme, useKeyboardAppearance } from "./resolved-scheme";

/** Returns the runtime token map matching the current color scheme. */
export function useThemedTokens(): ColorTokens {
  return useResolvedColorScheme() === "dark" ? darkTokens : lightTokens;
}

/**
 * The athlete's theme preference (Auto / Light / Dark) and the one way to
 * change it. `preference` is the stored choice (`"system"` for Auto, the
 * default); `resolved` is the scheme on screen. `setPreference` saves the
 * choice and changes the theme through the root dip (`ThemeChangeContext`,
 * mounted by `ThemeProvider`); a tap on the current choice does nothing.
 * It resolves `true` once a real change is saved and `false` for a no-op (the
 * same value again, a quick repeat tap included), so callers track only real
 * changes.
 */
export function useThemePreference() {
  const { colorScheme } = useColorScheme();
  const resolved: ColorScheme = colorScheme === "dark" ? "dark" : "light";
  const preference = useStoredThemePreference();
  const change = React.useContext(ThemeChangeContext);

  const setPreference = React.useCallback(
    async (pref: ThemePreference): Promise<boolean> => {
      if (pref === getThemePreference()) return false;
      if (change) {
        await change(pref);
        return true;
      }
      await storeThemePreference(pref);
      applyColorScheme(pref);
      return true;
    },
    [change],
  );

  return { resolved, preference, setPreference };
}
