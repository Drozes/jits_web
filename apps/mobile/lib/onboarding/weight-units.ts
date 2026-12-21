import { isValidWeight } from "@/lib/profile-setup/validation";

/**
 * Weight entry with a lbs / kg toggle (Your game, specs/signup-gk section 5,
 * owner decision 2026-12-18). Storage stays pounds (`athletes.current_weight`
 * is lbs, see CLAUDE.md "Weight units"): kg is only an entry and display unit,
 * converted here and nowhere else. Pure, so the edge cases are unit-tested.
 *
 * The field keeps the exact pounds from the athlete's last edit (`lbs`), not
 * the text: toggling re-renders the text from it, so 165 lbs -> 74.8 kg ->
 * 165 lbs round-trips instead of drifting to 164.9.
 */

export type WeightUnit = "lbs" | "kg";

/** The international avoirdupois pound, exactly. */
export const KG_PER_LB = 0.45359237;

export const WEIGHT_UNITS: readonly WeightUnit[] = ["lbs", "kg"];

/** Range error per unit. The kg bounds are the 0.1 kg values that still save inside 50 to 400 lbs. */
export const WEIGHT_RANGE_ERROR: Record<WeightUnit, string> = {
  lbs: "Enter a weight between 50 and 400 lbs.",
  kg: "Enter a weight between 22.7 and 181.4 kg.",
};

export interface WeightEntry {
  /** What the field shows. */
  text: string;
  unit: WeightUnit;
  /** Exact pounds from the last edit (or the stored value); null when the text is empty or not a number. */
  lbs: number | null;
}

const NUMBER = /^(\d+([.,]\d*)?|[.,]\d+)$/;

/** The typed number (a comma decimal separator is accepted), or null for empty or non-numeric text. */
export function parseWeightInput(text: string): number | null {
  const t = text.trim();
  if (!NUMBER.test(t)) return null;
  const n = Number(t.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

export function toLbs(value: number, unit: WeightUnit): number {
  return unit === "kg" ? value / KG_PER_LB : value;
}

export function fromLbs(lbs: number, unit: WeightUnit): number {
  return unit === "kg" ? lbs * KG_PER_LB : lbs;
}

/** Rounds to 0.1, the precision `current_weight` is written at (as `updateAthleteWeight` does). */
export function roundToTenth(n: number): number {
  return Math.round(n * 10) / 10;
}

/** One decimal, without a trailing ".0": 165 -> "165", 74.84 -> "74.8". */
export function formatWeight(n: number): string {
  return String(roundToTenth(n));
}

/** The field for a stored weight (lbs), shown in pounds; empty when there is none. */
export function initialWeightEntry(storedLbs: number | null | undefined): WeightEntry {
  const lbs = typeof storedLbs === "number" && Number.isFinite(storedLbs) ? storedLbs : null;
  return { text: lbs == null ? "" : formatWeight(lbs), unit: "lbs", lbs };
}

export function editWeight(entry: WeightEntry, text: string): WeightEntry {
  const value = parseWeightInput(text);
  return { text, unit: entry.unit, lbs: value == null ? null : toLbs(value, entry.unit) };
}

/** Switch the unit, showing the same weight converted. Text that is not a number is kept as typed. */
export function switchWeightUnit(entry: WeightEntry, unit: WeightUnit): WeightEntry {
  if (unit === entry.unit) return entry;
  const text = entry.lbs == null ? entry.text : formatWeight(fromLbs(entry.lbs, unit));
  return { text, unit, lbs: entry.lbs };
}

/**
 * The pounds to write (0.1 precision), or null when the entry is empty, not a
 * number or out of range. The range is checked on the exact pounds before
 * rounding, as the old wizard checks the typed text (49.96 lbs is invalid,
 * not rounded up to 50); a value inside 50 to 400 always rounds inside it.
 */
export function weightToSaveLbs(entry: WeightEntry): number | null {
  if (entry.lbs == null || !isValidWeight(String(entry.lbs))) return null;
  return roundToTenth(entry.lbs);
}
