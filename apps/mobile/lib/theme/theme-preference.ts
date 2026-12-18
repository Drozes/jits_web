/**
 * The athlete's theme preference (Auto / Light / Dark), one source of truth
 * for the whole app (specs/signup-gk 8.1 and 8.2).
 *
 * - Stored in AsyncStorage under `elo-rated-theme-preference` as `"system"`,
 *   `"light"` or `"dark"` (Auto is stored as `"system"`). Profile > Account
 *   and the Welcome theme switch write the same key.
 * - The default is `"system"`: follow the phone. A stored value is honoured
 *   as is (no migration; owner decision O3).
 * - `restoreThemePreference()` runs at module scope in `app/_layout.tsx`, and
 *   the root layout renders nothing themed until it settles, so the first
 *   themed frame is already in the athlete's theme. The read is bounded by a
 *   400 ms timeout that falls back to `"system"`; if the read lands later,
 *   the saved choice is still applied (unless the athlete picked one since).
 * - The cached value lives at module level and is read with
 *   `useSyncExternalStore`, so every reader agrees on the first render.
 */
import { useSyncExternalStore } from "react";
import { Appearance } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { colorScheme } from "nativewind";

export type ThemePreference = "light" | "dark" | "system";
export type ColorScheme = "light" | "dark";

export const THEME_STORAGE_KEY = "elo-rated-theme-preference";
export const DEFAULT_THEME_PREFERENCE: ThemePreference = "system";
/** The splash budget: the restore never holds the first paint longer. */
export const THEME_RESTORE_TIMEOUT_MS = 400;

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === "light" || value === "dark" || value === "system";
}

let preference: ThemePreference = DEFAULT_THEME_PREFERENCE;
let restored = false;
let userChose = false;
let restorePromise: Promise<ThemePreference> | null = null;
/**
 * The phone's own appearance, best known. Read before any override is
 * applied, then kept current while the preference is `"system"` (with an
 * override in place the OS reports the override, not the phone).
 */
let phoneScheme: ColorScheme = readAppearance();
const listeners = new Set<() => void>();

function readAppearance(): ColorScheme {
  try {
    return Appearance.getColorScheme() === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function emit() {
  for (const l of listeners) l();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** Sets the NativeWind scheme (and the native window override) to `pref`. */
export function applyColorScheme(pref: ThemePreference): void {
  colorScheme.set(pref);
}

function setCached(pref: ThemePreference) {
  if (pref === preference) return;
  preference = pref;
  emit();
}

async function readStored(): Promise<ThemePreference | null> {
  try {
    const value = await AsyncStorage.getItem(THEME_STORAGE_KEY);
    return isThemePreference(value) ? value : null;
  } catch {
    return null;
  }
}

/**
 * Restores the stored preference and applies it. Idempotent: every call
 * returns the first call's promise. Resolves within `timeoutMs` (with
 * `"system"` when the read is slower), and always marks the theme restored.
 */
export function restoreThemePreference(
  timeoutMs: number = THEME_RESTORE_TIMEOUT_MS,
): Promise<ThemePreference> {
  if (restorePromise) return restorePromise;
  restorePromise = new Promise<ThemePreference>((resolve) => {
    let settled = false;
    const settle = (pref: ThemePreference) => {
      settled = true;
      if (!userChose) {
        setCached(pref);
        applyColorScheme(pref);
      }
      restored = true;
      emit();
      resolve(preference);
    };
    const timer = setTimeout(() => {
      if (!settled) settle(DEFAULT_THEME_PREFERENCE);
    }, timeoutMs);
    void readStored().then((stored) => {
      if (!settled) {
        clearTimeout(timer);
        settle(stored ?? DEFAULT_THEME_PREFERENCE);
        return;
      }
      // A slow read that missed the budget: the saved choice still wins,
      // unless the athlete has picked a theme in the meantime.
      if (stored && !userChose && stored !== preference) {
        setCached(stored);
        applyColorScheme(stored);
      }
    });
  });
  return restorePromise;
}

/**
 * Records the athlete's choice: the cached value updates at once (so a
 * selected segment moves on the tap) and the key is written. It does NOT
 * change the scheme; call `applyColorScheme` (or go through
 * `useThemePreference().setPreference`, which runs the dip).
 */
export async function storeThemePreference(pref: ThemePreference): Promise<void> {
  userChose = true;
  setCached(pref);
  try {
    await AsyncStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    // Storage failure: the choice holds for this run, as before.
  }
}

export function getThemePreference(): ThemePreference {
  return preference;
}

/** The current preference (`"system"` until a stored choice is restored). */
export function useStoredThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribe, getThemePreference, getThemePreference);
}

const isRestored = () => restored;

/** True once the stored preference has been applied (or the restore timed out). */
export function useThemeRestored(): boolean {
  return useSyncExternalStore(subscribe, isRestored, isRestored);
}

/** Records the phone's appearance while the app follows it. */
export function notePhoneScheme(scheme: ColorScheme): void {
  phoneScheme = scheme;
}

/**
 * The scheme `pref` will resolve to. For `"system"` this is the phone's
 * last known appearance, which can be stale if the phone changed while an
 * override was on; callers only use it to skip a dip that changes nothing.
 */
export function predictScheme(pref: ThemePreference): ColorScheme {
  return pref === "system" ? phoneScheme : pref;
}

/** Tests only: forget the restore and the cached choice. */
export function __resetThemePreferenceForTests(): void {
  preference = DEFAULT_THEME_PREFERENCE;
  restored = false;
  userChose = false;
  restorePromise = null;
  phoneScheme = readAppearance();
  emit();
}
