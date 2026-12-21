import * as React from "react";
import type { ThemePreference } from "./theme-preference";

/**
 * Supplied by `ThemeProvider`: changes the theme with the dip (spec 8.4).
 * `useThemePreference().setPreference` goes through it when it is mounted
 * and falls back to an instant change when it is not (isolated tests).
 */
export const ThemeChangeContext = React.createContext<((pref: ThemePreference) => Promise<void>) | null>(null);
