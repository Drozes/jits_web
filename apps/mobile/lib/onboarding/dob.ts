import { Keyboard } from "react-native";
import { minAgeCutoffYmd } from "@jits/shared/utils";

/**
 * Date-of-birth helpers for the About you chip (specs/signup-gk section 5,
 * row 2). The rules mirror `components/profile-setup/date-of-birth-picker.tsx`
 * (which is the old wizard's full-width field and stays untouched): a local
 * YYYY-MM-DD value, the newest pickable date is the 18th-birthday cutoff
 * (UTC, like the server's age check), the oldest is 100 years back.
 */

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Present anyway if `keyboardDidHide` never arrives (hardware keyboard, Android). Same as the old picker. */
export const DOB_KEYBOARD_HIDE_FALLBACK_MS = 400;

/** Local date -> YYYY-MM-DD (avoids the UTC shift of toISOString). */
export function toYmd(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${m}-${d}`;
}

/** YYYY-MM-DD -> local noon Date (noon dodges DST edges); null when malformed. */
export function fromYmd(value: string | null | undefined): Date | null {
  const match = (value ?? "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "Mar 14, 1996" (the board's chip), or null when the value is not a date. */
export function formatDobShort(value: string | null | undefined): string | null {
  const d = fromYmd(value);
  return d ? `${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` : null;
}

/**
 * "March 14, 1994" in the athlete's locale (the iOS date sheet's label,
 * jits-643p.19): the date Done saves, spelled out above the wheels.
 */
export function formatDobLong(date: Date, locale?: string): string {
  return date.toLocaleDateString(locale, { year: "numeric", month: "long", day: "numeric" });
}

export interface DobBounds {
  cutoffYmd: string;
  maximumDate: Date;
  minimumDate: Date;
}

export function dobBounds(now: Date = new Date()): DobBounds {
  const cutoffYmd = minAgeCutoffYmd(now);
  const [y, m, d] = cutoffYmd.split("-").map(Number);
  return {
    cutoffYmd,
    maximumDate: new Date(y, m - 1, d),
    minimumDate: new Date(now.getFullYear() - 100, now.getMonth(), now.getDate()),
  };
}

/**
 * The date the picker opens on: the value, or the cutoff when there is none
 * or the value is past it (a picker is never handed a date past its maximum).
 * `clamped` marks the second case: confirming the opening date then is not a pick.
 */
export function dobOpening(value: string, bounds: DobBounds): { date: Date; clamped: boolean } {
  const parsed = fromYmd(value);
  const clamped = parsed !== null && value > bounds.cutoffYmd;
  return { date: parsed === null || clamped ? bounds.maximumDate : parsed, clamped };
}

/**
 * Runs `present` once the keyboard is gone, so one tap opens the picker even
 * while a name field has the keyboard up (iOS drops a sheet presented mid
 * keyboard animation). Returns false when a call is already waiting.
 */
export function presentAfterKeyboard(present: () => void, waiting: { current: boolean }): boolean {
  if (waiting.current) return false;
  if (!Keyboard.isVisible()) {
    Keyboard.dismiss();
    present();
    return true;
  }
  waiting.current = true;
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    waiting.current = false;
    sub.remove();
    clearTimeout(fallback);
    present();
  };
  const sub = Keyboard.addListener("keyboardDidHide", go);
  const fallback = setTimeout(go, DOB_KEYBOARD_HIDE_FALLBACK_MS);
  Keyboard.dismiss();
  return true;
}
