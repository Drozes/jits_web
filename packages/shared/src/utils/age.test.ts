import { describe, expect, it } from "vitest";
import { checkDateOfBirth, MIN_AGE, minAgeCutoffYmd } from "./age";
import { DOB_REQUIRED_COPY, UNDERAGE_COPY } from "./invite-copy";

const utc = (ymd: string, hour = 12) => new Date(`${ymd}T${String(hour).padStart(2, "0")}:00:00Z`);

describe("MIN_AGE (Terms 3.1, owner decision 2026-12-11)", () => {
  it("is 18, and the age copy says 18", () => {
    expect(MIN_AGE).toBe(18);
    expect(UNDERAGE_COPY).toBe("You must be 18 or older to compete on ELO RATED.");
    expect(DOB_REQUIRED_COPY).toBe("We need your date of birth before your first match. You must be 18 or older.");
  });
});

describe("checkDateOfBirth at the 18 boundary", () => {
  const today = utc("2026-12-11");

  it("exactly 18 today is accepted", () => {
    expect(checkDateOfBirth("2008-12-11", today)).toBe("ok");
  });

  it("17 years and 364 days (18 tomorrow) is refused", () => {
    expect(checkDateOfBirth("2008-12-12", today)).toBe("underage");
  });

  it("16 and 17 year olds, allowed before, are refused", () => {
    expect(checkDateOfBirth("2010-12-11", today)).toBe("underage"); // exactly 16
    expect(checkDateOfBirth("2009-06-01", today)).toBe("underage"); // 17
  });

  it("18 and a day, and well over 18, are accepted", () => {
    expect(checkDateOfBirth("2008-12-10", today)).toBe("ok");
    expect(checkDateOfBirth("1990-05-01", today)).toBe("ok");
  });
});

describe("checkDateOfBirth with a 29 February birthday", () => {
  it("turns 18 on 1 March in a year with no 29 February, never on 28 February", () => {
    // 2008 is a leap year, 2026 is not.
    expect(checkDateOfBirth("2008-02-29", utc("2026-02-28"))).toBe("underage");
    expect(checkDateOfBirth("2008-02-29", utc("2026-03-01"))).toBe("ok");
  });

  it("always turns 18 on 1 March: 18 years after a leap year is never a leap year", () => {
    // 18 is not a multiple of 4, so an 18th birthday never has a 29 February.
    expect(checkDateOfBirth("2012-02-29", utc("2030-02-28"))).toBe("underage");
    expect(checkDateOfBirth("2012-02-29", utc("2030-03-01"))).toBe("ok");
  });

  it("on 29 February itself, a 28 February birthday 18 years back is 18", () => {
    // 2028 is a leap year, 2010 is not.
    expect(checkDateOfBirth("2010-02-28", utc("2028-02-29"))).toBe("ok");
    expect(checkDateOfBirth("2010-03-01", utc("2028-02-29"))).toBe("underage");
  });

  it("29 February in a year that has none is not a real date", () => {
    expect(checkDateOfBirth("2010-02-29", utc("2028-02-29"))).toBe("invalid");
  });
});

describe("minAgeCutoffYmd (a date picker's maximum date)", () => {
  it("is today's UTC date 18 years back", () => {
    expect(minAgeCutoffYmd(utc("2026-12-11"))).toBe("2008-12-11");
  });

  it("follows the UTC date, not the local one", () => {
    expect(minAgeCutoffYmd(new Date("2026-12-12T01:00:00Z"))).toBe("2008-12-12");
    expect(minAgeCutoffYmd(new Date("2026-12-11T23:30:00Z"))).toBe("2008-12-11");
  });

  it("on 29 February falls back to the 28th when the cutoff year has no 29 February", () => {
    expect(minAgeCutoffYmd(utc("2028-02-29"))).toBe("2010-02-28");
  });

  it("is always a date the check accepts, and the next day never is", () => {
    for (const ymd of ["2026-12-11", "2028-02-29", "2027-02-28", "2027-03-01", "2026-01-01", "2026-12-31"]) {
      const today = utc(ymd);
      const cutoff = minAgeCutoffYmd(today);
      expect(checkDateOfBirth(cutoff, today)).toBe("ok");
      const next = new Date(`${cutoff}T00:00:00Z`);
      next.setUTCDate(next.getUTCDate() + 1);
      expect(checkDateOfBirth(next.toISOString().slice(0, 10), today)).toBe("underage");
    }
  });
});
