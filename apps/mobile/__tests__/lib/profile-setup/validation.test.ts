import {
  isAtLeastMinAge,
  isDateOfBirthAccepted,
  isIdentityComplete,
  isTrainingComplete,
} from "@/lib/profile-setup/validation";
import {
  gymInstagramField,
  planGymInstagramWrite,
} from "@/lib/profile-setup/gym-instagram";
import { FREE_AGENT_OPTION, NEW_GYM_OPTION } from "@/components/profile-setup/types";

const IDENTITY = {
  firstName: "Marcus",
  lastName: "Reyes",
  gender: "M",
  dateOfBirth: "1996-03-14",
  weight: "170",
  instagram: "",
};

describe("isIdentityComplete (Who Are You, with weight + Instagram)", () => {
  it("is complete with a valid weight and a blank Instagram", () => {
    expect(isIdentityComplete(IDENTITY)).toBe(true);
  });

  it("requires a weight between 50 and 400 lbs", () => {
    expect(isIdentityComplete({ ...IDENTITY, weight: "" })).toBe(false);
    expect(isIdentityComplete({ ...IDENTITY, weight: "49" })).toBe(false);
    expect(isIdentityComplete({ ...IDENTITY, weight: "401" })).toBe(false);
    expect(isIdentityComplete({ ...IDENTITY, weight: "400" })).toBe(true);
  });

  it("accepts a valid handle with @ and case, rejects a malformed one", () => {
    expect(isIdentityComplete({ ...IDENTITY, instagram: "@Marcus.Reyes" })).toBe(true);
    expect(isIdentityComplete({ ...IDENTITY, instagram: "marcus..reyes" })).toBe(false);
    expect(isIdentityComplete({ ...IDENTITY, instagram: "marcus-reyes" })).toBe(false);
  });
});

describe("isTrainingComplete (Where You Train)", () => {
  const base = { gymId: "g1", city: "Austin", gymInstagram: "" };

  it("no longer needs weight; needs a gym and a city", () => {
    expect(isTrainingComplete(base)).toBe(true);
    expect(isTrainingComplete({ ...base, gymId: "" })).toBe(false);
    expect(isTrainingComplete({ ...base, city: " " })).toBe(false);
  });

  it("rejects a malformed gym handle, but ignores it for free agents", () => {
    expect(isTrainingComplete({ ...base, gymInstagram: "bad handle" })).toBe(false);
    expect(
      isTrainingComplete({ ...base, gymId: FREE_AGENT_OPTION, gymInstagram: "bad handle" }),
    ).toBe(true);
  });

  it("needs the draft for a new gym, and ignores the hidden gym handle then (jits-6mk1.3)", () => {
    expect(isTrainingComplete({ ...base, gymId: NEW_GYM_OPTION })).toBe(false);
    expect(
      isTrainingComplete({ ...base, gymId: NEW_GYM_OPTION, newGym: { name: "Ronin BJJ", cityLabel: "Toronto, ON, CA", instagram: "", staffClaim: false, typed: "ronin bjj" }, gymInstagram: "bad handle" }),
    ).toBe(true);
    expect(gymInstagramField(NEW_GYM_OPTION, null, { managedGymIds: [], isAdmin: true }).visible).toBe(false);
  });
});

describe("gym Instagram field + write plan", () => {
  // The selected gym (`values.gym`) carries its own stored handle (jits-jtqh).
  const G1 = { id: "g1", instagramHandle: "atos" };
  const G2 = { id: "g2", instagramHandle: null };
  const member = { managedGymIds: [], isAdmin: false };
  const manager = { managedGymIds: ["g1"], isAdmin: false };

  it("is hidden for free agents and before a gym is picked", () => {
    expect(gymInstagramField(FREE_AGENT_OPTION, null, member).visible).toBe(false);
    expect(gymInstagramField("", null, member).visible).toBe(false);
  });

  it("is read-only for a member when the gym already has a handle", () => {
    expect(gymInstagramField("g1", G1, member)).toMatchObject({ visible: true, readOnly: true });
    expect(gymInstagramField("g2", G2, member)).toMatchObject({ visible: true, readOnly: false });
  });

  it("reads the stored handle only from the selected gym itself", () => {
    expect(gymInstagramField("g1", G1, member).storedHandle).toBe("atos");
    // A gym id with no matching selected gym (e.g. a failed current-gym read) has no stored handle.
    expect(gymInstagramField("g1", G2, member)).toMatchObject({ storedHandle: null, readOnly: false });
    expect(gymInstagramField("g1", null, member)).toMatchObject({ storedHandle: null, readOnly: false });
  });

  it("is editable for the gym's manager and for admins", () => {
    expect(gymInstagramField("g1", G1, manager).readOnly).toBe(false);
    expect(gymInstagramField("g1", G1, { managedGymIds: [], isAdmin: true }).readOnly).toBe(false);
  });

  it("plans a normalized write only when the handle changed", () => {
    const blank = gymInstagramField("g2", G2, member);
    expect(planGymInstagramWrite({ gymId: "g2", gymInstagram: "@NewGym" }, blank)).toEqual({
      gymId: "g2",
      handle: "newgym",
    });
    expect(planGymInstagramWrite({ gymId: "g2", gymInstagram: "" }, blank)).toBeNull();

    const managed = gymInstagramField("g1", G1, manager);
    expect(planGymInstagramWrite({ gymId: "g1", gymInstagram: "@ATOS" }, managed)).toBeNull();
    // A manager clearing sends "" (the RPC normalizes it to NULL).
    expect(planGymInstagramWrite({ gymId: "g1", gymInstagram: "" }, managed)).toEqual({
      gymId: "g1",
      handle: "",
    });
  });

  it("never writes a read-only or hidden field", () => {
    const readOnly = gymInstagramField("g1", G1, member);
    expect(planGymInstagramWrite({ gymId: "g1", gymInstagram: "@other" }, readOnly)).toBeNull();
    const hidden = gymInstagramField(FREE_AGENT_OPTION, null, member);
    expect(
      planGymInstagramWrite({ gymId: FREE_AGENT_OPTION, gymInstagram: "@x" }, hidden),
    ).toBeNull();
  });
});

describe("isAtLeastMinAge (18, on the UTC calendar date, like the server)", () => {
  const originalTz = process.env.TZ;
  // A zone behind UTC, so the local and UTC calendar dates differ at both
  // boundaries below (21:00 and 19:30 on Oct 1 in Toronto).
  beforeAll(() => {
    process.env.TZ = "America/Toronto";
  });
  afterAll(() => {
    process.env.TZ = originalTz;
  });

  it("01:00 UTC on Oct 2 counts as Oct 2: the 18th birthday has arrived", () => {
    expect(isAtLeastMinAge("2008-10-02", new Date("2026-10-02T01:00:00Z"))).toBe(true);
  });

  it("23:30 UTC on Oct 1 counts as Oct 1: still 17", () => {
    expect(isAtLeastMinAge("2008-10-02", new Date("2026-10-01T23:30:00Z"))).toBe(false);
    expect(isAtLeastMinAge("2008-10-01", new Date("2026-10-01T23:30:00Z"))).toBe(true);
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

  it("rejects an invalid date", () => {
    expect(isAtLeastMinAge("2008-02-30", new Date("2026-10-02T01:00:00Z"))).toBe(false);
    expect(isAtLeastMinAge("", new Date("2026-10-02T01:00:00Z"))).toBe(false);
  });
});

describe("isIdentityComplete age gate (signup and Edit Profile share it)", () => {
  it("refuses a birthdate edited to under 18, accepts one 18 or older", () => {
    const seventeen = `${new Date().getUTCFullYear() - 17}-01-01`;
    expect(isIdentityComplete({ ...IDENTITY, dateOfBirth: seventeen })).toBe(false);
    expect(isIdentityComplete({ ...IDENTITY, dateOfBirth: `${new Date().getUTCFullYear() - 19}-01-01` })).toBe(true);
  });
});

describe("Edit Profile grandfathers an unchanged stored date of birth", () => {
  const now = new Date("2026-12-11T12:00:00Z");
  const STORED_UNDER_18 = "2010-05-05"; // 16 on `now`: joined under the old minimum

  it("an unchanged stored under-18 date passes", () => {
    expect(isDateOfBirthAccepted(STORED_UNDER_18, STORED_UNDER_18, now)).toBe(true);
    expect(isIdentityComplete({ ...IDENTITY, dateOfBirth: STORED_UNDER_18 }, STORED_UNDER_18)).toBe(true);
  });

  it("changing it to another under-18 date is refused", () => {
    expect(isDateOfBirthAccepted("2010-05-06", STORED_UNDER_18, now)).toBe(false);
    expect(isDateOfBirthAccepted("2009-01-01", STORED_UNDER_18, now)).toBe(false);
    expect(isIdentityComplete({ ...IDENTITY, dateOfBirth: "2010-05-06" }, STORED_UNDER_18)).toBe(false);
  });

  it("changing it to an 18+ date is accepted", () => {
    expect(isDateOfBirthAccepted("2008-12-11", STORED_UNDER_18, now)).toBe(true);
    expect(isIdentityComplete({ ...IDENTITY, dateOfBirth: "1999-07-01" }, STORED_UNDER_18)).toBe(true);
  });

  it("a new user (no stored date) under 18 is still refused", () => {
    expect(isDateOfBirthAccepted(STORED_UNDER_18, null, now)).toBe(false);
    expect(isDateOfBirthAccepted(STORED_UNDER_18, undefined, now)).toBe(false);
    expect(isIdentityComplete({ ...IDENTITY, dateOfBirth: STORED_UNDER_18 })).toBe(false);
    expect(isIdentityComplete({ ...IDENTITY, dateOfBirth: STORED_UNDER_18 }, null)).toBe(false);
  });

  it("an empty value never passes as grandfathered", () => {
    expect(isDateOfBirthAccepted("", "", now)).toBe(false);
  });
});
