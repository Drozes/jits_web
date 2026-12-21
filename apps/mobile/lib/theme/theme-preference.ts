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
 *   themed frame is already in the athlete's theme. It settles once
 *   NativeWind itself reports the restored scheme: on a device NativeWind
 *   only moves on the native appearance event, a frame or more after
 *   `colorScheme.set`, so applying the scheme is not enough to open the gate.
 *   The whole restore (read plus that wait) is bounded by a 400 ms budget;
 *   a read slower than that falls back to `"system"`, and if it lands later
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
 * applied, re-read whenever no override is in place, and kept current while
 * the preference is `"system"`. With an override in place (Light or Dark
 * applied) iOS and Android report the override, not the phone, so this is
 * only the last known value then (see `canPredictScheme`).
 */
let phoneScheme: ColorScheme = readAppearance();
/** The preference last handed to NativeWind (`null` before the restore). */
let applied: ThemePreference | null = null;
/**
 * True from the moment a Light or Dark override is lifted (Auto applied)
 * until the phone's appearance is noted again (`notePhoneScheme`). On a
 * device `Appearance.setColorScheme` is async (iOS main queue, Android
 * `runOnUiThread`) and `getColorScheme` keeps reporting the old override
 * until the appearance event, so the OS cannot be read meanwhile.
 *
 * No appearance event fires when the phone already shows the lifted
 * override (Dark lifted on a dark phone): nothing re-renders, the dip's swap
 * timeout lifts the veil, and `lifting` stays true until the phone next
 * changes appearance under Auto (that render calls `notePhoneScheme`).
 * Harmless: meanwhile Auto is already applied, and the only reader that
 * cares (`canPredictScheme`) makes a later Auto-from-override change dip,
 * which it always does anyway.
 */
let lifting = false;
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
  if (pref === "system") lifting = lifting || applied === "light" || applied === "dark";
  else lifting = false;
  applied = pref;
  colorScheme.set(pref);
}

/**
 * Calls `done` once NativeWind's own scheme is `target`, or at `deadline`
 * (a `Date.now()` time), whichever comes first. On a device NativeWind
 * (react-native-css-interop) only updates its scheme on the native
 * appearance event, a frame or more after `colorScheme.set`; in tests the
 * set is immediate, so this calls `done` at once.
 */
function whenNativeWindSchemeIs(target: ColorScheme, deadline: number, done: () => void): void {
  let finished = false;
  let frame: number | null = null;
  let cap: ReturnType<typeof setTimeout> | null = null;
  const finish = () => {
    if (finished) return;
    finished = true;
    if (cap !== null) clearTimeout(cap);
    if (frame !== null) cancelAnimationFrame(frame);
    done();
  };
  const check = () => {
    frame = null;
    if (colorScheme.get() === target) finish();
    else if (!finished) frame = requestAnimationFrame(check);
  };
  check();
  if (!finished) cap = setTimeout(finish, Math.max(0, deadline - Date.now()));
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
 * returns the first call's promise. Marks the theme restored (and resolves)
 * once NativeWind reports the restored scheme, or when the `timeoutMs`
 * budget runs out, whichever comes first; a read slower than the budget
 * restores `"system"`. It always settles: a failed read counts as nothing
 * stored.
 */
export function restoreThemePreference(
  timeoutMs: number = THEME_RESTORE_TIMEOUT_MS,
): Promise<ThemePreference> {
  if (restorePromise) return restorePromise;
  const deadline = Date.now() + timeoutMs;
  restorePromise = new Promise<ThemePreference>((resolve) => {
    let settled = false;
    const settle = (pref: ThemePreference) => {
      settled = true;
      if (!userChose) {
        setCached(pref);
        applyColorScheme(pref);
      }
      // Hold the gate until NativeWind has actually switched, so the first
      // themed frame is not one frame of the wrong theme (capped).
      whenNativeWindSchemeIs(predictScheme(preference), deadline, () => {
        restored = true;
        emit();
        resolve(preference);
      });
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

/**
 * Records the phone's appearance while the app follows it (the scheme that
 * rendered under Auto). It also ends an override lift: what rendered is the
 * phone's own appearance.
 */
export function notePhoneScheme(scheme: ColorScheme): void {
  phoneScheme = scheme;
  lifting = false;
}

/**
 * True while no Light or Dark override is applied or being lifted, so the
 * OS reports the phone.
 */
function followingPhone(): boolean {
  return applied === null || (applied === "system" && !lifting);
}

/**
 * The scheme `pref` will resolve to. For `"system"` this is the phone's
 * appearance: read fresh from the OS (and cached) only when no override is
 * in place or being lifted, else the last known value, which is stale if the
 * phone changed while Light or Dark was on (check `canPredictScheme` first).
 * It never caches an OS read taken while an override may still be in effect.
 */
export function predictScheme(pref: ThemePreference): ColorScheme {
  if (pref !== "system") return pref;
  if (followingPhone()) phoneScheme = readAppearance();
  return phoneScheme;
}

/**
 * False when `pref` is `"system"` while a Light or Dark override is
 * applied, or lifted but not yet seen to render: the OS then reports the
 * override, so the phone's own appearance cannot be read. A caller deciding
 * whether a change is visible (the dip) must assume it is.
 */
export function canPredictScheme(pref: ThemePreference): boolean {
  return pref !== "system" || followingPhone();
}

/** Tests only: forget the restore and the cached choice. */
export function __resetThemePreferenceForTests(): void {
  preference = DEFAULT_THEME_PREFERENCE;
  restored = false;
  userChose = false;
  restorePromise = null;
  applied = null;
  lifting = false;
  phoneScheme = readAppearance();
  emit();
}
