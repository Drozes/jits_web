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

describe("gym Instagram field + write plan (managers and admins only, jits-643p.9)", () => {
  // The selected gym (`values.gym`) carries its own stored handle (jits-jtqh).
  const G1 = { id: "g1", instagramHandle: "atos" };
  const G2 = { id: "g2", instagramHandle: null };
  const member = { managedGymIds: [], isAdmin: false };
  const manager = { managedGymIds: ["g1", "g2"], isAdmin: false };
  const admin = { managedGymIds: [], isAdmin: true };
  const hiddenField = { visible: false, readOnly: false, storedHandle: null, canManage: false };

  it("is hidden for free agents, new gyms and before a gym is picked, for everyone", () => {
    for (const access of [member, manager, admin]) {
      expect(gymInstagramField(FREE_AGENT_OPTION, null, access)).toEqual(hiddenField);
      expect(gymInstagramField(NEW_GYM_OPTION, null, access)).toEqual(hiddenField);
      expect(gymInstagramField("", null, access)).toEqual(hiddenField);
    }
  });

  it("member, gym with a handle: shown read-only, never written", () => {
    const field = gymInstagramField("g1", G1, member);
    expect(field).toEqual({ visible: true, readOnly: true, storedHandle: "atos", canManage: false });
    expect(planGymInstagramWrite({ gymId: "g1", gymInstagram: "@other" }, field)).toBeNull();
    expect(planGymInstagramWrite({ gymId: "g1", gymInstagram: "" }, field)).toBeNull();
    expect(planGymInstagramWrite({ gymId: "g1", gymInstagram: "@atos" }, field)).toBeNull();
  });

  it("member, gym with no handle: hidden, never written (no more first-member fill)", () => {
    const field = gymInstagramField("g2", G2, member);
    expect(field).toEqual(hiddenField);
    expect(planGymInstagramWrite({ gymId: "g2", gymInstagram: "@NewGym" }, field)).toBeNull();
  });

  it("member, handle not known (no matching selected gym, or a failed read): hidden", () => {
    expect(gymInstagramField("g1", G2, member)).toEqual(hiddenField);
    expect(gymInstagramField("g1", null, member)).toEqual(hiddenField);
    const beingRead = { id: "g1", instagramHandle: null, handleUnknown: true };
    expect(gymInstagramField("g1", beingRead, member)).toEqual(hiddenField);
  });

  it("never writes for a non-manager, even from a hand-built editable field", () => {
    const forged = { visible: true, readOnly: false, storedHandle: null, canManage: false };
    expect(planGymInstagramWrite({ gymId: "g2", gymInstagram: "@x" }, forged)).toBeNull();
  });

  it("reads the stored handle only from the selected gym itself", () => {
    expect(gymInstagramField("g1", G1, manager).storedHandle).toBe("atos");
    expect(gymInstagramField("g1", G2, manager)).toMatchObject({ visible: true, storedHandle: null, readOnly: false });
    expect(gymInstagramField("g1", null, manager)).toMatchObject({ visible: true, storedHandle: null, readOnly: false });
  });

  for (const [who, access] of [["manager", manager], ["admin", admin]] as const) {
    describe(`${who}`, () => {
      it("is editable whether or not the gym has a handle", () => {
        expect(gymInstagramField("g1", G1, access)).toEqual({ visible: true, readOnly: false, storedHandle: "atos", canManage: true });
        expect(gymInstagramField("g2", G2, access)).toEqual({ visible: true, readOnly: false, storedHandle: null, canManage: true });
      });

      it("sets a blank handle (normalized), and blank stays unchanged", () => {
        const field = gymInstagramField("g2", G2, access);
        expect(planGymInstagramWrite({ gymId: "g2", gymInstagram: "@NewGym" }, field)).toEqual({ gymId: "g2", handle: "newgym" });
        expect(planGymInstagramWrite({ gymId: "g2", gymInstagram: "" }, field)).toBeNull();
      });

      it("changes an existing handle, and the same handle is unchanged", () => {
        const field = gymInstagramField("g1", G1, access);
        expect(planGymInstagramWrite({ gymId: "g1", gymInstagram: "@ronin" }, field)).toEqual({ gymId: "g1", handle: "ronin" });
        expect(planGymInstagramWrite({ gymId: "g1", gymInstagram: "@ATOS" }, field)).toBeNull();
      });

      it("clears an existing handle with \"\" (the RPC normalizes it to NULL)", () => {
        const field = gymInstagramField("g1", G1, access);
        expect(planGymInstagramWrite({ gymId: "g1", gymInstagram: "" }, field)).toEqual({ gymId: "g1", handle: "" });
      });
    });
  }

  it("a manager of another gym is a member here", () => {
    expect(gymInstagramField("g9", { id: "g9", instagramHandle: "x" }, manager)).toMatchObject({ readOnly: true, canManage: false });
    expect(gymInstagramField("g9", { id: "g9", instagramHandle: null }, manager)).toEqual(hiddenField);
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
