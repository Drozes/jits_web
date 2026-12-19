/**
 * About you's pure rules: SSO name prefill, display_name, the photo's source
 * line, validation (18+ via the shared validator) and the date chip helpers.
 *
 * Source: apps/mobile/lib/onboarding/about-profile.ts, lib/onboarding/dob.ts
 */
import {
  deriveDisplayName,
  deriveSsoName,
  isAboutValid,
  profilePhotoSource,
} from "@/lib/onboarding/about-profile";
import { dobBounds, dobOpening, formatDobLong, formatDobShort, fromYmd, toYmd } from "@/lib/onboarding/dob";

describe("deriveSsoName", () => {
  it("prefers Google's given and family names", () => {
    expect(deriveSsoName({ given_name: " Ana ", family_name: "Silva", name: "x y" })).toEqual({ first: "Ana", last: "Silva" });
  });
  it("splits a full name when there are no parts", () => {
    expect(deriveSsoName({ full_name: "Ana Maria  Silva" })).toEqual({ first: "Ana", last: "Maria Silva" });
  });
  it("is blank for Apple or email", () => {
    expect(deriveSsoName(undefined)).toEqual({ first: "", last: "" });
    expect(deriveSsoName({ email: "a@b.c" })).toEqual({ first: "", last: "" });
  });
});

it("derives display_name as the old wizard does", () => {
  expect(deriveDisplayName(" Ana ", " Silva ")).toBe("Ana Silva");
  expect(deriveDisplayName("Ana", "")).toBe("Ana");
});

describe("profilePhotoSource", () => {
  it("knows a Google account photo", () => {
    expect(profilePhotoSource("https://lh3.googleusercontent.com/a/abc=s96-c")).toBe("google");
  });
  it("knows an uploaded storage key", () => {
    expect(profilePhotoSource("a1/profile.jpg?v=1")).toBe("upload");
  });
  it("draws no source line for nothing or another host", () => {
    expect(profilePhotoSource(null)).toBeNull();
    expect(profilePhotoSource("")).toBeNull();
    expect(profilePhotoSource("https://evilgoogleusercontent.com/a.png")).toBeNull();
    expect(profilePhotoSource("https://example.com/a.png")).toBeNull();
  });
});

describe("isAboutValid", () => {
  const today = new Date("2026-12-18T12:00:00Z");
  const ok = { firstName: "Ana", lastName: "Silva", dateOfBirth: "1996-03-14" };
  it("needs both names and an 18+ date of birth", () => {
    expect(isAboutValid(ok, today)).toBe(true);
    expect(isAboutValid({ ...ok, firstName: "  " }, today)).toBe(false);
    expect(isAboutValid({ ...ok, lastName: "" }, today)).toBe(false);
    expect(isAboutValid({ ...ok, dateOfBirth: "" }, today)).toBe(false);
  });
  it("18 today passes, a day short does not", () => {
    expect(isAboutValid({ ...ok, dateOfBirth: "2008-12-18" }, today)).toBe(true);
    expect(isAboutValid({ ...ok, dateOfBirth: "2008-12-19" }, today)).toBe(false);
  });
});

describe("date chip helpers", () => {
  it("formats the board's short date", () => {
    expect(formatDobShort("1996-03-14")).toBe("Mar 14, 1996");
    expect(formatDobShort("")).toBeNull();
    expect(formatDobShort("14/03/1996")).toBeNull();
  });
  it("spells out the sheet's label in the given locale (jits-643p.19)", () => {
    expect(formatDobLong(new Date(1994, 2, 14, 12), "en-US")).toBe("March 14, 1994");
    expect(formatDobLong(new Date(1994, 2, 14, 12), "fr-CA")).toBe("14 mars 1994");
  });
  it("the label and the saved value agree on the calendar day for a local-midnight date (jits-643p.19)", () => {
    // The spinner can report midnight, the edge where a UTC formatter would slip a day.
    const cases: [Date, string, string][] = [
      [new Date(1994, 2, 14), "March 14, 1994", "1994-03-14"],
      [new Date(1999, 11, 31), "December 31, 1999", "1999-12-31"],
      [new Date(2000, 0, 1), "January 1, 2000", "2000-01-01"],
      // Late evening: in the pinned TZ (UTC-5) this is already the next day in UTC.
      [new Date(1994, 2, 14, 23, 30), "March 14, 1994", "1994-03-14"],
    ];
    for (const [date, long, ymd] of cases) {
      expect(formatDobLong(date, "en-US")).toBe(long);
      expect(toYmd(date)).toBe(ymd);
      expect(formatDobLong(fromYmd(toYmd(date))!, "en-US")).toBe(formatDobLong(date, "en-US"));
    }
  });
  it("round-trips a local date", () => {
    expect(toYmd(fromYmd("1996-03-14")!)).toBe("1996-03-14");
  });
  it("opens on the value, or on the 18th-birthday cutoff when unset or past it", () => {
    const bounds = dobBounds(new Date("2026-12-18T12:00:00Z"));
    expect(bounds.cutoffYmd).toBe("2008-12-18");
    expect(toYmd(dobOpening("1996-03-14", bounds).date)).toBe("1996-03-14");
    expect(dobOpening("", bounds)).toMatchObject({ clamped: false });
    expect(toYmd(dobOpening("", bounds).date)).toBe("2008-12-18");
    const late = dobOpening("2010-01-01", bounds);
    expect(late.clamped).toBe(true);
    expect(toYmd(late.date)).toBe("2008-12-18");
  });
});
