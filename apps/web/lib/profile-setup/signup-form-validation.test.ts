import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  EMPTY_SIGNUP_VALUES,
  isAtLeastMinAge,
  MIN_AGE_COPY,
  validateSignupForm,
  type SignupFormValues,
} from "./signup-form-validation";

describe("isAtLeastMinAge (18, on the UTC calendar date, like mobile and the server)", () => {
  const originalTz = process.env.TZ;
  // A zone behind UTC, so the local and UTC calendar dates differ at both
  // boundaries below (21:00 and 19:30 on Oct 1 in Toronto).
  beforeAll(() => {
    process.env.TZ = "America/Toronto";
  });
  afterAll(() => {
    process.env.TZ = originalTz;
  });

  it("01:00 UTC on Oct 2 (still Oct 1 locally) counts as Oct 2: the 18th birthday has arrived", () => {
    const now = new Date("2026-10-02T01:00:00Z");
    expect(now.getDate()).toBe(1); // the pin is in effect: local date is behind
    expect(isAtLeastMinAge("2008-10-02", now)).toBe(true);
  });

  it("23:30 UTC on Oct 1 counts as Oct 1: still 17", () => {
    const now = new Date("2026-10-01T23:30:00Z");
    expect(isAtLeastMinAge("2008-10-02", now)).toBe(false);
    expect(isAtLeastMinAge("2008-10-01", now)).toBe(true);
  });

  it("17 years and 364 days is refused, exactly 18 is accepted", () => {
    const now = new Date("2026-12-11T12:00:00Z");
    expect(isAtLeastMinAge("2008-12-12", now)).toBe(false);
    expect(isAtLeastMinAge("2008-12-11", now)).toBe(true);
  });

  it("refuses 16 and 17 year olds, who the old minimum let through", () => {
    const now = new Date("2026-12-11T12:00:00Z");
    expect(isAtLeastMinAge("2010-12-11", now)).toBe(false);
    expect(isAtLeastMinAge("2009-01-01", now)).toBe(false);
  });

  it("a 29 February birthday turns 18 on 1 March in a non-leap year", () => {
    expect(isAtLeastMinAge("2008-02-29", new Date("2026-02-28T12:00:00Z"))).toBe(false);
    expect(isAtLeastMinAge("2008-02-29", new Date("2026-03-01T12:00:00Z"))).toBe(true);
  });

  it("rejects an empty, invalid or future date", () => {
    const now = new Date("2026-10-02T01:00:00Z");
    expect(isAtLeastMinAge("", now)).toBe(false);
    expect(isAtLeastMinAge("2008-02-30", now)).toBe(false);
    expect(isAtLeastMinAge("2027-01-01", now)).toBe(false);
  });
});

describe("validateSignupForm age copy", () => {
  // Born 17 years ago (on 1 January): always 17, whatever today is.
  const seventeen = `${new Date().getUTCFullYear() - 17}-01-01`;
  const values: SignupFormValues = {
    ...EMPTY_SIGNUP_VALUES,
    email: "a@b.co",
    password: "password1",
    firstName: "Alex",
    lastName: "Doe",
    dateOfBirth: seventeen,
    gender: "M",
    weight: "170",
    city: "Toronto",
    gymId: "gym-1",
  };

  it("a 17 year old is refused with the 18 copy", () => {
    expect(MIN_AGE_COPY).toBe("You must be at least 18 years old.");
    expect(validateSignupForm(values)).toEqual({ valid: false, error: "You must be at least 18 years old." });
  });

  it("the invite path uses the contract copy", () => {
    expect(validateSignupForm(values, { invite: true })).toEqual({
      valid: false,
      error: "You must be 18 or older to compete on ELO RATED.",
    });
  });

  it("an adult passes", () => {
    expect(validateSignupForm({ ...values, dateOfBirth: "1990-05-01" })).toEqual({ valid: true, error: null });
  });
});
