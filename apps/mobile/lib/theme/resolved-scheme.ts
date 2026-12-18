import * as React from "react";
import { useColorScheme } from "nativewind";
import { ForcedSchemeContext } from "./forced-scheme-context";
import type { ColorScheme } from "./theme-preference";

/**
 * Returns the resolved color scheme. NativeWind's `useColorScheme` may report
 * `undefined` on the very first render (before Appearance has settled); we
 * default to `"light"` in that case so consumers always get a usable map.
 * Re-exported by `use-theme.ts`; lives here so `useKeyboardAppearance` keeps
 * working in tests that mock `use-theme` with a partial factory.
 */
export function useResolvedColorScheme(): ColorScheme {
  const { colorScheme } = useColorScheme();
  // A subtree pinned to one scheme (`ForceDarkTheme`, over full-screen
  // video) wins over the system / user preference.
  const forced = React.useContext(ForcedSchemeContext);
  if (forced) return forced;
  return colorScheme === "dark" ? "dark" : "light";
}

/**
 * `keyboardAppearance` for a TextInput: the iOS keyboard follows the APP
 * theme, not the phone (an athlete who picked Light on a dark phone gets a
 * light keyboard). Android ignores the prop.
 */
export function useKeyboardAppearance(): ColorScheme {
  return useResolvedColorScheme();
}
