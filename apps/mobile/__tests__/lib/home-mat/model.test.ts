/**
 * The pure model of the Home "On the mat now" strip (spec 028, 5.2): the
 * presence intersection, the ask rule and every state.
 */
import type { HomeMat, HomeMatPerson } from "@jits/shared/api/home-mat";
import {
  askKind,
  buildHomeMatView,
  faceSpokenLabel,
  firstNameOf,
  fullNameOf,
  peopleOnMat,
  relationLabel,
  type HomeMatViewInput,
} from "@/lib/home-mat/model";
import { HOME_MAT_COPY, NOBODY_COPY } from "@/lib/home-mat/copy";

const person = (id: string, over: Partial<HomeMatPerson> = {}): HomeMatPerson => ({
  athlete_id: id,
  display_name: `${id} Surname`,
  first_name: id,
  last_name: "Surname",
  profile_photo_url: null,
  current_elo: 1500,
  gym_name: "Mat Club",
  relation: "friend",
  ...over,
});

const PEOPLE = [person("ana"), person("priya", { relation: "gym_mate" }), person("sofia", { relation: "nearby" })];
const data = (location: HomeMat["location"], people = PEOPLE): HomeMat => ({ location, people });

const BASE: HomeMatViewInput = {
  data: data("nearby"),
  failed: false,
  presentIds: new Set(["ana", "priya", "sofia"]),
  presenceFailed: false,
  selfId: "me",
  nearbyAsk: true,
  permission: "granted",
  dismissed: false,
};
const view = (over: Partial<HomeMatViewInput> = {}) => buildHomeMatView({ ...BASE, ...over });

describe("peopleOnMat", () => {
  it("keeps only people in the lobby, in server order", () => {
    expect(peopleOnMat(PEOPLE, new Set(["sofia", "ana"]), "me").map((p) => p.athlete_id)).toEqual(["ana", "sofia"]);
  });

  it("shows at most 24, counted after the presence filter", () => {
    const many = Array.from({ length: 60 }, (_, i) => person(`p${i}`));
    const present = new Set(many.slice(30).map((p) => p.athlete_id));
    const shown = peopleOnMat(many, present, "me");
    expect(shown).toHaveLength(24);
    expect(shown[0].athlete_id).toBe("p30");
  });

  it("never lists the viewer", () => {
    expect(peopleOnMat([person("me")], new Set(["me"]), "me")).toEqual([]);
  });
});

describe("askKind", () => {
  const on = { nearbyAsk: true, location: "none" as const, permission: "askable" as const, dismissed: false };

  it("asks only with the flag, no reading, and no permission", () => {
    expect(askKind(on)).toBe("turn_on");
    expect(askKind({ ...on, permission: "blocked" })).toBe("settings");
    expect(askKind({ ...on, nearbyAsk: false })).toBeNull();
    expect(askKind({ ...on, location: "off" })).toBeNull();
    expect(askKind({ ...on, location: "nearby" })).toBeNull();
    expect(askKind({ ...on, permission: "granted" })).toBeNull();
    expect(askKind({ ...on, permission: "unknown" })).toBeNull();
    expect(askKind({ ...on, dismissed: true })).toBeNull();
  });
});

describe("buildHomeMatView", () => {
  it("loads until there is an answer and presence is known", () => {
    expect(view({ data: null })).toEqual({ kind: "loading" });
    expect(view({ presentIds: null })).toEqual({ kind: "loading" });
  });

  it("shows faces, and one person on their own", () => {
    expect(view()).toMatchObject({ kind: "people", ask: null });
    expect(view({ presentIds: new Set(["priya"]) })).toMatchObject({ kind: "one", person: { athlete_id: "priya" } });
  });

  it("says what was checked when nobody is on", () => {
    expect(view({ presentIds: new Set() })).toEqual({ kind: "nobody", reason: "near" });
    expect(view({ data: data("off", []) })).toEqual({ kind: "nobody", reason: "known" });
    expect(view({ data: data("none", []) })).toEqual({ kind: "nobody", reason: "known" });
  });

  it("claims nothing after a failed read with no list, or with no presence", () => {
    expect(view({ data: null, failed: true })).toEqual({ kind: "nobody", reason: "unknown" });
    expect(view({ presentIds: null, presenceFailed: true })).toEqual({ kind: "nobody", reason: "unknown" });
    expect(NOBODY_COPY.unknown).not.toMatch(/nobody/i);
  });

  it("keeps the last good list while a failed read is still within its window", () => {
    expect(view({ failed: true })).toMatchObject({ kind: "people" });
  });

  it("needs no presence for an empty list", () => {
    expect(view({ data: data("nearby", []), presentIds: null })).toEqual({ kind: "nobody", reason: "near" });
  });

  it("asks full width when nobody is on, and at the end of the row when faces show", () => {
    const none = data("none");
    expect(view({ data: none, permission: "askable", presentIds: new Set() })).toEqual({
      kind: "ask",
      ask: "turn_on",
    });
    expect(view({ data: none, permission: "askable" })).toMatchObject({ kind: "people", ask: "turn_on" });
    // One face with an ask is a row of one face and the square.
    expect(view({ data: none, permission: "blocked", presentIds: new Set(["ana"]) })).toMatchObject({
      kind: "people",
      ask: "settings",
    });
  });

  it("stays a skeleton while an empty list is being held", () => {
    expect(view({ presentIds: new Set(), holding: true })).toEqual({ kind: "loading" });
    expect(view({ holding: true })).toMatchObject({ kind: "people" });
  });

  it("drops the ask after Not now", () => {
    expect(view({ data: data("none", []), permission: "askable", dismissed: true })).toEqual({
      kind: "nobody",
      reason: "known",
    });
  });
});

describe("names and labels", () => {
  it("falls back from first name to display name", () => {
    expect(firstNameOf(person("ana", { first_name: null, display_name: "Ana Silva" }))).toBe("Ana");
    expect(firstNameOf(person("x", { first_name: null, display_name: "" }))).toBe("Athlete");
    expect(fullNameOf(person("ana", { display_name: "" }))).toBe("ana Surname");
  });

  it("labels and speaks each relation", () => {
    expect(PEOPLE.map((p) => relationLabel(p.relation))).toEqual(["Friend", "Gym-mate", "Nearby"]);
    expect(PEOPLE.map(faceSpokenLabel)).toEqual([
      "ana Surname, your friend, on the mat. Open",
      "priya Surname, from your gym, on the mat. Open",
      "sofia Surname, nearby, on the mat. Open",
    ]);
  });

  it("follows the copy rules", () => {
    const all = JSON.stringify([HOME_MAT_COPY, NOBODY_COPY, HOME_MAT_COPY.onePerson("Ana")]);
    expect(all).not.toContain(String.fromCharCode(0x2014));
    expect(all).not.toContain("!");
    expect(all).not.toMatch(/ranked match|\b(he|she|his|her)\b|\bkm\b|metres|meters/i);
  });
});
