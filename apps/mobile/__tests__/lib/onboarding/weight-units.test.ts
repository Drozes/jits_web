/**
 * Your game's lbs / kg weight entry (owner decision 2026-12-18): storage
 * stays pounds, kg is converted on entry and display only.
 *
 * Source: apps/mobile/lib/onboarding/weight-units.ts
 */
import {
  KG_PER_LB,
  editWeight,
  formatWeight,
  fromLbs,
  initialWeightEntry,
  parseWeightInput,
  switchWeightUnit,
  toLbs,
  weightToSaveLbs,
  type WeightEntry,
} from "@/lib/onboarding/weight-units";

const typed = (text: string, unit: "lbs" | "kg" = "lbs"): WeightEntry =>
  editWeight({ text: "", unit, lbs: null }, text);

describe("parseWeightInput", () => {
  it.each([
    ["165", 165],
    [" 165.5 ", 165.5],
    ["74,8", 74.8],
    ["165.", 165],
    [".5", 0.5],
  ])("reads %p as %p", (text, value) => expect(parseWeightInput(text)).toBe(value));

  it.each(["", "   ", "abc", "1e2", "-60", "12.3.4", "165 lbs", "."])("rejects %p", (text) => {
    expect(parseWeightInput(text)).toBeNull();
  });
});

describe("conversion", () => {
  it("uses the exact avoirdupois factor both ways", () => {
    expect(KG_PER_LB).toBe(0.45359237);
    expect(fromLbs(100, "kg")).toBeCloseTo(45.359237, 9);
    expect(toLbs(45.359237, "kg")).toBeCloseTo(100, 9);
    expect(toLbs(165, "lbs")).toBe(165);
  });

  it("formats to one decimal without a trailing .0", () => {
    expect(formatWeight(165)).toBe("165");
    expect(formatWeight(74.84274)).toBe("74.8");
    expect(formatWeight(74.85)).toBe("74.9");
    expect(formatWeight(181.43695)).toBe("181.4");
  });
});

describe("switching unit", () => {
  it("shows the converted weight and round-trips from the exact pounds", () => {
    const kg = switchWeightUnit(typed("165"), "kg");
    expect(kg).toMatchObject({ text: "74.8", unit: "kg" });
    expect(switchWeightUnit(kg, "lbs").text).toBe("165");
    expect(weightToSaveLbs(kg)).toBe(165);
  });

  it("keeps empty and non-numeric text as typed", () => {
    expect(switchWeightUnit(typed(""), "kg")).toEqual({ text: "", unit: "kg", lbs: null });
    expect(switchWeightUnit(typed("abc"), "kg")).toEqual({ text: "abc", unit: "kg", lbs: null });
  });

  it("switching to the same unit changes nothing", () => {
    const e = typed("165");
    expect(switchWeightUnit(e, "lbs")).toBe(e);
  });

  it("a kg edit saves its pounds rounded to 0.1", () => {
    expect(weightToSaveLbs(typed("70", "kg"))).toBe(154.3);
    expect(switchWeightUnit(typed("70", "kg"), "lbs").text).toBe("154.3");
  });
});

describe("weightToSaveLbs (50 to 400 lbs)", () => {
  it.each([
    ["50", "lbs", 50],
    ["400", "lbs", 400],
    ["165.55", "lbs", 165.6],
    ["22.7", "kg", 50],
    ["22.68", "kg", 50],
    ["181.4", "kg", 399.9],
    ["399.96", "lbs", 400],
  ] as const)("%s %s saves %p", (text, unit, lbs) => expect(weightToSaveLbs(typed(text, unit))).toBe(lbs));

  it.each([
    ["49.9", "lbs"],
    ["49.96", "lbs"],
    ["400.1", "lbs"],
    ["400.04", "lbs"],
    ["181.44", "kg"],
    ["22.6", "kg"],
    ["181.5", "kg"],
    ["", "lbs"],
    ["abc", "kg"],
  ] as const)("%p %s is not saveable", (text, unit) => expect(weightToSaveLbs(typed(text, unit))).toBeNull());
});

describe("initialWeightEntry", () => {
  it("shows a stored weight in pounds", () => {
    expect(initialWeightEntry(165.5)).toEqual({ text: "165.5", unit: "lbs", lbs: 165.5 });
  });

  it("is empty with no stored weight", () => {
    expect(initialWeightEntry(null)).toEqual({ text: "", unit: "lbs", lbs: null });
    expect(initialWeightEntry(undefined)).toEqual({ text: "", unit: "lbs", lbs: null });
    expect(initialWeightEntry(Number.NaN)).toEqual({ text: "", unit: "lbs", lbs: null });
  });
});
